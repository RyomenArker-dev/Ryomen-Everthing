import { SubNav } from "@/components/layout/SubNav";
import { requireUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { can, type Permission } from "@/lib/admin/permissions";
import { Badge } from "@/components/ui/Badge";
import { ROLE_LABELS } from "@/lib/admin/permissions";

const NAV: { href: string; label: string; permission: Permission }[] = [
  { href: "/admin", label: "Analytics", permission: "analytics.read" },
  { href: "/admin/users", label: "Users", permission: "users.read" },
  { href: "/admin/cinemas", label: "Cinemas", permission: "cinemas.manage" },
  { href: "/admin/owners", label: "Owners", permission: "owners.review" },
  { href: "/admin/availability", label: "Availability", permission: "showtimes.manage" },
  { href: "/admin/sources", label: "Booking sources", permission: "sources.manage" },
  { href: "/admin/movies", label: "Movies", permission: "showtimes.manage" },
  { href: "/admin/notifications", label: "Notifications", permission: "notifications.read" },
  { href: "/admin/campaigns", label: "Campaigns", permission: "campaigns.manage" },
  { href: "/admin/health", label: "Health", permission: "health.read" },
  { href: "/admin/audit", label: "Audit log", permission: "audit.read" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/admin");
  if (!user.roles.length) redirect("/dashboard?error=forbidden");
  const items = NAV.filter((n) => can(user.roles, n.permission));
  return (
    <div className="container-page">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-8">
        <div>
          <p className="eyebrow">Operations</p>
          <h1 className="mt-2 text-3xl font-semibold">Admin</h1>
        </div>
        <div className="flex flex-wrap gap-1.5">{user.roles.map((r) => <Badge key={r} tone="gold">{ROLE_LABELS[r]}</Badge>)}</div>
      </div>
      <div className="mt-6"><SubNav label="Admin" items={items} /></div>
      <div className="pb-12 pt-8">{children}</div>
    </div>
  );
}
