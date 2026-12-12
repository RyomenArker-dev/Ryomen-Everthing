import Link from "next/link";
import type { MovieSummary } from "@/types/movie";
import { Poster } from "./Poster";
import { metaLine, daysUntil } from "./format";
import { DemoBadge } from "@/components/ui/Badge";
import { cn } from "@/components/ui/cn";

export function MovieCard({ movie, reason, badge, className, priority }: { movie: MovieSummary; reason?: string; badge?: React.ReactNode; className?: string; priority?: boolean }) {
  const days = daysUntil(movie.releaseDate);
  return (
    <article className={cn("group relative", className)}>
      <Link href={`/movie/${movie.tmdbId}`} className="block rounded-2xl">
        <div className="relative transition duration-300 group-hover:-translate-y-1">
          <Poster path={movie.posterPath} title={movie.title} priority={priority} className="shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)] ring-1 ring-line group-hover:ring-gold-400/50" />
          <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
            {badge}
            {movie.isDemo && <DemoBadge />}
          </div>
          {movie.voteAverage !== null && (
            <span className="absolute bottom-2 right-2 rounded-full bg-ink-950/85 px-2 py-0.5 text-xs font-bold text-gold-300 backdrop-blur" aria-label={`Rated ${movie.voteAverage} out of 10 on TMDB`}>
              ★ {movie.voteAverage.toFixed(1)}
            </span>
          )}
          {days !== null && days > 0 && days <= 60 && (
            <span className="absolute bottom-2 left-2 rounded-full bg-signal-500/90 px-2 py-0.5 text-xs font-bold text-white">in {days}d</span>
          )}
        </div>
        <h3 className="mt-3 line-clamp-2 font-sans text-[0.95rem] font-bold leading-snug text-text group-hover:text-gold-200">{movie.title}</h3>
        <p className="mt-0.5 text-xs text-muted">{metaLine(movie)}</p>
      </Link>
      {reason && <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-gold-200/90">{reason}</p>}
    </article>
  );
}

export function MovieRail({ movies, reasons, emptyText = "Nothing to show yet." }: { movies: MovieSummary[]; reasons?: Record<number, string>; emptyText?: string }) {
  if (!movies.length) return <p className="surface px-5 py-8 text-center text-sm text-muted">{emptyText}</p>;
  return (
    <div className="scroll-rail -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      {movies.map((m, i) => (
        <MovieCard key={m.tmdbId} movie={m} reason={reasons?.[m.tmdbId]} priority={i < 3} className="w-36 shrink-0 sm:w-44" />
      ))}
    </div>
  );
}

export function MovieGrid({ movies, reasons }: { movies: MovieSummary[]; reasons?: Record<number, string> }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 xs:grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {movies.map((m, i) => (
        <li key={m.tmdbId}><MovieCard movie={m} reason={reasons?.[m.tmdbId]} priority={i < 4} /></li>
      ))}
    </ul>
  );
}
