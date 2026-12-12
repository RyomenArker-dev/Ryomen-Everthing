import type { Metadata } from "next";
import { Badge } from "@/components/ui/Badge";
import { Checkbox, Field, Input, Select } from "@/components/ui/Form";
import { ActionButton, ActionForm } from "@/components/manage/ActionControls";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { rows } from "@/lib/db/types";
import { listAllCinemas } from "@/lib/db/repo/cinemas";
import { PROVIDERS, getProvider } from "@/lib/booking/providers/registry";
import { createBookingSourceAction, toggleBookingSourceAction } from "@/features/admin/actions";
import type { BookingSourceRow } from "@/lib/booking/types";

export const metadata: Metadata = { title: "Booking sources · Admin", robots: { index: false } };

export default async function AdminSources() {
  await requirePermission("sources.manage");
  const { service } = await getDb();
  const [sources, cinemas] = await Promise.all([
    rows<BookingSourceRow>(service.from("booking_sources").select("*").order("created_at", { ascending: false }), "sources"),
    listAllCinemas(service),
  ]);
  const cinemaName = new Map(cinemas.map((c) => [c.id, c.name]));
  return (
    <div className="space-y-8">
      <p className="max-w-3xl text-sm text-muted">Booking sources say where availability comes from. Only <strong>verified</strong> sources can mark tickets as available. Movie Radar never scrapes booking sites: automated sources must be an authorised cinema feed or a licensed platform API. Credentials stay in environment variables — a source only stores the variable name.</p>
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-line bg-ink-850 text-xs uppercase tracking-wide text-subtle"><tr><th className="px-4 py-3">Source</th><th className="px-4 py-3">Adapter</th><th className="px-4 py-3">Cinema</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Last sync</th><th className="px-4 py-3">Actions</th></tr></thead>
          <tbody>
            {sources.map((s) => {
              const provider = getProvider(s.provider_key);
              const problem = provider?.configurationProblem(s) ?? "Unknown adapter";
              return (
                <tr key={s.id} className="border-b border-line/60 align-top last:border-0">
                  <td className="px-4 py-3"><div className="font-semibold">{s.name}</div><div className="text-xs text-muted">{s.kind.replace(/_/g, " ")}</div></td>
                  <td className="px-4 py-3">{provider?.displayName ?? s.provider_key}<div className="text-xs text-muted">{provider?.mode}</div>{problem && <div className="mt-1 text-xs text-warning">{problem}</div>}</td>
                  <td className="px-4 py-3">{s.cinema_id ? cinemaName.get(s.cinema_id) ?? "—" : "Any"}</td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1"><Badge tone={s.is_active ? "success" : "muted"}>{s.is_active ? "active" : "inactive"}</Badge><Badge tone={s.is_verified ? "success" : "warning"}>{s.is_verified ? "verified" : "unverified"}</Badge></div></td>
                  <td className="px-4 py-3 text-xs text-muted">{s.last_sync_at ? `${s.last_sync_at.slice(0, 16).replace("T", " ")} · ${s.last_sync_status}` : "—"}{s.last_sync_error && <div className="text-danger">{s.last_sync_error}</div>}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <ActionButton action={toggleBookingSourceAction.bind(null, s.id, "is_active", !s.is_active)}>{s.is_active ? "Deactivate" : "Activate"}</ActionButton>
                      <ActionButton action={toggleBookingSourceAction.bind(null, s.id, "is_verified", !s.is_verified)} confirm={s.is_verified ? "Unverify this source?" : "Confirm this source is authorised to report availability?"}>{s.is_verified ? "Unverify" : "Verify"}</ActionButton>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!sources.length && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">No booking sources yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <section className="surface max-w-3xl p-5 sm:p-6" aria-labelledby="new-src">
        <h2 id="new-src" className="text-xl font-semibold">Add a booking source</h2>
        <ActionForm action={createBookingSourceAction} submitLabel="Add source" className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="s-name"><Input id="s-name" name="name" required /></Field>
          <Field label="Adapter" htmlFor="s-key">
            <Select id="s-key" name="providerKey" defaultValue="admin_link">{PROVIDERS.map((p) => <option key={p.key} value={p.key}>{p.displayName}</option>)}</Select>
          </Field>
          <Field label="Kind" htmlFor="s-kind" hint="Must match the adapter.">
            <Select id="s-kind" name="kind" defaultValue="admin_verified_link">
              {[...new Set(PROVIDERS.map((p) => p.kind))].map((k) => <option key={k} value={k}>{k.replace(/_/g, " ")}</option>)}
            </Select>
          </Field>
          <Field label="Cinema (optional)" htmlFor="s-cinema">
            <Select id="s-cinema" name="cinemaId" defaultValue=""><option value="">Any cinema</option>{cinemas.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          </Field>
          <Field label="Base URL (https)" htmlFor="s-url"><Input id="s-url" name="baseUrl" type="url" /></Field>
          <Field label="Token env variable name" htmlFor="s-token" hint="e.g. FEED_TOKEN_HARBOUR. Never paste a token here."><Input id="s-token" name="tokenEnv" pattern="[A-Z][A-Z0-9_]{2,60}" /></Field>
          <Checkbox name="isActive" defaultChecked label="Active" />
          <Checkbox name="isVerified" label="Verified as authorised" />
        </ActionForm>
      </section>
    </div>
  );
}
