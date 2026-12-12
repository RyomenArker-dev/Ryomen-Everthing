import type { AvailabilityStatus } from "@/lib/constants";

export type BookingSourceKind = "authorised_cinema_api" | "licensed_platform_api" | "cinema_owner_manual" | "admin_verified_link";

export interface BookingSourceRow {
  id: string;
  name: string;
  kind: BookingSourceKind;
  provider_key: string;
  cinema_id: string | null;
  base_url: string | null;
  config: Record<string, unknown>;
  is_active: boolean;
  is_verified: boolean;
  last_sync_at: string | null;
  last_sync_status: string | null;
  last_sync_error: string | null;
}

/** One availability observation reported by a provider. */
export interface AvailabilitySnapshot {
  cinemaId: string;
  tmdbId: number;
  showDate: string; // YYYY-MM-DD (cinema local date)
  showTime?: string | null; // HH:MM, null when only date-level availability is known
  screenName?: string | null;
  format?: string | null;
  status: AvailabilityStatus;
  bookingUrl?: string | null;
  reference?: string | null;
}

export interface ProviderContext {
  /** Cinemas this source may report for (verified cinemas only). */
  cinemaIds: string[];
  fetch: typeof fetch;
}

/**
 * Adapter contract for availability providers. Add a new integration by
 * implementing this interface and registering it in ./providers/registry.ts.
 * Providers must only use authorised, documented access (no scraping).
 */
export interface BookingProvider {
  key: string;
  kind: BookingSourceKind;
  displayName: string;
  /**
   * "push": entered by people (owner portal, admin). "webhook": the integration
   * posts signed updates to /api/providers/ingest. "poll": the cron calls fetchAvailability.
   */
  mode: "push" | "webhook" | "poll";
  /** Returns a reason string when the source cannot be used yet, otherwise null. */
  configurationProblem(source: BookingSourceRow): string | null;
  fetchAvailability?(source: BookingSourceRow, ctx: ProviderContext): Promise<AvailabilitySnapshot[]>;
}

export interface RecordResult {
  showtimeId: string;
  previousStatus: AvailabilityStatus | null;
  status: AvailabilityStatus;
  verified: boolean;
  eventId: string | null;
  eventType: EventType | null;
  duplicate: boolean;
}

export type EventType = "bookings_opened" | "sold_out" | "cancelled" | "status_changed";
