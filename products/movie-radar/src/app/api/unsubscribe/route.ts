import { NextResponse, type NextRequest } from "next/server";
import { getServiceDb, isDbAvailable } from "@/lib/db";
import { appSecret, appUrl } from "@/lib/env";
import { readUnsubscribeToken } from "@/lib/security/tokens";
import { applyEmailUnsubscribe } from "@/lib/notifications/unsubscribe";
import { rateLimit, LIMITS } from "@/lib/security/rate-limit";
import { reportError } from "@/lib/ops";

/** RFC 8058 one-click unsubscribe (mail clients POST here). */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`unsub:${ip}`, LIMITS.mutation.limit, LIMITS.mutation.windowMs).ok) return new NextResponse("Too many requests", { status: 429 });
  const parsed = readUnsubscribeToken(req.nextUrl.searchParams.get("token"), appSecret());
  if (!parsed) return new NextResponse("Invalid token", { status: 400 });
  if (!isDbAvailable()) return new NextResponse("Unavailable", { status: 503 });
  try {
    await applyEmailUnsubscribe(getServiceDb(), parsed.userId, parsed.scope);
    return new NextResponse("Unsubscribed", { status: 200 });
  } catch (error) {
    await reportError(null, "unsubscribe", error);
    return new NextResponse("Error", { status: 500 });
  }
}

/** GET never changes state (link scanners prefetch URLs); send people to the confirm page. */
export function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  return NextResponse.redirect(`${appUrl()}/unsubscribe?token=${encodeURIComponent(token)}`, 303);
}
