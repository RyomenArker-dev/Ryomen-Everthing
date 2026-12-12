import "server-only";
import { headers } from "next/headers";
import { getCurrentUser, hasPermission, type SessionUser } from "@/lib/auth/session";
import type { Permission } from "@/lib/admin/permissions";
import { rateLimit, LIMITS } from "@/lib/security/rate-limit";
import { sha256 } from "@/lib/security/crypto";

export class GuardError extends Error {}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function ipHash(): Promise<string> {
  return sha256(`ip:${await clientIp()}`).slice(0, 32);
}

export async function userAgent(): Promise<string | null> {
  return (await headers()).get("user-agent");
}

export async function limit(bucket: keyof typeof LIMITS, key?: string) {
  const { limit: max, windowMs } = LIMITS[bucket];
  const r = rateLimit(`${bucket}:${key ?? (await clientIp())}`, max, windowMs);
  if (!r.ok) throw new GuardError(`Too many requests. Please try again in ${r.retryAfterSeconds} seconds.`);
}

export async function actionUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new GuardError("Please sign in to continue.");
  if (user.isSuspended) throw new GuardError("This account is suspended.");
  await limit("mutation", user.id);
  return user;
}

export async function actionPermission(permission: Permission): Promise<SessionUser> {
  const user = await actionUser();
  if (!hasPermission(user, permission)) throw new GuardError("You don't have permission to do that.");
  return user;
}

export async function actionOwner(cinemaId: string): Promise<SessionUser> {
  const user = await actionUser();
  if (!user.ownedCinemaIds.includes(cinemaId) && !hasPermission(user, "showtimes.manage")) {
    throw new GuardError("You can only manage cinemas assigned to your account.");
  }
  return user;
}

/** Run an action body, converting guard/validation errors to a friendly result. */
export async function safely<T>(run: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof GuardError) return { ok: false, error: error.message };
    // Next.js redirects/not-found are thrown as errors with a digest; rethrow them.
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("[action]", error);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
