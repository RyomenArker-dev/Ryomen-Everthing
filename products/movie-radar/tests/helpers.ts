import { randomUUID } from "node:crypto";
import { MemoryDatabase, MOVIE_RADAR_TABLES } from "@/lib/db/memory-client";
import { seedDemo, bootstrapUserRows } from "@/lib/demo/store";
import type { DispatchDeps } from "@/lib/notifications/dispatcher";
import type { EmailTransport, SendResult, WhatsAppTransport } from "@/lib/notifications/transports";

export function freshDb() {
  const db = new MemoryDatabase(MOVIE_RADAR_TABLES);
  seedDemo(db);
  return db;
}

export function city(db: MemoryDatabase) {
  return db.table("cities").find((c) => c.slug === "visakhapatnam")! as { id: string; name: string };
}

export function addUser(db: MemoryDatabase, email = `user-${randomUUID().slice(0, 6)}@example.test`) {
  const id = randomUUID();
  db.table("auth_users").push({ id, email, password_hash: "x:y", email_confirmed_at: new Date().toISOString() });
  bootstrapUserRows(db, id, "Test User", city(db).id);
  return { id, email };
}

export function cinemaBySlug(db: MemoryDatabase, slug: string) {
  return db.table("cinemas").find((c) => c.slug === slug)! as { id: string; name: string; verification_status: string; city_id: string };
}

export function movieByTmdb(db: MemoryDatabase, tmdbId: number) {
  return db.table("movies").find((m) => m.tmdb_id === tmdbId)! as { id: string; title: string; tmdb_id: number };
}

export function source(db: MemoryDatabase, kind: string) {
  return db.table("booking_sources").find((s) => s.kind === kind)! as never;
}

export function recordingTransports(results: Partial<{ email: SendResult[]; whatsapp: SendResult[] }> = {}) {
  const sent: { channel: string; to: string; subject?: string; params?: string[] }[] = [];
  const email: EmailTransport = {
    name: "test_email",
    async send({ to, email }) {
      sent.push({ channel: "email", to, subject: email.subject });
      return results.email?.shift() ?? { ok: true, provider: "test_email", providerMessageId: `em_${sent.length}` };
    },
  };
  const whatsapp: WhatsAppTransport = {
    name: "test_whatsapp",
    async send({ to, message }) {
      sent.push({ channel: "whatsapp", to, params: message.bodyParams });
      return results.whatsapp?.shift() ?? { ok: true, provider: "test_whatsapp", providerMessageId: `wa_${sent.length}` };
    },
  };
  return { sent, email, whatsapp };
}

export function deps(db: MemoryDatabase, transports: { email: EmailTransport | null; whatsapp: WhatsAppTransport | null }, now?: () => Date): DispatchDeps {
  return {
    ...transports,
    getUserEmail: async (id) => (db.table("auth_users").find((u) => u.id === id)?.email as string) ?? null,
    appUrl: "https://movieradar.example",
    secret: "test-secret-test-secret-test-secret",
    whatsappTemplates: { bookingOpen: "booking_open_alert", releaseReminder: "release_reminder", otp: "otp", language: "en" },
    now,
  };
}

/** Give a user verified WhatsApp + consents for booking alerts. */
export async function optIn(db: MemoryDatabase, userId: string, channels: ("email" | "whatsapp")[]) {
  const { recordConsent } = await import("@/lib/notifications/consent");
  for (const channel of channels) {
    await recordConsent(db, { userId, channel, purpose: "booking_alerts", status: "granted", source: "web_form" });
  }
  if (channels.includes("whatsapp")) {
    const prefs = db.table("notification_preferences").find((p) => p.user_id === userId)!;
    Object.assign(prefs, { whatsapp_enabled: true, whatsapp_phone_e164: "+919876543210", whatsapp_phone_verified_at: new Date().toISOString() });
  }
}
