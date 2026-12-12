import type { Db } from "../types";
import { must } from "../types";
import type { CinemaRow, ShowtimeRow } from "@/types/db";
import type { CinemaInput } from "@/lib/validation/schemas";
import { slugify } from "@/lib/security/sanitize";
import { getMoviesByIds } from "./movies";
import type { MovieSummary } from "@/types/movie";

export async function listCinemas(db: Db, cityId: string, opts: { includeUnverified?: boolean } = {}): Promise<CinemaRow[]> {
  let q = db.from("cinemas").select("*").eq("city_id", cityId);
  if (!opts.includeUnverified) q = q.eq("verification_status", "verified");
  return must(await q.order("name"), "cinemas") as CinemaRow[];
}

export async function listAllCinemas(db: Db): Promise<CinemaRow[]> {
  return must(await db.from("cinemas").select("*").order("created_at", { ascending: false }), "all cinemas") as CinemaRow[];
}

export async function getCinemaBySlug(db: Db, slug: string): Promise<CinemaRow | null> {
  return must(await db.from("cinemas").select("*").eq("slug", slug).maybeSingle(), "cinema") as CinemaRow | null;
}

export async function getCinema(db: Db, id: string): Promise<CinemaRow | null> {
  return must(await db.from("cinemas").select("*").eq("id", id).maybeSingle(), "cinema") as CinemaRow | null;
}

function cinemaColumns(input: CinemaInput) {
  return {
    name: input.name, address: input.address, locality: input.locality ?? null, postal_code: input.postalCode ?? null,
    latitude: input.latitude ?? null, longitude: input.longitude ?? null, map_url: input.mapUrl ?? null,
    website_url: input.websiteUrl ?? null, official_booking_url: input.officialBookingUrl ?? null,
    screens: input.screens ?? null, amenities: input.amenities,
  };
}

export async function createCinema(db: Db, cityId: string, input: CinemaInput, submittedBy: string | null, verified = false): Promise<CinemaRow> {
  const base = slugify(input.name);
  let slug = base;
  for (let i = 2; await getCinemaBySlug(db, slug); i++) slug = `${base}-${i}`;
  return must(
    await db
      .from("cinemas")
      .insert({
        city_id: cityId, slug, ...cinemaColumns(input), submitted_by: submittedBy,
        verification_status: verified ? "verified" : "pending", verified_at: verified ? new Date().toISOString() : null,
      })
      .select()
      .single(),
    "create cinema",
  ) as CinemaRow;
}

export async function updateCinema(db: Db, id: string, input: CinemaInput): Promise<void> {
  must(await db.from("cinemas").update(cinemaColumns(input)).eq("id", id), "update cinema");
}

export interface AvailabilityView {
  showtime: ShowtimeRow;
  cinema: CinemaRow;
  movie?: MovieSummary;
}

/** Verified availability for one movie across verified cinemas in a city. */
export async function availabilityForMovie(db: Db, movieId: string, cityId: string): Promise<AvailabilityView[]> {
  const cinemas = await listCinemas(db, cityId);
  if (!cinemas.length) return [];
  const today = new Date().toISOString().slice(0, 10);
  const shows = must(
    await db
      .from("showtimes")
      .select("*")
      .eq("movie_id", movieId)
      .eq("verification_status", "verified")
      .in("cinema_id", cinemas.map((c) => c.id))
      .gte("show_date", today)
      .order("show_date")
      .order("show_time"),
    "availability for movie",
  ) as ShowtimeRow[];
  const byId = new Map(cinemas.map((c) => [c.id, c]));
  return shows.map((s) => ({ showtime: s, cinema: byId.get(s.cinema_id)! }));
}

export async function availabilityForCinema(db: Db, cinema: CinemaRow, opts: { includeUnverified?: boolean; includePast?: boolean } = {}): Promise<AvailabilityView[]> {
  let q = db.from("showtimes").select("*").eq("cinema_id", cinema.id);
  if (!opts.includeUnverified) q = q.eq("verification_status", "verified");
  if (!opts.includePast) q = q.gte("show_date", new Date().toISOString().slice(0, 10));
  const shows = must(await q.order("show_date").order("show_time"), "availability for cinema") as ShowtimeRow[];
  const movies = await getMoviesByIds(db, [...new Set(shows.map((s) => s.movie_id))]);
  return shows.map((s) => ({ showtime: s, cinema, movie: movies.get(s.movie_id) }));
}

/** Movies with verified open bookings in a city (for "bookable" filters and highlights). */
export async function bookableMovies(db: Db, cityId: string): Promise<{ movie: MovieSummary; cinemaCount: number }[]> {
  const cinemas = await listCinemas(db, cityId);
  if (!cinemas.length) return [];
  const shows = must(
    await db
      .from("showtimes")
      .select("*")
      .eq("availability", "BOOKINGS_OPEN")
      .eq("verification_status", "verified")
      .in("cinema_id", cinemas.map((c) => c.id))
      .gte("show_date", new Date().toISOString().slice(0, 10)),
    "bookable movies",
  ) as ShowtimeRow[];
  const counts = new Map<string, Set<string>>();
  for (const s of shows) {
    if (!counts.has(s.movie_id)) counts.set(s.movie_id, new Set());
    counts.get(s.movie_id)!.add(s.cinema_id);
  }
  const movies = await getMoviesByIds(db, [...counts.keys()]);
  return [...counts.entries()]
    .filter(([id]) => movies.has(id))
    .map(([id, set]) => ({ movie: movies.get(id)!, cinemaCount: set.size }))
    .sort((a, b) => b.cinemaCount - a.cinemaCount || b.movie.popularity - a.movie.popularity);
}

/** Upcoming movies whose bookings are expected (NOT_YET_AVAILABLE / UPCOMING at a verified cinema). */
export async function openingSoonMovies(db: Db, cityId: string): Promise<MovieSummary[]> {
  const cinemas = await listCinemas(db, cityId);
  if (!cinemas.length) return [];
  const shows = must(
    await db.from("showtimes").select("*").in("availability", ["NOT_YET_AVAILABLE", "UPCOMING"]).eq("verification_status", "verified").in("cinema_id", cinemas.map((c) => c.id)),
    "opening soon",
  ) as ShowtimeRow[];
  const open = new Set((await bookableMovies(db, cityId)).map((b) => b.movie.tmdbId));
  const movies = await getMoviesByIds(db, [...new Set(shows.map((s) => s.movie_id))]);
  return [...movies.values()].filter((m) => !open.has(m.tmdbId)).sort((a, b) => (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999"));
}
