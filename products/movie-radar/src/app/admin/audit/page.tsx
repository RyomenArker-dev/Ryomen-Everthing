import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { must } from "@/lib/db/types";

export const metadata: Metadata = { title: "Audit log · Admin", robots: { index: false } };

export default async function AdminAudit() {
  await requirePermission("audit.read");
  const { service } = await getDb();
  const rows = must(await service.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200), "audit") as { id: string; actor_id: string | null; action: string; entity_type: string; entity_id: string | null; details: Record<string, unknown>; created_at: string }[];
  const actorIds = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
  const names = actorIds.length ? (must(await service.from("profiles").select("id, display_name").in("id", actorIds), "actors") as { id: string; display_name: string | null }[]) : [];
  const nameOf = new Map(names.map((n) => [n.id, n.display_name ?? n.id.slice(0, 8)]));
  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="border-b border-line bg-ink-850 text-xs uppercase tracking-wide text-subtle"><tr><th className="px-4 py-3">When (UTC)</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Entity</th><th className="px-4 py-3">Details</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line/60 last:border-0">
              <td className="whitespace-nowrap px-4 py-3 text-muted">{r.created_at.slice(0, 19).replace("T", " ")}</td>
              <td className="px-4 py-3">{r.actor_id ? nameOf.get(r.actor_id) ?? r.actor_id.slice(0, 8) : "system"}</td>
              <td className="px-4 py-3 font-mono text-xs">{r.action}</td>
              <td className="px-4 py-3 text-xs">{r.entity_type}{r.entity_id && <span className="text-muted"> · {r.entity_id.slice(0, 12)}</span>}</td>
              <td className="max-w-80 truncate px-4 py-3 font-mono text-xs text-subtle" title={JSON.stringify(r.details)}>{JSON.stringify(r.details)}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">No audit entries yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
