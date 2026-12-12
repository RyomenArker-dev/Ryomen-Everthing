import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { ActionButton } from "@/components/manage/ActionControls";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { rows } from "@/lib/db/types";
import { can } from "@/lib/admin/permissions";
import { JOBS } from "@/lib/jobs";
import { retryNotificationAction, runJobAction } from "@/features/admin/actions";
import type { NotificationLogRow, QueueRow } from "@/types/db";

export const metadata: Metadata = { title: "Notifications · Admin", robots: { index: false } };
const STATUSES = ["all", "pending", "processing", "sent", "failed", "cancelled", "skipped"] as const;
const tone = (s: string) => (["sent", "delivered", "read"].includes(s) ? "success" : ["failed", "bounced", "complained"].includes(s) ? "danger" : s === "pending" || s === "processing" ? "warning" : "neutral");
const ts = (iso: string) => iso.slice(0, 16).replace("T", " ");

export default async function AdminNotifications({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const me = await requirePermission("notifications.read");
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as (typeof STATUSES)[number]) ? sp.status! : "all";
  const { service } = await getDb();
  let q = service.from("notification_queue").select("*").order("created_at", { ascending: false }).limit(60);
  if (status !== "all") q = q.eq("status", status);
  const [queue, logs] = await Promise.all([
    rows<QueueRow>(q, "queue"),
    rows<NotificationLogRow>(service.from("notification_logs").select("*").order("created_at", { ascending: false }).limit(60), "logs"),
  ]);
  const canOperate = can(me.roles, "users.manage");

  return (
    <div className="space-y-10">
      {canOperate && (
        <section aria-labelledby="jobs" className="surface p-5">
          <h2 id="jobs" className="text-lg font-semibold">Background jobs</h2>
          <p className="mt-1 text-sm text-muted">These run on a schedule (see vercel.json). Run one now to process the queue immediately.</p>
          <div className="mt-4 flex flex-wrap gap-2">{JOBS.map((j) => <ActionButton key={j} action={runJobAction.bind(null, j)}>Run {j}</ActionButton>)}</div>
        </section>
      )}
      <section aria-labelledby="queue">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="queue" className="text-xl font-semibold">Queue</h2>
          <nav className="flex flex-wrap gap-1.5" aria-label="Filter by status">
            {STATUSES.map((s) => <Link key={s} href={s === "all" ? "?" : `?status=${s}`} aria-current={s === status ? "page" : undefined} className={`rounded-full px-3 py-1 text-xs font-semibold ${s === status ? "bg-gold-400 text-ink-950" : "bg-ink-800 text-muted hover:text-text"}`}>{s}</Link>)}
          </nav>
        </div>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line bg-ink-850 text-xs uppercase tracking-wide text-subtle"><tr><th className="px-4 py-3">Created</th><th className="px-4 py-3">Template</th><th className="px-4 py-3">Channel</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Attempts</th><th className="px-4 py-3">Last error</th><th className="px-4 py-3" /></tr></thead>
            <tbody>
              {queue.map((n) => (
                <tr key={n.id} className="border-b border-line/60 last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{ts(n.created_at)}</td>
                  <td className="px-4 py-3">{n.template}</td>
                  <td className="px-4 py-3">{n.channel}</td>
                  <td className="px-4 py-3"><Badge tone={tone(n.status)}>{n.status}</Badge></td>
                  <td className="px-4 py-3 tabular-nums">{n.attempts}/{n.max_attempts}</td>
                  <td className="max-w-64 truncate px-4 py-3 text-xs text-muted" title={n.last_error ?? undefined}>{n.last_error ?? "—"}</td>
                  <td className="px-4 py-3">{canOperate && n.status === "failed" && <ActionButton action={retryNotificationAction.bind(null, n.id)}>Retry</ActionButton>}</td>
                </tr>
              ))}
              {!queue.length && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">Nothing here.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section aria-labelledby="logs">
        <h2 id="logs" className="text-xl font-semibold">Delivery log</h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line bg-ink-850 text-xs uppercase tracking-wide text-subtle"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Template</th><th className="px-4 py-3">Channel</th><th className="px-4 py-3">Recipient</th><th className="px-4 py-3">Provider</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Error</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-line/60 last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{ts(l.created_at)}</td>
                  <td className="px-4 py-3">{l.template}</td>
                  <td className="px-4 py-3">{l.channel}</td>
                  <td className="px-4 py-3 font-mono text-xs">{l.recipient_masked ?? "—"}</td>
                  <td className="px-4 py-3">{l.provider}</td>
                  <td className="px-4 py-3"><Badge tone={tone(l.status)}>{l.status}</Badge></td>
                  <td className="max-w-64 truncate px-4 py-3 text-xs text-muted" title={l.error ?? undefined}>{l.error ?? "—"}</td>
                </tr>
              ))}
              {!logs.length && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">No deliveries logged yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
