"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { must } from "@/lib/db/types";
import { ensureMovie } from "@/lib/db/repo/movies";
import { getCinema } from "@/lib/db/repo/cinemas";
import {
  addToWatchlist, deleteUserData, followCinema, removeFromWatchlist, saveMovieDna, unfollowCinema, unfollowMovie,
  updateNotificationPreferences, upsertFollow,
} from "@/lib/db/repo/user";
import { getActiveCity } from "@/lib/city";
import { appSecret, features, isDemoMode } from "@/lib/env";
import { hmacHex, safeEqual } from "@/lib/security/crypto";
import { maskPhone } from "@/lib/security/sanitize";
import { getNotificationPreferences, recordConsent, type Channel, type Purpose } from "@/lib/notifications/consent";
import { enqueue } from "@/lib/notifications/fanout";
import { processQueue } from "@/lib/notifications/dispatcher";
import { dispatchDeps } from "@/lib/notifications/deps";
import {
  fieldErrors, firstError, followMovieSchema, movieDnaSchema, notificationSettingsSchema, otpSchema, phoneSchema, profileSchema,
} from "@/lib/validation/schemas";
import { createServiceClient } from "@/lib/db/supabase";
import { demoDeleteUser, demoSignOut } from "@/lib/auth/demo-auth";
import { audit } from "@/lib/ops";
import { actionUser, GuardError, ipHash, limit, safely, userAgent } from "../guard";
import { done, fail, type ActionResult } from "../result";

async function movieIdFor(tmdbId: number) {
  const { service } = await getDb();
  const movie = await ensureMovie(service, tmdbId);
  if (!movie) throw new GuardError("We couldn't find that movie.");
  return movie;
}

// --- Watchlist ------------------------------------------------------------------
export async function toggleWatchlistAction(tmdbId: number, add: boolean): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) return fail("Invalid movie.");
    const movie = await movieIdFor(tmdbId);
    const { user: db } = await getDb();
    if (add) await addToWatchlist(db, user.id, movie.id);
    else await removeFromWatchlist(db, user.id, movie.id);
    revalidatePath("/watchlist");
    return done(add ? `Added “${movie.title}” to your watchlist` : `Removed “${movie.title}” from your watchlist`);
  })) as ActionResult;
}

// --- Ticket alerts (follow movie) ----------------------------------------------------
async function grantConsents(userId: string, channels: Channel[], purposes: Purpose[], recipient?: string | null) {
  const { user: db } = await getDb();
  const [ip, ua] = await Promise.all([ipHash(), userAgent()]);
  for (const channel of channels) for (const purpose of purposes) {
    await recordConsent(db, { userId, channel, purpose, status: "granted", source: "web_form", ipHash: ip, userAgent: ua, recipient: recipient ?? null });
  }
}

export async function followMovieAction(input: { tmdbId: number; channels: Channel[]; notifyBookings: boolean; notifyRelease: boolean }): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    const parsed = followMovieSchema.safeParse(input);
    if (!parsed.success) return fail(firstError(parsed.error));
    const { channels, notifyBookings, notifyRelease } = parsed.data;
    if (!notifyBookings && !notifyRelease) return fail("Choose booking alerts, a release reminder, or both.");
    const { user: db } = await getDb();
    const prefs = await getNotificationPreferences(db, user.id);
    if (channels.includes("whatsapp") && !prefs?.whatsapp_phone_verified_at) {
      return fail("Verify your WhatsApp number in Notification settings first.");
    }
    if (channels.includes("email") && !prefs?.email_enabled) {
      await updateNotificationPreferences(db, user.id, { email_enabled: true });
    }
    const patch: Record<string, boolean> = {};
    if (notifyBookings && !prefs?.booking_alerts) patch.booking_alerts = true;
    if (notifyRelease && !prefs?.release_reminders) patch.release_reminders = true;
    if (channels.includes("whatsapp") && !prefs?.whatsapp_enabled) patch.whatsapp_enabled = true;
    if (Object.keys(patch).length) await updateNotificationPreferences(db, user.id, patch);

    const purposes: Purpose[] = [...(notifyBookings ? (["booking_alerts"] as const) : []), ...(notifyRelease ? (["release_reminders"] as const) : [])];
    await grantConsents(user.id, channels, purposes, channels.includes("whatsapp") && prefs?.whatsapp_phone_e164 ? maskPhone(prefs.whatsapp_phone_e164) : null);

    const movie = await movieIdFor(parsed.data.tmdbId);
    const city = await getActiveCity();
    await upsertFollow(db, { userId: user.id, movieId: movie.id, cityId: city.id, channels, notifyBookings, notifyRelease });
    await addToWatchlist(db, user.id, movie.id);
    revalidatePath("/watchlist");
    revalidatePath(`/movie/${parsed.data.tmdbId}`);
    return done(`Alerts on for “${movie.title}” in ${city.name}`);
  })) as ActionResult;
}

export async function unfollowMovieAction(tmdbId: number): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    const movie = await movieIdFor(tmdbId);
    const { user: db } = await getDb();
    await unfollowMovie(db, user.id, movie.id);
    revalidatePath("/watchlist");
    return done(`Alerts cancelled for “${movie.title}”`);
  })) as ActionResult;
}

// --- Cinemas ----------------------------------------------------------------------
export async function toggleCinemaFollowAction(cinemaId: string, follow: boolean, notify = false): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    const { user: db, service } = await getDb();
    const cinema = await getCinema(service, cinemaId);
    if (!cinema || cinema.verification_status !== "verified") return fail("Cinema not found.");
    if (follow) {
      if (notify) await grantConsents(user.id, ["email"], ["booking_alerts"]);
      await followCinema(db, user.id, cinema.id, notify);
    } else await unfollowCinema(db, user.id, cinema.id);
    revalidatePath("/cinemas");
    revalidatePath(`/cinemas/${cinema.slug}`);
    return done(follow ? `Following ${cinema.name}${notify ? " — we'll alert you when bookings open" : ""}` : `Unfollowed ${cinema.name}`);
  })) as ActionResult;
}

// --- Movie DNA ----------------------------------------------------------------------
export async function saveMovieDnaAction(input: unknown): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    const parsed = movieDnaSchema.safeParse(input);
    if (!parsed.success) return fail(firstError(parsed.error));
    const { user: db, service } = await getDb();
    // Only verified cinemas can be preferred.
    for (const id of parsed.data.cinemaIds) {
      const c = await getCinema(service, id);
      if (!c || c.verification_status !== "verified") return fail("One of the selected cinemas is not available.");
    }
    await saveMovieDna(db, user.id, parsed.data);
    revalidatePath("/dashboard");
    revalidatePath("/");
    return done("Your Movie DNA is saved");
  })) as ActionResult;
}

// --- Notification settings ---------------------------------------------------------------
export async function saveNotificationSettingsAction(input: unknown): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    const parsed = notificationSettingsSchema.safeParse(input);
    if (!parsed.success) return fail(firstError(parsed.error));
    const v = parsed.data;
    const { user: db } = await getDb();
    await updateNotificationPreferences(db, user.id, {
      email_enabled: v.emailEnabled, booking_alerts: v.bookingAlerts, release_reminders: v.releaseReminders, weekly_digest: v.weeklyDigest, marketing_opt_in: v.marketingOptIn,
    });
    const [ip, ua] = await Promise.all([ipHash(), userAgent()]);
    const map: [Purpose, boolean][] = [["booking_alerts", v.bookingAlerts], ["release_reminders", v.releaseReminders], ["weekly_digest", v.weeklyDigest], ["marketing", v.marketingOptIn]];
    for (const [purpose, on] of map) {
      await recordConsent(db, { userId: user.id, channel: "email", purpose, status: on && v.emailEnabled ? "granted" : "revoked", source: "web_form", ipHash: ip, userAgent: ua });
    }
    const prefs = await getNotificationPreferences(db, user.id);
    if (prefs?.whatsapp_phone_verified_at) {
      for (const [purpose, on] of map.slice(0, 2)) {
        await recordConsent(db, { userId: user.id, channel: "whatsapp", purpose, status: on && prefs.whatsapp_enabled ? "granted" : "revoked", source: "web_form", ipHash: ip, userAgent: ua });
      }
    }
    revalidatePath("/dashboard/notifications");
    return done("Notification settings saved");
  })) as ActionResult;
}

const OTP_TTL_MS = 10 * 60_000;

function otpHash(userId: string, phone: string, code: string) {
  return hmacHex(appSecret(), `otp:${userId}:${phone}:${code}`);
}

export async function startPhoneVerificationAction(_prev: ActionResult<{ devCode?: string; phone: string }>, form: FormData): Promise<ActionResult<{ devCode?: string; phone: string }>> {
  return (await safely(async () => {
    const user = await actionUser();
    await limit("otp", user.id);
    const parsed = phoneSchema.safeParse(String(form.get("phone") ?? ""));
    if (!parsed.success) return fail(firstError(parsed.error), { phone: firstError(parsed.error) });
    if (form.get("consent") !== "on") return fail("Please confirm you agree to receive WhatsApp alerts.", { consent: "Required" });
    const phone = parsed.data;
    const simulated = !features.whatsapp();
    if (simulated && !isDemoMode() && process.env.NODE_ENV === "production") return fail("WhatsApp is not connected yet. Please use email alerts for now.");
    const { service, user: db } = await getDb();
    const taken = must(await service.from("notification_preferences").select("user_id").eq("whatsapp_phone_e164", phone).not("whatsapp_phone_verified_at", "is", null), "phone check") as { user_id: string }[];
    if (taken.some((t) => t.user_id !== user.id)) return fail("This number is already verified on another account.");

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    must(await service.from("phone_verifications").insert({ user_id: user.id, phone_e164: phone, code_hash: otpHash(user.id, phone, code), attempts: 0, expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString() }), "otp");
    await updateNotificationPreferences(db, user.id, { whatsapp_phone_e164: phone, whatsapp_phone_verified_at: null, whatsapp_enabled: false });

    const q = await enqueue(service, { userId: user.id, channel: "whatsapp", template: "phone_otp", payload: { code, phone }, idempotencyKey: `otp_${user.id}_${Date.now()}` });
    if (q.id) {
      await processQueue(service, dispatchDeps(), { onlyIds: [q.id] });
      const row = must(await service.from("notification_queue").select("status").eq("id", q.id).maybeSingle(), "otp status") as { status: string } | null;
      const delivered = row?.status === "sent";
      // The code is only needed until delivery; scrub it. Undelivered OTPs are never retried later.
      await service.from("notification_queue").update({ payload: { phone: maskPhone(phone) }, ...(delivered ? {} : { status: "cancelled", last_error: "OTP not delivered; user asked to retry" }) }).eq("id", q.id);
      if (!delivered) return fail("We couldn't send the code to WhatsApp. Check the number and try again.");
    }
    return {
      ok: true as const,
      message: simulated ? "WhatsApp isn't connected in this environment — use the development code shown below." : `We sent a 6-digit code to ${maskPhone(phone)} on WhatsApp.`,
      data: { phone, devCode: simulated ? code : undefined },
    };
  })) as ActionResult<{ devCode?: string; phone: string }>;
}

export async function confirmPhoneAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    const parsed = otpSchema.safeParse(String(form.get("code") ?? ""));
    if (!parsed.success) return fail(firstError(parsed.error), { code: firstError(parsed.error) });
    const { service, user: db } = await getDb();
    const rows = must(await service.from("phone_verifications").select("*").eq("user_id", user.id).is("verified_at", null).order("created_at", { ascending: false }).limit(1), "otp lookup") as {
      id: string; phone_e164: string; code_hash: string; attempts: number; expires_at: string;
    }[];
    const v = rows[0];
    if (!v || Date.parse(v.expires_at) < Date.now()) return fail("That code has expired. Request a new one.");
    if (v.attempts >= 5) return fail("Too many attempts. Request a new code.");
    await service.from("phone_verifications").update({ attempts: v.attempts + 1 }).eq("id", v.id);
    if (!safeEqual(v.code_hash, otpHash(user.id, v.phone_e164, parsed.data))) return fail("That code isn't right.", { code: "Incorrect code" });

    const now = new Date().toISOString();
    await service.from("phone_verifications").update({ verified_at: now }).eq("id", v.id);
    // Verification state is server-controlled (a DB trigger blocks users setting it).
    await service.from("notification_preferences").update({ whatsapp_phone_e164: v.phone_e164, whatsapp_phone_verified_at: now, whatsapp_enabled: true }).eq("user_id", user.id);
    const prefs = await getNotificationPreferences(db, user.id);
    const purposes: Purpose[] = [];
    if (prefs?.booking_alerts) purposes.push("booking_alerts");
    if (prefs?.release_reminders) purposes.push("release_reminders");
    await grantConsents(user.id, ["whatsapp"], purposes, maskPhone(v.phone_e164));
    revalidatePath("/dashboard/notifications");
    return done("WhatsApp number verified. Alerts can now reach you on WhatsApp.");
  })) as ActionResult;
}

export async function disableWhatsAppAction(): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    const { service } = await getDb();
    await service.from("notification_preferences").update({ whatsapp_enabled: false, whatsapp_phone_e164: null, whatsapp_phone_verified_at: null }).eq("user_id", user.id);
    for (const purpose of ["booking_alerts", "release_reminders", "weekly_digest", "marketing"] as Purpose[]) {
      await recordConsent(service, { userId: user.id, channel: "whatsapp", purpose, status: "revoked", source: "web_form" });
    }
    await service.from("notification_queue").update({ status: "cancelled", last_error: "WhatsApp disabled by user" }).eq("user_id", user.id).eq("channel", "whatsapp").eq("status", "pending");
    // WhatsApp-only alerts fall back to email so the user still hears about tickets.
    const follows = must(await service.from("followed_movies").select("*").eq("user_id", user.id), "follows") as { id: string; channels: Channel[] }[];
    for (const f of follows) {
      if (f.channels.includes("whatsapp")) {
        const rest = f.channels.filter((c) => c !== "whatsapp");
        await service.from("followed_movies").update({ channels: rest.length ? rest : ["email"] }).eq("id", f.id);
      }
    }
    revalidatePath("/dashboard/notifications");
    return done("WhatsApp alerts turned off and your number removed.");
  })) as ActionResult;
}

// --- Account ------------------------------------------------------------------------------
export async function updateProfileAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    const parsed = profileSchema.safeParse({ displayName: form.get("displayName") });
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    const { user: db } = await getDb();
    must(await db.from("profiles").update({ display_name: parsed.data.displayName }).eq("id", user.id), "update profile");
    revalidatePath("/dashboard", "layout");
    return done("Profile updated");
  })) as ActionResult;
}

export async function deleteAccountAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const result = await safely(async () => {
    const user = await actionUser();
    if (String(form.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") return fail("Type DELETE to confirm.", { confirm: "Type DELETE" });
    const { service } = await getDb();
    await audit(service, user.id, "account.deleted", "user", user.id, {});
    await deleteUserData(service, user.id);
    if (isDemoMode()) {
      demoDeleteUser(user.id);
      await demoSignOut();
    } else {
      const { error } = await createServiceClient().auth.admin.deleteUser(user.id);
      if (error) throw new Error(error.message);
      const { createUserClient } = await import("@/lib/db/supabase");
      await (await createUserClient()).auth.signOut();
    }
    return { ok: true as const };
  });
  if (result.ok) redirect("/?deleted=1");
  return result as ActionResult;
}
