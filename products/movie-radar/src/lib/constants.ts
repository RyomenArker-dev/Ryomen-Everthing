export const APP_NAME = "Movie Radar";
export const TAGLINE = "Never miss a movie. Never miss a ticket.";
export const DEFAULT_CITY_SLUG = "visakhapatnam";
export const CURRENCY = "INR";

export const LANGUAGES = [
  { code: "te", name: "Telugu", native: "తెలుగు" },
  { code: "hi", name: "Hindi", native: "हिन्दी" },
  { code: "en", name: "English", native: "English" },
  { code: "ta", name: "Tamil", native: "தமிழ்" },
  { code: "ml", name: "Malayalam", native: "മലയാളം" },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ" },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]["code"];
export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [LanguageCode, ...LanguageCode[]];

export function languageName(code: string | null | undefined): string {
  if (!code) return "Unknown";
  return LANGUAGES.find((l) => l.code === code)?.name ?? code.toUpperCase();
}

/** TMDB's published movie genre ids. */
export const GENRES: { id: number; name: string }[] = [
  { id: 28, name: "Action" }, { id: 12, name: "Adventure" }, { id: 16, name: "Animation" },
  { id: 35, name: "Comedy" }, { id: 80, name: "Crime" }, { id: 99, name: "Documentary" },
  { id: 18, name: "Drama" }, { id: 10751, name: "Family" }, { id: 14, name: "Fantasy" },
  { id: 36, name: "History" }, { id: 27, name: "Horror" }, { id: 10402, name: "Music" },
  { id: 9648, name: "Mystery" }, { id: 10749, name: "Romance" }, { id: 878, name: "Science Fiction" },
  { id: 53, name: "Thriller" }, { id: 10752, name: "War" }, { id: 37, name: "Western" },
];
export function genreName(id: number): string {
  return GENRES.find((g) => g.id === id)?.name ?? "Other";
}

export const INTERESTS = [
  "Mass entertainers", "Psychological mysteries", "Family dramas", "Mythology & epics",
  "Feel-good comedies", "Edge-of-seat thrillers", "Love stories", "Big-screen spectacles",
  "Festival & indie cinema", "Biopics & true stories", "Horror nights", "Animated adventures",
] as const;

export const AVAILABILITY = {
  UPCOMING: { label: "Upcoming", tone: "neutral" },
  NOT_YET_AVAILABLE: { label: "Not Yet Available", tone: "muted" },
  BOOKINGS_OPEN: { label: "Bookings Open", tone: "success" },
  SOLD_OUT: { label: "Sold Out", tone: "danger" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
  UNKNOWN: { label: "Availability Unknown", tone: "muted" },
} as const;
export type AvailabilityStatus = keyof typeof AVAILABILITY;
export const AVAILABILITY_STATUSES = Object.keys(AVAILABILITY) as [AvailabilityStatus, ...AvailabilityStatus[]];

export const NOT_CONNECTED_MESSAGE = "Live availability not connected yet.";
