import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getServiceDb } from "@/lib/db";
import { hmacHex, safeEqual } from "@/lib/security/crypto";
import { providerFeedSchema } from "@/lib/validation/schemas";
import { getBookingSource, recordAvailability, AvailabilityError } from "@/lib/booking/service";
import { getProvider } from "@/lib/booking/providers/registry";
import { fanOutEvent } from "@/lib/notifications/fanout";
import { dispatchSoon } from "@/lib/notifications/dispatch-soon";
import { LIMITS } from "@/lib/security/rate-limit";
import { json, limited, readRawBody } from "@/lib/http";
import { audit, reportError } from "@/lib/ops";

const TOLERANCE_SECONDS = 300;

/**
 * Push endpoint for authorised availability feeds (see docs/PROVIDERS.md).
 * Headers: X-MovieRadar-Timestamp (unix seconds) and
 * X-MovieRadar-Signature: sha256=<hex HMAC-SHA256(secret, `${timestamp}.${body}`)>.
 */
export async function POST(req: NextRequest) {
  const tooMany = limited(req, "ingest", LIMITS.ingest);
  if (tooMany) return tooMany;
  const secret = env().PROVIDER_INGEST_SECRET;
  if (!secret) return json({ error: "not_configured" }, 503);
  const raw = await readRawBody(req);
  if (raw === null) return json({ error: "too_large" }, 413);

  const ts = Number(req.headers.get("x-movieradar-timestamp"));
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > TOLERANCE_SECONDS) return json({ error: "stale_or_missing_timestamp" }, 401);
  const sig = (req.headers.get("x-movieradar-signature") ?? "").replace(/^sha256=/, "");
  if (!sig || !safeEqual(sig, hmacHex(secret, `${ts}.${raw}`))) return json({ error: "invalid_signature" }, 401);

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const feed = providerFeedSchema.safeParse(parsedJson);
  if (!feed.success) return json({ error: "invalid_payload", issues: feed.error.issues.slice(0, 10).map((i) => ({ path: i.path.join("."), message: i.message })) }, 422);

  const db = getServiceDb();
  const source = await getBookingSource(db, feed.data.sourceId);
  if (!source || !source.is_active) return json({ error: "unknown_or_inactive_source" }, 403);
  // Only integration sources configured for signed push may use this endpoint.
  if (getProvider(source.provider_key)?.mode !== "webhook") return json({ error: "source_not_a_push_integration" }, 403);

  const results: { index: number; status: string; verified?: boolean; event?: string | null; error?: string }[] = [];
  let queued = 0;
  for (const [index, item] of feed.data.items.entries()) {
    if (source.cinema_id && item.cinemaId !== source.cinema_id) {
      results.push({ index, status: "rejected", error: "cinema_not_covered_by_source" });
      continue;
    }
    try {
      const r = await recordAvailability(db, item, { source, actorId: null });
      if (r.eventId) queued += (await fanOutEvent(db, r.eventId)).queued;
      results.push({ index, status: r.status, verified: r.verified, event: r.eventType ?? null });
    } catch (error) {
      if (error instanceof AvailabilityError) results.push({ index, status: "rejected", error: error.message });
      else {
        await reportError(db, "ingest", error, { sourceId: source.id, index });
        results.push({ index, status: "error", error: "internal" });
      }
    }
  }
  await db.from("booking_sources").update({ last_sync_at: new Date().toISOString(), last_sync_status: "push_ok", last_sync_error: null }).eq("id", source.id);
  await audit(db, null, "provider.ingest", "booking_source", source.id, { items: feed.data.items.length, queued });
  if (queued) dispatchSoon();
  return json({ ok: true, accepted: results.filter((r) => r.status !== "rejected" && r.status !== "error").length, queued, results });
}
