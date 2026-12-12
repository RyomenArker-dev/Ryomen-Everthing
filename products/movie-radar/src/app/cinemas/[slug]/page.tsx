import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { cache } from "react";
import { Badge } from "@/components/ui/Badge";
import { Notice } from "@/components/ui/States";
import { Poster } from "@/components/movie/Poster";
import { AvailabilityBadge } from "@/components/movie/AvailabilityBadge";
import { CinemaFollowButton } from "@/components/cinema/CinemaFollowButton";
import { mapLink } from "@/components/cinema/CinemaCard";
import { dateLabel, timeLabel } from "@/components/movie/format";
import { getDb, isDbAvailable } from "@/lib/db";
import { availabilityForCinema, getCinemaBySlug } from "@/lib/db/repo/cinemas";
import { getFollowedCinemas } from "@/lib/db/repo/user";
import { getCurrentUser } from "@/lib/auth/session";
import { NOT_CONNECTED_MESSAGE } from "@/lib/constants";

const load = cache(async (slug: string) => {
  if (!isDbAvailable() || !/^[a-z0-9-]{2,80}$/.test(slug)) return null;
  const { service } = await getDb();
  const c = await getCinemaBySlug(service, slug);
  return c && c.verification_status === "verified" ? c : null;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await load((await params).slug);
  if (!c) return { title: "Cinema not found" };
  return { title: `${c.name} — showtimes & bookings`, description: `Verified showtimes and booking availability at ${c.name}, ${c.address}.`, alternates: { canonical: `/cinemas/${c.slug}` } };
}

export default async function CinemaPage({ params }: { params: Promise<{ slug: string }> }) {
  const cinema = await load((await params).slug);
  if (!cinema) notFound();
  const { service, user: userDb } = await getDb();
  const user = await getCurrentUser();
  const shows = await availabilityForCinema(service, cinema);
  const follow = user ? (await getFollowedCinemas(userDb, user.id)).find((f) => f.cinema_id === cinema.id) : undefined;
  const byMovie = new Map<number, typeof shows>();
  for (const s of shows) if (s.movie) byMovie.set(s.movie.tmdbId, [...(byMovie.get(s.movie.tmdbId) ?? []), s]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "MovieTheater",
    name: cinema.name,
    address: { "@type": "PostalAddress", streetAddress: cinema.address, addressLocality: "Visakhapatnam", addressRegion: "Andhra Pradesh", postalCode: cinema.postal_code ?? undefined, addressCountry: "IN" },
    ...(cinema.latitude !== null && cinema.longitude !== null ? { geo: { "@type": "GeoCoordinates", latitude: cinema.latitude, longitude: cinema.longitude } } : {}),
    ...(cinema.screens ? { screenCount: cinema.screens } : {}),
    url: cinema.website_url ?? undefined,
  };

  return (
    <div className="container-page">
      {!cinema.slug.startsWith("demo-") && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      <nav aria-label="Breadcrumb" className="pt-8 text-sm text-muted"><Link href="/cinemas" className="hover:text-text">Cinemas</Link> / <span className="text-text">{cinema.name}</span></nav>
      <header className="grid gap-6 py-8 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <div className="flex flex-wrap gap-2"><Badge tone="success">Verified cinema</Badge>{cinema.screens && <Badge tone="muted">{cinema.screens} screens</Badge>}</div>
          <h1 className="mt-3 text-4xl font-semibold sm:text-5xl">{cinema.name}</h1>
          <address className="mt-3 not-italic text-muted">{cinema.address}{cinema.postal_code ? ` — ${cinema.postal_code}` : ""}</address>
          {cinema.amenities.length > 0 && <p className="mt-2 text-sm text-subtle">{cinema.amenities.join(" · ")}</p>}
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <a href={mapLink(cinema)} target="_blank" rel="noopener noreferrer" className="font-semibold text-gold-300 hover:underline">Open in Maps ↗</a>
            {cinema.website_url && <a href={cinema.website_url} target="_blank" rel="noopener noreferrer" className="text-muted hover:text-text">Website ↗</a>}
            {cinema.official_booking_url && <a href={cinema.official_booking_url} target="_blank" rel="noopener noreferrer nofollow" className="text-muted hover:text-text">Official booking page ↗</a>}
          </div>
        </div>
        <CinemaFollowButton cinemaId={cinema.id} slug={cinema.slug} signedIn={Boolean(user)} initial={Boolean(follow)} initialNotify={follow?.notify_new_bookings} />
      </header>

      <section aria-labelledby="now-showing">
        <h2 id="now-showing" className="mb-5 text-2xl font-semibold">Movies &amp; showtimes</h2>
        {byMovie.size === 0 ? (
          <Notice tone="info">{NOT_CONNECTED_MESSAGE} Follow this cinema to be alerted when it opens bookings.</Notice>
        ) : (
          <ul className="space-y-4">
            {[...byMovie.values()].map((list) => {
              const m = list[0].movie!;
              return (
                <li key={m.tmdbId} className="surface grid gap-4 p-4 sm:grid-cols-[6rem_1fr]">
                  <Link href={`/movie/${m.tmdbId}`} className="hidden sm:block"><Poster path={m.posterPath} title={m.title} sizes="96px" /></Link>
                  <div>
                    <h3 className="font-sans text-lg font-bold"><Link href={`/movie/${m.tmdbId}`} className="hover:text-gold-200">{m.title}</Link></h3>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {list.map(({ showtime: s }) => (
                        <li key={s.id} className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-inset ring-line">
                          <span className="text-sm"><span className="font-semibold">{dateLabel(s.show_date)}</span> · {timeLabel(s.show_time)}</span>
                          <AvailabilityBadge status={s.availability} />
                          {s.availability === "BOOKINGS_OPEN" && s.booking_url && <a href={s.booking_url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm font-semibold text-gold-300 hover:underline">Book ↗</a>}
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
