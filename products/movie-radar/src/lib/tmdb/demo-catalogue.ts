/**
 * DEMO CATALOGUE — entirely fictional films, people and synopses used only
 * when TMDB_API_KEY is not configured in development / demo mode. Nothing
 * here describes a real movie or person. Every item carries `isDemo: true`
 * and the UI labels it "Demo".
 */
import type { MovieDetails, MovieSummary, Person } from "@/types/movie";

export const DEMO_ID_OFFSET = 900_000_000;

interface DemoSeed {
  n: number;
  title: string;
  lang: string;
  genres: number[];
  days: number | null; // release offset from today; null = date not announced
  overview: string;
  runtime: number;
  popularity: number;
  rating: number | null;
  director: string;
  cast: string[];
  tagline?: string;
}

const SEEDS: DemoSeed[] = [
  { n: 1, title: "Tidewater", lang: "te", genres: [53, 9648], days: -12, runtime: 148, popularity: 96, rating: 7.9, director: "Ravi Kondapalli", cast: ["Arjun Varma", "Meghana Rao", "Sai Teja"], overview: "A harbour pilot in a coastal city finds a ledger that links a decades-old shipwreck to the family that now runs the port.", tagline: "The sea keeps every secret." },
  { n: 2, title: "Kalyani's Kitchen", lang: "te", genres: [35, 10751], days: -25, runtime: 132, popularity: 71, rating: 7.2, director: "Swathi Pendyala", cast: ["Lakshmi Prasanna", "Vamsi Krishna"], overview: "A retired cook reopens her late husband's mess hall and accidentally becomes the most talked-about caterer in town." },
  { n: 3, title: "Iron Monsoon", lang: "te", genres: [28, 18], days: 9, runtime: 165, popularity: 99, rating: null, director: "Mahesh Gorantla", cast: ["Arjun Varma", "Keerthana Reddy", "Bhaskar Naidu"], overview: "When a cyclone cuts a mining town off from the world, a suspended police officer must keep order as old rivalries surface.", tagline: "Some storms are man-made." },
  { n: 4, title: "The Quiet Frequency", lang: "en", genres: [878, 53], days: -5, runtime: 118, popularity: 88, rating: 7.6, director: "Hannah Lowell", cast: ["Daniel Okafor", "Mira Castell"], overview: "A radio astronomer receives a signal that repeats a conversation she has not had yet." },
  { n: 5, title: "Dil Ka Daakiya", lang: "hi", genres: [10749, 35], days: -18, runtime: 139, popularity: 64, rating: 6.9, director: "Rohan Mehra", cast: ["Kabir Anand", "Ishita Sen"], overview: "A small-town postman delivers love letters for an entire village while hiding the one he cannot send." },
  { n: 6, title: "Velicham", lang: "ta", genres: [18, 36], days: 21, runtime: 151, popularity: 58, rating: null, director: "Karthik Subramanian", cast: ["Anbu Selvan", "Nila Raghavan"], overview: "A lighthouse keeper's daughter documents the last year of a fishing hamlet before it is relocated." },
  { n: 7, title: "Mazhavil Nights", lang: "ml", genres: [9648, 18], days: -40, runtime: 127, popularity: 52, rating: 8.1, director: "Anjali Menon Varghese", cast: ["Joju Mathew", "Parvathy Nair"], overview: "Three friends reunite at a rain-soaked homestay, and each brings a different version of the night they stopped speaking." },
  { n: 8, title: "Garuda Rekha", lang: "kn", genres: [28, 14], days: 35, runtime: 158, popularity: 77, rating: null, director: "Prashanth Hegde", cast: ["Dhruva Gowda", "Ramya Shetty"], overview: "A temple sculptor discovers that the carvings he restores predict the fall of the kingdom's tyrant." },
  { n: 9, title: "Second Show", lang: "te", genres: [27, 53], days: 4, runtime: 124, popularity: 83, rating: null, director: "Nikhil Dasari", cast: ["Sai Teja", "Divya Bharathi Rao"], overview: "A single-screen theatre's night watchman notices that the same audience returns every night — and none of them leave." },
  { n: 10, title: "Paper Kites", lang: "en", genres: [16, 10751, 12], days: -9, runtime: 98, popularity: 69, rating: 7.4, director: "Lena Ortiz", cast: ["Voice: Sam Rivers", "Voice: Priya Das"], overview: "A paper kite torn from a festival sky sets out across the city to find the child who made it." },
  { n: 11, title: "Rangamarthanda Express", lang: "te", genres: [18, 10402], days: 60, runtime: 142, popularity: 61, rating: null, director: "Swathi Pendyala", cast: ["Bhaskar Naidu", "Lakshmi Prasanna"], overview: "A travelling theatre troupe takes one last tour across Andhra by train." },
  { n: 12, title: "Code Name: Kesari", lang: "hi", genres: [28, 53], days: 14, runtime: 155, popularity: 92, rating: null, director: "Vikram Bhalla", cast: ["Aditya Rathore", "Ishita Sen"], overview: "An intelligence analyst must go into the field when her own encrypted report is used to frame her." },
  { n: 13, title: "Moonlit Ghats", lang: "te", genres: [10749, 18], days: -60, runtime: 136, popularity: 47, rating: 7.0, director: "Ravi Kondapalli", cast: ["Vamsi Krishna", "Meghana Rao"], overview: "Two strangers meet each evening on a hill road above the city and agree never to exchange names." },
  { n: 14, title: "The Long Innings", lang: "en", genres: [18, 36], days: 45, runtime: 129, popularity: 55, rating: null, director: "Marcus Hale", cast: ["Theo Banks", "Grace Lin"], overview: "A cricket umpire's final season becomes a reckoning with the match-fixing scandal he once ignored." },
  { n: 15, title: "Kaadu Kathe", lang: "kn", genres: [12, 10751], days: -20, runtime: 117, popularity: 43, rating: 7.3, director: "Prashanth Hegde", cast: ["Ramya Shetty", "Chinmay Rao"], overview: "A forest guard and his nephew track a missing elephant through the Western Ghats." },
  { n: 16, title: "Nizhal", lang: "ta", genres: [80, 9648], days: 7, runtime: 133, popularity: 74, rating: null, director: "Karthik Subramanian", cast: ["Anbu Selvan", "Meera Krishnan"], overview: "A crime-scene photographer realises a figure appears in the background of every case she has shot this year." },
  { n: 17, title: "Arambham", lang: "te", genres: [28, 80], days: null, runtime: 160, popularity: 90, rating: null, director: "Mahesh Gorantla", cast: ["Arjun Varma", "Keerthana Reddy"], overview: "The origin story of a dockyard union leader who rose against a smuggling syndicate. Release date not yet announced." },
  { n: 18, title: "Chai & Chaos", lang: "hi", genres: [35], days: -3, runtime: 121, popularity: 66, rating: 6.8, director: "Rohan Mehra", cast: ["Kabir Anand", "Tanvi Joshi"], overview: "A tea stall owner's viral video turns his quiet lane into the city's least-wanted tourist attraction." },
  { n: 19, title: "Oru Kadal Yathra", lang: "ml", genres: [12, 18], days: 28, runtime: 140, popularity: 49, rating: null, director: "Anjali Menon Varghese", cast: ["Joju Mathew", "Nimisha George"], overview: "A fisherman sails his late father's boat to the island the family left two generations ago." },
  { n: 20, title: "Starfall Academy", lang: "en", genres: [14, 12], days: 18, runtime: 131, popularity: 81, rating: null, director: "Lena Ortiz", cast: ["Mira Castell", "Daniel Okafor"], overview: "Students at a school for weather-makers must stop a storm one of them created by accident." },
  { n: 21, title: "Godavari Goodbyes", lang: "te", genres: [10751, 18], days: -32, runtime: 138, popularity: 57, rating: 7.8, director: "Swathi Pendyala", cast: ["Lakshmi Prasanna", "Sai Teja", "Divya Bharathi Rao"], overview: "A family gathers at their ancestral riverside home for one final festival before it is sold." },
  { n: 22, title: "Mind Games", lang: "te", genres: [53, 9648, 18], days: 2, runtime: 129, popularity: 86, rating: null, director: "Nikhil Dasari", cast: ["Meghana Rao", "Bhaskar Naidu"], overview: "A psychiatrist suspects her newest patient is rehearsing a crime — with her as the alibi.", tagline: "Trust no memory." },
  { n: 23, title: "Thunder Lane", lang: "ta", genres: [28, 35], days: -14, runtime: 146, popularity: 72, rating: 6.6, director: "Siva Rajan", cast: ["Meera Krishnan", "Arul Prakash"], overview: "Two rival auto-rickshaw drivers team up to win a city-wide race with a life-changing prize." },
  { n: 24, title: "Sarihaddu", lang: "te", genres: [10752, 18], days: 75, runtime: 157, popularity: 63, rating: null, director: "Ravi Kondapalli", cast: ["Arjun Varma", "Vamsi Krishna"], overview: "Two brothers from a border village serve on opposite ends of a long, cold watch." },
];

function isoDaysFromNow(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function personId(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return DEMO_ID_OFFSET + (h % 1_000_000);
}

function toSummary(s: DemoSeed): MovieSummary {
  return {
    tmdbId: DEMO_ID_OFFSET + s.n,
    title: s.title,
    originalTitle: s.title,
    overview: s.overview,
    releaseDate: s.days === null ? null : isoDaysFromNow(s.days),
    posterPath: null,
    backdropPath: null,
    genreIds: s.genres,
    originalLanguage: s.lang,
    popularity: s.popularity,
    voteAverage: s.rating,
    voteCount: s.rating ? 100 + s.n * 37 : 0,
    isDemo: true,
  };
}

export function demoMovies(): MovieSummary[] {
  return SEEDS.map(toSummary);
}

export function isDemoTmdbId(id: number): boolean {
  return id > DEMO_ID_OFFSET && id < DEMO_ID_OFFSET + 1000;
}

export function demoDetails(tmdbId: number): MovieDetails | null {
  const seed = SEEDS.find((s) => DEMO_ID_OFFSET + s.n === tmdbId);
  if (!seed) return null;
  const summary = toSummary(seed);
  const cast: Person[] = seed.cast.map((name, i) => ({ tmdbId: personId(name), name, role: `Lead ${i + 1}`, profilePath: null }));
  const directors: Person[] = [{ tmdbId: personId(seed.director), name: seed.director, role: "Director", profilePath: null }];
  const similar = SEEDS.filter((s) => s.n !== seed.n && s.genres.some((g) => seed.genres.includes(g)))
    .slice(0, 8)
    .map(toSummary);
  return {
    ...summary,
    runtimeMinutes: seed.runtime,
    genres: seed.genres.map((id) => ({ id, name: "" })),
    spokenLanguages: [seed.lang],
    tagline: seed.tagline ?? null,
    status: seed.days !== null && seed.days <= 0 ? "Released" : "Planned",
    cast,
    directors,
    crew: directors,
    trailers: [],
    similar,
    certification: null,
  };
}

/** Fictional people for the Movie DNA actor/director pickers in demo mode. */
export function demoPeople(kind: "actor" | "director") {
  const names = new Set<string>();
  for (const s of SEEDS) {
    if (kind === "director") names.add(s.director);
    else s.cast.filter((c) => !c.startsWith("Voice:")).forEach((c) => names.add(c));
  }
  return [...names].map((name) => ({ tmdbId: personId(name), name, knownFor: "Demo person", profilePath: null }));
}

/** Movie ids featuring a demo person (used to emulate TMDB's with_people filter). */
export function demoMoviesWithPerson(tmdbPersonId: number): number[] {
  return SEEDS.filter((s) => [s.director, ...s.cast].some((n) => personId(n) === tmdbPersonId)).map((s) => DEMO_ID_OFFSET + s.n);
}
