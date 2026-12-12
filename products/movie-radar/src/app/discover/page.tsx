import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/Card";
import { MovieGrid } from "@/components/movie/MovieCard";
import { EmptyState, Notice } from "@/components/ui/States";
import { Button, LinkButton } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Form";
import { discoverQuerySchema } from "@/lib/validation/schemas";
import { discoverMovies, searchMovies, type SortKey } from "@/lib/tmdb/client";
import { GENRES, LANGUAGES, NOT_CONNECTED_MESSAGE } from "@/lib/constants";
import { getActiveCity } from "@/lib/city";
import { getDb, isDbAvailable } from "@/lib/db";
import { bookableMovies } from "@/lib/db/repo/cinemas";
import type { CataloguePage, MovieSummary } from "@/types/movie";

export const metadata: Metadata = {
  title: "Discover movies",
  description: "Search and filter Telugu, Hindi, English, Tamil, Malayalam and Kannada movies by genre, language, release date, rating and local cinema availability.",
  alternates: { canonical: "/discover" },
};

const SORTS: { value: SortKey; label: string }[] = [
  { value: "popularity", label: "Most popular" },
  { value: "rating", label: "Highest rated" },
  { value: "release_desc", label: "Newest first" },
  { value: "release_asc", label: "Oldest first" },
  { value: "title", label: "Title A–Z" },
];

type Search = Record<string, string | string[] | undefined>;

function applyLocalFilters(items: MovieSummary[], f: { genre?: number; lang?: string; from?: string; to?: string; rating?: number; popular?: string }) {
  return items.filter(
    (m) =>
      (!f.genre || m.genreIds.includes(f.genre)) &&
      (!f.lang || m.originalLanguage === f.lang) &&
      (!f.from || (m.releaseDate && m.releaseDate >= f.from)) &&
      (!f.to || (m.releaseDate && m.releaseDate <= f.to)) &&
      (!f.rating || (m.voteAverage ?? 0) >= f.rating) &&
      (!f.popular || m.popularity >= 20),
  );
}

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<Search> }) {
  const raw = await searchParams;
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v || undefined]));
  const f = discoverQuerySchema.parse(flat);
  const page = f.page ?? 1;
  const city = await getActiveCity();

  let result: CataloguePage;
  let heading = "All movies";
  if (f.bookable) {
    heading = `Bookable in ${city.name}`;
    const bookable = isDbAvailable() ? await bookableMovies((await getDb()).service, city.id) : [];
    const items = applyLocalFilters(bookable.map((b) => b.movie), f).filter((m) => !f.q || m.title.toLowerCase().includes(f.q.toLowerCase()));
    result = { items, page: 1, totalPages: 1, totalResults: items.length, source: "tmdb" };
  } else if (f.q) {
    heading = `Results for “${f.q}”`;
    const r = await searchMovies(f.q, page);
    result = { ...r, items: applyLocalFilters(r.items, f) };
  } else {
    result = await discoverMovies({
      genreIds: f.genre ? [f.genre] : undefined, language: f.lang, releaseFrom: f.from, releaseTo: f.to, minRating: f.rating,
      minPopularity: f.popular ? 20 : undefined, sort: f.sort ?? "popularity", page,
    });
  }

  const qs = (overrides: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...flat, ...overrides })) if (v !== undefined && v !== "") p.set(k, String(v));
    return `/discover?${p.toString()}`;
  };
  const activeCount = [f.genre, f.lang, f.from, f.to, f.rating, f.popular, f.bookable].filter(Boolean).length;

  const filters = (
    <form method="get" action="/discover" className="space-y-4" aria-label="Filter movies">
      <Field label="Title" htmlFor="q"><Input id="q" name="q" type="search" defaultValue={f.q} placeholder="e.g. Tidewater" /></Field>
      <Field label="Genre" htmlFor="genre">
        <Select id="genre" name="genre" defaultValue={f.genre ?? ""}>
          <option value="">Any genre</option>
          {GENRES.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Select>
      </Field>
      <Field label="Language" htmlFor="lang">
        <Select id="lang" name="lang" defaultValue={f.lang ?? ""}>
          <option value="">All six languages</option>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name} · {l.native}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Released from" htmlFor="from"><Input id="from" name="from" type="date" defaultValue={f.from} /></Field>
        <Field label="Released to" htmlFor="to"><Input id="to" name="to" type="date" defaultValue={f.to} /></Field>
      </div>
      <Field label="Minimum rating (TMDB)" htmlFor="rating">
        <Select id="rating" name="rating" defaultValue={f.rating ?? ""}>
          <option value="">Any rating</option>
          {[6, 7, 8].map((r) => <option key={r} value={r}>{r}+ ★</option>)}
        </Select>
      </Field>
      <Field label="Sort by" htmlFor="sort">
        <Select id="sort" name="sort" defaultValue={f.sort ?? "popularity"}>
          {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </Select>
      </Field>
      <fieldset className="space-y-2.5">
        <legend className="mb-1 text-sm font-semibold">Show only</legend>
        <label className="flex items-center gap-2.5 text-sm text-muted"><input type="checkbox" name="popular" value="1" defaultChecked={Boolean(f.popular)} className="h-4 w-4 accent-[#e8b04b]" /> Popular titles</label>
        <label className="flex items-center gap-2.5 text-sm text-muted"><input type="checkbox" name="bookable" value="1" defaultChecked={Boolean(f.bookable)} className="h-4 w-4 accent-[#e8b04b]" /> Bookings open in {city.name}</label>
      </fieldset>
      <div className="flex gap-2 pt-1">
        <Button type="submit" className="flex-1">Apply filters</Button>
        <LinkButton href="/discover" variant="ghost">Reset</LinkButton>
      </div>
    </form>
  );

  return (
    <div className="container-page">
      <PageHeader eyebrow="Discover" title="Find your next movie" description="Search the catalogue and filter by genre, language, release date, rating and what's bookable near you." />
      <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
        <aside className="hidden lg:block">
          <div className="surface sticky top-24 p-5">{filters}</div>
        </aside>
        <details className="surface group p-0 lg:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-semibold">
            <span>Filters &amp; sort {activeCount > 0 && <span className="ml-2 rounded-full bg-gold-400 px-2 py-0.5 text-xs text-ink-950">{activeCount}</span>}</span>
            <span className="text-muted transition group-open:rotate-180" aria-hidden>⌄</span>
          </summary>
          <div className="border-t border-line p-5">{filters}</div>
        </details>

        <section aria-labelledby="results-heading" aria-live="polite">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="results-heading" className="text-xl font-semibold">{heading}</h2>
            {result.source !== "unavailable" && <p className="text-sm text-muted">{result.totalResults.toLocaleString("en-IN")} title{result.totalResults === 1 ? "" : "s"}</p>}
          </div>
          {result.source === "unavailable" ? (
            <Notice tone="warning">{result.error}</Notice>
          ) : result.items.length === 0 ? (
            <EmptyState
              icon="⌕"
              title={f.bookable ? "Nothing bookable right now" : "No movies match these filters"}
              description={f.bookable ? `${NOT_CONNECTED_MESSAGE} Follow movies to get an alert when verified bookings open.` : "Try removing a filter or searching a different title."}
              action={<LinkButton href="/discover" variant="secondary">Clear filters</LinkButton>}
            />
          ) : (
            <MovieGrid movies={result.items} />
          )}
          {result.totalPages > 1 && (
            <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-3">
              {page > 1 ? <Link href={qs({ page: page - 1 })} className="rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-line-strong hover:bg-white/[0.06]" rel="prev">← Previous</Link> : <span />}
              <span className="text-sm text-muted">Page {page} of {result.totalPages}</span>
              {page < result.totalPages && <Link href={qs({ page: page + 1 })} className="rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-line-strong hover:bg-white/[0.06]" rel="next">Next →</Link>}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
