import type { AdminRole } from "@/types/db";

export const PERMISSIONS = [
  "users.read", "users.manage", "roles.manage", "cinemas.manage", "showtimes.manage", "sources.manage",
  "owners.review", "notifications.read", "campaigns.manage", "analytics.read", "audit.read", "health.read",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<AdminRole, readonly Permission[]> = {
  super_admin: PERMISSIONS,
  admin: PERMISSIONS.filter((p) => p !== "roles.manage"),
  moderator: ["cinemas.manage", "showtimes.manage", "owners.review", "notifications.read", "analytics.read", "health.read"],
  analyst: ["users.read", "notifications.read", "analytics.read", "health.read"],
};

export function permissionsFor(roles: AdminRole[]): Set<Permission> {
  return new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r] ?? []));
}

export function can(roles: AdminRole[], permission: Permission): boolean {
  return permissionsFor(roles).has(permission);
}

export const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: "Super admin",
  admin: "Admin",
  moderator: "Moderator",
  analyst: "Analyst",
};
