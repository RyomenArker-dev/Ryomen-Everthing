"use server";

import { redirect } from "next/navigation";
import { appUrl, features, isDemoMode } from "@/lib/env";
import { createUserClient } from "@/lib/db/supabase";
import { getDb } from "@/lib/db";
import { demoSignIn, demoSignOut, demoSignUp, demoUpdatePassword } from "@/lib/auth/demo-auth";
import { getCurrentUser } from "@/lib/auth/session";
import { fieldErrors, formToObject, resetRequestSchema, signInSchema, signUpSchema, updatePasswordSchema } from "@/lib/validation/schemas";
import { safeNextPath } from "@/lib/security/sanitize";
import { enqueue } from "@/lib/notifications/fanout";
import { GuardError, limit, safely } from "../guard";
import { fail, type ActionResult } from "../result";

async function queueWelcome(userId: string, displayName: string) {
  const { service } = await getDb();
  await enqueue(service, { userId, channel: "email", template: "welcome", payload: { displayName }, idempotencyKey: `welcome_${userId}` });
}

export async function signUpAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await safely(async () => {
    await limit("auth");
    const parsed = signUpSchema.safeParse(formToObject(form));
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    const { email, password, displayName } = parsed.data;
    const next = safeNextPath(String(form.get("next") ?? ""), "/dna");

    if (isDemoMode()) {
      const r = await demoSignUp(email, password, displayName);
      if ("error" in r) return fail(r.error!);
      await queueWelcome(r.userId, displayName);
      return { ok: true as const, message: "redirect", data: next };
    }
    const supabase = await createUserClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName }, emailRedirectTo: `${appUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) return fail(error.message);
    if (data.user) await queueWelcome(data.user.id, displayName);
    if (!data.session) return { ok: true as const, message: "Check your inbox to confirm your email address, then sign in." };
    return { ok: true as const, message: "redirect", data: next };
  });
  if (result.ok && result.message === "redirect") redirect((result as { data: string }).data);
  return result as ActionResult;
}

export async function signInAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const parsedNext = safeNextPath(String(form.get("next") ?? ""), "/dashboard");
  const result = await safely(async () => {
    const parsed = signInSchema.safeParse(formToObject(form));
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    await limit("auth", `signin:${parsed.data.email}`);
    await limit("auth");
    if (isDemoMode()) {
      const r = await demoSignIn(parsed.data.email, parsed.data.password);
      if ("error" in r) return fail(r.error!);
      return { ok: true as const };
    }
    const supabase = await createUserClient();
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) return fail(error.message.includes("Email not confirmed") ? "Please confirm your email first — check your inbox." : "Incorrect email or password.");
    return { ok: true as const };
  });
  if (result.ok) redirect(parsedNext);
  return result as ActionResult;
}

export async function signOutAction() {
  if (isDemoMode()) await demoSignOut();
  else if (features.supabase()) await (await createUserClient()).auth.signOut();
  redirect("/");
}

export async function googleSignInAction(form: FormData) {
  if (!features.googleAuth() || !features.supabase()) redirect("/login?error=google_unavailable");
  const next = safeNextPath(String(form.get("next") ?? ""), "/dashboard");
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${appUrl()}/auth/callback?next=${encodeURIComponent(next)}` } });
  if (error || !data.url) redirect("/login?error=google_failed");
  redirect(data.url);
}

export async function requestPasswordResetAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    await limit("auth");
    const parsed = resetRequestSchema.safeParse(formToObject(form));
    if (!parsed.success) return fail("Enter a valid email address.", fieldErrors(parsed.error));
    if (!isDemoMode()) {
      const supabase = await createUserClient();
      await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${appUrl()}/auth/callback?next=/auth/update-password` });
    }
    // Same response whether or not the account exists (prevents account enumeration).
    return { ok: true as const, message: isDemoMode() ? "Demo mode: no email is sent. Sign in and change your password from Account settings." : "If an account exists for that email, a reset link is on its way." };
  })) as ActionResult;
}

export async function updatePasswordAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await getCurrentUser();
    if (!user) throw new GuardError("Your reset link has expired. Request a new one.");
    await limit("auth", `pw:${user.id}`);
    const parsed = updatePasswordSchema.safeParse(formToObject(form));
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    if (isDemoMode()) demoUpdatePassword(user.id, parsed.data.password);
    else {
      const { error } = await (await createUserClient()).auth.updateUser({ password: parsed.data.password });
      if (error) return fail(error.message);
    }
    const { service } = await getDb();
    await enqueue(service, {
      userId: user.id, channel: "email", template: "account_notice",
      payload: { heading: "Your password was changed", message: "The password for your Movie Radar account was just changed." },
      idempotencyKey: `pwchange_${user.id}_${Date.now()}`,
    });
    return { ok: true as const, message: "Password updated." };
  })) as ActionResult;
}
