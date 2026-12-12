import { Suspense } from "react";
import Link from "next/link";
import { SectionHeader } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { PosterSkeletonRow, Notice } from "@/components/ui/States";
import { MovieRail } from "@/components/movie/MovieCard";
import { SearchBox } from "@/components/layout/SearchBox";
import { Badge } from "@/components/ui/Badge";
import { discoverMovies, getNowPlaying, getTrending, getUpcoming } from "@/lib/tmdb/client";
import { getRecommendations } from "@/lib/recommendations/service";
import { getCurrentUser } from "@/lib/auth/session";
import { getActiveCity } from "@/lib/city";
import { getDb, isDbAvailable } from "@/lib/db";
import { bookableMovies, listCinemas, openingSoonMovies } from "@/lib/db/repo/cinemas";
import { rowToSummary } from "@/lib/db/repo/movies";
import { must } from "@/lib/db/types";
import type { MovieRow } from "@/types/db";
import type { CataloguePage } from "@/types/movie";
import { GENRES, NOT_CONNECTED_MESSAGE } from "@/lib/constants";

function CatalogueNotice({ page }: { page: CataloguePage }) {
  return page.source === "unavailable" ? <Notice tone="warning">{page.error ?? "Movie data is unavailable."}</Notice> : null;
}

async function TrendingRail() {
  const page = await getTrending();
  return page.source === "unavailable" ? <CatalogueNotice page={page} /> : <MovieRail movies={page.items} />;
}

async function TeluguRail() {
  const page = await discoverMovies({ language: "te", sort: "popularity" });
  return page.source === "unavailable" ? <CatalogueNotice page={page} /> : <MovieRail movies={page.items} emptyText="No Telugu titles right now." />;
}

async function UpcomingRail() {
  const page = await getUpcoming();
  return page.source === "unavailable" ? <CatalogueNotice page={page} /> : <MovieRail movies={page.items} emptyText="No confirmed upcoming releases yet." />;
}

async function GenreRail({ genreId }: { genreId: number }) {
  const page = await discoverMovies({ genreIds: [genreId], sort: "popularity" });
  return <MovieRail movies={page.items} />;
}

async function ForYou() {
  if (!isDbAvailable()) return null;
  const [user, city] = await Promise.all([getCurrentUser(), getActiveCity()]);
  const { service } = await getDb();
  const recs = await getRecommendations(service, user?.id ?? null, city.primary_language, 14);
  const reasons = Object.fromEntries(recs.items.map((r) => [r.movie.tmdbId, r.explanation]));
  return (
    <section className="container-page mt-16" aria-labelledby="for-you">
      <SectionHeader
        id="for-you"
        eyebrow="Movie DNA"
        title={user ? "Recommended for you" : "Start with these"}
        description={user && !recs.coldStart ? "Ranked from your favourite genres, languages and people — each pick says why." : "Popular picks while we learn your taste. Build your Movie DNA for personal recommendations."}
        action={<LinkButton href={user ? "/dna" : "/signup?next=/dna"} variant="secondary" size="sm">{user && !recs.coldStart ? "Edit Movie DNA" : "Build my Movie DNA"}</LinkButton>}
      />
      <MovieRail movies={recs.items.map((r) => r.movie)} reasons={reasons} emptyText="Recommendations are unavailable right now." />
    </section>
  );
}

async function BookingSections() {
  if (!isDbAvailable()) return null;
  const city = await getActiveCity();
  const { service } = await getDb();
  const [bookable, soon, cinemas] = await Promise.all([bookableMovies(service, city.id), openingSoonMovies(service, city.id), listCinemas(service, city.id)]);
  return (
    <>
      <section className="container-page mt-16" aria-labelledby="open-now">
        <SectionHeader id="open-now" eyebrow={`Live in ${city.name}`} title="Bookings open now" description="Only availability confirmed by a verified cinema or authorised source appears here." action={<LinkButton href="/discover?bookable=1" variant="ghost" size="sm">See all →</LinkButton>} />
        {bookable.length ? (
          <MovieRail movies={bookable.map((b) => b.movie)} reasons={Object.fromEntries(bookable.map((b) => [b.movie.tmdbId, `Open at ${b.cinemaCount} cinema${b.cinemaCount > 1 ? "s" : ""}`]))} />
        ) : (
          <Notice tone="info">{NOT_CONNECTED_MESSAGE} Follow a movie and we&apos;ll tell you the moment a verified source reports open bookings.</Notice>
        )}
      </section>
      <section className="container-page mt-16" aria-labelledby="opening-soon">
        <SectionHeader id="opening-soon" eyebrow="Ticket Radar" title="Opening bookings soon" description="Cinemas have listed these but tickets aren't on sale yet. Turn on alerts to be first in line." />
        <MovieRail movies={soon} emptyText="No cinemas have announced upcoming bookings yet." />
      </section>
      <section className="container-page mt-16" aria-labelledby="cinemas-highlight">
        <SectionHeader id="cinemas-highlight" eyebrow="Local cinemas" title={`Cinemas in ${city.name}`} action={<LinkButton href="/cinemas" variant="ghost" size="sm">Cinema directory →</LinkButton>} />
        {cinemas.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cinemas.slice(0, 6).map((c) => (
              <li key={c.id}>
                <Link href={`/cinemas/${c.slug}`} className="surface group flex h-full flex-col p-5 transition hover:ring-1 hover:ring-gold-400/40">
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-display text-lg font-semibold group-hover:text-gold-200">{c.name}</span>
                    <Badge tone="success">Verified</Badge>
                  </span>
                  <span className="mt-1 text-sm text-muted">{c.locality ?? c.address}</span>
                  {c.amenities.length > 0 && <span className="mt-3 text-xs text-subtle">{c.amenities.slice(0, 3).join(" · ")}</span>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Notice tone="info">No verified cinemas yet. Cinema owners can <Link className="font-semibold underline" href="/owner">register here</Link>.</Notice>
        )}
      </section>
    </>
  );
}

async function RecentlyAdded() {
  if (!isDbAvailable()) return null;
  const { service } = await getDb();
  const rows = must(await service.from("movies").select("*").order("created_at", { ascending: false }).limit(14), "recent movies") as MovieRow[];
  const movies = rows.length >= 4 ? rows.map((r) => rowToSummary(r)) : (await getNowPlaying()).items;
  return <MovieRail movies={movies} />;
}

export default async function HomePage() {
  const city = await getActiveCity();
  const collections = [GENRES.find((g) => g.id === 53)!, GENRES.find((g) => g.id === 28)!, GENRES.find((g) => g.id === 10751)!, GENRES.find((g) => g.id === 35)!];
  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
          <div className="absolute -right-40 -top-40 h-[38rem] w-[38rem] rounded-full border border-gold-400/10" />
          <div className="absolute -right-20 -top-20 h-[26rem] w-[26rem] rounded-full border border-gold-400/15" />
          <div className="absolute right-0 top-0 h-[14rem] w-[14rem] rounded-full border border-gold-400/20" />
          <div className="absolute -right-40 -top-40 h-[38rem] w-[38rem] animate-radar rounded-full" style={{ background: "conic-gradient(from 0deg, rgba(232,176,75,0.22), transparent 18%)" }} />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink-900 to-transparent" />
        </div>
        <div className="container-page grid gap-10 py-16 sm:py-24 lg:grid-cols-[1.25fr_1fr] lg:items-center">
          <div className="animate-fade-up">
            <p className="eyebrow mb-4 inline-flex items-center gap-2">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping-slow rounded-full bg-gold-400" /><span className="relative inline-flex h-2 w-2 rounded-full bg-gold-400" /></span>
              Now scanning {city.name}
            </p>
            <h1 className="text-balance text-[2.6rem] font-semibold leading-[1.05] sm:text-6xl lg:text-7xl">
              Never miss a movie.<br />
              <span className="bg-gradient-to-r from-gold-200 via-gold-400 to-gold-500 bg-clip-text text-transparent">Never miss a ticket.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted">
              Personalised picks across Telugu, Hindi, English, Tamil, Malayalam and Kannada cinema — and an instant WhatsApp or email alert when verified bookings open near you.
            </p>
            <SearchBox className="mt-8 max-w-lg" />
            <div className="mt-6 flex flex-wrap gap-3">
              <LinkButton href="/signup?next=/dna" size="lg">Build my Movie DNA</LinkButton>
              <LinkButton href="/upcoming" variant="secondary" size="lg">See what&apos;s coming</LinkButton>
            </div>
          </div>
          <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1" aria-label="How Movie Radar works">
            {[
              ["01", "Tell us your taste", "Genres, languages, actors and directors you love."],
              ["02", "Follow movies & cinemas", "Choose WhatsApp, email or both — with explicit consent."],
              ["03", "Get the verified alert", "Only when a verified booking source reports tickets are live."],
            ].map(([n, t, d]) => (
              <li key={n} className="surface flex gap-4 p-4 sm:p-5">
                <span className="font-display text-2xl font-semibold text-gold-400">{n}</span>
                <span>
                  <span className="block font-bold text-text">{t}</span>
                  <span className="mt-0.5 block text-sm text-muted">{d}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Suspense fallback={<div className="container-page mt-16"><PosterSkeletonRow /></div>}>
        <ForYou />
      </Suspense>

      <section className="container-page mt-16" aria-labelledby="trending">
        <SectionHeader id="trending" eyebrow="This week" title="Trending now" action={<LinkButton href="/discover?sort=popularity" variant="ghost" size="sm">Discover →</LinkButton>} />
        <Suspense fallback={<PosterSkeletonRow />}><TrendingRail /></Suspense>
      </section>

      <Suspense fallback={<div className="container-page mt-16"><PosterSkeletonRow /></div>}>
        <BookingSections />
      </Suspense>

      <section className="container-page mt-16" aria-labelledby="telugu">
        <SectionHeader id="telugu" eyebrow="తెలుగు" title="Popular Telugu movies" action={<LinkButton href="/discover?lang=te" variant="ghost" size="sm">All Telugu →</LinkButton>} />
        <Suspense fallback={<PosterSkeletonRow />}><TeluguRail /></Suspense>
      </section>

      <section className="container-page mt-16" aria-labelledby="upcoming">
        <SectionHeader id="upcoming" eyebrow="Coming soon" title="Upcoming releases" action={<LinkButton href="/upcoming" variant="ghost" size="sm">Release calendar →</LinkButton>} />
        <Suspense fallback={<PosterSkeletonRow />}><UpcomingRail /></Suspense>
      </section>

      <section className="container-page mt-16" aria-labelledby="recent">
        <SectionHeader id="recent" eyebrow="On the radar" title="Recently added" description="Movies Movie Radar has started tracking for local availability." />
        <Suspense fallback={<PosterSkeletonRow />}><RecentlyAdded /></Suspense>
      </section>

      {collections.map((g) => (
        <section key={g.id} className="container-page mt-16" aria-labelledby={`genre-${g.id}`}>
          <SectionHeader id={`genre-${g.id}`} eyebrow="Collection" title={`${g.name} picks`} action={<LinkButton href={`/discover?genre=${g.id}`} variant="ghost" size="sm">More {g.name.toLowerCase()} →</LinkButton>} />
          <Suspense fallback={<PosterSkeletonRow />}><GenreRail genreId={g.id} /></Suspense>
        </section>
      ))}

      <section className="container-page mt-20">
        <div className="surface relative overflow-hidden p-8 sm:p-12">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-gold-400/10 blur-3xl" aria-hidden />
          <p className="eyebrow">For cinema owners</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold sm:text-4xl">Tell your audience the moment tickets go live.</h2>
          <p className="mt-3 max-w-2xl text-muted">Register your cinema, update showtimes and bookings yourself, and reach followers on WhatsApp and email.</p>
          <LinkButton href="/owner" className="mt-6">Open the owner portal</LinkButton>
        </div>
      </section>
    </>
  );
}
