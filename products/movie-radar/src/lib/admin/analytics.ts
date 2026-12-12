import "server-only";
import type { Db } from "@/lib/db/types";
import { must } from "@/lib/db/types";
import { getMoviesByIds } from "@/lib/db/repo/movies";
import { genreName, languageName } from "@/lib/constants";

/**
 * Admin analytics computed from real rows only. Aggregation happens in the
 * app for simplicity; at larger scale move these into SQL views or RPCs.
 */
const MAX_ROWS = 20_000;
const DAY = 86_400_000;

export interface Ranked { label: string; value: number; href?: string }

function rank<T>(rows: T[], key: (r: T) => string | string[] | null | undefined, top = 8): [string, number][] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const k = key(r);
    for (const v of Array.isArray(k) ? k : k ? [k] : []) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, top);
}

async function count(q: PromiseLike<{ count: number | null }>) {
  return (await q).count ?? 0;
}

export async function adminAnalytics(db: Db) {
  const since7 = new Date(Date.now() - 7 * DAY).toISOString();
  const since30 = new Date(Date.now() - 30 * DAY).toISOString();
  const head = { count: "exact" as const, head: true };

  const [registered, active7, new30, follows, watchlist, prefs, langs, cinemaFollows, logs, ownersPending, ownersApproved, ownerUpdates, whatsappVerified] = await Promise.all([
    count(db.from("profiles").select("*", head)),
    count(db.from("profiles").select("*", head).gte("last_seen_at", since7)),
    count(db.from("profiles").select("*", head).gte("created_at", since30)),
    db.from("followed_movies").select("movie_id, channels").eq("is_active", true).limit(MAX_ROWS),
    db.from("watchlists").select("movie_id").limit(MAX_ROWS),
    db.from("user_preferences").select("favourite_genre_ids").limit(MAX_ROWS),
    db.from("preferred_languages").select("language_code").limit(MAX_ROWS),
    db.from("followed_cinemas").select("cinema_id").limit(MAX_ROWS),
    db.from("notification_logs").select("channel, status").gte("created_at", since30).limit(MAX_ROWS),
    count(db.from("cinema_owners").select("*", head).eq("status", "pending")),
    count(db.from("cinema_owners").select("*", head).eq("status", "approved")),
    count(db.from("audit_logs").select("*", head).eq("action", "availability.owner_update").gte("created_at", since30)),
    count(db.from("notification_preferences").select("*", head).not("whatsapp_phone_verified_at", "is", null)),
  ]);

  const followRows = must(follows, "follows") as { movie_id: string; channels: string[] }[];
  const watchRows = must(watchlist, "watchlist") as { movie_id: string }[];
  const logRows = must(logs, "logs") as { channel: string; status: string }[];
  const topFollowed = rank(followRows, (r) => r.movie_id);
  const topWatch = rank(watchRows, (r) => r.movie_id);
  const movies = await getMoviesByIds(db, [...new Set([...topFollowed, ...topWatch].map(([id]) => id))]);
  const toMovie = ([id, value]: [string, number]): Ranked => {
    const m = movies.get(id);
    return { label: m?.title ?? "Unknown movie", value, href: m ? `/movie/${m.tmdbId}` : undefined };
  };

  const cinemaRank = rank(must(cinemaFollows, "cinema follows") as { cinema_id: string }[], (r) => r.cinema_id);
  const cinemaRows = cinemaRank.length ? (must(await db.from("cinemas").select("id, name, slug").in("id", cinemaRank.map(([id]) => id)), "cinemas") as { id: string; name: string; slug: string }[]) : [];
  const cinemaById = new Map(cinemaRows.map((c) => [c.id, c]));

  const sentStatuses = new Set(["sent", "delivered", "read", "simulated"]);
  const failedStatuses = new Set(["failed", "bounced", "complained"]);
  const byChannel = (ch: string) => ({
    sent: logRows.filter((l) => l.channel === ch && sentStatuses.has(l.status)).length,
    failed: logRows.filter((l) => l.channel === ch && failedStatuses.has(l.status)).length,
    simulated: logRows.filter((l) => l.channel === ch && l.status === "simulated").length,
  });

  return {
    users: { registered, active7, new30, whatsappVerified },
    alerts: {
      subscriptions: followRows.length,
      email: followRows.filter((f) => f.channels.includes("email")).length,
      whatsapp: followRows.filter((f) => f.channels.includes("whatsapp")).length,
    },
    notifications30d: { email: byChannel("email"), whatsapp: byChannel("whatsapp") },
    mostFollowedMovies: topFollowed.map(toMovie),
    mostWatchlisted: topWatch.map(toMovie),
    popularGenres: rank(must(prefs, "prefs") as { favourite_genre_ids: number[] }[], (r) => r.favourite_genre_ids.map(String)).map(([id, value]) => ({ label: genreName(Number(id)), value })),
    popularLanguages: rank(must(langs, "langs") as { language_code: string }[], (r) => r.language_code).map(([code, value]) => ({ label: languageName(code), value })),
    mostFollowedCinemas: cinemaRank.map(([id, value]) => ({ label: cinemaById.get(id)?.name ?? "Unknown cinema", value, href: cinemaById.get(id) ? `/cinemas/${cinemaById.get(id)!.slug}` : undefined })),
    owners: { pending: ownersPending, approved: ownersApproved, updates30d: ownerUpdates },
  };
}
