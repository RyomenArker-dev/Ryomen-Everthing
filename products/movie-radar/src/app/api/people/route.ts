import { NextResponse, type NextRequest } from "next/server";
import { searchPeople } from "@/lib/tmdb/client";
import { getCurrentUser } from "@/lib/auth/session";
import { rateLimit, LIMITS } from "@/lib/security/rate-limit";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ items: [] }, { status: 401 });
  const rl = rateLimit(`people:${user.id}`, LIMITS.search.limit, LIMITS.search.windowMs);
  if (!rl.ok) return NextResponse.json({ items: [] }, { status: 429 });
  const kind = req.nextUrl.searchParams.get("kind") === "director" ? "director" : "actor";
  const items = await searchPeople(req.nextUrl.searchParams.get("q") ?? "", kind);
  return NextResponse.json({ items });
}
