import type { Db } from "../types";
import { must } from "../types";
import type { FollowedMovieRow, NotificationLogRow, NotificationPreferencesRow } from "@/types/db";
import type { MovieDnaInput } from "@/lib/validation/schemas";
import type { MovieSummary } from "@/types/movie";
import { getMoviesByIds } from "./movies";

export interface MovieDna {
  genreIds: number[];
  languages: string[];
  actors: { tmdbId: number; name: string }[];
  directors: { tmdbId: number; name: string }[];
  cinemaIds: string[];
  interests: string[];
  allowInteractionSignals: boolean;
  onboardingCompleted: boolean;
}

export async function getMovieDna(db: Db, userId: string): Promise<MovieDna> {
  const [prefs, langs, actors, directors, cinemas] = await Promise.all([
    db.from("user_preferences").select("*").eq("user_id", userId).maybeSingle(),
    db.from("preferred_languages").select("language_code").eq("user_id", userId),
    db.from("preferred_actors").select("tmdb_person_id, name").eq("user_id", userId),
    db.from("preferred_directors").select("tmdb_person_id, name").eq("user_id", userId),
    db.from("preferred_cinemas").select("cinema_id").eq("user_id", userId),
  ]);
  const p = must(prefs, "preferences") as { favourite_genre_ids: number[]; interests: string[]; allow_interaction_signals: boolean; onboarding_completed_at: string | null } | null;
  return {
    genreIds: p?.favourite_genre_ids ?? [],
    interests: p?.interests ?? [],
    allowInteractionSignals: p?.allow_interaction_signals ?? false,
    onboardingCompleted: Boolean(p?.onboarding_completed_at),
    languages: (must(langs, "languages") as { language_code: string }[]).map((l) => l.language_code),
    actors: (must(actors, "actors") as { tmdb_person_id: number; name: string }[]).map((a) => ({ tmdbId: a.tmdb_person_id, name: a.name })),
    directors: (must(directors, "directors") as { tmdb_person_id: number; name: string }[]).map((a) => ({ tmdbId: a.tmdb_person_id, name: a.name })),
    cinemaIds: (must(cinemas, "cinemas") as { cinema_id: string }[]).map((c) => c.cinema_id),
  };
}

/** Replace the user's Movie DNA with exactly what they selected. */
export async function saveMovieDna(db: Db, userId: string, input: MovieDnaInput): Promise<void> {
  must(
    await db.from("user_preferences").upsert(
      { user_id: userId, favourite_genre_ids: input.genreIds, interests: input.interests, allow_interaction_signals: input.allowInteractionSignals, onboarding_completed_at: new Date().toISOString() },
      { onConflict: "user_id" },
    ),
    "save preferences",
  );
  const replace = async (table: string, rows: Record<string, unknown>[]) => {
    must(await db.from(table).delete().eq("user_id", userId), `clear ${table}`);
    if (rows.length) must(await db.from(table).insert(rows), `save ${table}`);
  };
  await replace("preferred_languages", input.languages.map((language_code) => ({ user_id: userId, language_code })));
  await replace("preferred_actors", input.actors.map((a) => ({ user_id: userId, tmdb_person_id: a.tmdbId, name: a.name })));
  await replace("preferred_directors", input.directors.map((a) => ({ user_id: userId, tmdb_person_id: a.tmdbId, name: a.name })));
  await replace("preferred_cinemas", input.cinemaIds.map((cinema_id) => ({ user_id: userId, cinema_id })));
}

// --- Watchlist ---------------------------------------------------------------
export async function watchlistMovieIds(db: Db, userId: string): Promise<string[]> {
  return (must(await db.from("watchlists").select("movie_id").eq("user_id", userId), "watchlist") as { movie_id: string }[]).map((w) => w.movie_id);
}

export interface WatchlistEntry {
  movieId: string;
  movie: MovieSummary;
  addedAt: string;
  onWatchlist: boolean;
  follow: FollowedMovieRow | null;
}

export async function getWatchlist(db: Db, userId: string): Promise<WatchlistEntry[]> {
  const rows = must(await db.from("watchlists").select("*").eq("user_id", userId).order("created_at", { ascending: false }), "watchlist") as { movie_id: string; created_at: string }[];
  const follows = await getFollowedMovies(db, userId);
  const ids = [...new Set([...rows.map((r) => r.movie_id), ...follows.map((f) => f.movie_id)])];
  const movies = await getMoviesByIds(db, ids);
  const entries: WatchlistEntry[] = rows
    .filter((r) => movies.has(r.movie_id))
    .map((r) => ({ movieId: r.movie_id, movie: movies.get(r.movie_id)!, addedAt: r.created_at, onWatchlist: true, follow: follows.find((f) => f.movie_id === r.movie_id) ?? null }));
  // Followed movies that are not on the watchlist still appear, so alerts are always manageable.
  for (const f of follows) {
    if (!rows.some((r) => r.movie_id === f.movie_id) && movies.has(f.movie_id)) {
      entries.push({ movieId: f.movie_id, movie: movies.get(f.movie_id)!, addedAt: f.created_at, onWatchlist: false, follow: f });
    }
  }
  return entries;
}

export async function addToWatchlist(db: Db, userId: string, movieId: string) {
  must(await db.from("watchlists").upsert({ user_id: userId, movie_id: movieId }, { onConflict: "user_id,movie_id", ignoreDuplicates: true }), "add watchlist");
}
export async function removeFromWatchlist(db: Db, userId: string, movieId: string) {
  must(await db.from("watchlists").delete().eq("user_id", userId).eq("movie_id", movieId), "remove watchlist");
}

// --- Follows -------------------------------------------------------------------
export async function getFollowedMovies(db: Db, userId: string): Promise<FollowedMovieRow[]> {
  return must(await db.from("followed_movies").select("*").eq("user_id", userId).eq("is_active", true), "followed movies") as FollowedMovieRow[];
}

export async function getFollow(db: Db, userId: string, movieId: string): Promise<FollowedMovieRow | null> {
  return must(await db.from("followed_movies").select("*").eq("user_id", userId).eq("movie_id", movieId).maybeSingle(), "follow") as FollowedMovieRow | null;
}

export async function upsertFollow(db: Db, input: { userId: string; movieId: string; cityId: string; channels: ("email" | "whatsapp")[]; notifyBookings: boolean; notifyRelease: boolean }) {
  must(
    await db.from("followed_movies").upsert(
      { user_id: input.userId, movie_id: input.movieId, city_id: input.cityId, channels: input.channels, notify_bookings: input.notifyBookings, notify_release: input.notifyRelease, is_active: true },
      { onConflict: "user_id,movie_id" },
    ),
    "follow movie",
  );
}

export async function unfollowMovie(db: Db, userId: string, movieId: string) {
  must(await db.from("followed_movies").delete().eq("user_id", userId).eq("movie_id", movieId), "unfollow movie");
}

export async function getFollowedCinemas(db: Db, userId: string): Promise<{ cinema_id: string; notify_new_bookings: boolean }[]> {
  return must(await db.from("followed_cinemas").select("*").eq("user_id", userId), "followed cinemas") as { cinema_id: string; notify_new_bookings: boolean }[];
}

export async function followCinema(db: Db, userId: string, cinemaId: string, notify: boolean) {
  must(await db.from("followed_cinemas").upsert({ user_id: userId, cinema_id: cinemaId, notify_new_bookings: notify }, { onConflict: "user_id,cinema_id" }), "follow cinema");
}
export async function unfollowCinema(db: Db, userId: string, cinemaId: string) {
  must(await db.from("followed_cinemas").delete().eq("user_id", userId).eq("cinema_id", cinemaId), "unfollow cinema");
}

// --- Notifications ------------------------------------------------------------
export async function updateNotificationPreferences(db: Db, userId: string, patch: Partial<NotificationPreferencesRow>) {
  must(await db.from("notification_preferences").update(patch).eq("user_id", userId), "update notification preferences");
}

export async function notificationHistory(db: Db, userId: string, limit = 50): Promise<NotificationLogRow[]> {
  return must(await db.from("notification_logs").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(limit), "history") as NotificationLogRow[];
}

export async function consentHistory(db: Db, userId: string) {
  return must(await db.from("notification_consents").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(50), "consents") as {
    id: string; channel: string; purpose: string; status: string; source: string; consent_text: string; created_at: string;
  }[];
}

// --- Account --------------------------------------------------------------------
const USER_TABLES = [
  "notification_queue", "followed_movies", "followed_cinemas", "watchlists", "preferred_languages", "preferred_actors",
  "preferred_directors", "preferred_cinemas", "user_preferences", "phone_verifications", "notification_preferences", "cinema_owners",
];

/**
 * Delete personal data. In Supabase, deleting the auth user cascades to every
 * table (ON DELETE CASCADE); this explicit pass also covers demo mode.
 * Notification logs are kept without the user link for delivery audits.
 */
export async function deleteUserData(db: Db, userId: string) {
  await db.from("notification_logs").update({ user_id: null, recipient_masked: null }).eq("user_id", userId);
  for (const t of USER_TABLES) must(await db.from(t).delete().eq("user_id", userId), `delete ${t}`);
  must(await db.from("notification_consents").delete().eq("user_id", userId), "delete consents");
  must(await db.from("admin_roles").delete().eq("user_id", userId), "delete roles");
  must(await db.from("profiles").delete().eq("id", userId), "delete profile");
}
