import "server-only";
import { randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { demoDb, bootstrapUserRows, hashPassword } from "@/lib/demo/store";
import { appSecret } from "@/lib/env";
import { signToken, verifyToken } from "@/lib/security/tokens";

/** DEMO MODE authentication — in-memory accounts, signed session cookie. */
export const DEMO_COOKIE = "mr_demo_session";

interface DemoUser {
  id: string;
  email: string;
  password_hash: string;
  email_confirmed_at: string | null;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function users(): DemoUser[] {
  return demoDb().table("auth_users") as unknown as DemoUser[];
}

export function demoFindUserById(id: string) {
  return users().find((u) => u.id === id) ?? null;
}

export async function demoSignUp(email: string, password: string, displayName: string) {
  if (users().some((u) => u.email === email)) return { error: "An account with this email already exists." };
  const id = randomUUID();
  // Demo accounts are confirmed immediately; production uses Supabase's email confirmation.
  users().push({ id, email, password_hash: hashPassword(password), email_confirmed_at: new Date().toISOString() });
  const city = demoDb().table("cities").find((c) => c.slug === "visakhapatnam");
  bootstrapUserRows(demoDb(), id, displayName, (city?.id as string) ?? null);
  await setDemoSession(id);
  return { userId: id };
}

export async function demoSignIn(email: string, password: string) {
  const user = users().find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.password_hash)) return { error: "Incorrect email or password." };
  await setDemoSession(user.id);
  return { userId: user.id };
}

export function demoUpdatePassword(userId: string, password: string) {
  const user = demoFindUserById(userId);
  if (user) user.password_hash = hashPassword(password);
}

export function demoDeleteUser(userId: string) {
  const db = demoDb();
  db.tables.set("auth_users", db.table("auth_users").filter((u) => u.id !== userId));
}

async function setDemoSession(userId: string) {
  const store = await cookies();
  store.set(DEMO_COOKIE, signToken({ u: userId, k: "demo", exp: Math.floor(Date.now() / 1000) + 7 * 86400 }, appSecret()), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 7 * 86400,
  });
}

export async function demoSignOut() {
  (await cookies()).delete(DEMO_COOKIE);
}

export async function demoSessionUserId(): Promise<string | null> {
  const token = (await cookies()).get(DEMO_COOKIE)?.value;
  const payload = verifyToken<{ u: string; k: string }>(token, appSecret());
  if (!payload || payload.k !== "demo") return null;
  return demoFindUserById(payload.u) ? payload.u : null;
}
