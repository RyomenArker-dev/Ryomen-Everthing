import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/Form";
import { CinemaForm } from "@/components/manage/CinemaForm";
import { ActionForm } from "@/components/manage/ActionControls";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listAllCinemas } from "@/lib/db/repo/cinemas";
import { adminCreateCinemaAction, adminUpdateCinemaAction, setCinemaVerificationAction } from "@/features/admin/actions";

export const metadata: Metadata = { title: "Cinemas · Admin", robots: { index: false } };
const tone = { verified: "success", pending: "warning", rejected: "danger" } as const;

export default async function AdminCinemas() {
  await requirePermission("cinemas.manage");
  const { service } = await getDb();
  const cinemas = await listAllCinemas(service);
  return (
    <div className="space-y-8">
      <p className="max-w-3xl text-sm text-muted">Only verified cinemas are public, and only verified cinemas can trigger ticket alerts. Before verifying, check the address and booking links against an official source and record where you checked.</p>
      <ul className="space-y-4">
        {cinemas.map((c) => (
          <li key={c.id} className="surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{c.name} <Badge tone={tone[c.verification_status]} className="ml-1">{c.verification_status}</Badge></h2>
                <p className="text-sm text-muted">{c.address}</p>
                {c.verification_source && <p className="mt-1 text-xs text-subtle">Evidence: {c.verification_source}</p>}
              </div>
              {c.verification_status === "verified" && <Link href={`/cinemas/${c.slug}`} className="text-sm font-semibold text-gold-300 hover:underline">Public page →</Link>}
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <ActionForm action={setCinemaVerificationAction} submitLabel="Update verification" className="space-y-3 rounded-xl border border-line p-4">
                <input type="hidden" name="cinemaId" value={c.id} />
                <label className="block text-sm font-semibold" htmlFor={`st-${c.id}`}>Verification status</label>
                <Select id={`st-${c.id}`} name="status" defaultValue={c.verification_status}>
                  <option value="verified">Verified</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                </Select>
                <label className="block text-sm font-semibold" htmlFor={`ev-${c.id}`}>Where did you check? (URL or document)</label>
                <Input id={`ev-${c.id}`} name="verificationSource" defaultValue={c.verification_source ?? ""} maxLength={500} />
              </ActionForm>
              <details className="rounded-xl border border-line p-4">
                <summary className="cursor-pointer text-sm font-semibold">Edit details</summary>
                <div className="mt-4"><CinemaForm action={adminUpdateCinemaAction.bind(null, c.id)} cinema={c} /></div>
              </details>
            </div>
          </li>
        ))}
        {!cinemas.length && <li className="text-sm text-muted">No cinemas yet. Add the first one below.</li>}
      </ul>
      <section className="surface p-5 sm:p-6" aria-labelledby="new-cinema">
        <h2 id="new-cinema" className="text-xl font-semibold">Add a cinema</h2>
        <p className="mt-1 text-sm text-muted">New cinemas start as pending until verified.</p>
        <div className="mt-5"><CinemaForm action={adminCreateCinemaAction} submitLabel="Create cinema" /></div>
      </section>
    </div>
  );
}
