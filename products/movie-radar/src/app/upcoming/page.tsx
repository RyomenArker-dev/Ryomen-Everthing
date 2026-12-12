import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/Card";
import { Poster } from "@/components/movie/Poster";
import { Countdown } from "@/components/movie/Countdown";
import { QuickAlertButton } from "@/components/movie/MovieActions";
import { EmptyState, Notice } from "@/components/ui/States";
import { DemoBadge } from "@/components/ui/Badge";
import { cn } from "@/components/ui/cn";
import { releaseLabel } from "@/components/movie/format";
import { getUpcoming } from "@/lib/tmdb/client";
import { GENRES, LANGUAGES, LANGUAGE_CODES, genreName, languageName } from "@/lib/constants";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb, isDbAvailable } from "@/lib/db";
import { getFollowedMovies } from "@/lib/db/repo/user";
import { getMoviesByIds } from "@/lib/db/repo/movies";

export const metadata: Metadata = {
  title: "Upcoming movie releases",
  description: "Upcoming Telugu, Hindi, English, Tamil, Malayalam and Kannada releases with countdowns and booking-open alerts for Visakhapatnam.",
  alternates: { canonical: "/upcoming" },
};

export default async function UpcomingPage({ searchParams }: { searchParams: Promise<{ lang?: string; genre?: string; page?: string }> }) {
  const sp = await searchParams;
  const lang = LANGUAGE_CODES.includes(sp.lang as never) ? sp.lang : undefined;
  const genre = GENRES.some((g) => String(g.id) === sp.genre) ? Number(sp.genre) : undefined;
  const page = Math.max(1, Math.min(50, Number(sp.page) || 1));
  const [result, user] = await Promise.all([getUpcoming({ language: lang, genreIds: genre ? [genre] : undefined, page }), getCurrentUser()]);

  let followed = new Set<number>();
  if (user && isDbAvailable()) {
    const { user: db } = await getDb();
    const follows = await getFollowedMovies(db, user.id);
    followed = new Set([...(await getMoviesByIds(db, follows.map((f) => f.movie_id))).values()].map((m) => m.tmdbId));
  }
  const href = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ lang, genre, ...o })) if (v !== undefined && v !== "") p.set(k, String(v));
    const s = p.toString();
    return s ? `/upcoming?${s}` : "/upcoming";
  };
  const chip = (active: boolean) => cn("shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ring-inset transition", active ? "bg-gold-400/15 text-gold-200 ring-gold-400/60" : "text-muted ring-line-strong hover:text-text");

  return (
    <div className="container-page">
      <PageHeader eyebrow="Release calendar" title="Upcoming releases" description="Countdowns appear only for confirmed release dates. Turn on alerts to hear the moment verified bookings open." />
      <nav aria-label="Filter by language" className="scroll-rail -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
        <Link href={href({ lang: undefined, page: undefined })} className={chip(!lang)} aria-current={!lang ? "true" : undefined}>All languages</Link>
        {LANGUAGES.map((l) => <Link key={l.code} href={href({ lang: l.code, page: undefined })} className={chip(lang === l.code)} aria-current={lang === l.code ? "true" : undefined}>{l.name}</Link>)}
      </nav>
      <nav aria-label="Filter by genre" className="scroll-rail -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-2">
        <Link href={href({ genre: undefined, page: undefined })} className={chip(!genre)}>All genres</Link>
        {GENRES.filter((g) => ![10770, 37, 99].includes(g.id)).map((g) => <Link key={g.id} href={href({ genre: g.id, page: undefined })} className={chip(genre === g.id)}>{g.name}</Link>)}
      </nav>

      <div className="mt-8">
        {result.source === "unavailable" ? (
          <Notice tone="warning">{result.error}</Notice>
        ) : result.items.length === 0 ? (
          <EmptyState icon="📅" title="No confirmed releases match" description="Try another language or genre." />
        ) : (
          <ol className="grid gap-4 md:grid-cols-2">
            {result.items.map((m) => (
              <li key={m.tmdbId} className="surface flex gap-4 p-4">
                <Link href={`/movie/${m.tmdbId}`} className="w-24 shrink-0 sm:w-28"><Poster path={m.posterPath} title={m.title} sizes="112px" /></Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex flex-wrap items-center gap-2">
                    {m.isDemo && <DemoBadge />}
                    <span className="text-xs font-bold uppercase tracking-wider text-subtle">{languageName(m.originalLanguage)}</span>
                  </div>
                  <h2 className="mt-1 font-sans text-lg font-bold leading-snug"><Link href={`/movie/${m.tmdbId}`} className="hover:text-gold-200">{m.title}</Link></h2>
                  <p className="text-sm text-muted">{m.genreIds.slice(0, 3).map(genreName).join(" · ")}</p>
                  <p className="mt-2 text-sm"><span className="text-muted">Release: </span><span className="font-semibold">{releaseLabel(m.releaseDate)}</span></p>
                  {m.releaseDate && <div className="mt-1"><Countdown date={m.releaseDate} compact /></div>}
                  <div className="mt-auto pt-3"><QuickAlertButton tmdbId={m.tmdbId} signedIn={Boolean(user)} initial={followed.has(m.tmdbId)} /></div>
                </div>
              </li>
            ))}
          </ol>
        )}
        {result.totalPages > 1 && (
          <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-4 text-sm">
            {page > 1 && <Link href={href({ page: page - 1 })} rel="prev" className="font-semibold text-gold-300 hover:underline">← Earlier</Link>}
            <span className="text-muted">Page {page} of {result.totalPages}</span>
            {page < result.totalPages && <Link href={href({ page: page + 1 })} rel="next" className="font-semibold text-gold-300 hover:underline">Later →</Link>}
          </nav>
        )}
      </div>
    </div>
  );
}
