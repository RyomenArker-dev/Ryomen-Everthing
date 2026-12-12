import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { features, isDemoMode } from "@/lib/env";
import { getDb, isDbAvailable } from "@/lib/db";
import { must } from "@/lib/db/types";
import type { AdminRole } from "@/types/db";
import { can, type Permission } from "@/lib/admin/permissions";
import { createUserClient } from "@/lib/db/supabase";
import { demoFindUserById, demoSessionUserId } from "./demo-auth";

export interface SessionUser {
  id: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
  roles: AdminRole[];
  ownedCinemaIds: string[];
  isSuspended: boolean;
}

async function currentUserId(): Promise<{ id: string; email: string; verified: boolean } | null> {
  if (features.supabase()) {
    const supabase = await createUserClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return { id: data.user.id, email: data.user.email ?? "", verified: Boolean(data.user.email_confirmed_at) };
  }
  if (isDemoMode()) {
    const id = await demoSessionUserId();
    const user = id ? demoFindUserById(id) : null;
    return user ? { id: user.id, email: user.email, verified: Boolean(user.email_confirmed_at) } : null;
  }
  return null;
}

/** The signed-in user (cached per request), or null. Uses getUser(), which validates the JWT with Supabase. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  if (!isDbAvailable()) return null;
  const auth = await currentUserId();
  if (!auth) return null;
  const { service } = await getDb();
  const [profile, roles, owners] = await Promise.all([
    service.from("profiles").select("display_name, is_suspended, last_seen_at").eq("id", auth.id).maybeSingle(),
    service.from("admin_roles").select("role").eq("user_id", auth.id),
    service.from("cinema_owners").select("cinema_id").eq("user_id", auth.id).eq("status", "approved"),
  ]);
  // "Active users" analytics: record activity at most once an hour.
  const seen = (profile.data as { last_seen_at?: string | null } | null)?.last_seen_at;
  if (profile.data && (!seen || Date.now() - Date.parse(seen) > 3_600_000)) {
    void service.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", auth.id).then(() => undefined, () => undefined);
  }
  return {
    id: auth.id,
    email: auth.email,
    emailVerified: auth.verified,
    displayName: (profile.data as { display_name: string | null } | null)?.display_name ?? null,
    isSuspended: Boolean((profile.data as { is_suspended?: boolean } | null)?.is_suspended),
    roles: ((must(roles, "roles") as { role: AdminRole }[]) ?? []).map((r) => r.role),
    ownedCinemaIds: ((must(owners, "owners") as { cinema_id: string }[]) ?? []).map((o) => o.cinema_id),
  };
});

export async function requireUser(next = "/dashboard"): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (user.isSuspended) redirect("/login?error=suspended");
  return user;
}

export function hasPermission(user: SessionUser | null, permission: Permission): boolean {
  return Boolean(user && !user.isSuspended && can(user.roles, permission));
}

export async function requirePermission(permission: Permission, next = "/admin"): Promise<SessionUser> {
  const user = await requireUser(next);
  if (!hasPermission(user, permission)) redirect("/dashboard?error=forbidden");
  return user;
}

export function isAdmin(user: SessionUser | null): boolean {
  return Boolean(user && user.roles.length);
}
