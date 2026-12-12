import type { AvailabilityStatus } from "@/lib/constants";

export interface CityRow { id: string; slug: string; name: string; state: string; timezone: string; primary_language: string; is_active: boolean }
export interface MovieRow {
  id: string; tmdb_id: number; title: string; original_title: string | null; original_language: string | null; overview: string | null;
  release_date: string | null; runtime_minutes: number | null; poster_path: string | null; backdrop_path: string | null;
  popularity: number | null; vote_average: number | null; vote_count: number | null; created_at: string;
}
export interface CinemaRow {
  id: string; city_id: string; slug: string; name: string; address: string; locality: string | null; postal_code: string | null;
  latitude: number | null; longitude: number | null; map_url: string | null; website_url: string | null; official_booking_url: string | null;
  screens: number | null; amenities: string[]; verification_status: "pending" | "verified" | "rejected"; verified_at: string | null;
  verification_source: string | null; submitted_by: string | null; created_at: string; updated_at: string;
}
export interface ShowtimeRow {
  id: string; cinema_id: string; movie_id: string; show_date: string; show_time: string | null; screen_name: string | null; format: string | null;
  language: string | null; availability: AvailabilityStatus; booking_url: string | null; booking_source_id: string | null;
  source_reference: string | null; verification_status: "pending" | "verified" | "rejected"; last_checked_at: string; updated_at: string;
}
export interface EventRow {
  id: string; showtime_id: string | null; cinema_id: string; movie_id: string; show_date: string; event_type: string;
  previous_status: AvailabilityStatus | null; new_status: AvailabilityStatus; booking_url: string | null; booking_source_id: string | null;
  is_verified: boolean; idempotency_key: string; detected_at: string; fanout_completed_at: string | null; fanout_count: number;
}
export interface NotificationPreferencesRow {
  user_id: string; email_enabled: boolean; whatsapp_enabled: boolean; whatsapp_phone_e164: string | null; whatsapp_phone_verified_at: string | null;
  booking_alerts: boolean; release_reminders: boolean; weekly_digest: boolean; marketing_opt_in: boolean;
}
export interface FollowedMovieRow {
  id: string; user_id: string; movie_id: string; city_id: string; notify_bookings: boolean; notify_release: boolean;
  channels: ("email" | "whatsapp")[]; is_active: boolean; created_at: string;
}
export interface QueueRow {
  id: string; user_id: string; channel: "email" | "whatsapp"; template: string; payload: Record<string, unknown>; idempotency_key: string;
  event_id: string | null; campaign_id: string | null; status: "pending" | "processing" | "sent" | "failed" | "cancelled" | "skipped";
  attempts: number; max_attempts: number; next_attempt_at: string; last_error: string | null; created_at: string;
}
export interface NotificationLogRow {
  id: string; queue_id: string | null; user_id: string | null; channel: "email" | "whatsapp"; template: string; status: string; provider: string;
  provider_message_id: string | null; recipient_masked: string | null; subject: string | null; error: string | null; created_at: string;
}
export interface CinemaOwnerRow {
  id: string; user_id: string; cinema_id: string; status: "pending" | "approved" | "rejected" | "revoked"; business_name: string; contact_name: string;
  contact_email: string; contact_phone: string | null; role_at_cinema: string; proof_description: string; reviewed_at: string | null;
  review_notes: string | null; created_at: string;
}
export type AdminRole = "super_admin" | "admin" | "moderator" | "analyst";
