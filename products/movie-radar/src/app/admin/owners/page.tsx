import type { Metadata } from "next";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/Form";
import { ActionForm } from "@/components/manage/ActionControls";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { must } from "@/lib/db/types";
import { reviewOwnerAction } from "@/features/admin/actions";
import type { CinemaOwnerRow, CinemaRow } from "@/types/db";

export const metadata: Metadata = { title: "Cinema owners · Admin", robots: { index: false } };
const tone = { pending: "warning", approved: "success", rejected: "danger", revoked: "danger" } as const;

export default async function AdminOwners() {
  await requirePermission("owners.review");
  const { service } = await getDb();
  const owners = must(await service.from("cinema_owners").select("*").order("created_at", { ascending: false }).limit(200), "owners") as CinemaOwnerRow[];
  const cinemas = owners.length ? (must(await service.from("cinemas").select("*").in("id", [...new Set(owners.map((o) => o.cinema_id))]), "cinemas") as CinemaRow[]) : [];
  const byId = new Map(cinemas.map((c) => [c.id, c]));
  const sorted = [...owners].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted">Approve only when you have independently confirmed the applicant owns or is authorised by the cinema (e.g. called the cinema&apos;s published number, checked a licence). Approving does not verify the cinema listing itself.</p>
      {!sorted.length && <p className="text-sm text-muted">No applications yet.</p>}
      {sorted.map((o) => {
        const c = byId.get(o.cinema_id);
        return (
          <article key={o.id} className="surface grid gap-4 p-5 lg:grid-cols-2">
            <div className="text-sm">
              <h2 className="text-lg font-semibold">{c?.name ?? "Unknown cinema"} <Badge tone={tone[o.status]} className="ml-1">{o.status}</Badge></h2>
              <p className="text-muted">{c?.address} {c && <>· listing {c.verification_status}</>}</p>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="text-subtle">Business</dt><dd>{o.business_name}</dd>
                <dt className="text-subtle">Contact</dt><dd>{o.contact_name} ({o.role_at_cinema})</dd>
                <dt className="text-subtle">Email</dt><dd>{o.contact_email}</dd>
                <dt className="text-subtle">Phone</dt><dd>{o.contact_phone ?? "—"}</dd>
                <dt className="text-subtle">Applied</dt><dd>{o.created_at.slice(0, 10)}</dd>
              </dl>
              <p className="mt-3 whitespace-pre-wrap rounded-xl bg-ink-850 p-3 text-muted">{o.proof_description}</p>
              {o.review_notes && <p className="mt-2 text-xs text-subtle">Notes: {o.review_notes}</p>}
            </div>
            <ActionForm action={reviewOwnerAction} submitLabel="Save decision" className="space-y-3 rounded-xl border border-line p-4">
              <input type="hidden" name="ownerId" value={o.id} />
              <label className="block text-sm font-semibold" htmlFor={`d-${o.id}`}>Decision</label>
              <Select id={`d-${o.id}`} name="decision" defaultValue={o.status === "pending" ? "approved" : o.status}>
                <option value="approved">Approve</option>
                <option value="rejected">Reject</option>
                <option value="revoked">Revoke access</option>
              </Select>
              <label className="block text-sm font-semibold" htmlFor={`n-${o.id}`}>Notes (shown to the applicant)</label>
              <Input id={`n-${o.id}`} name="notes" defaultValue={o.review_notes ?? ""} maxLength={1000} />
            </ActionForm>
          </article>
        );
      })}
    </div>
  );
}
