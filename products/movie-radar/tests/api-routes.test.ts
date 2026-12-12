import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { hmacHex } from "@/lib/security/crypto";
import { unsubscribeToken } from "@/lib/security/tokens";
import { resetRateLimits } from "@/lib/security/rate-limit";
import { MemoryDatabase } from "@/lib/db/memory-client";
import { addUser, cinemaBySlug, freshDb, movieByTmdb, optIn } from "./helpers";

const g = globalThis as unknown as { __movieRadarDemoDb?: MemoryDatabase };
let db: MemoryDatabase;
const ENV_KEYS = ["PROVIDER_INGEST_SECRET", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET", "RESEND_WEBHOOK_SECRET", "CRON_SECRET", "APP_SECRET"];

beforeEach(() => {
  db = freshDb();
  g.__movieRadarDemoDb = db; // routes use the demo store in tests
  resetRateLimits();
});
afterEach(() => {
  for (const k of ENV_KEYS) delete process.env[k];
});

const INGEST_SECRET = "ingest-secret-0123456789";

function addFeedSource(kind = "authorised_cinema_api", cinemaId: string | null = null) {
  const id = randomUUID();
  db.table("booking_sources").push({
    id, name: "Test feed", kind, provider_key: kind === "authorised_cinema_api" ? "authorised_push" : "manual", cinema_id: cinemaId, base_url: null,
    config: {}, is_active: true, is_verified: true, last_sync_at: null, last_sync_status: null, last_sync_error: null, created_by: null,
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  });
  return id;
}

function signedIngest(body: unknown, opts: { secret?: string; ts?: number } = {}) {
  const raw = JSON.stringify(body);
  const ts = opts.ts ?? Math.floor(Date.now() / 1000);
  return new NextRequest("http://localhost/api/providers/ingest", {
    method: "POST",
    body: raw,
    headers: { "content-type": "application/json", "x-movieradar-timestamp": String(ts), "x-movieradar-signature": `sha256=${hmacHex(opts.secret ?? INGEST_SECRET, `${ts}.${raw}`)}` },
  });
}

describe("provider ingest endpoint", () => {
  const day = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

  it("is disabled without a configured secret", async () => {
    const { POST } = await import("@/app/api/providers/ingest/route");
    expect((await POST(signedIngest({}))).status).toBe(503);
  });

  it("rejects bad signatures and stale timestamps", async () => {
    process.env.PROVIDER_INGEST_SECRET = INGEST_SECRET;
    const { POST } = await import("@/app/api/providers/ingest/route");
    expect((await POST(signedIngest({ a: 1 }, { secret: "wrong-secret-0123456789" }))).status).toBe(401);
    expect((await POST(signedIngest({ a: 1 }, { ts: Math.floor(Date.now() / 1000) - 3600 }))).status).toBe(401);
  });

  it("validates the payload and refuses non-integration sources", async () => {
    process.env.PROVIDER_INGEST_SECRET = INGEST_SECRET;
    const { POST } = await import("@/app/api/providers/ingest/route");
    expect((await POST(signedIngest({ sourceId: "nope", items: [] }))).status).toBe(422);
    const manual = addFeedSource("cinema_owner_manual");
    const cinema = cinemaBySlug(db, "demo-seaview-multiplex");
    const res = await POST(signedIngest({ sourceId: manual, items: [{ cinemaId: cinema.id, tmdbId: 900000022, showDate: day, status: "BOOKINGS_OPEN", bookingUrl: "https://example.com/b" }] }));
    expect(res.status).toBe(403);
  });

  it("records verified openings, alerts followers once and ignores replays", async () => {
    process.env.PROVIDER_INGEST_SECRET = INGEST_SECRET;
    const { POST } = await import("@/app/api/providers/ingest/route");
    const cinema = cinemaBySlug(db, "demo-seaview-multiplex");
    const movie = movieByTmdb(db, 900000022);
    const fan = addUser(db);
    await optIn(db, fan.id, ["email"]);
    db.table("followed_movies").push({ id: randomUUID(), user_id: fan.id, movie_id: movie.id, city_id: cinema.city_id, notify_bookings: true, notify_release: false, channels: ["email"], is_active: true, created_at: new Date().toISOString() });
    const src = addFeedSource("authorised_cinema_api", cinema.id);
    const payload = { sourceId: src, items: [{ cinemaId: cinema.id, tmdbId: 900000022, showDate: day, status: "BOOKINGS_OPEN", bookingUrl: "https://example.com/book/mind-games" }] };

    const first = await (await POST(signedIngest(payload))).json();
    expect(first.ok).toBe(true);
    expect(first.results[0]).toMatchObject({ status: "BOOKINGS_OPEN", verified: true, event: "bookings_opened" });
    expect(first.queued).toBe(1);

    const replay = await (await POST(signedIngest(payload))).json();
    expect(replay.queued).toBe(0);
    expect(db.table("notification_queue").filter((q) => q.user_id === fan.id && q.template === "booking_open")).toHaveLength(1);

    const other = cinemaBySlug(db, "demo-hilltop-talkies");
    const wrongCinema = await (await POST(signedIngest({ ...payload, items: [{ ...payload.items[0], cinemaId: other.id }] }))).json();
    expect(wrongCinema.results[0]).toMatchObject({ status: "rejected", error: "cinema_not_covered_by_source" });
  });
});

describe("WhatsApp webhook endpoint", () => {
  it("answers the verification handshake only with the right token", async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = "verify-me";
    const { GET } = await import("@/app/api/webhooks/whatsapp/route");
    const ok = GET(new NextRequest("http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42"));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("42");
    expect(GET(new NextRequest("http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42")).status).toBe(403);
  });

  it("rejects unsigned posts and processes signed STOP replies", async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = "verify-me";
    process.env.WHATSAPP_APP_SECRET = "app-secret";
    const { POST } = await import("@/app/api/webhooks/whatsapp/route");
    const fan = addUser(db);
    await optIn(db, fan.id, ["whatsapp"]);
    const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { messages: [{ from: "919876543210", id: "wamid.1", type: "text", text: { body: "STOP" } }] } }] }] });
    const unsigned = await POST(new NextRequest("http://localhost/api/webhooks/whatsapp", { method: "POST", body }));
    expect(unsigned.status).toBe(401);
    const signed = await POST(new NextRequest("http://localhost/api/webhooks/whatsapp", { method: "POST", body, headers: { "x-hub-signature-256": `sha256=${hmacHex("app-secret", body)}` } }));
    expect(signed.status).toBe(200);
    expect((await signed.json()).optOuts).toBe(1);
    const prefs = db.table("notification_preferences").find((p) => p.user_id === fan.id)!;
    expect(prefs.whatsapp_enabled).toBe(false);
  });
});

describe("Resend webhook endpoint", () => {
  it("requires a valid Svix signature", async () => {
    process.env.RESEND_WEBHOOK_SECRET = `whsec_${Buffer.from("resend-secret").toString("base64")}`;
    const { POST } = await import("@/app/api/webhooks/resend/route");
    const res = await POST(new NextRequest("http://localhost/api/webhooks/resend", { method: "POST", body: "{}", headers: { "svix-id": "1", "svix-timestamp": String(Math.floor(Date.now() / 1000)), "svix-signature": "v1,AAAA" } }));
    expect(res.status).toBe(401);
  });
});

describe("cron endpoint", () => {
  const ctx = (job: string) => ({ params: Promise.resolve({ job }) });
  it("requires the bearer secret when configured and rejects unknown jobs", async () => {
    process.env.CRON_SECRET = "cron-secret-0123456789";
    const { GET } = await import("@/app/api/cron/[job]/route");
    expect((await GET(new NextRequest("http://localhost/api/cron/dispatch"), ctx("dispatch"))).status).toBe(401);
    expect((await GET(new NextRequest("http://localhost/api/cron/nope", { headers: { authorization: "Bearer cron-secret-0123456789" } }), ctx("nope"))).status).toBe(404);
    const ok = await GET(new NextRequest("http://localhost/api/cron/dispatch", { headers: { authorization: "Bearer cron-secret-0123456789" } }), ctx("dispatch"));
    expect(ok.status).toBe(200);
    expect(db.table("job_runs").some((r) => r.job === "dispatch" && r.status === "ok")).toBe(true);
  });
});

describe("one-click unsubscribe endpoint", () => {
  it("unsubscribes on POST with a valid token and never on GET", async () => {
    process.env.APP_SECRET = "app-secret-for-tests-0123456789-abcdef";
    const { GET, POST } = await import("@/app/api/unsubscribe/route");
    const fan = addUser(db);
    const token = unsubscribeToken(fan.id, "weekly_digest", process.env.APP_SECRET);
    const prefs = db.table("notification_preferences").find((p) => p.user_id === fan.id)!;
    prefs.weekly_digest = true;
    const get = GET(new NextRequest(`http://localhost/api/unsubscribe?token=${encodeURIComponent(token)}`));
    expect(get.status).toBe(303);
    expect(prefs.weekly_digest).toBe(true);
    expect((await POST(new NextRequest("http://localhost/api/unsubscribe?token=forged", { method: "POST" }))).status).toBe(400);
    expect((await POST(new NextRequest(`http://localhost/api/unsubscribe?token=${encodeURIComponent(token)}`, { method: "POST" }))).status).toBe(200);
    expect(prefs.weekly_digest).toBe(false);
  });
});

describe("admin analytics", () => {
  it("counts only real rows", async () => {
    const { adminAnalytics } = await import("@/lib/admin/analytics");
    const before = await adminAnalytics(db);
    expect(before.alerts.subscriptions).toBe(0);
    const fan = addUser(db);
    const movie = movieByTmdb(db, 900000022);
    db.table("followed_movies").push({ id: randomUUID(), user_id: fan.id, movie_id: movie.id, city_id: cinemaBySlug(db, "demo-harbour-lights").city_id, notify_bookings: true, notify_release: true, channels: ["email", "whatsapp"], is_active: true, created_at: new Date().toISOString() });
    db.table("preferred_languages").push({ user_id: fan.id, language_code: "te", created_at: new Date().toISOString() });
    const after = await adminAnalytics(db);
    expect(after.users.registered).toBe(before.users.registered + 1);
    expect(after.alerts).toMatchObject({ subscriptions: 1, email: 1, whatsapp: 1 });
    expect(after.mostFollowedMovies[0]).toMatchObject({ label: movie.title, value: 1 });
    expect(after.popularLanguages[0]).toMatchObject({ label: "Telugu", value: 1 });
  });
});

describe("suspended accounts", () => {
  it("never receive notifications even with consent", async () => {
    const { canNotify, getNotificationPreferences } = await import("@/lib/notifications/consent");
    const fan = addUser(db);
    await optIn(db, fan.id, ["email"]);
    const prefs = await getNotificationPreferences(db, fan.id);
    expect((await canNotify(db, prefs, "email", "booking_alerts")).ok).toBe(true);
    db.table("profiles").find((p) => p.id === fan.id)!.is_suspended = true;
    expect(await canNotify(db, prefs, "email", "booking_alerts")).toEqual({ ok: false, reason: "account suspended" });
  });
});
