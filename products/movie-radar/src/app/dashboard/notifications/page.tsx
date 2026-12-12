import type { Metadata } from "next";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/States";
import { EmailPreferencesForm, WhatsAppSettings, type PrefsView } from "@/components/dashboard/NotificationSettings";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { consentHistory, notificationHistory } from "@/lib/db/repo/user";
import { getNotificationPreferences } from "@/lib/notifications/consent";
import { features, isDemoMode } from "@/lib/env";
import { maskPhone } from "@/lib/security/sanitize";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const statusTone = (s: string) => (s === "sent" || s === "delivered" || s === "read" ? "success" : s === "failed" || s === "bounced" ? "danger" : "neutral");

export default async function NotificationsPage() {
  const user = await requireUser("/dashboard/notifications");
  const { user: db } = await getDb();
  const [p, history, consents] = await Promise.all([getNotificationPreferences(db, user.id), notificationHistory(db, user.id, 30), consentHistory(db, user.id)]);
  const prefs: PrefsView = {
    emailEnabled: p?.email_enabled ?? true,
    bookingAlerts: p?.booking_alerts ?? true,
    releaseReminders: p?.release_reminders ?? true,
    weeklyDigest: p?.weekly_digest ?? false,
    marketingOptIn: p?.marketing_opt_in ?? false,
    whatsappEnabled: p?.whatsapp_enabled ?? false,
    whatsappPhoneMasked: p?.whatsapp_phone_e164 ? maskPhone(p.whatsapp_phone_e164) : null,
    whatsappVerified: Boolean(p?.whatsapp_phone_verified_at),
  };

  return (
    <div className="space-y-10">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="surface p-5 sm:p-6" aria-labelledby="email-prefs">
          <h2 id="email-prefs" className="text-xl font-semibold">Email</h2>
          <div className="mt-4"><EmailPreferencesForm prefs={prefs} email={user.email} emailVerified={user.emailVerified} /></div>
        </section>
        <section className="surface p-5 sm:p-6" aria-labelledby="wa-prefs">
          <h2 id="wa-prefs" className="text-xl font-semibold">WhatsApp</h2>
          <p className="mt-1 text-sm text-muted">Get booking-open alerts in seconds. We verify your number first and only message you about movies and cinemas you follow.</p>
          <div className="mt-4"><WhatsAppSettings prefs={prefs} available={features.whatsapp() && !isDemoMode()} /></div>
        </section>
      </div>

      <section aria-labelledby="history">
        <h2 id="history" className="text-xl font-semibold">Notification history</h2>
        {history.length ? (
          <div className="surface mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-line text-xs uppercase tracking-wide text-subtle"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Message</th><th className="px-4 py-3">Channel</th><th className="px-4 py-3">Status</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-line/60 last:border-0">
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{fmt(h.created_at)}</td>
                    <td className="px-4 py-3">{h.subject ?? h.template.replace(/_/g, " ")}{h.provider === "simulated" && <Badge className="ml-2">simulated</Badge>}</td>
                    <td className="px-4 py-3 capitalize">{h.channel}</td>
                    <td className="px-4 py-3"><Badge tone={statusTone(h.status)}>{h.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState className="mt-4" title="No notifications yet" description="When bookings open for a movie you follow, the alert will be listed here." />
        )}
      </section>

      <section aria-labelledby="consents">
        <h2 id="consents" className="text-xl font-semibold">Consent record</h2>
        <p className="mt-1 text-sm text-muted">Every time you opt in or out we keep a record of what you agreed to and when.</p>
        {consents.length ? (
          <ul className="surface mt-4 divide-y divide-line/60 text-sm">
            {consents.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span><span className="capitalize">{c.channel}</span> · {c.purpose.replace(/_/g, " ")} <Badge tone={c.status === "granted" ? "success" : "neutral"} className="ml-1">{c.status}</Badge></span>
                <span className="text-xs text-muted">{fmt(c.created_at)} · {c.source.replace(/_/g, " ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">No consent changes recorded yet.</p>
        )}
      </section>
    </div>
  );
}
