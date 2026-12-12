import type { Metadata } from "next";
import { Badge } from "@/components/ui/Badge";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { rows } from "@/lib/db/types";
import { env, features, isCatalogueDemo, isDemoMode } from "@/lib/env";
import { JOBS } from "@/lib/jobs";
import type { BookingSourceRow } from "@/lib/booking/types";

export const metadata: Metadata = { title: "Health · Admin", robots: { index: false } };

export default async function AdminHealth() {
  await requirePermission("health.read");
  const { service } = await getDb();
  const e = env();
  const integrations = [
    { name: "Supabase (database & auth)", ok: features.supabase(), note: isDemoMode() ? "Demo mode: in-memory store" : "Required in production" },
    { name: "TMDB (movie metadata)", ok: features.tmdb(), note: isCatalogueDemo() ? "Using fictional demo catalogue" : "" },
    { name: "Resend (email)", ok: features.email(), note: "Without it emails are simulated in development and not sent in production" },
    { name: "Resend webhook signing", ok: Boolean(e.RESEND_WEBHOOK_SECRET), note: "Delivery/bounce status updates" },
    { name: "WhatsApp Cloud API (sending)", ok: features.whatsapp(), note: "Needs approved message templates" },
    { name: "WhatsApp webhook (STOP, delivery status)", ok: features.whatsappWebhook(), note: "Verify token + app secret" },
    { name: "Cron secret", ok: Boolean(e.CRON_SECRET), note: "Protects /api/cron/*" },
    { name: "Provider ingest secret", ok: Boolean(e.PROVIDER_INGEST_SECRET), note: "Protects /api/providers/ingest" },
    { name: "App secret (tokens)", ok: Boolean(e.APP_SECRET), note: "Signs unsubscribe links; required in production" },
    { name: "Google sign-in", ok: features.googleAuth(), note: "Optional" },
  ];
  const [runs, errors, sources] = await Promise.all([
    rows<{ id: string; job: string; status: string; details: Record<string, unknown>; started_at: string; finished_at: string | null }>(service.from("job_runs").select("*").order("started_at", { ascending: false }).limit(60), "runs"),
    rows<{ id: string; scope: string; message: string; created_at: string }>(service.from("error_events").select("*").order("created_at", { ascending: false }).limit(30), "errors"),
    rows<BookingSourceRow>(service.from("booking_sources").select("*"), "sources"),
  ]);
  const lastRun = (job: string) => runs.find((r) => r.job === job);
  return (
    <div className="space-y-10">
      <section aria-labelledby="int">
        <h2 id="int" className="text-xl font-semibold">Integrations</h2>
        <ul className="surface mt-4 divide-y divide-line/60">
          {integrations.map((i) => (
            <li key={i.name} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <span><span className="font-semibold">{i.name}</span>{i.note && <span className="block text-xs text-muted">{i.note}</span>}</span>
              <Badge tone={i.ok ? "success" : "warning"}>{i.ok ? "configured" : "not configured"}</Badge>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="jobs">
        <h2 id="jobs" className="text-xl font-semibold">Scheduled jobs</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {JOBS.map((j) => {
            const r = lastRun(j);
            return (
              <div key={j} className="surface p-4 text-sm">
                <div className="flex items-center justify-between"><span className="font-semibold">{j}</span>{r ? <Badge tone={r.status === "ok" ? "success" : "danger"}>{r.status}</Badge> : <Badge>never run</Badge>}</div>
                {r && <p className="mt-2 text-xs text-muted">{r.started_at.slice(0, 16).replace("T", " ")} UTC</p>}
                {r && <p className="mt-1 truncate font-mono text-xs text-subtle" title={JSON.stringify(r.details)}>{JSON.stringify(r.details)}</p>}
              </div>
            );
          })}
        </div>
      </section>
      <section aria-labelledby="sync">
        <h2 id="sync" className="text-xl font-semibold">Booking source sync</h2>
        <ul className="surface mt-4 divide-y divide-line/60 text-sm">
          {sources.map((s) => (
            <li key={s.id} className="flex flex-wrap justify-between gap-2 px-4 py-3">
              <span className="font-semibold">{s.name}</span>
              <span className="text-xs text-muted">{s.last_sync_at ? `${s.last_sync_at.slice(0, 16).replace("T", " ")} · ${s.last_sync_status}` : "manual / never synced"}{s.last_sync_error && <span className="text-danger"> · {s.last_sync_error}</span>}</span>
            </li>
          ))}
          {!sources.length && <li className="px-4 py-3 text-muted">No sources.</li>}
        </ul>
      </section>
      <section aria-labelledby="errors">
        <h2 id="errors" className="text-xl font-semibold">Recent errors</h2>
        <ul className="surface mt-4 divide-y divide-line/60 text-sm">
          {errors.map((er) => (
            <li key={er.id} className="px-4 py-3"><span className="font-mono text-xs text-subtle">{er.created_at.slice(0, 16).replace("T", " ")} · {er.scope}</span><p className="mt-1">{er.message}</p></li>
          ))}
          {!errors.length && <li className="px-4 py-3 text-muted">No errors recorded. 🎉</li>}
        </ul>
      </section>
    </div>
  );
}
