import type { Db } from "@/lib/db/types";
import { must } from "@/lib/db/types";
import type { QueueRow } from "@/types/db";
import { maskEmail, maskPhone } from "@/lib/security/sanitize";
import { unsubscribeToken, type UnsubscribeScope } from "@/lib/security/tokens";
import { canNotify, getNotificationPreferences, type Purpose } from "./consent";
import type { EmailTransport, SendResult, WhatsAppTransport } from "./transports";
import {
  accountNoticeEmail, bookingOpenEmail, campaignEmail, releaseReminderEmail, weeklyDigestEmail, welcomeEmail,
} from "./templates/email";
import { bookingOpenWhatsApp, otpWhatsApp, releaseReminderWhatsApp } from "./templates/whatsapp";
import type {
  AccountNoticePayload, BookingOpenPayload, CampaignPayload, DigestPayload, OtpPayload, ReleaseReminderPayload, RenderedEmail, WelcomePayload,
} from "./templates/types";

export interface DispatchDeps {
  email: EmailTransport | null;
  whatsapp: WhatsAppTransport | null;
  getUserEmail(userId: string): Promise<string | null>;
  appUrl: string;
  secret: string;
  whatsappTemplates: { bookingOpen: string; releaseReminder: string; otp: string; language: string };
  now?: () => Date;
}

const TEMPLATE_PURPOSE: Record<string, Purpose | null> = {
  booking_open: "booking_alerts",
  release_reminder: "release_reminders",
  weekly_digest: "weekly_digest",
  campaign: "marketing",
  welcome: null, // service messages: sent once on signup
  account_notice: null,
  phone_otp: null,
};

/** Exponential backoff: 1, 2, 4, 8 … minutes, capped at 1 hour. */
export function backoffMs(attempt: number): number {
  return Math.min(60, 2 ** Math.max(0, attempt - 1)) * 60_000;
}

function renderEmail(row: QueueRow, appUrl: string, unsubscribeUrl: string): RenderedEmail | null {
  const p = row.payload;
  switch (row.template) {
    case "booking_open": return bookingOpenEmail(p as unknown as BookingOpenPayload, appUrl, unsubscribeUrl);
    case "release_reminder": return releaseReminderEmail(p as unknown as ReleaseReminderPayload, appUrl, unsubscribeUrl);
    case "weekly_digest": return weeklyDigestEmail(p as unknown as DigestPayload, appUrl, unsubscribeUrl);
    case "welcome": return welcomeEmail(p as unknown as WelcomePayload, appUrl);
    case "account_notice": return accountNoticeEmail(p as unknown as AccountNoticePayload, appUrl);
    case "campaign": return campaignEmail(p as unknown as CampaignPayload, appUrl, unsubscribeUrl);
    default: return null;
  }
}

async function log(db: Db, row: QueueRow, entry: { status: string; provider: string; providerMessageId?: string; recipient?: string | null; subject?: string | null; error?: string | null }) {
  await db.from("notification_logs").insert({
    queue_id: row.id, user_id: row.user_id, channel: row.channel, template: row.template, status: entry.status, provider: entry.provider,
    provider_message_id: entry.providerMessageId ?? null, recipient_masked: entry.recipient ?? null, subject: entry.subject ?? null,
    error: entry.error?.slice(0, 500) ?? null, created_at: new Date().toISOString(),
  });
}

async function finish(db: Db, row: QueueRow, status: QueueRow["status"], patch: Partial<QueueRow> = {}) {
  await db.from("notification_queue").update({ status, ...patch }).eq("id", row.id);
}

export interface DispatchSummary {
  processed: number;
  sent: number;
  simulated: number;
  skipped: number;
  retried: number;
  failed: number;
}

export async function processQueue(db: Db, deps: DispatchDeps, opts: { batchSize?: number; onlyIds?: string[] } = {}): Promise<DispatchSummary> {
  const now = deps.now?.() ?? new Date();
  let q = db.from("notification_queue").select("*").eq("status", "pending").lte("next_attempt_at", now.toISOString());
  if (opts.onlyIds?.length) q = q.in("id", opts.onlyIds);
  const due = must(await q.order("next_attempt_at").limit(opts.batchSize ?? 50), "due queue") as QueueRow[];
  const summary: DispatchSummary = { processed: 0, sent: 0, simulated: 0, skipped: 0, retried: 0, failed: 0 };

  for (const candidate of due) {
    // Claim atomically so two workers never send the same row.
    const claimed = must(
      await db.from("notification_queue").update({ status: "processing" }).eq("id", candidate.id).eq("status", "pending").select(),
      "claim",
    ) as QueueRow[];
    const row = claimed[0];
    if (!row) continue;
    summary.processed++;

    const prefs = await getNotificationPreferences(db, row.user_id);
    const purpose = TEMPLATE_PURPOSE[row.template];
    if (purpose === undefined) {
      await finish(db, row, "failed", { last_error: `unknown template ${row.template}` });
      summary.failed++;
      continue;
    }
    // Re-check consent at send time: the user may have opted out after queueing.
    if (purpose) {
      const gate = await canNotify(db, prefs, row.channel, purpose);
      if (!gate.ok) {
        await finish(db, row, "skipped", { last_error: gate.reason ?? "not allowed" });
        await log(db, row, { status: "skipped", provider: "gate", error: gate.reason });
        summary.skipped++;
        continue;
      }
    }

    let result: SendResult;
    let recipient: string | null = null;
    let subject: string | null = null;
    if (row.channel === "email") {
      const to = await deps.getUserEmail(row.user_id);
      if (!to || !deps.email) {
        const reason = !to ? "no email address" : "email channel not configured";
        await finish(db, row, "skipped", { last_error: reason });
        await log(db, row, { status: "skipped", provider: deps.email?.name ?? "none", error: reason });
        summary.skipped++;
        continue;
      }
      recipient = maskEmail(to);
      const scope: UnsubscribeScope = purpose ?? "all";
      const unsubscribeUrl = `${deps.appUrl}/unsubscribe?token=${encodeURIComponent(unsubscribeToken(row.user_id, scope, deps.secret))}`;
      const email = renderEmail(row, deps.appUrl, unsubscribeUrl);
      if (!email) {
        await finish(db, row, "failed", { last_error: `no email template ${row.template}` });
        summary.failed++;
        continue;
      }
      subject = email.subject;
      result = await deps.email.send({ to, email, idempotencyKey: row.idempotency_key, unsubscribeUrl: purpose ? unsubscribeUrl : undefined });
    } else {
      const to = row.template === "phone_otp" ? (row.payload.phone as string | undefined) ?? null : prefs?.whatsapp_phone_e164 ?? null;
      const t = deps.whatsappTemplates;
      const message =
        row.template === "booking_open" ? bookingOpenWhatsApp(row.payload as unknown as BookingOpenPayload, t.bookingOpen, t.language)
        : row.template === "release_reminder" ? releaseReminderWhatsApp(row.payload as unknown as ReleaseReminderPayload, t.releaseReminder, t.language)
        : row.template === "phone_otp" ? otpWhatsApp(row.payload as unknown as OtpPayload, t.otp, t.language)
        : null;
      if (!to || !deps.whatsapp || !message) {
        const reason = !to ? "no WhatsApp number" : !deps.whatsapp ? "WhatsApp channel not configured" : `no WhatsApp template for ${row.template}`;
        await finish(db, row, "skipped", { last_error: reason });
        await log(db, row, { status: "skipped", provider: deps.whatsapp?.name ?? "none", error: reason });
        summary.skipped++;
        continue;
      }
      recipient = maskPhone(to);
      result = await deps.whatsapp.send({ to, message, idempotencyKey: row.idempotency_key });
    }

    const attempts = row.attempts + 1;
    if (result.ok) {
      await finish(db, row, "sent", { attempts, last_error: null });
      await log(db, row, { status: result.simulated ? "simulated" : "sent", provider: result.provider, providerMessageId: result.providerMessageId, recipient, subject });
      if (result.simulated) summary.simulated++;
      else summary.sent++;
    } else if (result.retryable && attempts < row.max_attempts) {
      await finish(db, row, "pending", { attempts, last_error: result.error ?? "send failed", next_attempt_at: new Date(now.getTime() + backoffMs(attempts)).toISOString() });
      await log(db, row, { status: "failed", provider: result.provider, recipient, subject, error: `attempt ${attempts}: ${result.error}` });
      summary.retried++;
    } else {
      await finish(db, row, "failed", { attempts, last_error: result.error ?? "send failed" });
      await log(db, row, { status: "failed", provider: result.provider, recipient, subject, error: result.error });
      summary.failed++;
    }
  }
  return summary;
}

/** Rows stuck in "processing" (worker crashed mid-send) go back to pending after 15 minutes. */
export async function releaseStuck(db: Db, now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - 15 * 60_000).toISOString();
  await db.from("notification_queue").update({ status: "pending" }).eq("status", "processing").lt("updated_at", cutoff);
}
