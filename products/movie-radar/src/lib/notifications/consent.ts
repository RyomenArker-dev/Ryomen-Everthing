import type { Db } from "@/lib/db/types";
import { must } from "@/lib/db/types";
import type { NotificationPreferencesRow } from "@/types/db";

export type Channel = "email" | "whatsapp";
export type Purpose = "booking_alerts" | "release_reminders" | "weekly_digest" | "marketing";

export const CONSENT_TEXT: Record<Channel, Record<Purpose, string>> = {
  email: {
    booking_alerts: "Email me when tickets open for movies and cinemas I follow.",
    release_reminders: "Email me release reminders for movies I follow.",
    weekly_digest: "Email me a weekly list of personalised movie recommendations.",
    marketing: "Email me occasional Movie Radar announcements and offers.",
  },
  whatsapp: {
    booking_alerts: "Send me WhatsApp messages from Movie Radar when tickets open for movies and cinemas I follow. I can reply STOP at any time.",
    release_reminders: "Send me WhatsApp release reminders for movies I follow. I can reply STOP at any time.",
    weekly_digest: "Send me weekly recommendations on WhatsApp.",
    marketing: "Send me Movie Radar announcements on WhatsApp.",
  },
};

export interface ConsentRecord {
  status: "granted" | "revoked";
  created_at: string;
}

export async function latestConsent(db: Db, userId: string, channel: Channel, purpose: Purpose): Promise<ConsentRecord | null> {
  const rows = must(
    await db.from("notification_consents").select("status, created_at").eq("user_id", userId).eq("channel", channel).eq("purpose", purpose).order("created_at", { ascending: false }).limit(1),
    "consent lookup",
  ) as ConsentRecord[];
  return rows[0] ?? null;
}

export async function hasConsent(db: Db, userId: string, channel: Channel, purpose: Purpose): Promise<boolean> {
  return (await latestConsent(db, userId, channel, purpose))?.status === "granted";
}

export async function recordConsent(
  db: Db,
  input: { userId: string; channel: Channel; purpose: Purpose; status: "granted" | "revoked"; source: "web_form" | "whatsapp_stop" | "email_unsubscribe" | "account_deletion" | "admin"; recipient?: string | null; ipHash?: string | null; userAgent?: string | null },
): Promise<void> {
  const current = await latestConsent(db, input.userId, input.channel, input.purpose);
  if (current?.status === input.status) return; // no-op: ledger records changes only
  // Keep the ledger strictly ordered even when two changes land in the same millisecond.
  const now = Date.now();
  const createdAt = new Date(current ? Math.max(now, Date.parse(current.created_at) + 1) : now).toISOString();
  must(
    await db.from("notification_consents").insert({
      user_id: input.userId, channel: input.channel, purpose: input.purpose, status: input.status, source: input.source,
      consent_text: input.status === "granted" ? CONSENT_TEXT[input.channel][input.purpose] : `Revoked via ${input.source}`,
      recipient: input.recipient ?? null, ip_hash: input.ipHash ?? null, user_agent: input.userAgent?.slice(0, 300) ?? null,
      created_at: createdAt,
    }),
    "record consent",
  );
}

const PURPOSE_FLAG: Record<Purpose, keyof NotificationPreferencesRow> = {
  booking_alerts: "booking_alerts",
  release_reminders: "release_reminders",
  weekly_digest: "weekly_digest",
  marketing: "marketing_opt_in",
};

/**
 * The single gate every send passes through: channel enabled, purpose
 * enabled, latest consent "granted" and (for WhatsApp) a verified number.
 */
export async function canNotify(db: Db, prefs: NotificationPreferencesRow | null, channel: Channel, purpose: Purpose): Promise<{ ok: boolean; reason?: string }> {
  if (!prefs) return { ok: false, reason: "no notification preferences" };
  if (!prefs[PURPOSE_FLAG[purpose]]) return { ok: false, reason: `${purpose} turned off` };
  if (channel === "email" && !prefs.email_enabled) return { ok: false, reason: "email turned off" };
  if (channel === "whatsapp") {
    if (!prefs.whatsapp_enabled) return { ok: false, reason: "WhatsApp turned off" };
    if (!prefs.whatsapp_phone_e164 || !prefs.whatsapp_phone_verified_at) return { ok: false, reason: "WhatsApp number not verified" };
  }
  if (!(await hasConsent(db, prefs.user_id, channel, purpose))) return { ok: false, reason: "no consent on record" };
  const profile = must(await db.from("profiles").select("is_suspended").eq("id", prefs.user_id).maybeSingle(), "profile") as { is_suspended?: boolean } | null;
  if (profile?.is_suspended) return { ok: false, reason: "account suspended" };
  return { ok: true };
}

export async function getNotificationPreferences(db: Db, userId: string): Promise<NotificationPreferencesRow | null> {
  return must(await db.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle(), "notification prefs") as NotificationPreferencesRow | null;
}
