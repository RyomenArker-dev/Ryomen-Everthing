import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { cache } from "react";
import { getMovieDetails } from "@/lib/tmdb/client";
import { tmdbImage } from "@/lib/images";
import { Backdrop, Poster } from "@/components/movie/Poster";
import { MovieRail } from "@/components/movie/MovieCard";
import { AvailabilityBadge } from "@/components/movie/AvailabilityBadge";
import { AlertPanel, WatchlistButton, type FollowState } from "@/components/movie/MovieActions";
import { Countdown } from "@/components/movie/Countdown";
import { Trailer } from "@/components/movie/Trailer";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import { SectionHeader } from "@/components/ui/Card";
import { ErrorState, Notice } from "@/components/ui/States";
import { dateLabel, daysUntil, releaseLabel, runtimeLabel, timeLabel } from "@/components/movie/format";
import { getCurrentUser } from "@/lib/auth/session";
import { getActiveCity } from "@/lib/city";
import { getDb, isDbAvailable } from "@/lib/db";
import { getMovieRowByTmdbId } from "@/lib/db/repo/movies";
import { availabilityForMovie } from "@/lib/db/repo/cinemas";
import { getFollow, watchlistMovieIds } from "@/lib/db/repo/user";
import { getNotificationPreferences } from "@/lib/notifications/consent";
import { languageName, NOT_CONNECTED_MESSAGE } from "@/lib/constants";

const load = cache(async (id: string) => {
  const tmdbId = Number(id);
  return getMovieDetails(Number.isInteger(tmdbId) ? tmdbId : -1);
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const r = await load(id);
  if (!r.movie) return { title: "Movie not found" };
  const m = r.movie;
  const description = (m.overview || `${m.title} — cast, trailer and ticket availability in Visakhapatnam.`).slice(0, 160);
  const image = tmdbImage(m.backdropPath, "w1280") ?? tmdbImage(m.posterPath, "w780");
  return {
    title: `${m.title}${m.releaseDate ? ` (${m.releaseDate.slice(0, 4)})` : ""}`,
    description,
    alternates: { canonical: `/movie/${m.tmdbId}` },
    openGraph: { type: "video.movie", title: m.title, description, images: image ? [{ url: image }] : undefined },
    robots: m.isDemo ? { index: false } : undefined,
  };
}

export default async function MoviePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await load(id);
  if (result.source === "not_found") notFound();
  if (!result.movie) {
    return (
      <div className="container-page py-16">
        <ErrorState title="Movie details are unavailable" description={result.error ?? "Movie data isn't configured yet."} />
      </div>
    );
  }
  const m = result.movie;
  const [user, city] = await Promise.all([getCurrentUser(), getActiveCity()]);

  let availability: Awaited<ReturnType<typeof availabilityForMovie>> = [];
  let inWatchlist = false;
  let follow: FollowState | null = null;
  let whatsappVerified = false;
  if (isDbAvailable()) {
    const { service, user: userDb } = await getDb();
    const row = await getMovieRowByTmdbId(service, m.tmdbId);
    if (row) availability = await availabilityForMovie(service, row.id, city.id);
    if (user) {
      const prefs = await getNotificationPreferences(userDb, user.id);
      whatsappVerified = Boolean(prefs?.whatsapp_phone_verified_at && prefs.whatsapp_enabled);
      if (row) {
        inWatchlist = (await watchlistMovieIds(userDb, user.id)).includes(row.id);
        const f = await getFollow(userDb, user.id, row.id);
        if (f?.is_active) follow = { channels: f.channels, notifyBookings: f.notify_bookings, notifyRelease: f.notify_release };
      }
    }
  }

  const days = daysUntil(m.releaseDate);
  const upcoming = days !== null && days > 0;
  const open = availability.filter((a) => a.showtime.availability === "BOOKINGS_OPEN");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Movie",
    name: m.title,
    ...(m.originalTitle ? { alternateName: m.originalTitle } : {}),
    description: m.overview || undefined,
    datePublished: m.releaseDate ?? undefined,
    image: tmdbImage(m.posterPath, "w500") ?? undefined,
    inLanguage: m.originalLanguage ?? undefined,
    genre: m.genres.map((g) => g.name),
    director: m.directors.map((d) => ({ "@type": "Person", name: d.name })),
    actor: m.cast.slice(0, 5).map((c) => ({ "@type": "Person", name: c.name })),
    ...(m.runtimeMinutes ? { duration: `PT${m.runtimeMinutes}M` } : {}),
  };

  return (
    <article>
      {!m.isDemo && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      <section className="relative isolate border-b border-line">
        <Backdrop path={m.backdropPath} title={m.title} />
        <div className="container-page grid gap-8 py-10 sm:py-14 md:grid-cols-[14rem_1fr] lg:grid-cols-[17rem_1fr]">
          <Poster path={m.posterPath} title={m.title} size="w500" priority className="mx-auto w-48 shadow-2xl ring-1 ring-line-strong md:w-full" sizes="(max-width: 768px) 12rem, 17rem" />
          <div className="animate-fade-up">
            <div className="flex flex-wrap gap-2">
              {m.isDemo && <DemoBadge />}
              {upcoming ? <Badge tone="signal">Upcoming</Badge> : open.length ? <Badge tone="success" dot>Bookings open in {city.name}</Badge> : null}
              {m.certification && <Badge tone="muted">{m.certification}</Badge>}
            </div>
            <h1 className="mt-4 text-balance text-4xl font-semibold sm:text-5xl">{m.title}</h1>
            {m.originalTitle && <p className="mt-2 text-muted">Original title: <span lang={m.originalLanguage ?? undefined}>{m.originalTitle}</span></p>}
            {m.tagline && <p className="mt-3 font-display text-lg italic text-gold-200">“{m.tagline}”</p>}
            <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <div><dt className="sr-only">Release date</dt><dd className="text-text">{releaseLabel(m.releaseDate)}</dd></div>
              {runtimeLabel(m.runtimeMinutes) && <div><dt className="sr-only">Runtime</dt><dd className="text-text">{runtimeLabel(m.runtimeMinutes)}</dd></div>}
              <div><dt className="sr-only">Languages</dt><dd className="text-text">{[...new Set([m.originalLanguage, ...m.spokenLanguages].filter(Boolean))].map((l) => languageName(l)).join(", ") || "Unknown"}</dd></div>
              {m.directors.length > 0 && <div><dt className="inline text-muted">Director </dt><dd className="inline text-text">{m.directors.map((d) => d.name).join(", ")}</dd></div>}
            </dl>
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Genres">
              {m.genres.map((g) => <li key={g.id}><Link href={`/discover?genre=${g.id}`} className="rounded-full bg-white/[0.06] px-3 py-1 text-xs font-semibold text-muted ring-1 ring-inset ring-line hover:text-text">{g.name}</Link></li>)}
            </ul>
            {m.voteAverage !== null ? (
              <p className="mt-5 text-sm">
                <span className="font-display text-2xl font-semibold text-gold-300">★ {m.voteAverage.toFixed(1)}</span>
                <span className="text-muted"> / 10 · TMDB user score from {m.voteCount.toLocaleString("en-IN")} votes</span>
              </p>
            ) : (
              <p className="mt-5 text-sm text-muted">Not enough ratings yet.</p>
            )}
            {upcoming && m.releaseDate && (
              <div className="mt-6">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-subtle">Releases in</p>
                <Countdown date={m.releaseDate} />
              </div>
            )}
            <div className="mt-7 flex flex-wrap gap-3">
              <WatchlistButton tmdbId={m.tmdbId} initial={inWatchlist} signedIn={Boolean(user)} />
              <a href="#availability" className="inline-flex h-11 items-center rounded-full px-5 text-[0.95rem] font-semibold text-muted hover:bg-white/[0.05] hover:text-text">Showtimes in {city.name} ↓</a>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page mt-10 grid gap-10 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-12">
          <section aria-labelledby="synopsis">
            <h2 id="synopsis" className="text-2xl font-semibold">Synopsis</h2>
            <p className="mt-3 max-w-3xl leading-relaxed text-muted">{m.overview || "No synopsis is available yet."}</p>
          </section>

          {m.trailers[0] && (
            <section aria-labelledby="trailer">
              <h2 id="trailer" className="mb-4 text-2xl font-semibold">Trailer</h2>
              <Trailer youtubeKey={m.trailers[0].key} title={m.title} />
            </section>
          )}

          <section id="availability" aria-labelledby="availability-heading" className="scroll-mt-24">
            <SectionHeader id="availability-heading" eyebrow="Ticket Radar" title={`Showtimes in ${city.name}`} description="Verified availability only. Booking happens on the cinema's own booking page." />
            {availability.length === 0 ? (
              <Notice tone="info">{NOT_CONNECTED_MESSAGE} {upcoming ? "Turn on alerts and we'll tell you when bookings open." : "Turn on alerts to hear when a verified cinema lists this movie."}</Notice>
            ) : (
              <div className="surface overflow-hidden">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Verified showtimes and booking availability</caption>
                  <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-subtle">
                    <tr><th scope="col" className="px-4 py-3">Cinema</th><th scope="col" className="px-4 py-3">When</th><th scope="col" className="px-4 py-3">Status</th><th scope="col" className="px-4 py-3"><span className="sr-only">Booking</span></th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {availability.map(({ showtime: s, cinema: c }) => (
                      <tr key={s.id} className="align-top">
                        <td className="px-4 py-3"><Link href={`/cinemas/${c.slug}`} className="font-semibold hover:text-gold-200">{c.name}</Link><div className="text-xs text-muted">{c.locality}</div></td>
                        <td className="px-4 py-3 text-muted">{dateLabel(s.show_date)}<br />{timeLabel(s.show_time)}{s.format ? ` · ${s.format}` : ""}</td>
                        <td className="px-4 py-3"><AvailabilityBadge status={s.availability} /><div className="mt-1 text-[0.7rem] text-subtle">Checked {new Date(s.last_checked_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</div></td>
                        <td className="px-4 py-3 text-right">
                          {s.availability === "BOOKINGS_OPEN" && s.booking_url ? (
                            <a href={s.booking_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex h-9 items-center rounded-full bg-gold-400 px-4 text-sm font-semibold text-ink-950 hover:bg-gold-300">Book ↗</a>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {(m.cast.length > 0 || m.crew.length > 0) && (
            <section aria-labelledby="cast">
              <h2 id="cast" className="mb-4 text-2xl font-semibold">Cast &amp; crew</h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {[...m.directors, ...m.cast, ...m.crew.filter((c) => !m.directors.some((d) => d.tmdbId === c.tmdbId))].slice(0, 16).map((p, i) => (
                  <li key={`${p.tmdbId}-${i}`} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-inset ring-line">
                    {tmdbImage(p.profilePath, "w185") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={tmdbImage(p.profilePath, "w185")!} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink-700 font-display text-lg text-gold-300" aria-hidden>{p.name.slice(0, 1)}</span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{p.name}</span>
                      <span className="block truncate text-xs text-muted">{p.role}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <AlertPanel tmdbId={m.tmdbId} title={m.title} signedIn={Boolean(user)} initial={follow} whatsappVerified={whatsappVerified} isUpcoming={upcoming} cityName={city.name} />
          <p className="px-1 text-xs text-subtle">Metadata and ratings from TMDB. Availability from verified cinemas and authorised sources only — Movie Radar never guesses.</p>
        </aside>
      </div>

      {m.similar.length > 0 && (
        <section className="container-page mt-16" aria-labelledby="similar">
          <SectionHeader id="similar" eyebrow="More like this" title="Similar movies" />
          <MovieRail movies={m.similar} />
        </section>
      )}
    </article>
  );
}
