import type { Db } from "@/lib/db/types";
import { must } from "@/lib/db/types";
import type { CinemaRow, EventRow, ShowtimeRow } from "@/types/db";
import { ensureMovie } from "@/lib/db/repo/movies";
import { getCinema } from "@/lib/db/repo/cinemas";
import { safeHttpsUrl } from "@/lib/security/sanitize";
import { detectTransition, eventIdempotencyKey } from "./events";
import { getProvider } from "./providers/registry";
import type { AvailabilitySnapshot, BookingSourceRow, RecordResult } from "./types";

export class AvailabilityError extends Error {}

/**
 * A snapshot is VERIFIED only when every link in the chain is trusted:
 * an active, admin-verified source; a verified cinema; a configured adapter;
 * and (for open bookings) an https booking link.
 */
export function isVerifiedObservation(source: BookingSourceRow, cinema: CinemaRow, status: string, bookingUrl: string | null): boolean {
  const provider = getProvider(source.provider_key);
  if (!provider || provider.kind !== source.kind) return false;
  if (provider.configurationProblem(source)) return false;
  if (!source.is_active || !source.is_verified) return false;
  if (source.cinema_id && source.cinema_id !== cinema.id) return false;
  if (cinema.verification_status !== "verified") return false;
  if (status === "BOOKINGS_OPEN" && !bookingUrl) return false;
  return true;
}

export async function recordAvailability(db: Db, snapshot: AvailabilitySnapshot, opts: { source: BookingSourceRow; actorId: string | null }): Promise<RecordResult> {
  const cinema = await getCinema(db, snapshot.cinemaId);
  if (!cinema) throw new AvailabilityError("Cinema not found");
  const movie = await ensureMovie(db, snapshot.tmdbId);
  if (!movie) throw new AvailabilityError("Movie not found in TMDB");

  const bookingUrl =
    safeHttpsUrl(snapshot.bookingUrl) ?? (snapshot.status === "BOOKINGS_OPEN" ? safeHttpsUrl(cinema.official_booking_url) : null);
  const verified = isVerifiedObservation(opts.source, cinema, snapshot.status, bookingUrl);
  const showTime = snapshot.showTime ? snapshot.showTime.slice(0, 5) : null;
  const screen = snapshot.screenName ?? null;

  let q = db.from("showtimes").select("*").eq("cinema_id", cinema.id).eq("movie_id", movie.id).eq("show_date", snapshot.showDate);
  q = showTime ? q.eq("show_time", showTime) : q.is("show_time", null);
  q = screen ? q.eq("screen_name", screen) : q.is("screen_name", null);
  const existing = must(await q.maybeSingle(), "find showtime") as ShowtimeRow | null;

  const columns = {
    availability: snapshot.status,
    booking_url: bookingUrl,
    booking_source_id: opts.source.id,
    source_reference: snapshot.reference ?? null,
    verification_status: verified ? "verified" : "pending",
    last_checked_at: new Date().toISOString(),
    updated_by: opts.actorId,
    format: snapshot.format ?? existing?.format ?? null,
  };

  let showtimeId: string;
  if (existing) {
    must(await db.from("showtimes").update(columns).eq("id", existing.id), "update showtime");
    showtimeId = existing.id;
  } else {
    const created = must(
      await db
        .from("showtimes")
        .insert({ cinema_id: cinema.id, movie_id: movie.id, show_date: snapshot.showDate, show_time: showTime, screen_name: screen, language: null, ...columns })
        .select()
        .single(),
      "insert showtime",
    ) as ShowtimeRow;
    showtimeId = created.id;
  }

  const previousVerified = existing && existing.verification_status === "verified" ? existing.availability : null;
  const eventType = detectTransition(previousVerified, snapshot.status, verified);
  let eventId: string | null = null;
  let duplicate = false;
  if (eventType) {
    const key = eventIdempotencyKey({ cinemaId: cinema.id, movieId: movie.id, showDate: snapshot.showDate, eventType, showTime, previous: previousVerified });
    const inserted = await db
      .from("ticket_availability_events")
      .insert({
        showtime_id: showtimeId, cinema_id: cinema.id, movie_id: movie.id, show_date: snapshot.showDate, event_type: eventType,
        previous_status: previousVerified, new_status: snapshot.status, booking_url: bookingUrl, booking_source_id: opts.source.id,
        is_verified: true, idempotency_key: key, detected_at: new Date().toISOString(), fanout_count: 0,
        // Only openings notify people; other events are recorded for history and analytics.
        fanout_completed_at: eventType === "bookings_opened" ? null : new Date().toISOString(),
      })
      .select()
      .single();
    if (inserted.error) {
      if (inserted.error.code !== "23505") throw new AvailabilityError(`record event: ${inserted.error.message}`);
      duplicate = true;
    } else {
      eventId = (inserted.data as EventRow).id;
    }
  }

  return { showtimeId, previousStatus: existing?.availability ?? null, status: snapshot.status, verified, eventId, eventType, duplicate };
}

export async function getBookingSource(db: Db, id: string): Promise<BookingSourceRow | null> {
  return must(await db.from("booking_sources").select("*").eq("id", id).maybeSingle(), "booking source") as BookingSourceRow | null;
}

/** The manual source for a cinema, created on first use by an approved owner. */
export async function ensureOwnerSource(db: Db, cinema: CinemaRow, actorId: string): Promise<BookingSourceRow> {
  const found = must(
    await db.from("booking_sources").select("*").eq("cinema_id", cinema.id).eq("kind", "cinema_owner_manual").limit(1),
    "owner source",
  ) as BookingSourceRow[];
  if (found[0]) return found[0];
  return must(
    await db
      .from("booking_sources")
      .insert({ name: `${cinema.name} — owner dashboard`, kind: "cinema_owner_manual", provider_key: "manual", cinema_id: cinema.id, config: {}, is_active: true, is_verified: true, created_by: actorId })
      .select()
      .single(),
    "create owner source",
  ) as BookingSourceRow;
}

export async function ensureAdminSource(db: Db, actorId: string): Promise<BookingSourceRow> {
  const found = must(await db.from("booking_sources").select("*").eq("kind", "admin_verified_link").is("cinema_id", null).limit(1), "admin source") as BookingSourceRow[];
  if (found[0]) return found[0];
  return must(
    await db
      .from("booking_sources")
      .insert({ name: "Admin-verified booking links", kind: "admin_verified_link", provider_key: "admin_link", cinema_id: null, config: {}, is_active: true, is_verified: true, created_by: actorId })
      .select()
      .single(),
    "create admin source",
  ) as BookingSourceRow;
}

/** Poll every active "poll" source (authorised feeds). Returns a per-source summary. */
export async function syncPolledSources(db: Db, fetcher: typeof fetch = fetch) {
  const sources = must(await db.from("booking_sources").select("*").eq("is_active", true), "sources") as BookingSourceRow[];
  const verifiedCinemas = must(await db.from("cinemas").select("id").eq("verification_status", "verified"), "verified cinemas") as { id: string }[];
  const cinemaIds = verifiedCinemas.map((c) => c.id);
  const summary: { sourceId: string; status: string; records?: number; events?: number; error?: string }[] = [];
  for (const source of sources) {
    const provider = getProvider(source.provider_key);
    if (!provider || provider.mode !== "poll" || !provider.fetchAvailability) continue;
    const problem = provider.configurationProblem(source);
    if (problem) {
      await db.from("booking_sources").update({ last_sync_at: new Date().toISOString(), last_sync_status: "not_configured", last_sync_error: problem }).eq("id", source.id);
      summary.push({ sourceId: source.id, status: "not_configured", error: problem });
      continue;
    }
    try {
      const snapshots = await provider.fetchAvailability(source, { cinemaIds, fetch: fetcher });
      let events = 0;
      for (const snap of snapshots) {
        const r = await recordAvailability(db, snap, { source, actorId: null });
        if (r.eventId) events++;
      }
      await db.from("booking_sources").update({ last_sync_at: new Date().toISOString(), last_sync_status: "ok", last_sync_error: null }).eq("id", source.id);
      summary.push({ sourceId: source.id, status: "ok", records: snapshots.length, events });
    } catch (error) {
      const message = (error as Error).message.slice(0, 500);
      await db.from("booking_sources").update({ last_sync_at: new Date().toISOString(), last_sync_status: "error", last_sync_error: message }).eq("id", source.id);
      summary.push({ sourceId: source.id, status: "error", error: message });
    }
  }
  return summary;
}
