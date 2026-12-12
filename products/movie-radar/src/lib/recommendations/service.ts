import "server-only";
import type { Db } from "@/lib/db/types";
import { getMovieDna } from "@/lib/db/repo/user";
import { getMoviesByIds } from "@/lib/db/repo/movies";
import { watchlistMovieIds } from "@/lib/db/repo/user";
import { discoverMovies, getMovieDetails, getTrending, getUpcoming } from "@/lib/tmdb/client";
import type { MovieSummary } from "@/types/movie";
import { type Candidate, type Recommendation, type TasteProfile, isColdStart, recommend, INTEREST_GENRES } from "./engine";

export interface RecommendationResult {
  items: Recommendation[];
  coldStart: boolean;
  source: "tmdb" | "demo" | "unavailable";
}

const tag = (movies: MovieSummary[], origin: Candidate["origins"][number]): Candidate[] => movies.map((movie) => ({ movie, origins: [origin] }));

/**
 * Build a candidate pool from TMDB based on the user's stated taste, then
 * rank it with the explainable engine. Watchlist-based signals are used only
 * when the user opted in (allow_interaction_signals).
 */
export async function getRecommendations(db: Db, userId: string | null, cityLanguage = "te", limit = 18): Promise<RecommendationResult> {
  const dna = userId ? await getMovieDna(db, userId) : null;
  const watchIds = userId ? await watchlistMovieIds(db, userId) : [];
  const watchMovies = await getMoviesByIds(db, watchIds);
  const consented = Boolean(dna?.allowInteractionSignals);

  const profile: TasteProfile = {
    genreIds: dna?.genreIds ?? [],
    languages: dna?.languages ?? [],
    actors: dna?.actors ?? [],
    directors: dna?.directors ?? [],
    interests: dna?.interests ?? [],
    watchlistGenreIds: consented ? [...new Set([...watchMovies.values()].flatMap((m) => m.genreIds))] : [],
    excludeTmdbIds: [...watchMovies.values()].map((m) => m.tmdbId),
  };

  const interestGenres = profile.interests.flatMap((i) => INTEREST_GENRES[i] ?? []);
  const tasteGenres = [...new Set([...profile.genreIds, ...interestGenres])].slice(0, 4);
  const requests: Promise<Candidate[]>[] = [
    getTrending().then((r) => tag(r.items, { type: "trending" })),
    discoverMovies({ language: cityLanguage, sort: "popularity" }).then((r) => tag(r.items, { type: "popular_language", language: cityLanguage })),
    getUpcoming({}).then((r) => tag(r.items.slice(0, 10), { type: "upcoming" })),
  ];
  if (tasteGenres.length || profile.languages.length) {
    requests.push(discoverMovies({ genreIds: tasteGenres.length ? tasteGenres : undefined, languages: profile.languages.length ? profile.languages : undefined, sort: "popularity" }).then((r) => tag(r.items, { type: "taste" })));
    for (const lang of profile.languages.slice(0, 3)) {
      requests.push(discoverMovies({ language: lang, sort: "popularity" }).then((r) => tag(r.items, { type: "popular_language", language: lang })));
    }
  }
  for (const actor of profile.actors.slice(0, 4)) {
    requests.push(discoverMovies({ withPeople: [actor.tmdbId], sort: "popularity" }).then((r) => tag(r.items, { type: "actor", person: actor })));
  }
  for (const director of profile.directors.slice(0, 3)) {
    requests.push(discoverMovies({ withPeople: [director.tmdbId], sort: "popularity" }).then((r) => tag(r.items, { type: "director", person: director })));
  }
  if (consented) {
    for (const m of [...watchMovies.values()].slice(0, 3)) {
      requests.push(getMovieDetails(m.tmdbId).then((d) => (d.movie ? tag(d.movie.similar, { type: "similar", toTitle: m.title }) : [])));
    }
  }

  const pools = await Promise.all(requests.map((p) => p.catch(() => [] as Candidate[])));
  const candidates = pools.flat();
  const source = candidates.some((c) => c.movie.isDemo) ? "demo" : candidates.length ? "tmdb" : "unavailable";
  return { items: recommend(candidates, profile, { limit }), coldStart: isColdStart(profile), source };
}
