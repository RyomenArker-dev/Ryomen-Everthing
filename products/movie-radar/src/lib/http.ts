import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { rateLimit } from "@/lib/security/rate-limit";

export const MAX_BODY_BYTES = 1_000_000;

export function requestIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

/** Read the raw body (needed for signature checks) with a size cap. */
export async function readRawBody(req: NextRequest): Promise<string | null> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return null;
  const text = await req.text();
  return Buffer.byteLength(text) > MAX_BODY_BYTES ? null : text;
}

export function limited(req: NextRequest, bucket: string, cfg: { limit: number; windowMs: number }): NextResponse | null {
  const r = rateLimit(`${bucket}:${requestIp(req)}`, cfg.limit, cfg.windowMs);
  return r.ok ? null : NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": String(r.retryAfterSeconds) } });
}

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
