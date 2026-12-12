export interface MovieSummary {
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  overview: string;
  releaseDate: string | null; // YYYY-MM-DD, null when not announced
  posterPath: string | null;
  backdropPath: string | null;
  genreIds: number[];
  originalLanguage: string | null;
  popularity: number;
  voteAverage: number | null;
  voteCount: number;
  isDemo?: boolean;
}

export interface Person {
  tmdbId: number;
  name: string;
  role: string; // character for cast, job for crew
  profilePath: string | null;
}

export interface Trailer {
  key: string;
  name: string;
  site: "YouTube";
}

export interface MovieDetails extends MovieSummary {
  runtimeMinutes: number | null;
  genres: { id: number; name: string }[];
  spokenLanguages: string[];
  tagline: string | null;
  status: string | null;
  cast: Person[];
  directors: Person[];
  crew: Person[];
  trailers: Trailer[];
  similar: MovieSummary[];
  certification: string | null;
}

export type CatalogueSource = "tmdb" | "demo" | "unavailable";

export interface CataloguePage<T = MovieSummary> {
  items: T[];
  page: number;
  totalPages: number;
  totalResults: number;
  source: CatalogueSource;
  error?: string;
}

export interface PersonSummary {
  tmdbId: number;
  name: string;
  knownFor: string | null;
  profilePath: string | null;
}
