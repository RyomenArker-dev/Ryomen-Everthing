import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { LinkButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Poster } from "@/components/movie/Poster";
import { Countdown } from "@/components/movie/Countdown";
import { WatchlistControls } from "@/components/watchlist/WatchlistItem";
import { daysUntil, metaLine, releaseLabel } from "@/components/movie/format";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { must } from "@/lib/db/types";
import { getWatchlist, type WatchlistEntry } from "@/lib/db/repo/user";
import { listCinemas } from "@/lib/db/repo/cinemas";
import { getNotificationPreferences } from "@/lib/notifications/consent";
import { getActiveCity } from "@/lib/city";
import type { ShowtimeRow } from "@/types/db";
import { NOT_CONNECTED_MESSAGE } from "@/lib/constants";

export const metadata: Metadata = { title: "Watchlist & alerts", robots: { index: false } };

function StatusLine({ shows }: { shows: ShowtimeRow[] }) {
  const open = new Set(shows.filter((s) => s.availability === "BOOKINGS_OPEN").map((s) => s.cinema_id)).size;
  if (open) return <Badge tone="success" dot>Bookings open at {open} cinema{open > 1 ? "s" : ""}</Badge>;
  if (shows.some((s) => s.availability === "SOLD_OUT")) return <Badge tone="danger">Sold out where listed</Badge>;
  if (shows.some((s) => s.availability === "NOT_YET_AVAILABLE" || s.availability === "UPCOMING")) return <Badge tone="signal">Listed — bookings not open yet</Badge>;
  return <Badge tone="muted">{NOT_CONNECTED_MESSAGE}</Badge>;
}

export default async function WatchlistPage() {
  const user = await requireUser("/watchlist");
  const { user: db, service } = await getDb();
  const city = await getActiveCity();
  const [entries, prefs, cinemas] = await Promise.all([getWatchlist(db, user.id), getNotificationPreferences(db, user.id), listCinemas(service, city.id)]);
  const today = new Date().toISOString().slice(0, 10);
  const shows = entries.length && cinemas.length
    ? (must(await service.from("showtimes").select("*").in("movie_id", entries.map((e) => e.movieId)).in("cinema_id", cinemas.map((c) => c.id)).eq("verification_status", "verified").gte("show_date", today), "watchlist shows") as ShowtimeRow[])
    : [];
  const whatsappVerified = Boolean(prefs?.whatsapp_phone_verified_at && prefs.whatsapp_enabled);
  const upcoming = entries.filter((e) => (daysUntil(e.movie.releaseDate) ?? 1) > 0);
  const released = entries.filter((e) => !upcoming.includes(e));
  const alerts = entries.filter((e) => e.follow).length;

  const Item = ({ e }: { e: WatchlistEntry }) => {
    const days = daysUntil(e.movie.releaseDate);
    return (
      <li className="surface grid gap-4 p-4 sm:grid-cols-[6.5rem_1fr]">
        <Link href={`/movie/${e.movie.tmdbId}`} className="w-24 sm:w-full"><Poster path={e.movie.posterPath} title={e.movie.title} sizes="104px" /></Link>
        <div className="min-w-0 space-y-3">
          <div>
            <h3 className="font-sans text-lg font-bold"><Link href={`/movie/${e.movie.tmdbId}`} className="hover:text-gold-200">{e.movie.title}</Link></h3>
            <p className="text-sm text-muted">{metaLine(e.movie)} · {releaseLabel(e.movie.releaseDate)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusLine shows={shows.filter((s) => s.movie_id === e.movieId)} />
            {e.follow ? <Badge tone="gold">🔔 Alerts: {e.follow.channels.join(" + ")}</Badge> : <Badge tone="muted">No alerts</Badge>}
            {days !== null && days > 0 && e.movie.releaseDate && <Countdown date={e.movie.releaseDate} compact />}
          </div>
          <WatchlistControls tmdbId={e.movie.tmdbId} onWatchlist={e.onWatchlist} follow={e.follow ? { channels: e.follow.channels, notifyBookings: e.follow.notify_bookings, notifyRelease: e.follow.notify_release } : null} whatsappVerified={whatsappVerified} />
        </div>
      </li>
    );
  };

  return (
    <div className="container-page max-w-5xl">
      <PageHeader eyebrow="Your list" title="Watchlist & ticket alerts" description={`${entries.length} movie${entries.length === 1 ? "" : "s"} saved · ${alerts} with alerts on · availability for ${city.name}`} />
      {entries.length === 0 ? (
        <EmptyState icon="＋" title="Your watchlist is empty" description="Save movies to track releases and get alerted when verified bookings open." action={<LinkButton href="/discover">Discover movies</LinkButton>} />
      ) : (
        <div className="space-y-12">
          {upcoming.length > 0 && (
            <section aria-labelledby="wl-upcoming">
              <h2 id="wl-upcoming" className="mb-4 text-2xl font-semibold">Upcoming</h2>
              <ul className="space-y-4">{upcoming.map((e) => <Item key={e.movieId} e={e} />)}</ul>
            </section>
          )}
          {released.length > 0 && (
            <section aria-labelledby="wl-released">
              <h2 id="wl-released" className="mb-4 text-2xl font-semibold">In cinemas &amp; released</h2>
              <ul className="space-y-4">{released.map((e) => <Item key={e.movieId} e={e} />)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
