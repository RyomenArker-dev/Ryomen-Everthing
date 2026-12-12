/**
 * MOVIE DNA — explainable recommendation ranking.
 *
 * Pure functions only (no I/O) so ranking is deterministic and unit-tested.
 * Candidate generation lives in ./service.ts. To plug in a more advanced
 * ranker later, implement the `Ranker` interface and pass it to `recommend`.
 */
import type { MovieSummary } from "@/types/movie";
import { languageName } from "@/lib/constants";

export interface PersonRef {
  tmdbId: number;
  name: string;
}

export interface TasteProfile {
  genreIds: number[];
  languages: string[];
  actors: PersonRef[];
  directors: PersonRef[];
  interests: string[];
  /** Only populated when the user consented to interaction signals. */
  watchlistGenreIds: number[];
  /** Movies to leave out (already on watchlist, etc.). */
  excludeTmdbIds: number[];
}

export type CandidateOrigin =
  | { type: "actor"; person: PersonRef }
  | { type: "director"; person: PersonRef }
  | { type: "similar"; toTitle: string }
  | { type: "taste" }
  | { type: "trending" }
  | { type: "popular_language"; language: string }
  | { type: "upcoming" };

export interface Candidate {
  movie: MovieSummary;
  origins: CandidateOrigin[];
}

export interface Recommendation {
  movie: MovieSummary;
  score: number;
  reasons: string[];
  explanation: string;
}

export interface Ranker {
  score(candidate: Candidate, profile: TasteProfile, context: RankContext): { score: number; reasons: string[] };
}

export interface RankContext {
  today: string; // YYYY-MM-DD
  maxPopularity: number;
}

/** Interests mapped to TMDB genres so they influence ranking. */
export const INTEREST_GENRES: Record<string, number[]> = {
  "Mass entertainers": [28],
  "Psychological mysteries": [9648, 53],
  "Family dramas": [10751, 18],
  "Mythology & epics": [14, 36],
  "Feel-good comedies": [35],
  "Edge-of-seat thrillers": [53],
  "Love stories": [10749],
  "Big-screen spectacles": [28, 12, 878],
  "Festival & indie cinema": [18],
  "Biopics & true stories": [36, 18],
  "Horror nights": [27],
  "Animated adventures": [16, 12],
};

const GENRE_NOUNS: Record<number, string> = {
  28: "action films", 12: "adventures", 16: "animated films", 35: "comedies", 80: "crime stories",
  99: "documentaries", 18: "dramas", 10751: "family films", 14: "fantasy films", 36: "period dramas",
  27: "horror films", 10402: "musicals", 9648: "mysteries", 10749: "romances", 878: "sci-fi",
  10770: "TV movies", 53: "thrillers", 10752: "war films", 37: "westerns",
};

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86_400_000);
}

function joinWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export const defaultRanker: Ranker = {
  score(candidate, profile, context) {
    const m = candidate.movie;
    let score = 0;
    const reasons: { weight: number; text: string }[] = [];

    // Language
    const lang = m.originalLanguage ?? "";
    const langMatch = profile.languages.includes(lang);
    if (profile.languages.length) score += langMatch ? 2.5 : -1.5;

    // Genres
    const genreHits = m.genreIds.filter((g) => profile.genreIds.includes(g));
    if (genreHits.length) {
      score += Math.min(genreHits.length, 2) * 1.75;
      const nouns = genreHits.slice(0, 2).map((g) => GENRE_NOUNS[g]).filter(Boolean);
      const langWord = langMatch ? `${languageName(lang)} ` : "";
      reasons.push({ weight: 3 + genreHits.length, text: `you like ${langWord}${joinWords(nouns)}` });
    } else if (langMatch) {
      reasons.push({ weight: 2, text: `you watch ${languageName(lang)} films` });
    }

    // Interests
    for (const interest of profile.interests) {
      const genres = INTEREST_GENRES[interest];
      if (genres && genres.some((g) => m.genreIds.includes(g))) {
        score += 1;
        reasons.push({ weight: 2.5, text: `you're into ${interest.toLowerCase()}` });
        break;
      }
    }

    // People and similarity origins
    for (const origin of candidate.origins) {
      if (origin.type === "actor") {
        score += 3;
        reasons.push({ weight: 6, text: `it features ${origin.person.name}, one of your favourite actors` });
      } else if (origin.type === "director") {
        score += 3;
        reasons.push({ weight: 6, text: `it's directed by ${origin.person.name}, one of your favourite directors` });
      } else if (origin.type === "similar") {
        score += 1.5;
        reasons.push({ weight: 4, text: `it's similar to ${origin.toTitle} on your watchlist` });
      } else if (origin.type === "trending") {
        score += 0.5;
        reasons.push({ weight: 0.5, text: "it's trending this week" });
      } else if (origin.type === "popular_language") {
        reasons.push({ weight: 0.6, text: `it's a popular ${languageName(origin.language)} pick` });
      } else if (origin.type === "upcoming") {
        reasons.push({ weight: 0.4, text: "it's coming soon to cinemas" });
      }
    }

    // Interaction signals (consented only)
    const watchHits = m.genreIds.filter((g) => profile.watchlistGenreIds.includes(g)).length;
    score += Math.min(watchHits, 3) * 0.5;

    // Popularity (log-normalised to 0..1.5)
    if (context.maxPopularity > 0) score += (Math.log10(1 + m.popularity) / Math.log10(1 + context.maxPopularity)) * 1.5;

    // Recency: favour new and soon-to-release films
    if (m.releaseDate) {
      const age = daysBetween(context.today, m.releaseDate); // positive = released in the past
      if (age >= 0 && age <= 60) score += 1 - age / 60;
      else if (age < 0 && age >= -45) score += 0.8;
      else if (age > 730) score -= 0.5;
    }

    // Quality (only when TMDB has enough votes)
    if (m.voteAverage !== null) score += Math.max(-0.6, Math.min(0.9, (m.voteAverage - 6.5) * 0.3));

    reasons.sort((a, b) => b.weight - a.weight);
    const unique = [...new Set(reasons.map((r) => r.text))];
    return { score: Math.round(score * 100) / 100, reasons: unique.slice(0, 2) };
  },
};

export function explain(reasons: string[]): string {
  if (!reasons.length) return "Popular with movie fans right now.";
  return `Recommended because ${joinWords(reasons)}.`;
}

export function mergeCandidates(candidates: Candidate[]): Candidate[] {
  const map = new Map<number, Candidate>();
  for (const c of candidates) {
    const existing = map.get(c.movie.tmdbId);
    if (existing) existing.origins.push(...c.origins);
    else map.set(c.movie.tmdbId, { movie: c.movie, origins: [...c.origins] });
  }
  return [...map.values()];
}

export function recommend(
  candidates: Candidate[],
  profile: TasteProfile,
  options: { limit?: number; today?: string; ranker?: Ranker } = {},
): Recommendation[] {
  const merged = mergeCandidates(candidates).filter((c) => !profile.excludeTmdbIds.includes(c.movie.tmdbId));
  const context: RankContext = {
    today: options.today ?? new Date().toISOString().slice(0, 10),
    maxPopularity: Math.max(0, ...merged.map((c) => c.movie.popularity)),
  };
  const ranker = options.ranker ?? defaultRanker;
  const scored = merged.map((c) => {
    const { score, reasons } = ranker.score(c, profile, context);
    return { movie: c.movie, score, reasons, explanation: explain(reasons) };
  });
  scored.sort((a, b) => b.score - a.score || b.movie.popularity - a.movie.popularity || a.movie.tmdbId - b.movie.tmdbId);

  // Light diversity pass: avoid more than 3 in a row from the same language.
  const result: Recommendation[] = [];
  const deferred: Recommendation[] = [];
  for (const rec of scored) {
    const last = result.slice(-3);
    if (last.length === 3 && last.every((r) => r.movie.originalLanguage === rec.movie.originalLanguage)) deferred.push(rec);
    else result.push(rec);
  }
  return [...result, ...deferred].slice(0, options.limit ?? 20);
}

export function isColdStart(profile: TasteProfile): boolean {
  return !profile.genreIds.length && !profile.languages.length && !profile.actors.length && !profile.directors.length && !profile.interests.length;
}
