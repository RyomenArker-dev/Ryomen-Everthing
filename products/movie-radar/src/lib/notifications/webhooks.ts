import type { Db } from "@/lib/db/types";
import { must } from "@/lib/db/types";
import type { NotificationLogRow, NotificationPreferencesRow } from "@/types/db";
import { recordConsent, type Purpose } from "./consent";

// ---------------------------------------------------------------------------
// WhatsApp Cloud API webhooks
// ---------------------------------------------------------------------------
export interface WhatsAppWebhookBody {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        statuses?: { id: string; status: string; recipient_id?: string; errors?: { code?: number; title?: string }[] }[];
        messages?: { from: string; id: string; type: string; text?: { body?: string }; button?: { text?: string; payload?: string }; interactive?: unknown }[];
      };
    }[];
  }[];
}

/** Keywords that withdraw WhatsApp consent (case-insensitive, whole message). */
export const STOP_WORDS = ["stop", "unsubscribe", "stop all", "cancel", "opt out", "optout", "end", "quit"];

export function isStopMessage(text: string | undefined | null): boolean {
  if (!text) return false;
  return STOP_WORDS.includes(text.trim().toLowerCase().replace(/[.!]+$/, ""));
}

const WA_STATUS_MAP: Record<string, string> = { sent: "sent", delivered: "delivered", read: "read", failed: "failed" };

export async function handleWhatsAppWebhook(db: Db, body: WhatsAppWebhookBody): Promise<{ statuses: number; optOuts: number }> {
  let statuses = 0;
  let optOuts = 0;
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      for (const s of value.statuses ?? []) {
        const mapped = WA_STATUS_MAP[s.status];
        if (!mapped || !s.id) continue;
        const logs = must(await db.from("notification_logs").select("*").eq("provider_message_id", s.id).limit(1), "wa log") as NotificationLogRow[];
        const original = logs[0];
        if (!original) continue;
        await db.from("notification_logs").insert({
          queue_id: original.queue_id, user_id: original.user_id, channel: "whatsapp", template: original.template, status: mapped,
          provider: "whatsapp_cloud", provider_message_id: s.id, recipient_masked: original.recipient_masked,
          error: s.errors?.[0] ? `${s.errors[0].code ?? ""} ${s.errors[0].title ?? ""}`.trim() : null, created_at: new Date().toISOString(),
        });
        statuses++;
      }
      for (const m of value.messages ?? []) {
        const text = m.text?.body ?? m.button?.text ?? m.button?.payload;
        if (!isStopMessage(text)) continue;
        const phone = "+" + m.from.replace(/\D/g, "");
        const prefs = must(await db.from("notification_preferences").select("*").eq("whatsapp_phone_e164", phone), "prefs by phone") as NotificationPreferencesRow[];
        for (const p of prefs) {
          await db.from("notification_preferences").update({ whatsapp_enabled: false }).eq("user_id", p.user_id);
          for (const purpose of ["booking_alerts", "release_reminders", "weekly_digest", "marketing"] as Purpose[]) {
            await recordConsent(db, { userId: p.user_id, channel: "whatsapp", purpose, status: "revoked", source: "whatsapp_stop" });
          }
          await db.from("notification_queue").update({ status: "cancelled", last_error: "WhatsApp STOP received" }).eq("user_id", p.user_id).eq("channel", "whatsapp").eq("status", "pending");
          optOuts++;
        }
      }
    }
  }
  return { statuses, optOuts };
}

// ---------------------------------------------------------------------------
// Resend webhooks (email delivery status)
// ---------------------------------------------------------------------------
export interface ResendWebhookBody {
  type?: string;
  data?: { email_id?: string; bounce?: { message?: string } };
}

const RESEND_STATUS: Record<string, string> = {
  "email.delivered": "delivered",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.delivery_delayed": "failed",
  "email.failed": "failed",
};

export async function handleResendWebhook(db: Db, body: ResendWebhookBody): Promise<{ updated: boolean }> {
  const status = body.type ? RESEND_STATUS[body.type] : undefined;
  const id = body.data?.email_id;
  if (!status || !id) return { updated: false };
  const logs = must(await db.from("notification_logs").select("*").eq("provider_message_id", id).limit(1), "email log") as NotificationLogRow[];
  const original = logs[0];
  if (!original) return { updated: false };
  await db.from("notification_logs").insert({
    queue_id: original.queue_id, user_id: original.user_id, channel: "email", template: original.template, status, provider: "resend",
    provider_message_id: id, recipient_masked: original.recipient_masked, error: body.data?.bounce?.message ?? null, created_at: new Date().toISOString(),
  });
  // Spam complaints and hard bounces stop all non-essential email to protect the sender reputation.
  if ((status === "complained" || status === "bounced") && original.user_id) {
    await db.from("notification_preferences").update({ email_enabled: false, weekly_digest: false, marketing_opt_in: false }).eq("user_id", original.user_id);
    for (const purpose of ["weekly_digest", "marketing"] as Purpose[]) {
      await recordConsent(db, { userId: original.user_id, channel: "email", purpose, status: "revoked", source: "email_unsubscribe" });
    }
  }
  return { updated: true };
}
