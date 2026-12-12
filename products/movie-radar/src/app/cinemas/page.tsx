import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { LinkButton } from "@/components/ui/Button";
import { CinemaCard } from "@/components/cinema/CinemaCard";
import { getActiveCity } from "@/lib/city";
import { getDb, isDbAvailable } from "@/lib/db";
import { must } from "@/lib/db/types";
import { listCinemas } from "@/lib/db/repo/cinemas";
import { getFollowedCinemas } from "@/lib/db/repo/user";
import { getCurrentUser } from "@/lib/auth/session";
import type { ShowtimeRow } from "@/types/db";

export const metadata: Metadata = {
  title: "Cinemas in Visakhapatnam",
  description: "Verified cinemas in Visakhapatnam with addresses, maps, movies showing and booking availability.",
  alternates: { canonical: "/cinemas" },
};

export default async function CinemasPage() {
  const city = await getActiveCity();
  if (!isDbAvailable()) return <div className="container-page py-16"><EmptyState title="Cinema directory unavailable" description="The database isn't configured." /></div>;
  const { service, user: userDb } = await getDb();
  const user = await getCurrentUser();
  const cinemas = await listCinemas(service, city.id);
  const today = new Date().toISOString().slice(0, 10);
  const open = cinemas.length
    ? (must(await service.from("showtimes").select("cinema_id, movie_id").eq("availability", "BOOKINGS_OPEN").eq("verification_status", "verified").gte("show_date", today).in("cinema_id", cinemas.map((c) => c.id)), "open") as Pick<ShowtimeRow, "cinema_id" | "movie_id">[])
    : [];
  const followed = user ? new Set((await getFollowedCinemas(userDb, user.id)).map((f) => f.cinema_id)) : new Set<string>();
  const openCount = (id: string) => new Set(open.filter((o) => o.cinema_id === id).map((o) => o.movie_id)).size;

  return (
    <div className="container-page">
      <PageHeader eyebrow={city.name} title="Cinema directory" description="Only cinemas whose details our team has verified are listed. Showtimes appear only when a verified source provides them." />
      {cinemas.length === 0 ? (
        <EmptyState icon="🎞" title="No verified cinemas yet" description="We're onboarding cinemas in Visakhapatnam. Own or manage one?" action={<LinkButton href="/owner">Register your cinema</LinkButton>} />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {cinemas.map((c) => <li key={c.id}><CinemaCard cinema={c} openCount={openCount(c.id)} following={followed.has(c.id)} /></li>)}
        </ul>
      )}
      <p className="mt-10 text-sm text-muted">Missing a cinema? <Link href="/owner" className="font-semibold text-gold-300 hover:underline">Cinema owners can register here</Link>.</p>
    </div>
  );
}
