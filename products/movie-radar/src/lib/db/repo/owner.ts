import "server-only";
import type { Db } from "../types";
import { must } from "../types";
import type { CinemaOwnerRow, CinemaRow } from "@/types/db";

export async function ownerApplications(db: Db, userId: string): Promise<(CinemaOwnerRow & { cinema: CinemaRow | null })[]> {
  const rows = must(await db.from("cinema_owners").select("*").eq("user_id", userId).order("created_at", { ascending: false }), "owner apps") as CinemaOwnerRow[];
  if (!rows.length) return [];
  const cinemas = must(await db.from("cinemas").select("*").in("id", rows.map((r) => r.cinema_id)), "owner cinemas") as CinemaRow[];
  const byId = new Map(cinemas.map((c) => [c.id, c]));
  return rows.map((r) => ({ ...r, cinema: byId.get(r.cinema_id) ?? null }));
}

export interface CinemaStats {
  followers: number;
  alertFollowers: number;
  events: number;
  alertsSent: number;
  alertsFailed: number;
  showtimes: number;
}

/** Real counts for a cinema's owner analytics (no estimates). */
export async function cinemaStats(db: Db, cinemaId: string): Promise<CinemaStats> {
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => (await q).count ?? 0;
  const [followers, alertFollowers, showtimes, events] = await Promise.all([
    count(db.from("followed_cinemas").select("*", { count: "exact", head: true }).eq("cinema_id", cinemaId)),
    count(db.from("followed_cinemas").select("*", { count: "exact", head: true }).eq("cinema_id", cinemaId).eq("notify_new_bookings", true)),
    count(db.from("showtimes").select("*", { count: "exact", head: true }).eq("cinema_id", cinemaId)),
    must(await db.from("ticket_availability_events").select("id").eq("cinema_id", cinemaId), "events") as { id: string }[],
  ]);
  let alertsSent = 0;
  let alertsFailed = 0;
  if (events.length) {
    const ids = events.map((e) => e.id);
    alertsSent = await count(db.from("notification_queue").select("*", { count: "exact", head: true }).in("event_id", ids).eq("status", "sent"));
    alertsFailed = await count(db.from("notification_queue").select("*", { count: "exact", head: true }).in("event_id", ids).eq("status", "failed"));
  }
  return { followers, alertFollowers, events: events.length, alertsSent, alertsFailed, showtimes };
}
