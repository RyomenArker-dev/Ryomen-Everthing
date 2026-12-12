import "server-only";
import { env, isCatalogueDemo } from "@/lib/env";
import { LANGUAGE_CODES, genreName } from "@/lib/constants";
import type { CataloguePage, MovieDetails, MovieSummary, Person, PersonSummary, Trailer } from "@/types/movie";
import { demoDetails, demoMovies, demoMoviesWithPerson, demoPeople, isDemoTmdbId } from "./demo-catalogue";

/**
 * TMDB integration (server-side only). TMDB supplies movie METADATA; it is
 * never used as a source of cinema ticket availability.
 * Attribution: "This product uses the TMDB API but is not endorsed or certified by TMDB."
 */
const BASE = "https://api.themoviedb.org/3";
const MAX_CONCURRENT = 6;
const MAX_RETRIES = 2;

export type SortKey = "popularity" | "rating" | "release_desc" | "release_asc" | "title";

export interface DiscoverParams {
  genreIds?: number[];
  language?: string;
  languages?: string[];
  releaseFrom?: string;
  releaseTo?: string;
  minRating?: number;
  minPopularity?: number;
  sort?: SortKey;
  page?: number;
  withPeople?: number[];
}

// --- request throttling --------------------------------------------------
let active = 0;
const waiting: (() => void)[] = [];
async function acquire() {
  if (active < MAX_CONCURRENT) {
    active++;
    return;
  }
  await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
}
function release() {
  active--;
  waiting.shift()?.();
}

export class TmdbError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

type Fetcher = typeof fetch;
let fetcher: Fetcher = (...args) => fetch(...args);
/** Test hook. */
export function setTmdbFetcher(f: Fetcher | null) {
  fetcher = f ?? ((...args) => fetch(...args));
}

async function tmdb<T>(path: string, params: Record<string, string | number | undefined>, revalidate: number): Promise<T> {
  const key = env().TMDB_API_KEY;
  if (!key) throw new TmdbError("TMDB is not configured");
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  const headers: Record<string, string> = { accept: "application/json" };
  // v4 read-access tokens are JWTs; v3 keys are 32 hex characters.
  if (key.length > 40) headers.authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);

  for (let attempt = 0; ; attempt++) {
    await acquire();
    let res: Response;
    try {
      res = await fetcher(url, { headers, next: { revalidate, tags: ["tmdb"] } } as RequestInit);
    } catch (error) {
      release();
      if (attempt < MAX_RETRIES) continue;
      throw new TmdbError(`TMDB request failed: ${(error as Error).message}`);
    }
    release();
    if (res.status === 429 && attempt < MAX_RETRIES) {
      const wait = Math.min(Number(res.headers.get("retry-after") ?? "1"), 5) * 1000;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) throw new TmdbError(`TMDB responded ${res.status}`, res.status);
    return (await res.json()) as T;
  }
}

// --- mapping --------------------------------------------------------------
interface RawMovie {
  id: number;
  title?: string;
  original_title?: string;
  overview?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  original_language?: string;
  popularity?: number;
  vote_average?: number;
  vote_count?: number;
}
interface RawList {
  page: number;
  results: RawMovie[];
  total_pages: number;
  total_results: number;
}

export function mapMovie(raw: RawMovie): MovieSummary {
  const votes = raw.vote_count ?? 0;
  return {
    tmdbId: raw.id,
    title: raw.title || raw.original_title || "Untitled",
    originalTitle: raw.original_title && raw.original_title !== raw.title ? raw.original_title : null,
    overview: raw.overview?.trim() || "",
    releaseDate: raw.release_date && /^\d{4}-\d{2}-\d{2}$/.test(raw.release_date) ? raw.release_date : null,
    posterPath: raw.poster_path ?? null,
    backdropPath: raw.backdrop_path ?? null,
    genreIds: raw.genre_ids ?? raw.genres?.map((g) => g.id) ?? [],
    originalLanguage: raw.original_language ?? null,
    popularity: raw.popularity ?? 0,
    // Ratings with very few votes are not meaningful; hide them.
    voteAverage: votes >= 10 && raw.vote_average ? Math.round(raw.vote_average * 10) / 10 : null,
    voteCount: votes,
  };
}

function mapList(raw: RawList): CataloguePage {
  return {
    items: raw.results.map(mapMovie),
    page: raw.page,
    totalPages: Math.min(raw.total_pages, 500), // TMDB caps paging at 500
    totalResults: raw.total_results,
    source: "tmdb",
  };
}

function unavailable(error?: string): CataloguePage {
  return { items: [], page: 1, totalPages: 0, totalResults: 0, source: "unavailable", error: error ?? "Movie data is not configured." };
}

// --- demo emulation ---------------------------------------------------------
const PAGE_SIZE = 20;
function today() {
  return new Date().toISOString().slice(0, 10);
}

export function filterDemo(params: DiscoverParams & { query?: string; upcoming?: boolean; nowPlaying?: boolean }): CataloguePage {
  let items = demoMovies();
  const t = today();
  if (params.query) {
    const q = params.query.toLowerCase();
    items = items.filter((m) => m.title.toLowerCase().includes(q) || m.overview.toLowerCase().includes(q));
  }
  if (params.genreIds?.length) items = items.filter((m) => params.genreIds!.some((g) => m.genreIds.includes(g)));
  const langs = params.languages?.length ? params.languages : params.language ? [params.language] : null;
  if (langs) items = items.filter((m) => m.originalLanguage && langs.includes(m.originalLanguage));
  if (params.releaseFrom) items = items.filter((m) => m.releaseDate && m.releaseDate >= params.releaseFrom!);
  if (params.releaseTo) items = items.filter((m) => m.releaseDate && m.releaseDate <= params.releaseTo!);
  if (params.minRating) items = items.filter((m) => (m.voteAverage ?? 0) >= params.minRating!);
  if (params.minPopularity) items = items.filter((m) => m.popularity >= params.minPopularity!);
  if (params.upcoming) items = items.filter((m) => !m.releaseDate || m.releaseDate > t);
  if (params.nowPlaying) items = items.filter((m) => m.releaseDate && m.releaseDate <= t && m.releaseDate >= shiftDays(t, -45));
  if (params.withPeople?.length) {
    const ids = new Set(params.withPeople.flatMap(demoMoviesWithPerson));
    items = items.filter((m) => ids.has(m.tmdbId));
  }
  const sorters: Record<SortKey, (a: MovieSummary, b: MovieSummary) => number> = {
    popularity: (a, b) => b.popularity - a.popularity,
    rating: (a, b) => (b.voteAverage ?? 0) - (a.voteAverage ?? 0),
    release_desc: (a, b) => (b.releaseDate ?? "9999").localeCompare(a.releaseDate ?? "9999"),
    release_asc: (a, b) => (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999"),
    title: (a, b) => a.title.localeCompare(b.title),
  };
  items.sort(sorters[params.sort ?? "popularity"]);
  const page = Math.max(1, params.page ?? 1);
  return {
    items: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    page,
    totalPages: Math.max(1, Math.ceil(items.length / PAGE_SIZE)),
    totalResults: items.length,
    source: "demo",
  };
}

function shiftDays(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function guarded(run: () => Promise<CataloguePage>, demo: () => CataloguePage): Promise<CataloguePage> {
  if (!env().TMDB_API_KEY) return isCatalogueDemo() ? demo() : unavailable();
  try {
    return await run();
  } catch (error) {
    console.error("[tmdb]", (error as Error).message);
    return unavailable("Movie data is temporarily unavailable. Please try again shortly.");
  }
}

// --- public API --------------------------------------------------------------
const SORT_MAP: Record<SortKey, string> = {
  popularity: "popularity.desc",
  rating: "vote_average.desc",
  release_desc: "primary_release_date.desc",
  release_asc: "primary_release_date.asc",
  title: "title.asc",
};
const INDIAN_MARKET_LANGUAGES = LANGUAGE_CODES.join("|");

export function discoverMovies(params: DiscoverParams): Promise<CataloguePage> {
  return guarded(
    async () =>
      mapList(
        await tmdb<RawList>(
          "/discover/movie",
          {
            region: "IN",
            include_adult: "false",
            page: params.page ?? 1,
            sort_by: SORT_MAP[params.sort ?? "popularity"],
            with_genres: params.genreIds?.join("|"),
            with_original_language: params.languages?.length ? params.languages.join("|") : params.language ?? INDIAN_MARKET_LANGUAGES,
            "primary_release_date.gte": params.releaseFrom,
            "primary_release_date.lte": params.releaseTo,
            "vote_average.gte": params.minRating,
            "vote_count.gte": params.sort === "rating" || params.minRating ? 20 : undefined,
            with_people: params.withPeople?.join("|"),
          },
          1800,
        ),
      ),
    () => filterDemo(params),
  );
}

export function searchMovies(query: string, page = 1): Promise<CataloguePage> {
  const q = query.trim().slice(0, 100);
  if (!q) return Promise.resolve({ items: [], page: 1, totalPages: 0, totalResults: 0, source: "tmdb" });
  return guarded(
    async () => mapList(await tmdb<RawList>("/search/movie", { query: q, page, include_adult: "false", region: "IN" }, 3600)),
    () => filterDemo({ query: q, page }),
  );
}

export function getTrending(): Promise<CataloguePage> {
  return guarded(async () => mapList(await tmdb<RawList>("/trending/movie/week", {}, 3600)), () => filterDemo({ sort: "popularity" }));
}

export function getNowPlaying(page = 1): Promise<CataloguePage> {
  const t = today();
  return guarded(
    async () =>
      mapList(
        await tmdb<RawList>(
          "/discover/movie",
          {
            region: "IN",
            page,
            sort_by: "popularity.desc",
            with_release_type: "2|3",
            "release_date.gte": shiftDays(t, -45),
            "release_date.lte": t,
            with_original_language: INDIAN_MARKET_LANGUAGES,
          },
          1800,
        ),
      ),
    () => filterDemo({ nowPlaying: true, page }),
  );
}

export function getUpcoming(params: { page?: number; language?: string; genreIds?: number[] } = {}): Promise<CataloguePage> {
  const t = today();
  return guarded(
    async () =>
      mapList(
        await tmdb<RawList>(
          "/discover/movie",
          {
            region: "IN",
            page: params.page ?? 1,
            sort_by: "primary_release_date.asc",
            "primary_release_date.gte": shiftDays(t, 1),
            with_original_language: params.language ?? INDIAN_MARKET_LANGUAGES,
            with_genres: params.genreIds?.join("|"),
          },
          3600,
        ),
      ),
    () => filterDemo({ upcoming: true, sort: "release_asc", language: params.language, genreIds: params.genreIds, page: params.page }),
  );
}

interface RawDetails extends RawMovie {
  runtime?: number | null;
  tagline?: string | null;
  status?: string | null;
  spoken_languages?: { iso_639_1: string }[];
  credits?: { cast?: RawCredit[]; crew?: RawCredit[] };
  videos?: { results?: { key: string; name: string; site: string; type: string; official?: boolean }[] };
  similar?: RawList;
  recommendations?: RawList;
  release_dates?: { results?: { iso_3166_1: string; release_dates: { certification: string }[] }[] };
}
interface RawCredit {
  id: number;
  name: string;
  character?: string;
  job?: string;
  profile_path?: string | null;
}

export function mapDetails(raw: RawDetails): MovieDetails {
  const summary = mapMovie(raw);
  const cast: Person[] = (raw.credits?.cast ?? []).slice(0, 15).map((c) => ({ tmdbId: c.id, name: c.name, role: c.character || "", profilePath: c.profile_path ?? null }));
  const crewAll = raw.credits?.crew ?? [];
  const directors = crewAll.filter((c) => c.job === "Director").map((c) => ({ tmdbId: c.id, name: c.name, role: "Director", profilePath: c.profile_path ?? null }));
  const keyJobs = new Set(["Screenplay", "Writer", "Original Music Composer", "Director of Photography", "Producer", "Editor"]);
  const crew = crewAll.filter((c) => c.job && keyJobs.has(c.job)).slice(0, 10).map((c) => ({ tmdbId: c.id, name: c.name, role: c.job!, profilePath: c.profile_path ?? null }));
  const trailers: Trailer[] = (raw.videos?.results ?? [])
    .filter((v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser") && /^[A-Za-z0-9_-]{6,20}$/.test(v.key))
    .sort((a, b) => Number(b.official ?? false) - Number(a.official ?? false) || (a.type === "Trailer" ? -1 : 1))
    .slice(0, 3)
    .map((v) => ({ key: v.key, name: v.name, site: "YouTube" as const }));
  const certification = raw.release_dates?.results?.find((r) => r.iso_3166_1 === "IN")?.release_dates.find((d) => d.certification)?.certification ?? null;
  const similarSource = raw.recommendations?.results?.length ? raw.recommendations : raw.similar;
  return {
    ...summary,
    runtimeMinutes: raw.runtime || null,
    genres: (raw.genres ?? []).map((g) => ({ id: g.id, name: g.name })),
    spokenLanguages: (raw.spoken_languages ?? []).map((l) => l.iso_639_1),
    tagline: raw.tagline || null,
    status: raw.status ?? null,
    cast,
    directors,
    crew,
    trailers,
    similar: (similarSource?.results ?? []).slice(0, 12).map(mapMovie),
    certification,
  };
}

export type DetailsResult = { movie: MovieDetails; source: "tmdb" | "demo" } | { movie: null; source: "unavailable" | "not_found"; error?: string };

export async function getMovieDetails(tmdbId: number): Promise<DetailsResult> {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return { movie: null, source: "not_found" };
  if (isDemoTmdbId(tmdbId)) {
    const movie = demoDetails(tmdbId);
    if (movie) movie.genres = movie.genres.map((g) => ({ id: g.id, name: genreName(g.id) }));
    return movie && isCatalogueDemo() ? { movie, source: "demo" } : { movie: null, source: "not_found" };
  }
  if (!env().TMDB_API_KEY) return { movie: null, source: isCatalogueDemo() ? "not_found" : "unavailable" };
  try {
    const raw = await tmdb<RawDetails>(`/movie/${tmdbId}`, { append_to_response: "credits,videos,similar,recommendations,release_dates" }, 21600);
    return { movie: mapDetails(raw), source: "tmdb" };
  } catch (error) {
    if (error instanceof TmdbError && error.status === 404) return { movie: null, source: "not_found" };
    console.error("[tmdb]", (error as Error).message);
    return { movie: null, source: "unavailable", error: "Movie data is temporarily unavailable." };
  }
}

export async function searchPeople(query: string, kind: "actor" | "director"): Promise<PersonSummary[]> {
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return [];
  if (!env().TMDB_API_KEY) {
    if (!isCatalogueDemo()) return [];
    return demoPeople(kind).filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 10);
  }
  try {
    const raw = await tmdb<{ results: { id: number; name: string; known_for_department?: string; profile_path?: string | null; known_for?: { title?: string }[] }[] }>(
      "/search/person",
      { query: q, include_adult: "false" },
      86400,
    );
    const dept = kind === "actor" ? "Acting" : "Directing";
    return raw.results
      .filter((p) => !p.known_for_department || p.known_for_department === dept)
      .slice(0, 10)
      .map((p) => ({ tmdbId: p.id, name: p.name, knownFor: p.known_for?.map((k) => k.title).filter(Boolean).slice(0, 2).join(", ") || null, profilePath: p.profile_path ?? null }));
  } catch (error) {
    console.error("[tmdb]", (error as Error).message);
    return [];
  }
}
