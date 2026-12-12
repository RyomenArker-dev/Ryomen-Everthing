import { z } from "zod";
import type { AvailabilitySnapshot, BookingProvider, BookingSourceRow, ProviderContext } from "../types";
import { AVAILABILITY_STATUSES } from "@/lib/constants";
import { safeHttpsUrl } from "@/lib/security/sanitize";

/** Cinema owners update availability in the owner portal. */
export const manualProvider: BookingProvider = {
  key: "manual",
  kind: "cinema_owner_manual",
  displayName: "Cinema owner dashboard",
  mode: "push",
  configurationProblem: (s) => (s.cinema_id ? null : "Manual sources must be linked to one cinema."),
};

/** Admins record availability with a booking link they have checked. */
export const adminLinkProvider: BookingProvider = {
  key: "admin_link",
  kind: "admin_verified_link",
  displayName: "Admin-verified booking link",
  mode: "push",
  configurationProblem: () => null,
};

const feedItem = z.object({
  cinemaId: z.string().uuid(),
  tmdbId: z.number().int().positive(),
  showDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  showTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullish(),
  screenName: z.string().max(40).nullish(),
  format: z.string().max(20).nullish(),
  status: z.enum(AVAILABILITY_STATUSES),
  bookingUrl: z.string().max(500).nullish(),
  reference: z.string().max(120).nullish(),
});
const feedSchema = z.object({ items: z.array(feedItem).max(2000) });

/**
 * Authorised cinema feed: a cinema (or its ticketing vendor) publishes a JSON
 * feed in the Movie Radar Availability Feed format (docs/PROVIDERS.md) at an
 * https URL it controls, and gives us permission to read it. Optional bearer
 * token is read from the env var named in `config.tokenEnv`.
 */
export const authorisedFeedProvider: BookingProvider = {
  key: "authorised_feed",
  kind: "authorised_cinema_api",
  displayName: "Authorised cinema availability feed",
  mode: "poll",
  configurationProblem(s) {
    if (!s.is_verified) return "Source has not been verified as authorised by an admin.";
    if (!safeHttpsUrl(s.base_url)) return "Feed URL (https) is missing.";
    const tokenEnv = typeof s.config.tokenEnv === "string" ? s.config.tokenEnv : null;
    if (tokenEnv && !process.env[tokenEnv]) return `Environment variable ${tokenEnv} is not set.`;
    return null;
  },
  async fetchAvailability(source: BookingSourceRow, ctx: ProviderContext): Promise<AvailabilitySnapshot[]> {
    const headers: Record<string, string> = { accept: "application/json", "user-agent": "MovieRadar/1.0 (+availability-sync)" };
    const tokenEnv = typeof source.config.tokenEnv === "string" ? source.config.tokenEnv : null;
    if (tokenEnv && process.env[tokenEnv]) headers.authorization = `Bearer ${process.env[tokenEnv]}`;
    const res = await ctx.fetch(source.base_url!, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`Feed responded ${res.status}`);
    const parsed = feedSchema.safeParse(await res.json());
    if (!parsed.success) throw new Error("Feed does not match the Movie Radar Availability Feed format.");
    const allowed = new Set(ctx.cinemaIds);
    return parsed.data.items
      .filter((i) => allowed.has(i.cinemaId) && (source.cinema_id === null || i.cinemaId === source.cinema_id))
      .map((i) => ({ ...i, bookingUrl: safeHttpsUrl(i.bookingUrl) }));
  },
};

/**
 * Licensed booking-platform API. No such licence/API is connected today, so
 * this adapter refuses to run. Implement fetchAvailability against the
 * platform's documented partner API once an agreement exists.
 */
export const licensedPlatformProvider: BookingProvider = {
  key: "licensed_platform",
  kind: "licensed_platform_api",
  displayName: "Licensed booking platform API",
  mode: "poll",
  configurationProblem: () => "No licensed booking-platform API is connected. An adapter must be written against the partner API after a licence is signed.",
};

const ingestConfigured = () => (process.env.PROVIDER_INGEST_SECRET ? null : "PROVIDER_INGEST_SECRET is not set, so signed updates cannot be accepted.");

/**
 * Authorised cinema integration that pushes signed updates to
 * /api/providers/ingest (docs/PROVIDERS.md) instead of being polled.
 */
export const authorisedPushProvider: BookingProvider = {
  key: "authorised_push",
  kind: "authorised_cinema_api",
  displayName: "Authorised cinema integration (signed push)",
  mode: "webhook",
  configurationProblem: ingestConfigured,
};

/** A licensed booking platform pushing signed updates under a partner agreement. */
export const licensedPushProvider: BookingProvider = {
  key: "licensed_push",
  kind: "licensed_platform_api",
  displayName: "Licensed booking platform (signed push)",
  mode: "webhook",
  configurationProblem: ingestConfigured,
};

export const PROVIDERS: BookingProvider[] = [manualProvider, adminLinkProvider, authorisedFeedProvider, authorisedPushProvider, licensedPlatformProvider, licensedPushProvider];

export function getProvider(key: string): BookingProvider | null {
  return PROVIDERS.find((p) => p.key === key) ?? null;
}
