import type { Metadata } from "next";
import Link from "next/link";
import { ProfileForm, DeleteAccountForm } from "@/components/dashboard/AccountForms";
import { Badge } from "@/components/ui/Badge";
import { requireUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/admin/permissions";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

export default async function AccountPage() {
  const user = await requireUser("/dashboard/account");
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="surface p-5 sm:p-6" aria-labelledby="profile">
        <h2 id="profile" className="text-xl font-semibold">Profile</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2"><dt className="text-subtle">Email</dt><dd className="font-semibold">{user.email}</dd>{user.emailVerified ? <Badge tone="success">verified</Badge> : <Badge tone="warning">not verified</Badge>}</div>
          {user.roles.length > 0 && <div className="flex flex-wrap gap-2"><dt className="text-subtle">Roles</dt>{user.roles.map((r) => <dd key={r}><Badge tone="gold">{ROLE_LABELS[r]}</Badge></dd>)}</div>}
        </dl>
        <div className="mt-5"><ProfileForm displayName={user.displayName ?? ""} /></div>
      </section>
      <section className="surface p-5 sm:p-6" aria-labelledby="security">
        <h2 id="security" className="text-xl font-semibold">Security</h2>
        <p className="mt-2 text-sm text-muted">Change your password using a secure link.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/auth/update-password" className="text-sm font-semibold text-gold-300 hover:underline">Change password →</Link>
          <Link href="/owner" className="text-sm font-semibold text-gold-300 hover:underline">Cinema owner portal →</Link>
        </div>
      </section>
      <section className="surface border-danger/40 p-5 sm:p-6 lg:col-span-2" aria-labelledby="delete">
        <h2 id="delete" className="text-xl font-semibold text-danger">Delete account</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">This permanently removes your profile, Movie DNA, watchlist, follows, notification settings, phone number and consent records, and cancels pending alerts. Delivery logs are kept without any link to you. This can&apos;t be undone.</p>
        <div className="mt-4"><DeleteAccountForm /></div>
      </section>
    </div>
  );
}
