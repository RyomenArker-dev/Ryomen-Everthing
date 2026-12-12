import type { Db } from "@/lib/db/types";
import { must } from "@/lib/db/types";
import type { CinemaRow, CityRow, EventRow, FollowedMovieRow, MovieRow, NotificationPreferencesRow } from "@/types/db";
import { notificationIdempotencyKey } from "@/lib/booking/events";
import { canNotify, type Channel } from "./consent";
import type { BookingOpenPayload, ReleaseReminderPayload } from "./templates/types";

export interface EnqueueInput {
  userId: string;
  channel: Channel;
  template: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  eventId?: string | null;
  campaignId?: string | null;
}

/** Insert into the queue; a repeated idempotency key is silently ignored. */
export async function enqueue(db: Db, input: EnqueueInput): Promise<{ queued: boolean; id?: string }> {
  const res = await db
    .from("notification_queue")
    .insert({
      user_id: input.userId, channel: input.channel, template: input.template, payload: input.payload,
      idempotency_key: input.idempotencyKey, event_id: input.eventId ?? null, campaign_id: input.campaignId ?? null,
      status: "pending", attempts: 0, max_attempts: 5, next_attempt_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (res.error) {
    if (res.error.code === "23505") return { queued: false };
    throw new Error(`enqueue: ${res.error.message}`);
  }
  return { queued: true, id: (res.data as { id: string }).id };
}

async function prefsFor(db: Db, userIds: string[]): Promise<Map<string, NotificationPreferencesRow>> {
  if (!userIds.length) return new Map();
  const rows = must(await db.from("notification_preferences").select("*").in("user_id", userIds), "prefs") as NotificationPreferencesRow[];
  return new Map(rows.map((r) => [r.user_id, r]));
}

/**
 * Turn one verified "bookings_opened" event into queued notifications for
 * everyone who asked for them. Safe to run more than once for the same event.
 */
export async function fanOutEvent(db: Db, eventId: string): Promise<{ queued: number; skipped: number }> {
  const event = must(await db.from("ticket_availability_events").select("*").eq("id", eventId).maybeSingle(), "event") as EventRow | null;
  if (!event) return { queued: 0, skipped: 0 };
  const complete = async (count: number) => {
    await db.from("ticket_availability_events").update({ fanout_completed_at: new Date().toISOString(), fanout_count: (event.fanout_count ?? 0) + count }).eq("id", event.id);
  };
  if (!event.is_verified || event.event_type !== "bookings_opened" || !event.booking_url) {
    await complete(0);
    return { queued: 0, skipped: 0 };
  }

  const movie = must(await db.from("movies").select("*").eq("id", event.movie_id).single(), "movie") as MovieRow;
  const cinema = must(await db.from("cinemas").select("*").eq("id", event.cinema_id).single(), "cinema") as CinemaRow;
  const city = must(await db.from("cities").select("*").eq("id", cinema.city_id).single(), "city") as CityRow;
  const showtime = event.showtime_id
    ? (must(await db.from("showtimes").select("show_time").eq("id", event.showtime_id).maybeSingle(), "showtime") as { show_time: string | null } | null)
    : null;

  const movieFollowers = must(
    await db.from("followed_movies").select("*").eq("movie_id", movie.id).eq("is_active", true).eq("notify_bookings", true).eq("city_id", cinema.city_id),
    "movie followers",
  ) as FollowedMovieRow[];
  const cinemaFollowers = must(
    await db.from("followed_cinemas").select("*").eq("cinema_id", cinema.id).eq("notify_new_bookings", true),
    "cinema followers",
  ) as { user_id: string }[];

  // Users who restricted alerts to preferred cinemas only hear about those.
  const followerIds = movieFollowers.map((f) => f.user_id);
  const preferred = followerIds.length
    ? (must(await db.from("preferred_cinemas").select("*").in("user_id", followerIds), "preferred cinemas") as { user_id: string; cinema_id: string }[])
    : [];

  const wanted = new Map<string, Set<Channel>>();
  for (const f of movieFollowers) {
    const mine = preferred.filter((p) => p.user_id === f.user_id);
    if (mine.length && !mine.some((p) => p.cinema_id === cinema.id)) continue;
    wanted.set(f.user_id, new Set(f.channels));
  }
  const allIds = [...new Set([...wanted.keys(), ...cinemaFollowers.map((c) => c.user_id)])];
  const prefs = await prefsFor(db, allIds);
  for (const c of cinemaFollowers) {
    const p = prefs.get(c.user_id);
    const set = wanted.get(c.user_id) ?? new Set<Channel>();
    if (p?.email_enabled) set.add("email");
    if (p?.whatsapp_enabled) set.add("whatsapp");
    wanted.set(c.user_id, set);
  }

  const payload: BookingOpenPayload = {
    movieTitle: movie.title, movieTmdbId: movie.tmdb_id, posterPath: movie.poster_path, cinemaName: cinema.name, cinemaAddress: cinema.address,
    cityName: city.name, showDate: event.show_date, showTime: showtime?.show_time ?? null, bookingUrl: event.booking_url,
  };

  let queued = 0;
  let skipped = 0;
  for (const [userId, channels] of wanted) {
    for (const channel of channels) {
      const gate = await canNotify(db, prefs.get(userId) ?? null, channel, "booking_alerts");
      if (!gate.ok) {
        skipped++;
        continue;
      }
      const r = await enqueue(db, {
        userId, channel, template: "booking_open", payload: payload as unknown as Record<string, unknown>, eventId: event.id,
        idempotencyKey: notificationIdempotencyKey({ userId, channel, template: "booking_open", movieId: movie.id, cinemaId: cinema.id }),
      });
      if (r.queued) queued++;
      else skipped++;
    }
  }
  await complete(queued);
  return { queued, skipped };
}

/** Retry fan-out for events whose fan-out never finished (crash, timeout). */
export async function fanOutPending(db: Db): Promise<number> {
  const pending = must(await db.from("ticket_availability_events").select("id").is("fanout_completed_at", null).order("detected_at").limit(50), "pending events") as { id: string }[];
  let total = 0;
  for (const e of pending) total += (await fanOutEvent(db, e.id)).queued;
  return total;
}

/** Queue release reminders for followed movies releasing tomorrow. */
export async function enqueueReleaseReminders(db: Db, today = new Date()): Promise<number> {
  const tomorrow = new Date(today);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const date = tomorrow.toISOString().slice(0, 10);
  const movies = must(await db.from("movies").select("*").eq("release_date", date), "releasing movies") as MovieRow[];
  let count = 0;
  for (const movie of movies) {
    const follows = must(await db.from("followed_movies").select("*").eq("movie_id", movie.id).eq("is_active", true).eq("notify_release", true), "release follows") as FollowedMovieRow[];
    const prefs = await prefsFor(db, follows.map((f) => f.user_id));
    for (const f of follows) {
      const city = must(await db.from("cities").select("*").eq("id", f.city_id).maybeSingle(), "city") as CityRow | null;
      const payload: ReleaseReminderPayload = { movieTitle: movie.title, movieTmdbId: movie.tmdb_id, posterPath: movie.poster_path, releaseDate: date, cityName: city?.name ?? "your city" };
      for (const channel of f.channels) {
        if (!(await canNotify(db, prefs.get(f.user_id) ?? null, channel, "release_reminders")).ok) continue;
        const r = await enqueue(db, {
          userId: f.user_id, channel, template: "release_reminder", payload: payload as unknown as Record<string, unknown>,
          idempotencyKey: notificationIdempotencyKey({ userId: f.user_id, channel, template: "release_reminder", movieId: movie.id, extra: date }),
        });
        if (r.queued) count++;
      }
    }
  }
  return count;
}
