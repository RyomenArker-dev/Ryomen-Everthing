import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, Notice } from "@/components/ui/States";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { ownerApplications } from "@/lib/db/repo/owner";

export const metadata: Metadata = { title: "Cinema owner portal", robots: { index: false } };

const tone = { pending: "warning", approved: "success", rejected: "danger", revoked: "danger" } as const;

export default async function OwnerHome() {
  const user = await requireUser("/owner");
  const { service } = await getDb();
  const apps = await ownerApplications(service, user.id);
  return (
    <>
      <PageHeader eyebrow="For cinemas" title="Cinema owner portal" description="Publish your shows, keep booking links accurate and reach audiences who follow your cinema. Every owner is verified by our team before changes go live.">
        <LinkButton href="/owner/apply">Register a cinema</LinkButton>
      </PageHeader>
      {apps.length === 0 ? (
        <EmptyState className="mt-8" title="No cinemas yet" description="Apply to manage a cinema. We check ownership or authorisation before you can publish availability." action={<LinkButton href="/owner/apply">Start an application</LinkButton>} />
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {apps.map((a) => (
            <li key={a.id} className="surface p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{a.cinema?.name ?? "Cinema"}</h2>
                  <p className="text-sm text-muted">{a.cinema?.address}</p>
                </div>
                <Badge tone={tone[a.status]}>{a.status}</Badge>
              </div>
              {a.cinema && a.cinema.verification_status !== "verified" && <p className="mt-3 text-xs text-muted">Cinema listing: {a.cinema.verification_status} verification</p>}
              {a.review_notes && <Notice tone="info" className="mt-3">Reviewer note: {a.review_notes}</Notice>}
              {a.status === "approved" ? (
                <Link href={`/owner/cinemas/${a.cinema_id}`} className="mt-4 inline-block text-sm font-semibold text-gold-300 hover:underline">Manage cinema →</Link>
              ) : a.status === "pending" ? (
                <p className="mt-4 text-sm text-muted">We&apos;re reviewing your application. You&apos;ll get an email once it&apos;s decided.</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
