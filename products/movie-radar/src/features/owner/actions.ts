"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { must } from "@/lib/db/types";
import { createCinema, getCinema, updateCinema } from "@/lib/db/repo/cinemas";
import { getActiveCity } from "@/lib/city";
import { ensureOwnerSource, recordAvailability } from "@/lib/booking/service";
import { fanOutEvent } from "@/lib/notifications/fanout";
import { dispatchSoon } from "@/lib/notifications/dispatch-soon";
import { availabilityUpdateSchema, cinemaSchema, fieldErrors, formToObject, ownerApplicationSchema } from "@/lib/validation/schemas";
import { audit } from "@/lib/ops";
import { actionOwner, actionUser, safely } from "../guard";
import { done, fail, type ActionResult } from "../result";

export async function applyForCinemaAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionUser();
    const values = formToObject(form);
    const app = ownerApplicationSchema.safeParse(values);
    if (!app.success) return fail("Please fix the highlighted fields.", fieldErrors(app.error));
    const { service } = await getDb();
    let cinemaId = values.cinemaId;
    if (values.mode === "new" || !cinemaId) {
      const cinema = cinemaSchema.safeParse(values);
      if (!cinema.success) return fail("Please fix the cinema details.", fieldErrors(cinema.error));
      const city = await getActiveCity();
      cinemaId = (await createCinema(service, city.id, cinema.data, user.id, false)).id;
    } else if (!(await getCinema(service, cinemaId))) {
      return fail("Choose a cinema from the list.");
    }
    const existing = must(await service.from("cinema_owners").select("id").eq("user_id", user.id).eq("cinema_id", cinemaId).maybeSingle(), "existing application");
    if (existing) return fail("You've already applied for this cinema.");
    must(
      await service.from("cinema_owners").insert({
        user_id: user.id, cinema_id: cinemaId, status: "pending", business_name: app.data.businessName, contact_name: app.data.contactName,
        contact_email: app.data.contactEmail, contact_phone: app.data.contactPhone ?? null, role_at_cinema: app.data.roleAtCinema, proof_description: app.data.proofDescription,
      }),
      "owner application",
    );
    await audit(service, user.id, "owner.applied", "cinema", cinemaId, {});
    revalidatePath("/owner");
    return done("Application submitted. Our team will verify your details before your cinema goes live.");
  })) as ActionResult;
}

export async function updateOwnedCinemaAction(cinemaId: string, _prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const user = await actionOwner(cinemaId);
    const parsed = cinemaSchema.safeParse(formToObject(form));
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    const { service } = await getDb();
    const before = await getCinema(service, cinemaId);
    if (!before) return fail("Cinema not found.");
    await updateCinema(service, cinemaId, parsed.data);
    const identityChanged = before.name !== parsed.data.name || before.address !== parsed.data.address || (before.official_booking_url ?? undefined) !== parsed.data.officialBookingUrl;
    // Mirrors the database trigger: identity changes by owners need re-verification.
    if (identityChanged && !user.roles.length) {
      await service.from("cinemas").update({ verification_status: "pending", verified_at: null }).eq("id", cinemaId);
    }
    await audit(service, user.id, "cinema.updated_by_owner", "cinema", cinemaId, { identityChanged });
    revalidatePath(`/owner/cinemas/${cinemaId}`);
    return done(identityChanged ? "Saved. Name/address/booking-link changes are re-verified by our team before going live." : "Cinema details saved");
  })) as ActionResult;
}

export async function ownerAvailabilityAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    const values = formToObject(form);
    const parsed = availabilityUpdateSchema.safeParse({ ...values, tmdbId: Number(values.tmdbId) });
    if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
    const user = await actionOwner(parsed.data.cinemaId);
    const { service } = await getDb();
    const cinema = await getCinema(service, parsed.data.cinemaId);
    if (!cinema) return fail("Cinema not found.");
    const source = await ensureOwnerSource(service, cinema, user.id);
    const r = await recordAvailability(service, { ...parsed.data, showTime: parsed.data.showTime ?? null }, { source, actorId: user.id });
    let fan = { queued: 0 };
    if (r.eventId) {
      fan = await fanOutEvent(service, r.eventId);
      dispatchSoon();
    }
    await audit(service, user.id, "availability.owner_update", "showtime", r.showtimeId, { status: r.status, verified: r.verified, event: r.eventType });
    revalidatePath(`/owner/cinemas/${cinema.id}`);
    if (!r.verified) return done("Saved as pending: availability is published once your cinema is verified.");
    return done(r.eventType === "bookings_opened" ? `Bookings open! ${fan.queued} alert(s) queued for followers.` : "Availability updated");
  })) as ActionResult;
}
