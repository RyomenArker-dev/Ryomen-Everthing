import { z } from "zod";
import { AVAILABILITY_STATUSES, GENRES, INTERESTS, LANGUAGE_CODES } from "@/lib/constants";
import { normalisePhone, safeHttpsUrl } from "@/lib/security/sanitize";

const genreIds = new Set(GENRES.map((g) => g.id));

export const emailSchema = z.email("Enter a valid email address").max(254).transform((v) => v.toLowerCase().trim());
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/\d/, "Include at least one number");

export const signUpSchema = z.object({
  displayName: z.string().trim().min(1, "Tell us your name").max(80),
  email: emailSchema,
  password: passwordSchema,
  acceptTerms: z.literal("on", { error: "Please accept the terms and privacy policy" }),
});
export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password").max(128) });
export const resetRequestSchema = z.object({ email: emailSchema });
export const updatePasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => safeHttpsUrl(v) !== null, "Must be a valid https:// link");
export const optionalHttpsUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || safeHttpsUrl(v) !== null, "Must be a valid https:// link");

export const personSchema = z.object({ tmdbId: z.number().int().positive(), name: z.string().trim().min(1).max(120) });

export const movieDnaSchema = z.object({
  genreIds: z.array(z.number().int().refine((g) => genreIds.has(g), "Unknown genre")).max(19),
  languages: z.array(z.enum(LANGUAGE_CODES)).max(6),
  actors: z.array(personSchema).max(20),
  directors: z.array(personSchema).max(20),
  cinemaIds: z.array(z.uuid()).max(20),
  interests: z.array(z.enum(INTERESTS)).max(12),
  allowInteractionSignals: z.boolean(),
});
export type MovieDnaInput = z.infer<typeof movieDnaSchema>;

export const channelSchema = z.enum(["email", "whatsapp"]);
export const followMovieSchema = z.object({
  tmdbId: z.number().int().positive(),
  channels: z.array(channelSchema).min(1, "Choose at least one channel").max(2),
  notifyBookings: z.boolean().default(true),
  notifyRelease: z.boolean().default(false),
});

export const notificationSettingsSchema = z.object({
  emailEnabled: z.boolean(),
  bookingAlerts: z.boolean(),
  releaseReminders: z.boolean(),
  weeklyDigest: z.boolean(),
  marketingOptIn: z.boolean(),
});

export const phoneSchema = z
  .string()
  .trim()
  .max(20)
  .transform((v, ctx) => {
    const phone = normalisePhone(v);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Enter a valid mobile number, e.g. +91 98765 43210" });
      return z.NEVER;
    }
    return phone;
  });
export const otpSchema = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code");

export const profileSchema = z.object({ displayName: z.string().trim().min(1).max(80) });

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM")
  .optional()
  .or(z.literal("").transform(() => undefined));
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date");

export const availabilityUpdateSchema = z
  .object({
    cinemaId: z.uuid(),
    tmdbId: z.number().int().positive(),
    showDate: isoDate,
    showTime: time,
    screenName: z.string().trim().max(40).optional().transform((v) => v || undefined),
    format: z.string().trim().max(20).optional().transform((v) => v || undefined),
    status: z.enum(AVAILABILITY_STATUSES),
    bookingUrl: optionalHttpsUrl,
  })
  .refine((v) => v.status !== "BOOKINGS_OPEN" || v.bookingUrl !== undefined, {
    message: "A verified booking link is required when bookings are open",
    path: ["bookingUrl"],
  });
export type AvailabilityUpdateInput = z.infer<typeof availabilityUpdateSchema>;

export const cinemaSchema = z.object({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(300),
  locality: z.string().trim().max(80).optional().transform((v) => v || undefined),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "PIN code must be 6 digits")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  latitude: z.coerce.number().min(-90).max(90).optional().or(z.literal("").transform(() => undefined)),
  longitude: z.coerce.number().min(-180).max(180).optional().or(z.literal("").transform(() => undefined)),
  mapUrl: optionalHttpsUrl,
  websiteUrl: optionalHttpsUrl,
  officialBookingUrl: optionalHttpsUrl,
  screens: z.coerce.number().int().min(1).max(50).optional().or(z.literal("").transform(() => undefined)),
  amenities: z.string().trim().max(300).optional().transform((v) => (v ? v.split(",").map((a) => a.trim()).filter(Boolean).slice(0, 12) : [])),
});
export type CinemaInput = z.infer<typeof cinemaSchema>;

export const ownerApplicationSchema = z.object({
  businessName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  contactEmail: emailSchema,
  contactPhone: z.string().trim().max(20).optional().transform((v) => (v ? normalisePhone(v) ?? "invalid" : undefined)).refine((v) => v !== "invalid", "Enter a valid phone number"),
  roleAtCinema: z.string().trim().min(2).max(60),
  proofDescription: z.string().trim().min(10, "Describe how we can verify you (licence number, documents)").max(2000),
});

export const bookingSourceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(["authorised_cinema_api", "licensed_platform_api", "cinema_owner_manual", "admin_verified_link"]),
  providerKey: z.string().trim().regex(/^[a-z0-9_-]{2,60}$/, "Lowercase letters, digits, - and _ only"),
  cinemaId: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  baseUrl: optionalHttpsUrl,
  isVerified: z.boolean(),
  isActive: z.boolean(),
});

export const campaignSchema = z.object({
  name: z.string().trim().min(3).max(120),
  subject: z.string().trim().min(3).max(150),
  body: z.string().trim().min(10).max(5000),
  audienceLanguage: z.enum(LANGUAGE_CODES).optional().or(z.literal("").transform(() => undefined)),
  audienceGenreId: z.coerce.number().int().optional().or(z.literal("").transform(() => undefined)),
});

export const discoverQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  genre: z.coerce.number().int().optional().catch(undefined),
  lang: z.enum(LANGUAGE_CODES).optional().catch(undefined),
  from: isoDate.optional().catch(undefined),
  to: isoDate.optional().catch(undefined),
  rating: z.coerce.number().min(0).max(10).optional().catch(undefined),
  popular: z.enum(["1"]).optional().catch(undefined),
  bookable: z.enum(["1"]).optional().catch(undefined),
  sort: z.enum(["popularity", "rating", "release_desc", "release_asc", "title"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(500).optional().catch(undefined),
});

/** Payload pushed by an authorised cinema integration (see docs/PROVIDERS.md). */
export const providerFeedSchema = z.object({
  sourceId: z.uuid(),
  items: z
    .array(
      z.object({
        cinemaId: z.uuid(),
        tmdbId: z.number().int().positive(),
        showDate: isoDate,
        showTime: time,
        screenName: z.string().max(40).optional(),
        format: z.string().max(20).optional(),
        status: z.enum(AVAILABILITY_STATUSES),
        bookingUrl: optionalHttpsUrl,
        reference: z.string().max(120).optional(),
      }),
    )
    .min(1)
    .max(500),
});

export function formToObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") out[k] = v;
  return out;
}

export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the form";
}

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}
