import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";
import { getServiceDb, isDbAvailable } from "@/lib/db";
import { rows } from "@/lib/db/types";
import { getTrending, getUpcoming } from "@/lib/tmdb/client";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = appUrl();
  const now = new Date();
  const entries: MetadataRoute.Sitemap = ["", "/discover", "/upcoming", "/cinemas", "/about", "/privacy", "/terms"].map((p) => ({
    url: `${base}${p}`, lastModified: now, changeFrequency: p === "" || p === "/upcoming" ? "daily" : "weekly", priority: p === "" ? 1 : 0.7,
  }));
  const movieIds = new Set<number>();
  try {
    const [trending, upcoming] = await Promise.all([getTrending(), getUpcoming()]);
    for (const m of [...trending.items, ...upcoming.items]) movieIds.add(m.tmdbId);
  } catch {
    /* TMDB unavailable: skip */
  }
  if (isDbAvailable()) {
    try {
      const db = getServiceDb();
      const cinemas = await rows<{ slug: string; updated_at: string }>(db.from("cinemas").select("slug, updated_at").eq("verification_status", "verified"), "sitemap cinemas");
      for (const c of cinemas) entries.push({ url: `${base}/cinemas/${c.slug}`, lastModified: new Date(c.updated_at), changeFrequency: "daily", priority: 0.6 });
      const tracked = await rows<{ tmdb_id: number }>(db.from("movies").select("tmdb_id").limit(2000), "sitemap movies");
      for (const m of tracked) movieIds.add(m.tmdb_id);
    } catch {
      /* database unavailable: skip */
    }
  }
  for (const id of movieIds) entries.push({ url: `${base}/movie/${id}`, changeFrequency: "daily", priority: 0.6 });
  return entries;
}
