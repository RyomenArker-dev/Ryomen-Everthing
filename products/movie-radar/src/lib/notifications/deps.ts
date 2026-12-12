import "server-only";
import { appSecret, appUrl, env, features, isDemoMode } from "@/lib/env";
import { createServiceClient } from "@/lib/db/supabase";
import { demoFindUserById } from "@/lib/auth/demo-auth";
import type { DispatchDeps } from "./dispatcher";
import { resendTransport, simulatedEmail, simulatedWhatsApp, whatsappCloudTransport } from "./transports";

export async function getUserEmail(userId: string): Promise<string | null> {
  if (features.supabase()) {
    const { data, error } = await createServiceClient().auth.admin.getUserById(userId);
    if (error || !data.user?.email || !data.user.email_confirmed_at) return null; // only verified addresses
    return data.user.email;
  }
  return demoFindUserById(userId)?.email ?? null;
}

/**
 * Real transports when credentials exist; simulated (record-only) transports
 * in demo/development; nothing in production without credentials.
 */
export function dispatchDeps(): DispatchDeps {
  const e = env();
  const simulate = isDemoMode() || e.NODE_ENV !== "production";
  return {
    email: features.email() ? resendTransport(e.RESEND_API_KEY!, e.EMAIL_FROM!) : simulate ? simulatedEmail : null,
    whatsapp: features.whatsapp() ? whatsappCloudTransport(e.WHATSAPP_ACCESS_TOKEN!, e.WHATSAPP_PHONE_NUMBER_ID!) : simulate ? simulatedWhatsApp : null,
    getUserEmail,
    appUrl: appUrl(),
    secret: appSecret(),
    whatsappTemplates: {
      bookingOpen: e.WHATSAPP_TEMPLATE_BOOKING_OPEN,
      releaseReminder: e.WHATSAPP_TEMPLATE_RELEASE_REMINDER,
      otp: e.WHATSAPP_TEMPLATE_OTP,
      language: e.WHATSAPP_TEMPLATE_LANGUAGE,
    },
  };
}

/** Email address for admin display (verified or not). */
export async function getAccountEmail(userId: string): Promise<{ email: string | null; verified: boolean }> {
  if (features.supabase()) {
    const { data } = await createServiceClient().auth.admin.getUserById(userId);
    return { email: data.user?.email ?? null, verified: Boolean(data.user?.email_confirmed_at) };
  }
  const u = demoFindUserById(userId);
  return { email: u?.email ?? null, verified: Boolean(u?.email_confirmed_at) };
}
