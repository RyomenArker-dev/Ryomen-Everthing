import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader, Stat } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Notice } from "@/components/ui/States";
import { CinemaForm } from "@/components/manage/CinemaForm";
import { AvailabilityForm } from "@/components/manage/AvailabilityForm";
import { ShowtimeTable } from "@/components/manage/ShowtimeTable";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { availabilityForCinema, getCinema } from "@/lib/db/repo/cinemas";
import { cinemaStats } from "@/lib/db/repo/owner";
import { ownerAvailabilityAction, updateOwnedCinemaAction } from "@/features/owner/actions";

export const metadata: Metadata = { title: "Manage cinema", robots: { index: false } };

export default async function OwnerCinemaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/owner/cinemas/${id}`);
  if (!user.ownedCinemaIds.includes(id)) redirect("/owner");
  const { service } = await getDb();
  const cinema = await getCinema(service, id);
  if (!cinema) notFound();
  const [shows, stats] = await Promise.all([availabilityForCinema(service, cinema, { includeUnverified: true }), cinemaStats(service, id)]);
  const update = updateOwnedCinemaAction.bind(null, id);

  return (
    <>
      <Link href="/owner" className="text-sm text-muted hover:text-text">← Owner portal</Link>
      <PageHeader eyebrow="Manage cinema" title={cinema.name} description={cinema.address}>
        <Badge tone={cinema.verification_status === "verified" ? "success" : "warning"}>{cinema.verification_status}</Badge>
        {cinema.verification_status === "verified" && <Link href={`/cinemas/${cinema.slug}`} className="text-sm font-semibold text-gold-300 hover:underline">View public page →</Link>}
      </PageHeader>
      {cinema.verification_status !== "verified" && <Notice tone="warning" className="mt-6">This cinema is awaiting verification. Updates are saved as pending and become public — and trigger alerts — only after verification.</Notice>}

      <section aria-labelledby="perf" className="mt-8">
        <h2 id="perf" className="sr-only">Performance</h2>
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Followers" value={stats.followers} />
          <Stat label="With alerts on" value={stats.alertFollowers} />
          <Stat label="Showtimes" value={stats.showtimes} />
          <Stat label="Booking events" value={stats.events} />
          <Stat label="Alerts sent" value={stats.alertsSent} />
          <Stat label="Alerts failed" value={stats.alertsFailed} />
        </div>
      </section>

      <div className="mt-10 grid gap-6 lg:grid-cols-5">
        <section className="surface p-5 sm:p-6 lg:col-span-2" aria-labelledby="avail">
          <h2 id="avail" className="text-xl font-semibold">Add or update a show</h2>
          <p className="mt-1 text-sm text-muted">Switching a show to <strong>Bookings Open</strong> notifies followers. Only use links to your official booking page.</p>
          <div className="mt-5"><AvailabilityForm action={ownerAvailabilityAction} fixedCinemaId={cinema.id} /></div>
        </section>
        <section className="lg:col-span-3" aria-labelledby="shows">
          <h2 id="shows" className="mb-4 text-xl font-semibold">Upcoming shows</h2>
          <ShowtimeTable rows={shows} />
        </section>
      </div>

      <section className="surface mt-10 p-5 sm:p-6" aria-labelledby="info">
        <h2 id="info" className="text-xl font-semibold">Cinema information</h2>
        <p className="mt-1 text-sm text-muted">Changes to the name, address or booking link are re-verified before they go live.</p>
        <div className="mt-5"><CinemaForm action={update} cinema={cinema} /></div>
      </section>
    </>
  );
}
