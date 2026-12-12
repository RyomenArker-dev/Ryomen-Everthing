import type { AvailabilityStatus } from "@/lib/constants";
import type { EventType } from "./types";
import { sha256 } from "@/lib/security/crypto";

/**
 * Decide whether a status change is an availability event.
 * Only VERIFIED observations can produce events; the previous status is the
 * last VERIFIED status (an unverified "open" does not count as open).
 */
export function detectTransition(previous: AvailabilityStatus | null, next: AvailabilityStatus, verified: boolean): EventType | null {
  if (!verified) return null;
  if (previous === next) return null;
  if (next === "BOOKINGS_OPEN") return "bookings_opened";
  if (next === "SOLD_OUT") return "sold_out";
  if (next === "CANCELLED") return "cancelled";
  if (previous === null) return null; // first sighting of a non-open status is not news
  return "status_changed";
}

/**
 * Idempotency key for an event. "bookings_opened" is keyed per cinema, movie and
 * show date, so a provider that reports the same opening twice (or flaps
 * open → sold out → open) never triggers a second alert for that date.
 */
export function eventIdempotencyKey(input: { cinemaId: string; movieId: string; showDate: string; eventType: EventType; showTime?: string | null; previous?: string | null }): string {
  const parts =
    input.eventType === "bookings_opened"
      ? [input.cinemaId, input.movieId, input.showDate, input.eventType]
      : [input.cinemaId, input.movieId, input.showDate, input.showTime ?? "day", input.eventType, input.previous ?? "none", new Date().toISOString().slice(0, 13)];
  return "tae_" + sha256(parts.join("|")).slice(0, 40);
}

/** One booking-open alert per user, channel, movie and cinema. */
export function notificationIdempotencyKey(input: { userId: string; channel: string; template: string; movieId: string; cinemaId?: string | null; extra?: string }): string {
  return "ntf_" + sha256([input.template, input.userId, input.channel, input.movieId, input.cinemaId ?? "-", input.extra ?? "-"].join("|")).slice(0, 40);
}
