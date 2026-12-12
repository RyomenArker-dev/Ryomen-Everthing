import type { Db } from "../types";
import { must } from "../types";
import type { MovieRow } from "@/types/db";
import type { MovieSummary } from "@/types/movie";
import { getMovieDetails } from "@/lib/tmdb/client";

export function rowToSummary(row: MovieRow, genreIds: number[] = []): MovieSummary {
  return {
    tmdbId: row.tmdb_id,
    title: row.title,
    originalTitle: row.original_title,
    overview: row.overview ?? "",
    releaseDate: row.release_date,
    posterPath: row.poster_path,
    backdropPath: row.backdrop_path,
    genreIds,
    originalLanguage: row.original_language,
    popularity: Number(row.popularity ?? 0),
    voteAverage: row.vote_average === null ? null : Number(row.vote_average),
    voteCount: row.vote_count ?? 0,
    isDemo: row.tmdb_id > 900_000_000,
  };
}

/** Upsert TMDB metadata into the local movies table and return its row. */
export async function upsertMovie(db: Db, m: MovieSummary & { runtimeMinutes?: number | null }): Promise<MovieRow> {
  const row = must(
    await db
      .from("movies")
      .upsert(
        {
          tmdb_id: m.tmdbId, title: m.title, original_title: m.originalTitle, original_language: m.originalLanguage,
          overview: m.overview, release_date: m.releaseDate, runtime_minutes: m.runtimeMinutes ?? null, poster_path: m.posterPath,
          backdrop_path: m.backdropPath, popularity: m.popularity, vote_average: m.voteAverage, vote_count: m.voteCount,
          last_synced_at: new Date().toISOString(),
        },
        { onConflict: "tmdb_id" },
      )
      .select()
      .single(),
    "upsert movie",
  ) as MovieRow;
  if (m.genreIds.length) {
    await db.from("movie_genres").upsert(m.genreIds.map((g) => ({ movie_id: row.id, genre_id: g })), { onConflict: "movie_id,genre_id", ignoreDuplicates: true });
  }
  return row;
}

export async function getMovieRowByTmdbId(db: Db, tmdbId: number): Promise<MovieRow | null> {
  return must(await db.from("movies").select("*").eq("tmdb_id", tmdbId).maybeSingle(), "movie by tmdb id") as MovieRow | null;
}

/** Local row for a TMDB movie, fetching metadata from TMDB the first time. */
export async function ensureMovie(db: Db, tmdbId: number): Promise<MovieRow | null> {
  const existing = await getMovieRowByTmdbId(db, tmdbId);
  if (existing) return existing;
  const details = await getMovieDetails(tmdbId);
  if (!details.movie) return null;
  return upsertMovie(db, details.movie);
}

export async function getMoviesByIds(db: Db, ids: string[]): Promise<Map<string, MovieSummary>> {
  if (!ids.length) return new Map();
  const rows = must(await db.from("movies").select("*").in("id", ids), "movies by id") as MovieRow[];
  const genres = must(await db.from("movie_genres").select("*").in("movie_id", ids), "movie genres") as { movie_id: string; genre_id: number }[];
  return new Map(rows.map((r) => [r.id, rowToSummary(r, genres.filter((g) => g.movie_id === r.id).map((g) => g.genre_id))]));
}
