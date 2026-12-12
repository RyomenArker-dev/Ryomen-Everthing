import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Form";
import { Button } from "@/components/ui/Button";
import { ActionButton } from "@/components/manage/ActionControls";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { must } from "@/lib/db/types";
import { can, ROLE_LABELS } from "@/lib/admin/permissions";
import { getAccountEmail } from "@/lib/notifications/deps";
import { setRoleAction, setSuspendedAction } from "@/features/admin/actions";
import type { AdminRole } from "@/types/db";

export const metadata: Metadata = { title: "Users · Admin", robots: { index: false } };
const PAGE = 25;
const ROLES: AdminRole[] = ["super_admin", "admin", "moderator", "analyst"];

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const me = await requirePermission("users.read");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").trim().slice(0, 80);
  const { service } = await getDb();
  let query = service.from("profiles").select("*", { count: "exact" }).order("created_at", { ascending: false });
  if (q) query = query.ilike("display_name", `%${q.replace(/[%_]/g, "")}%`);
  const res = await query.range((page - 1) * PAGE, page * PAGE - 1);
  const profiles = must(res, "profiles") as { id: string; display_name: string | null; is_suspended: boolean; last_seen_at: string | null; created_at: string }[];
  const total = res.count ?? profiles.length;
  const ids = profiles.map((p) => p.id);
  const roles = ids.length ? (must(await service.from("admin_roles").select("user_id, role").in("user_id", ids), "roles") as { user_id: string; role: AdminRole }[]) : [];
  const emails = await Promise.all(ids.map((id) => getAccountEmail(id)));
  const canManage = can(me.roles, "users.manage");
  const canRoles = can(me.roles, "roles.manage");

  return (
    <div className="space-y-5">
      <form className="flex max-w-md gap-2" role="search">
        <Input name="q" defaultValue={q} placeholder="Search by name" aria-label="Search users by name" />
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      <p className="text-sm text-muted">{total} user{total === 1 ? "" : "s"}</p>
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-line bg-ink-850 text-xs uppercase tracking-wide text-subtle"><tr><th className="px-4 py-3">User</th><th className="px-4 py-3">Joined</th><th className="px-4 py-3">Last seen</th><th className="px-4 py-3">Roles</th><th className="px-4 py-3">Actions</th></tr></thead>
          <tbody>
            {profiles.map((p, i) => {
              const userRoles = roles.filter((r) => r.user_id === p.id).map((r) => r.role);
              return (
                <tr key={p.id} className="border-b border-line/60 align-top last:border-0">
                  <td className="px-4 py-3">
                    <div className="font-semibold">{p.display_name ?? "—"} {p.is_suspended && <Badge tone="danger">suspended</Badge>}</div>
                    <div className="text-xs text-muted">{emails[i].email ?? "no email"} {!emails[i].verified && "· unverified"}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{p.created_at.slice(0, 10)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{p.last_seen_at?.slice(0, 10) ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {canRoles
                        ? ROLES.map((r) => (
                            <ActionButton key={r} action={setRoleAction.bind(null, p.id, r, !userRoles.includes(r))} variant={userRoles.includes(r) ? "primary" : "ghost"} confirm={`${userRoles.includes(r) ? "Revoke" : "Grant"} ${ROLE_LABELS[r]}?`}>
                              {ROLE_LABELS[r]}
                            </ActionButton>
                          ))
                        : userRoles.map((r) => <Badge key={r} tone="gold">{ROLE_LABELS[r]}</Badge>)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {canManage && p.id !== me.id && (
                      <ActionButton action={setSuspendedAction.bind(null, p.id, !p.is_suspended)} variant={p.is_suspended ? "secondary" : "danger"} confirm={p.is_suspended ? "Reinstate this user?" : "Suspend this user? Pending notifications will be cancelled."}>
                        {p.is_suspended ? "Reinstate" : "Suspend"}
                      </ActionButton>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <nav className="flex gap-3 text-sm" aria-label="Pagination">
        {page > 1 && <Link className="font-semibold text-gold-300" href={`?q=${encodeURIComponent(q)}&page=${page - 1}`}>← Previous</Link>}
        {page * PAGE < total && <Link className="font-semibold text-gold-300" href={`?q=${encodeURIComponent(q)}&page=${page + 1}`}>Next →</Link>}
      </nav>
    </div>
  );
}
