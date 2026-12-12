import "server-only";
import { z } from "zod";

/**
 * Server-side environment. Secrets are read only here and never passed to
 * client components. Every integration is optional: when its variables are
 * missing the feature reports "not configured" instead of failing.
 */
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  TMDB_API_KEY: z.string().min(10).optional(),
  RESEND_API_KEY: z.string().min(10).optional(),
  RESEND_WEBHOOK_SECRET: z.string().min(10).optional(),
  EMAIL_FROM: z.string().min(3).optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().min(10).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().regex(/^\d+$/).optional(),
  WHATSAPP_VERIFY_TOKEN: z.string().min(8).optional(),
  WHATSAPP_APP_SECRET: z.string().min(8).optional(),
  WHATSAPP_TEMPLATE_BOOKING_OPEN: z.string().default("booking_open_alert"),
  WHATSAPP_TEMPLATE_RELEASE_REMINDER: z.string().default("release_reminder"),
  WHATSAPP_TEMPLATE_OTP: z.string().default("phone_verification_code"),
  WHATSAPP_TEMPLATE_LANGUAGE: z.string().default("en"),
  NEXT_PUBLIC_APP_URL: z.url().optional(),
  APP_SECRET: z.string().min(32).optional(),
  CRON_SECRET: z.string().min(16).optional(),
  PROVIDER_INGEST_SECRET: z.string().min(16).optional(),
  NEXT_PUBLIC_GOOGLE_AUTH_ENABLED: z.enum(["true", "false"]).optional(),
  NEXT_PUBLIC_DEMO_MODE: z.enum(["true", "false"]).optional(),
  CONTACT_EMAIL: z.email().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type ServerEnv = z.infer<typeof schema>;

function clean(source: NodeJS.ProcessEnv): Record<string, string | undefined> {
  // Treat empty strings (as in a copied .env.example) as "not set".
  return Object.fromEntries(Object.entries(source).map(([k, v]) => [k, v === "" ? undefined : v]));
}

let cached: ServerEnv | null = null;
export function env(): ServerEnv {
  if (cached && process.env.NODE_ENV !== "test") return cached;
  const parsed = schema.safeParse(clean(process.env));
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid environment variables: ${fields}. See .env.example.`);
  }
  cached = parsed.data;
  return cached;
}

export const features = {
  supabase: () => Boolean(env().NEXT_PUBLIC_SUPABASE_URL && env().NEXT_PUBLIC_SUPABASE_ANON_KEY && env().SUPABASE_SERVICE_ROLE_KEY),
  tmdb: () => Boolean(env().TMDB_API_KEY),
  email: () => Boolean(env().RESEND_API_KEY && env().EMAIL_FROM),
  whatsapp: () => Boolean(env().WHATSAPP_ACCESS_TOKEN && env().WHATSAPP_PHONE_NUMBER_ID),
  whatsappWebhook: () => Boolean(env().WHATSAPP_VERIFY_TOKEN && env().WHATSAPP_APP_SECRET),
  googleAuth: () => env().NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true",
};

/**
 * Demo mode: an in-memory store with clearly labelled sample data so the app
 * runs without credentials. Allowed only in development, or when explicitly
 * enabled with NEXT_PUBLIC_DEMO_MODE=true (e.g. a preview deployment).
 * Never sends real messages.
 */
export function isDemoMode(): boolean {
  if (features.supabase()) return false;
  return env().NODE_ENV !== "production" || env().NEXT_PUBLIC_DEMO_MODE === "true";
}

export function isCatalogueDemo(): boolean {
  if (features.tmdb()) return false;
  return env().NODE_ENV !== "production" || env().NEXT_PUBLIC_DEMO_MODE === "true";
}

export function appUrl(): string {
  return (env().NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** Secret used to sign demo sessions, unsubscribe links and OTP hashes. */
export function appSecret(): string {
  const secret = env().APP_SECRET;
  if (secret) return secret;
  if (env().NODE_ENV === "production" && !isDemoMode()) {
    throw new Error("APP_SECRET must be set in production (32+ random characters).");
  }
  return "movie-radar-development-only-secret-do-not-use";
}
