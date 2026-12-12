import { NextResponse, type NextRequest } from "next/server";
import { searchMovies } from "@/lib/tmdb/client";
import { rateLimit, LIMITS } from "@/lib/security/rate-limit";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const rl = rateLimit(`search:${ip}`, LIMITS.search.limit, LIMITS.search.windowMs);
  if (!rl.ok) return NextResponse.json({ items: [], error: "rate_limited" }, { status: 429, headers: { "retry-after": String(rl.retryAfterSeconds) } });
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 100);
  const page = await searchMovies(q);
  return NextResponse.json(
    { items: page.items.slice(0, 8).map((m) => ({ tmdbId: m.tmdbId, title: m.title, year: m.releaseDate?.slice(0, 4) ?? null, language: m.originalLanguage })), source: page.source },
    { headers: { "cache-control": "private, max-age=60" } },
  );
}
