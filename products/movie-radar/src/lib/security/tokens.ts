import { hmacBase64Url, safeEqual } from "./crypto";

/**
 * Compact signed tokens: base64url(JSON payload) + "." + HMAC. Used for
 * unsubscribe links and demo sessions. Not encrypted — never put secrets in them.
 */
export function signToken(payload: Record<string, unknown>, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${hmacBase64Url(secret, body)}`;
}

export function verifyToken<T extends Record<string, unknown>>(token: string | null | undefined, secret: string): T | null {
  if (!token || token.length > 2048) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || !safeEqual(sig, hmacBase64Url(secret, body))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { exp?: number };
    if (typeof payload.exp === "number" && payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

export type UnsubscribeScope = "booking_alerts" | "release_reminders" | "weekly_digest" | "marketing" | "all";

export function unsubscribeToken(userId: string, scope: UnsubscribeScope, secret: string): string {
  return signToken({ u: userId, s: scope, k: "unsub" }, secret);
}

export function readUnsubscribeToken(token: string | null | undefined, secret: string): { userId: string; scope: UnsubscribeScope } | null {
  const p = verifyToken<{ u: string; s: UnsubscribeScope; k: string }>(token, secret);
  if (!p || p.k !== "unsub" || typeof p.u !== "string") return null;
  return { userId: p.u, scope: p.s };
}
