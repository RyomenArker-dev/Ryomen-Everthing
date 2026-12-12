import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SectionHeader, Stat } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { Notice, PosterSkeletonRow } from "@/components/ui/States";
import { Badge } from "@/components/ui/Badge";
import { MovieRail } from "@/components/movie/MovieCard";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getFollowedCinemas, getMovieDna, getWatchlist, notificationHistory } from "@/lib/db/repo/user";
import { getCinema } from "@/lib/db/repo/cinemas";
import { getRecommendations } from "@/lib/recommendations/service";
import { getActiveCity } from "@/lib/city";
import { genreName, languageName } from "@/lib/constants";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

async function Recommendations({ userId }: { userId: string }) {
  const { service } = await getDb();
  const city = await getActiveCity();
  const recs = await getRecommendations(service, userId, city.primary_language, 16);
  return <MovieRail movies={recs.items.map((r) => r.movie)} reasons={Object.fromEntries(recs.items.map((r) => [r.movie.tmdbId, r.explanation]))} emptyText="No recommendations available right now." />;
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ welcome?: string; error?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/dashboard");
  const { user: db, service } = await getDb();
  const [dna, watchlist, cinemaFollows, history] = await Promise.all([getMovieDna(db, user.id), getWatchlist(db, user.id), getFollowedCinemas(db, user.id), notificationHistory(db, user.id, 5)]);
  const cinemas = (await Promise.all(cinemaFollows.map((f) => getCinema(service, f.cinema_id)))).filter(Boolean);
  const alerts = watchlist.filter((w) => w.follow).length;

  return (
    <div className="space-y-12">
      {sp.welcome && <Notice tone="success">Your Movie DNA is saved — here are your first personalised picks.</Notice>}
      {sp.error === "forbidden" && <Notice tone="danger">You don&apos;t have access to that area.</Notice>}
      {!user.emailVerified && <Notice tone="warning">Please confirm your email address — we only send alerts to verified addresses.</Notice>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Watchlist" value={watchlist.filter((w) => w.onWatchlist).length} />
        <Stat label="Ticket alerts on" value={alerts} />
        <Stat label="Cinemas followed" value={cinemas.length} />
        <Stat label="Notifications" value={history.length ? `${history.length}+` : 0} hint="recent" />
      </div>

      <section aria-labelledby="recs">
        <SectionHeader id="recs" eyebrow="Movie DNA" title="Recommended for you" action={<LinkButton href="/dna" variant="secondary" size="sm">Edit Movie DNA</LinkButton>} />
        {!dna.onboardingCompleted && <Notice tone="info" className="mb-5">You haven&apos;t set up your Movie DNA yet, so these are popular picks. <Link href="/dna" className="font-semibold underline">Set it up in 1 minute</Link>.</Notice>}
        <Suspense fallback={<PosterSkeletonRow />}><Recommendations userId={user.id} /></Suspense>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="surface p-5 sm:p-6" aria-labelledby="dna-summary">
          <h2 id="dna-summary" className="text-xl font-semibold">Your Movie DNA</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div><dt className="text-subtle">Languages</dt><dd>{dna.languages.map(languageName).join(", ") || "—"}</dd></div>
            <div><dt className="text-subtle">Genres</dt><dd>{dna.genreIds.map(genreName).join(", ") || "—"}</dd></div>
            <div><dt className="text-subtle">People</dt><dd>{[...dna.actors, ...dna.directors].map((p) => p.name).join(", ") || "—"}</dd></div>
            <div><dt className="text-subtle">Interests</dt><dd>{dna.interests.join(", ") || "—"}</dd></div>
          </dl>
          <Link href="/dna" className="mt-4 inline-block text-sm font-semibold text-gold-300 hover:underline">Edit →</Link>
        </section>
        <section className="surface p-5 sm:p-6" aria-labelledby="followed-cinemas">
          <h2 id="followed-cinemas" className="text-xl font-semibold">Followed cinemas</h2>
          {cinemas.length ? (
            <ul className="mt-4 space-y-2.5">
              {cinemas.map((c) => <li key={c!.id}><Link href={`/cinemas/${c!.slug}`} className="text-sm font-semibold hover:text-gold-200">{c!.name}</Link>{cinemaFollows.find((f) => f.cinema_id === c!.id)?.notify_new_bookings && <Badge tone="gold" className="ml-2">alerts</Badge>}</li>)}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">You don&apos;t follow any cinemas yet.</p>
          )}
          <Link href="/cinemas" className="mt-4 inline-block text-sm font-semibold text-gold-300 hover:underline">Browse cinemas →</Link>
        </section>
        <section className="surface p-5 sm:p-6" aria-labelledby="recent-notifications">
          <h2 id="recent-notifications" className="text-xl font-semibold">Recent notifications</h2>
          {history.length ? (
            <ul className="mt-4 space-y-2.5 text-sm">
              {history.map((h) => <li key={h.id} className="flex justify-between gap-2"><span className="truncate">{h.subject ?? h.template.replace(/_/g, " ")}</span><span className="shrink-0 text-xs text-muted">{h.channel} · {h.status}</span></li>)}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">Nothing yet. Alerts you receive will appear here.</p>
          )}
          <Link href="/dashboard/notifications" className="mt-4 inline-block text-sm font-semibold text-gold-300 hover:underline">Settings & history →</Link>
        </section>
      </div>
    </div>
  );
}
