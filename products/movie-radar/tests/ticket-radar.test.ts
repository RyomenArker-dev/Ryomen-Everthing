import { describe, expect, it } from "vitest";
import { detectTransition, eventIdempotencyKey } from "@/lib/booking/events";
import { recordAvailability, isVerifiedObservation } from "@/lib/booking/service";
import { fanOutEvent } from "@/lib/notifications/fanout";
import { processQueue } from "@/lib/notifications/dispatcher";
import { upsertFollow } from "@/lib/db/repo/user";
import { addUser, cinemaBySlug, city, deps, freshDb, movieByTmdb, optIn, recordingTransports, source } from "./helpers";

const MIND_GAMES = 900_000_022; // demo movie: NOT_YET_AVAILABLE at two demo cinemas

describe("detectTransition", () => {
  it("emits bookings_opened only for verified changes into BOOKINGS_OPEN", () => {
    expect(detectTransition("NOT_YET_AVAILABLE", "BOOKINGS_OPEN", true)).toBe("bookings_opened");
    expect(detectTransition(null, "BOOKINGS_OPEN", true)).toBe("bookings_opened");
    expect(detectTransition("NOT_YET_AVAILABLE", "BOOKINGS_OPEN", false)).toBeNull();
    expect(detectTransition("BOOKINGS_OPEN", "BOOKINGS_OPEN", true)).toBeNull();
  });
  it("classifies sold out, cancelled and other changes", () => {
    expect(detectTransition("BOOKINGS_OPEN", "SOLD_OUT", true)).toBe("sold_out");
    expect(detectTransition("BOOKINGS_OPEN", "CANCELLED", true)).toBe("cancelled");
    expect(detectTransition("UPCOMING", "NOT_YET_AVAILABLE", true)).toBe("status_changed");
    expect(detectTransition(null, "UPCOMING", true)).toBeNull();
  });
  it("uses a stable key for openings regardless of showtime", () => {
    const a = eventIdempotencyKey({ cinemaId: "c", movieId: "m", showDate: "2026-12-20", eventType: "bookings_opened", showTime: "10:00" });
    const b = eventIdempotencyKey({ cinemaId: "c", movieId: "m", showDate: "2026-12-20", eventType: "bookings_opened", showTime: "21:00" });
    expect(a).toBe(b);
    expect(a).not.toBe(eventIdempotencyKey({ cinemaId: "c", movieId: "m", showDate: "2026-12-21", eventType: "bookings_opened" }));
  });
});

describe("recordAvailability", () => {
  it("creates exactly one verified event when bookings open, even if reported twice", async () => {
    const db = freshDb();
    const cinema = cinemaBySlug(db, "demo-harbour-lights");
    const src = source(db, "cinema_owner_manual");
    const date = (db.table("showtimes").find((s) => s.cinema_id === cinema.id && s.availability === "NOT_YET_AVAILABLE" && s.movie_id === movieByTmdb(db, MIND_GAMES).id)!.show_date) as string;
    const snap = { cinemaId: cinema.id, tmdbId: MIND_GAMES, showDate: date, status: "BOOKINGS_OPEN" as const, bookingUrl: "https://example.com/book/1" };

    const first = await recordAvailability(db, snap, { source: src, actorId: null });
    expect(first.verified).toBe(true);
    expect(first.eventType).toBe("bookings_opened");
    expect(first.eventId).toBeTruthy();

    const again = await recordAvailability(db, snap, { source: src, actorId: null });
    expect(again.eventType).toBeNull();
    expect(db.table("ticket_availability_events")).toHaveLength(1);
  });

  it("never verifies availability at an unverified cinema", async () => {
    const db = freshDb();
    const pending = cinemaBySlug(db, "demo-new-cinema");
    const result = await recordAvailability(db, { cinemaId: pending.id, tmdbId: MIND_GAMES, showDate: "2030-01-01", status: "BOOKINGS_OPEN", bookingUrl: "https://example.com/x" }, { source: source(db, "admin_verified_link"), actorId: null });
    expect(result.verified).toBe(false);
    expect(result.eventId).toBeNull();
    expect(db.table("ticket_availability_events")).toHaveLength(0);
  });

  it("rejects an owner source reporting for a different cinema", () => {
    const db = freshDb();
    const other = cinemaBySlug(db, "demo-seaview-multiplex") as never;
    expect(isVerifiedObservation(source(db, "cinema_owner_manual"), other, "BOOKINGS_OPEN", "https://example.com")).toBe(false);
  });

  it("does not verify open bookings without an https booking link", () => {
    const db = freshDb();
    const cinema = { ...(cinemaBySlug(db, "demo-harbour-lights") as object), official_booking_url: null } as never;
    expect(isVerifiedObservation(source(db, "cinema_owner_manual"), cinema, "BOOKINGS_OPEN", null)).toBe(false);
  });

  it("treats an unverified 'open' followed by a verified 'open' as a real opening", async () => {
    const db = freshDb();
    const cinema = cinemaBySlug(db, "demo-seaview-multiplex");
    const unverifiedSource = { ...(source(db, "admin_verified_link") as object), is_verified: false } as never;
    const snap = { cinemaId: cinema.id, tmdbId: MIND_GAMES, showDate: "2031-05-05", status: "BOOKINGS_OPEN" as const, bookingUrl: "https://example.com/b" };
    expect((await recordAvailability(db, snap, { source: unverifiedSource, actorId: null })).eventId).toBeNull();
    expect((await recordAvailability(db, snap, { source: source(db, "admin_verified_link"), actorId: null })).eventType).toBe("bookings_opened");
  });
});

describe("fan-out and dispatch", () => {
  async function openMindGames(db: ReturnType<typeof freshDb>) {
    const cinema = cinemaBySlug(db, "demo-harbour-lights");
    const r = await recordAvailability(db, { cinemaId: cinema.id, tmdbId: MIND_GAMES, showDate: "2031-01-10", showTime: "19:30", status: "BOOKINGS_OPEN", bookingUrl: "https://example.com/book/mind-games" }, { source: source(db, "cinema_owner_manual"), actorId: null });
    return { cinema, eventId: r.eventId! };
  }

  it("notifies consenting followers once per channel and never twice", async () => {
    const db = freshDb();
    const movie = movieByTmdb(db, MIND_GAMES);
    const alice = addUser(db, "alice@example.test");
    await upsertFollow(db, { userId: alice.id, movieId: movie.id, cityId: city(db).id, channels: ["email", "whatsapp"], notifyBookings: true, notifyRelease: false });
    await optIn(db, alice.id, ["email", "whatsapp"]);

    const { eventId } = await openMindGames(db);
    expect(await fanOutEvent(db, eventId)).toEqual({ queued: 2, skipped: 0 });
    // Re-running fan-out (e.g. a retry after a timeout) must not duplicate.
    expect((await fanOutEvent(db, eventId)).queued).toBe(0);

    const t = recordingTransports();
    const summary = await processQueue(db, deps(db, t));
    expect(summary.sent).toBe(2);
    expect(t.sent.map((s) => s.channel).sort()).toEqual(["email", "whatsapp"]);
    const wa = t.sent.find((s) => s.channel === "whatsapp")!;
    expect(wa.to).toBe("+919876543210");
    expect(wa.params).toContain("https://example.com/book/mind-games");
    expect(wa.params).toContain("Harbour Lights Cinema (Demo)");
    // Second run finds nothing pending.
    expect((await processQueue(db, deps(db, t))).processed).toBe(0);
    expect(db.table("notification_logs").filter((l) => l.status === "sent")).toHaveLength(2);
  });

  it("does not message followers without consent or a verified WhatsApp number", async () => {
    const db = freshDb();
    const movie = movieByTmdb(db, MIND_GAMES);
    const bob = addUser(db);
    await upsertFollow(db, { userId: bob.id, movieId: movie.id, cityId: city(db).id, channels: ["email", "whatsapp"], notifyBookings: true, notifyRelease: false });
    // No consent recorded, no phone verified.
    const { eventId } = await openMindGames(db);
    const result = await fanOutEvent(db, eventId);
    expect(result.queued).toBe(0);
    expect(result.skipped).toBe(2);
  });

  it("re-checks consent at send time (user opted out after queueing)", async () => {
    const db = freshDb();
    const movie = movieByTmdb(db, MIND_GAMES);
    const carol = addUser(db);
    await upsertFollow(db, { userId: carol.id, movieId: movie.id, cityId: city(db).id, channels: ["email"], notifyBookings: true, notifyRelease: false });
    await optIn(db, carol.id, ["email"]);
    const { eventId } = await openMindGames(db);
    await fanOutEvent(db, eventId);
    const { recordConsent } = await import("@/lib/notifications/consent");
    await recordConsent(db, { userId: carol.id, channel: "email", purpose: "booking_alerts", status: "revoked", source: "email_unsubscribe" });
    const t = recordingTransports();
    const summary = await processQueue(db, deps(db, t));
    expect(summary.skipped).toBe(1);
    expect(t.sent).toHaveLength(0);
  });

  it("respects preferred cinemas", async () => {
    const db = freshDb();
    const movie = movieByTmdb(db, MIND_GAMES);
    const dan = addUser(db);
    await upsertFollow(db, { userId: dan.id, movieId: movie.id, cityId: city(db).id, channels: ["email"], notifyBookings: true, notifyRelease: false });
    await optIn(db, dan.id, ["email"]);
    db.table("preferred_cinemas").push({ user_id: dan.id, cinema_id: cinemaBySlug(db, "demo-seaview-multiplex").id });
    const { eventId } = await openMindGames(db); // Harbour Lights, not preferred
    expect((await fanOutEvent(db, eventId)).queued).toBe(0);
  });

  it("retries transient failures with backoff and gives up after max attempts", async () => {
    const db = freshDb();
    const movie = movieByTmdb(db, MIND_GAMES);
    const erin = addUser(db);
    await upsertFollow(db, { userId: erin.id, movieId: movie.id, cityId: city(db).id, channels: ["email"], notifyBookings: true, notifyRelease: false });
    await optIn(db, erin.id, ["email"]);
    const { eventId } = await openMindGames(db);
    await fanOutEvent(db, eventId);

    const failure = { ok: false, provider: "test_email", error: "503", retryable: true };
    const t = recordingTransports({ email: [failure, failure, failure, failure, failure] });
    let clock = new Date();
    for (let i = 0; i < 5; i++) {
      await processQueue(db, deps(db, t, () => clock));
      clock = new Date(clock.getTime() + 2 * 60 * 60_000); // jump past the backoff
    }
    const row = db.table("notification_queue")[0];
    expect(row.status).toBe("failed");
    expect(row.attempts).toBe(5);
  });

  it("fails permanently on non-retryable errors", async () => {
    const db = freshDb();
    const movie = movieByTmdb(db, MIND_GAMES);
    const finn = addUser(db);
    await upsertFollow(db, { userId: finn.id, movieId: movie.id, cityId: city(db).id, channels: ["whatsapp"], notifyBookings: true, notifyRelease: false });
    await optIn(db, finn.id, ["whatsapp"]);
    const { eventId } = await openMindGames(db);
    await fanOutEvent(db, eventId);
    const t = recordingTransports({ whatsapp: [{ ok: false, provider: "test_whatsapp", error: "400 invalid number", retryable: false }] });
    const summary = await processQueue(db, deps(db, t));
    expect(summary.failed).toBe(1);
    expect(db.table("notification_queue")[0].status).toBe("failed");
  });
});
