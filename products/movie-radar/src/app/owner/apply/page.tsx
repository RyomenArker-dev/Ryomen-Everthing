import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/Card";
import { OwnerApplyForm } from "@/components/manage/OwnerApplyForm";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listCinemas } from "@/lib/db/repo/cinemas";
import { getActiveCity } from "@/lib/city";

export const metadata: Metadata = { title: "Register your cinema", robots: { index: false } };

export default async function ApplyPage() {
  const user = await requireUser("/owner/apply");
  const { service } = await getDb();
  const city = await getActiveCity();
  const cinemas = await listCinemas(service, city.id);
  return (
    <>
      <Link href="/owner" className="text-sm text-muted hover:text-text">← Owner portal</Link>
      <PageHeader eyebrow={`Cinemas in ${city.name}`} title="Register your cinema" description="Owners and authorised managers can publish showtimes, availability and official booking links. Applications are reviewed manually." />
      <div className="surface mt-8 max-w-3xl p-5 sm:p-8"><OwnerApplyForm cinemas={cinemas.map((c) => ({ id: c.id, name: c.name }))} email={user.email} /></div>
    </>
  );
}
