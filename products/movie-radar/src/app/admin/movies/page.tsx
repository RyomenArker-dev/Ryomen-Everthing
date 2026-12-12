import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/manage/ActionControls";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { must, rows } from "@/lib/db/types";
import { refreshMovieAction } from "@/features/admin/actions";
import { languageName } from "@/lib/constants";
import { isCatalogueDemo } from "@/lib/env";
import { Notice } from "@/components/ui/States";
import type { MovieRow } from "@/types/db";

export const metadata: Metadata = { title: "Movies · Admin", robots: { index: false } };

export default async function AdminMovies() {
  await requirePermission("showtimes.manage");
  const { service } = await getDb();
  const movies = must(await service.from("movies").select("*").order("release_date", { ascending: false }).limit(200), "movies") as MovieRow[];
  const [follows, shows] = await Promise.all([
    rows<{ movie_id: string }>(service.from("followed_movies").select("movie_id").eq("is_active", true).limit(20000), "f"),
    rows<{ movie_id: string }>(service.from("showtimes").select("movie_id").limit(20000), "s"),
  ]);
  const tally = (rows: { movie_id: string }[]) => rows.reduce((m, r) => m.set(r.movie_id, (m.get(r.movie_id) ?? 0) + 1), new Map<string, number>());
  const f = tally(follows);
  const s = tally(shows);
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted">Movies are mirrored from TMDB when someone follows them, adds them to a watchlist, or a showtime is recorded. Metadata comes from TMDB; ticket availability never does.</p>
      {isCatalogueDemo() && <Notice tone="info">TMDB isn&apos;t configured: the catalogue is the fictional demo set, so refreshing is unavailable.</Notice>}
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line bg-ink-850 text-xs uppercase tracking-wide text-subtle"><tr><th className="px-4 py-3">Movie</th><th className="px-4 py-3">Release</th><th className="px-4 py-3">Language</th><th className="px-4 py-3">Alerts</th><th className="px-4 py-3">Showtimes</th><th className="px-4 py-3" /></tr></thead>
          <tbody>
            {movies.map((m) => (
              <tr key={m.id} className="border-b border-line/60 last:border-0">
                <td className="px-4 py-3 font-semibold"><Link href={`/movie/${m.tmdb_id}`} className="hover:text-gold-200">{m.title}</Link><div className="text-xs font-normal text-muted">TMDB #{m.tmdb_id}</div></td>
                <td className="px-4 py-3">{m.release_date ?? "TBA"}</td>
                <td className="px-4 py-3">{languageName(m.original_language)}</td>
                <td className="px-4 py-3 tabular-nums">{f.get(m.id) ?? 0}</td>
                <td className="px-4 py-3 tabular-nums">{s.get(m.id) ?? 0}</td>
                <td className="px-4 py-3">{!isCatalogueDemo() && <ActionButton action={refreshMovieAction.bind(null, m.tmdb_id)}>Refresh from TMDB</ActionButton>}</td>
              </tr>
            ))}
            {!movies.length && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">No tracked movies yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
