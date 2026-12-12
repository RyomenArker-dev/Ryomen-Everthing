import { afterEach, describe, expect, it } from "vitest";
import { mapDetails, mapMovie, searchMovies, discoverMovies, getMovieDetails, setTmdbFetcher, filterDemo } from "@/lib/tmdb/client";
import { resendTransport, whatsappCloudTransport } from "@/lib/notifications/transports";
import { handleResendWebhook, handleWhatsAppWebhook, isStopMessage } from "@/lib/notifications/webhooks";
import { applyEmailUnsubscribe } from "@/lib/notifications/unsubscribe";
import { hasConsent, recordConsent, canNotify, getNotificationPreferences } from "@/lib/notifications/consent";
import { bookingOpenEmail } from "@/lib/notifications/templates/email";
import { MemoryDatabase } from "@/lib/db/memory-client";
import { addUser, freshDb, optIn } from "./helpers";

afterEach(() => {
  delete process.env.TMDB_API_KEY;
  setTmdbFetcher(null);
});

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("TMDB integration", () => {
  it("maps missing posters, empty dates and low-vote ratings safely", () => {
    const m = mapMovie({ id: 5, title: "", original_title: "Asli", release_date: "", poster_path: null, vote_average: 9.9, vote_count: 2 });
    expect(m).toMatchObject({ title: "Asli", releaseDate: null, posterPath: null, voteAverage: null });
  });

  it("extracts directors, trailers and Indian certification from details", () => {
    const d = mapDetails({
      id: 1, title: "X", genres: [{ id: 53, name: "Thriller" }], runtime: 140,
      credits: { cast: [{ id: 2, name: "Lead", character: "Hero" }], crew: [{ id: 3, name: "Dir", job: "Director" }, { id: 4, name: "Comp", job: "Original Music Composer" }] },
      videos: { results: [{ key: "abcDEF12345", name: "Teaser", site: "YouTube", type: "Teaser" }, { key: "zzzTRAIL999", name: "Trailer", site: "YouTube", type: "Trailer", official: true }, { key: "bad key!", name: "x", site: "YouTube", type: "Trailer" }] },
      release_dates: { results: [{ iso_3166_1: "IN", release_dates: [{ certification: "UA" }] }] },
    });
    expect(d.directors.map((p) => p.name)).toEqual(["Dir"]);
    expect(d.trailers[0].key).toBe("zzzTRAIL999");
    expect(d.trailers).toHaveLength(2);
    expect(d.certification).toBe("UA");
    expect(d.crew[0].role).toBe("Original Music Composer");
  });

  it("calls TMDB server-side with the key and maps results", async () => {
    process.env.TMDB_API_KEY = "0123456789abcdef0123456789abcdef";
    let calledUrl = "";
    setTmdbFetcher((async (url: URL) => {
      calledUrl = String(url);
      return jsonResponse({ page: 1, total_pages: 1, total_results: 1, results: [{ id: 42, title: "Found", vote_count: 50, vote_average: 7.25 }] });
    }) as typeof fetch);
    const page = await searchMovies("found");
    expect(calledUrl).toContain("/search/movie");
    expect(calledUrl).toContain("query=found");
    expect(page.source).toBe("tmdb");
    expect(page.items[0]).toMatchObject({ tmdbId: 42, voteAverage: 7.3 });
  });

  it("returns an 'unavailable' page instead of throwing on API errors", async () => {
    process.env.TMDB_API_KEY = "0123456789abcdef0123456789abcdef";
    setTmdbFetcher((async () => jsonResponse({ status_message: "boom" }, 500)) as typeof fetch);
    const page = await discoverMovies({ language: "te" });
    expect(page.source).toBe("unavailable");
    expect(page.items).toEqual([]);
    setTmdbFetcher((async () => jsonResponse({}, 404)) as typeof fetch);
    expect((await getMovieDetails(123)).source).toBe("not_found");
  });

  it("retries once on 429 rate limiting", async () => {
    process.env.TMDB_API_KEY = "0123456789abcdef0123456789abcdef";
    let calls = 0;
    setTmdbFetcher((async () => {
      calls++;
      return calls === 1 ? new Response("", { status: 429, headers: { "retry-after": "0" } }) : jsonResponse({ page: 1, total_pages: 1, total_results: 0, results: [] });
    }) as typeof fetch);
    expect((await searchMovies("x")).source).toBe("tmdb");
    expect(calls).toBe(2);
  });

  it("filters and sorts the demo catalogue like discover", () => {
    const telugu = filterDemo({ language: "te", sort: "title" });
    expect(telugu.items.every((m) => m.originalLanguage === "te" && m.isDemo)).toBe(true);
    const titles = telugu.items.map((m) => m.title);
    expect([...titles].sort((a, b) => a.localeCompare(b))).toEqual(titles);
    expect(filterDemo({ query: "tidewater" }).items[0].title).toBe("Tidewater");
  });
});

describe("email and WhatsApp transports", () => {
  it("sends Resend emails with idempotency and one-click unsubscribe headers", async () => {
    let req: { url: string; init: RequestInit } | null = null;
    const t = resendTransport("re_test_key_123", "Movie Radar <alerts@example.com>", (async (url: string, init: RequestInit) => {
      req = { url, init };
      return jsonResponse({ id: "email_123" });
    }) as typeof fetch);
    const r = await t.send({ to: "a@example.com", email: { subject: "S", html: "<p>h</p>", text: "h" }, idempotencyKey: "ntf_abc", unsubscribeUrl: "https://x.example/unsubscribe?token=t" });
    expect(r).toMatchObject({ ok: true, providerMessageId: "email_123" });
    const headers = req!.init.headers as Record<string, string>;
    expect(headers["idempotency-key"]).toBe("ntf_abc");
    expect(JSON.parse(String(req!.init.body)).headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });

  it("marks 5xx as retryable and 4xx as permanent", async () => {
    const r500 = await resendTransport("k".repeat(12), "f@x", (async () => jsonResponse({ message: "down" }, 503)) as typeof fetch).send({ to: "a@x", email: { subject: "", html: "", text: "" }, idempotencyKey: "k" });
    expect(r500.retryable).toBe(true);
    const r400 = await whatsappCloudTransport("t".repeat(12), "123", (async () => jsonResponse({ error: { code: 131026, message: "undeliverable" } }, 400)) as typeof fetch).send({ to: "+91999", message: { name: "x", language: "en", bodyParams: [] }, idempotencyKey: "k" });
    expect(r400.retryable).toBe(false);
  });

  it("sends WhatsApp approved templates with body parameters", async () => {
    let body: Record<string, unknown> = {};
    const t = whatsappCloudTransport("token-token-token", "1234567890", (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return jsonResponse({ messages: [{ id: "wamid.1" }] });
    }) as typeof fetch);
    const r = await t.send({ to: "+919876543210", message: { name: "booking_open_alert", language: "en", bodyParams: ["Visakhapatnam", "Cinema", "Movie", "Today", "https://b.example"] }, idempotencyKey: "k" });
    expect(r.providerMessageId).toBe("wamid.1");
    expect(body.to).toBe("919876543210");
    expect((body.template as { name: string }).name).toBe("booking_open_alert");
  });

  it("escapes user-controlled values in email HTML", () => {
    const email = bookingOpenEmail({ movieTitle: "<script>x</script>", movieTmdbId: 1, posterPath: null, cinemaName: "C&D", cinemaAddress: "A", cityName: "Visakhapatnam", showDate: "2026-12-20", showTime: "18:30", bookingUrl: "https://book.example/x" }, "https://app.example", "https://app.example/u");
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.text).toContain("Booking: https://book.example/x");
  });
});

describe("consent, STOP and unsubscribe", () => {
  it("keeps an append-only ledger and the latest record wins", async () => {
    const db = new MemoryDatabase();
    await recordConsent(db, { userId: "u", channel: "email", purpose: "booking_alerts", status: "granted", source: "web_form" });
    await recordConsent(db, { userId: "u", channel: "email", purpose: "booking_alerts", status: "granted", source: "web_form" });
    expect(db.table("notification_consents")).toHaveLength(1); // no duplicate rows for no-op changes
    await new Promise((r) => setTimeout(r, 2));
    await recordConsent(db, { userId: "u", channel: "email", purpose: "booking_alerts", status: "revoked", source: "email_unsubscribe" });
    expect(await hasConsent(db, "u", "email", "booking_alerts")).toBe(false);
    expect(db.table("notification_consents")).toHaveLength(2);
  });

  it("recognises STOP keywords", () => {
    expect(isStopMessage("STOP")).toBe(true);
    expect(isStopMessage(" unsubscribe. ")).toBe(true);
    expect(isStopMessage("stop sending me ads please")).toBe(false);
  });

  it("handles a WhatsApp STOP: disables WhatsApp, revokes consent, cancels pending messages", async () => {
    const db = freshDb();
    const u = addUser(db);
    await optIn(db, u.id, ["whatsapp"]);
    db.table("notification_queue").push({ id: "q1", user_id: u.id, channel: "whatsapp", template: "booking_open", payload: {}, idempotency_key: "k1", status: "pending", attempts: 0, max_attempts: 5, next_attempt_at: new Date().toISOString() });
    const result = await handleWhatsAppWebhook(db, { entry: [{ changes: [{ value: { messages: [{ from: "919876543210", id: "m1", type: "text", text: { body: "Stop" } }] } }] }] });
    expect(result.optOuts).toBe(1);
    const prefs = await getNotificationPreferences(db, u.id);
    expect(prefs!.whatsapp_enabled).toBe(false);
    expect(await hasConsent(db, u.id, "whatsapp", "booking_alerts")).toBe(false);
    expect(db.table("notification_queue")[0].status).toBe("cancelled");
    expect((await canNotify(db, prefs, "whatsapp", "booking_alerts")).ok).toBe(false);
  });

  it("records WhatsApp delivery statuses against the original message", async () => {
    const db = freshDb();
    db.table("notification_logs").push({ id: "l1", queue_id: "q", user_id: "u", channel: "whatsapp", template: "booking_open", status: "sent", provider: "whatsapp_cloud", provider_message_id: "wamid.9", created_at: new Date().toISOString() });
    const r = await handleWhatsAppWebhook(db, { entry: [{ changes: [{ value: { statuses: [{ id: "wamid.9", status: "delivered" }, { id: "unknown", status: "read" }] } }] }] });
    expect(r.statuses).toBe(1);
    expect(db.table("notification_logs").some((l) => l.status === "delivered")).toBe(true);
  });

  it("turns off email after a spam complaint", async () => {
    const db = freshDb();
    const u = addUser(db);
    db.table("notification_logs").push({ id: "l2", queue_id: null, user_id: u.id, channel: "email", template: "weekly_digest", status: "sent", provider: "resend", provider_message_id: "em_1", created_at: new Date().toISOString() });
    await handleResendWebhook(db, { type: "email.complained", data: { email_id: "em_1" } });
    expect((await getNotificationPreferences(db, u.id))!.email_enabled).toBe(false);
  });

  it("applies scoped and global email unsubscribes", async () => {
    const db = freshDb();
    const u = addUser(db);
    await optIn(db, u.id, ["email"]);
    await applyEmailUnsubscribe(db, u.id, "booking_alerts");
    let prefs = await getNotificationPreferences(db, u.id);
    expect(prefs!.booking_alerts).toBe(false);
    expect(prefs!.email_enabled).toBe(true);
    await applyEmailUnsubscribe(db, u.id, "all");
    prefs = await getNotificationPreferences(db, u.id);
    expect(prefs!.email_enabled).toBe(false);
  });
});
