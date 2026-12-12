"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { must } from "@/lib/db/types";
import { createCinema, updateCinema } from "@/lib/db/repo/cinemas";
import { getMovieDetails } from "@/lib/tmdb/client";
import { upsertMovie } from "@/lib/db/repo/movies";
import { getActiveCity } from "@/lib/city";
import { ensureAdminSource, getBookingSource, recordAvailability } from "@/lib/booking/service";
import { getProvider } from "@/lib/booking/providers/registry";
import { fanOutEvent, enqueue } from "@/lib/notifications/fanout";
import { dispatchSoon } from "@/lib/notifications/dispatch-soon";
import { canNotify } from "@/lib/notifications/consent";
import { notificationIdempotencyKey } from "@/lib/booking/events";
import {
  availabilityUpdateSchema, bookingSourceSchema, campaignSchema, cinemaSchema, fieldErrors, formToObject,
} from "@/lib/validation/schemas";
import { audit } from "@/lib/ops";
import { runJob, JOBS, type JobName } from "@/lib/jobs";
import type { AdminRole, NotificationPreferencesRow } from "@/types/db";
import { actionPermission, safely } from "../guard";
import { done, fail, type ActionResult } from "../result";

const uuid = z.uuid();

// --- Cinemas ---------------------------------------------------------------------
export async function adminCreateCinemaAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("cinemas.manage");
    const values = formToObject(form);
    const parsed = cinemaSchema.safeParse(values);
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    const { service } = await getDb();
    const city = await getActiveCity();
    const cinema = await createCinema(service, city.id, parsed.data, admin.id, false);
    await audit(service, admin.id, "cinema.created", "cinema", cinema.id, { name: cinema.name });
    revalidatePath("/admin/cinemas");
    return done(`Created ${cinema.name} (pending verification)`);
  })) as ActionResult;
}

export async function adminUpdateCinemaAction(cinemaId: string, _prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("cinemas.manage");
    const parsed = cinemaSchema.safeParse(formToObject(form));
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    const { service } = await getDb();
    await updateCinema(service, uuid.parse(cinemaId), parsed.data);
    await audit(service, admin.id, "cinema.updated", "cinema", cinemaId, {});
    revalidatePath("/admin/cinemas");
    return done("Cinema saved");
  })) as ActionResult;
}

export async function setCinemaVerificationAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("cinemas.manage");
    const id = uuid.parse(form.get("cinemaId"));
    const status = z.enum(["verified", "rejected", "pending"]).parse(form.get("status"));
    const evidence = String(form.get("verificationSource") ?? "").trim().slice(0, 500);
    if (status === "verified" && evidence.length < 5) return fail("Record where you checked the details (URL or document) before verifying.", { verificationSource: "Required to verify" });
    const { service } = await getDb();
    must(
      await service.from("cinemas").update({
        verification_status: status, verified_at: status === "verified" ? new Date().toISOString() : null,
        verified_by: status === "verified" ? admin.id : null, verification_source: evidence || null,
      }).eq("id", id),
      "verify cinema",
    );
    await audit(service, admin.id, `cinema.${status}`, "cinema", id, { evidence });
    revalidatePath("/admin/cinemas");
    revalidatePath("/cinemas");
    return done(`Cinema marked ${status}`);
  })) as ActionResult;
}

export async function reviewOwnerAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("owners.review");
    const id = uuid.parse(form.get("ownerId"));
    const decision = z.enum(["approved", "rejected", "revoked"]).parse(form.get("decision"));
    const notes = String(form.get("notes") ?? "").slice(0, 1000) || null;
    const { service } = await getDb();
    must(await service.from("cinema_owners").update({ status: decision, reviewed_by: admin.id, reviewed_at: new Date().toISOString(), review_notes: notes }).eq("id", id), "review owner");
    await audit(service, admin.id, `owner.${decision}`, "cinema_owner", id, { notes });
    revalidatePath("/admin/owners");
    return done(`Application ${decision}`);
  })) as ActionResult;
}

// --- Availability ----------------------------------------------------------------
export async function adminAvailabilityAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("showtimes.manage");
    const values = formToObject(form);
    const parsed = availabilityUpdateSchema.safeParse({ ...values, tmdbId: Number(values.tmdbId) });
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    const { service } = await getDb();
    const source = values.sourceId ? await getBookingSource(service, uuid.parse(values.sourceId)) : await ensureAdminSource(service, admin.id);
    if (!source) return fail("Booking source not found.");
    const provider = getProvider(source.provider_key);
    if (!provider || provider.mode !== "push") return fail("That source is updated automatically; choose a manual or admin-link source.");
    const r = await recordAvailability(service, { ...parsed.data, showTime: parsed.data.showTime ?? null }, { source, actorId: admin.id });
    let queued = 0;
    if (r.eventId) {
      queued = (await fanOutEvent(service, r.eventId)).queued;
      dispatchSoon();
    }
    await audit(service, admin.id, "availability.admin_update", "showtime", r.showtimeId, { status: r.status, verified: r.verified, event: r.eventType, source: source.id });
    revalidatePath("/admin/availability");
    if (!r.verified) return done("Saved as unverified (check the cinema and source are verified, and a booking link is set).");
    if (r.duplicate) return done("Saved. This opening was already announced, so no duplicate alerts were sent.");
    return done(r.eventType === "bookings_opened" ? `Verified opening recorded — ${queued} alert(s) queued.` : "Availability saved");
  })) as ActionResult;
}

export async function refreshMovieAction(tmdbId: number): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("showtimes.manage");
    const details = await getMovieDetails(tmdbId);
    if (!details.movie) return fail("TMDB did not return this movie.");
    const { service } = await getDb();
    await upsertMovie(service, details.movie);
    await audit(service, admin.id, "movie.refreshed", "movie", String(tmdbId), {});
    revalidatePath("/admin/movies");
    return done(`Refreshed “${details.movie.title}” from TMDB`);
  })) as ActionResult;
}

// --- Booking sources ---------------------------------------------------------------
export async function createBookingSourceAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("sources.manage");
    const values = formToObject(form);
    const parsed = bookingSourceSchema.safeParse({ ...values, isVerified: values.isVerified === "on", isActive: values.isActive === "on" });
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    const provider = getProvider(parsed.data.providerKey);
    if (!provider) return fail("Unknown provider adapter.", { providerKey: "Not a registered adapter" });
    if (provider.kind !== parsed.data.kind) return fail(`Adapter "${provider.key}" is for ${provider.kind} sources.`, { kind: "Does not match adapter" });
    const tokenEnv = values.tokenEnv?.trim();
    if (tokenEnv && !/^[A-Z][A-Z0-9_]{2,60}$/.test(tokenEnv)) return fail("Token variable must be an UPPER_CASE env var name.", { tokenEnv: "Invalid name" });
    const { service } = await getDb();
    must(
      await service.from("booking_sources").insert({
        name: parsed.data.name, kind: parsed.data.kind, provider_key: parsed.data.providerKey, cinema_id: parsed.data.cinemaId ?? null,
        base_url: parsed.data.baseUrl ?? null, config: tokenEnv ? { tokenEnv } : {}, is_active: parsed.data.isActive, is_verified: parsed.data.isVerified, created_by: admin.id,
      }),
      "create source",
    );
    await audit(service, admin.id, "source.created", "booking_source", null, { name: parsed.data.name, kind: parsed.data.kind });
    revalidatePath("/admin/sources");
    return done("Booking source added");
  })) as ActionResult;
}

export async function toggleBookingSourceAction(sourceId: string, field: "is_active" | "is_verified", value: boolean): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("sources.manage");
    const { service } = await getDb();
    must(await service.from("booking_sources").update({ [field]: value }).eq("id", uuid.parse(sourceId)), "toggle source");
    await audit(service, admin.id, `source.${field}`, "booking_source", sourceId, { value });
    revalidatePath("/admin/sources");
    return done("Source updated");
  })) as ActionResult;
}

// --- Users and roles ---------------------------------------------------------------
export async function setRoleAction(userId: string, role: AdminRole, grant: boolean): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("roles.manage");
    const id = uuid.parse(userId);
    const r = z.enum(["super_admin", "admin", "moderator", "analyst"]).parse(role);
    const { service } = await getDb();
    if (!grant && id === admin.id && r === "super_admin") return fail("You can't remove your own super admin role.");
    if (grant) must(await service.from("admin_roles").upsert({ user_id: id, role: r, granted_by: admin.id }, { onConflict: "user_id,role", ignoreDuplicates: true }), "grant role");
    else must(await service.from("admin_roles").delete().eq("user_id", id).eq("role", r), "revoke role");
    await audit(service, admin.id, grant ? "role.granted" : "role.revoked", "user", id, { role: r });
    revalidatePath("/admin/users");
    return done(grant ? `Granted ${r}` : `Revoked ${r}`);
  })) as ActionResult;
}

export async function setSuspendedAction(userId: string, suspended: boolean): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("users.manage");
    const id = uuid.parse(userId);
    if (id === admin.id) return fail("You can't suspend yourself.");
    const { service } = await getDb();
    must(await service.from("profiles").update({ is_suspended: suspended }).eq("id", id), "suspend");
    if (suspended) await service.from("notification_queue").update({ status: "cancelled", last_error: "account suspended" }).eq("user_id", id).eq("status", "pending");
    await audit(service, admin.id, suspended ? "user.suspended" : "user.unsuspended", "user", id, {});
    revalidatePath("/admin/users");
    return done(suspended ? "User suspended" : "User reinstated");
  })) as ActionResult;
}

// --- Notifications ----------------------------------------------------------------
export async function retryNotificationAction(queueId: string): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("users.manage");
    const { service } = await getDb();
    must(await service.from("notification_queue").update({ status: "pending", attempts: 0, next_attempt_at: new Date().toISOString(), last_error: null }).eq("id", uuid.parse(queueId)).eq("status", "failed"), "retry");
    await audit(service, admin.id, "notification.retried", "notification_queue", queueId, {});
    dispatchSoon();
    revalidatePath("/admin/notifications");
    return done("Queued for retry");
  })) as ActionResult;
}

export async function runJobAction(job: string): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("users.manage");
    if (!JOBS.includes(job as JobName)) return fail("Unknown job");
    const { service } = await getDb();
    const result = await runJob(service, job as JobName);
    await audit(service, admin.id, "job.run", "job", job, {});
    revalidatePath("/admin", "layout");
    return done(`${job}: ${JSON.stringify(result).slice(0, 160)}`);
  })) as ActionResult;
}

// --- Campaigns (opt-in only) ---------------------------------------------------------------
export async function createCampaignAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("campaigns.manage");
    const parsed = campaignSchema.safeParse(formToObject(form));
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    const { service } = await getDb();
    must(
      await service.from("campaigns").insert({
        name: parsed.data.name, subject: parsed.data.subject, body: parsed.data.body, channel: "email",
        audience_language: parsed.data.audienceLanguage ?? null, audience_genre_id: parsed.data.audienceGenreId ?? null, status: "draft", queued_count: 0, created_by: admin.id,
      }),
      "create campaign",
    );
    await audit(service, admin.id, "campaign.created", "campaign", null, { name: parsed.data.name });
    revalidatePath("/admin/campaigns");
    return done("Campaign draft saved");
  })) as ActionResult;
}

export async function queueCampaignAction(campaignId: string): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("campaigns.manage");
    const { service } = await getDb();
    const c = must(await service.from("campaigns").select("*").eq("id", uuid.parse(campaignId)).single(), "campaign") as {
      id: string; subject: string; body: string; status: string; audience_language: string | null; audience_genre_id: number | null;
    };
    if (c.status !== "draft") return fail("Only drafts can be queued.");
    // Audience: ONLY users who opted in to marketing email and have a consent record.
    const prefs = must(await service.from("notification_preferences").select("*").eq("marketing_opt_in", true).eq("email_enabled", true), "audience") as NotificationPreferencesRow[];
    let queued = 0;
    for (const p of prefs) {
      if (c.audience_language) {
        const l = must(await service.from("preferred_languages").select("language_code").eq("user_id", p.user_id).eq("language_code", c.audience_language), "lang") as unknown[];
        if (!l.length) continue;
      }
      if (c.audience_genre_id) {
        const up = must(await service.from("user_preferences").select("favourite_genre_ids").eq("user_id", p.user_id).maybeSingle(), "genres") as { favourite_genre_ids: number[] } | null;
        if (!up?.favourite_genre_ids.includes(c.audience_genre_id)) continue;
      }
      if (!(await canNotify(service, p, "email", "marketing")).ok) continue;
      const r = await enqueue(service, {
        userId: p.user_id, channel: "email", template: "campaign", payload: { subject: c.subject, body: c.body }, campaignId: c.id,
        idempotencyKey: notificationIdempotencyKey({ userId: p.user_id, channel: "email", template: "campaign", movieId: "-", extra: c.id }),
      });
      if (r.queued) queued++;
    }
    must(await service.from("campaigns").update({ status: "queued", queued_count: queued, queued_at: new Date().toISOString() }).eq("id", c.id), "mark queued");
    await audit(service, admin.id, "campaign.queued", "campaign", c.id, { queued });
    dispatchSoon();
    revalidatePath("/admin/campaigns");
    return done(`Queued for ${queued} opted-in subscriber(s)`);
  })) as ActionResult;
}

export async function cancelCampaignAction(campaignId: string): Promise<ActionResult> {
  return (await safely(async () => {
    const admin = await actionPermission("campaigns.manage");
    const { service } = await getDb();
    const id = uuid.parse(campaignId);
    await service.from("notification_queue").update({ status: "cancelled", last_error: "campaign cancelled" }).eq("campaign_id", id).eq("status", "pending");
    must(await service.from("campaigns").update({ status: "cancelled" }).eq("id", id), "cancel campaign");
    await audit(service, admin.id, "campaign.cancelled", "campaign", id, {});
    revalidatePath("/admin/campaigns");
    return done("Campaign cancelled");
  })) as ActionResult;
}
