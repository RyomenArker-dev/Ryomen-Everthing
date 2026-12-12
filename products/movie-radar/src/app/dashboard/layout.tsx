import { SubNav } from "@/components/layout/SubNav";
import { requireUser } from "@/lib/auth/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/dashboard");
  return (
    <div className="container-page">
      <div className="pt-8">
        <p className="eyebrow">Your space</p>
        <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Hi{user.displayName ? `, ${user.displayName}` : ""} 👋</h1>
      </div>
      <div className="mt-6">
        <SubNav label="Dashboard" items={[
          { href: "/dashboard", label: "Overview" },
          { href: "/dna", label: "Movie DNA" },
          { href: "/watchlist", label: "Watchlist" },
          { href: "/dashboard/notifications", label: "Notifications" },
          { href: "/dashboard/account", label: "Account" },
        ]} />
      </div>
      <div className="pt-8">{children}</div>
    </div>
  );
}
