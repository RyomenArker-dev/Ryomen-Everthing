import "server-only";
import { randomUUID, scryptSync, randomBytes } from "node:crypto";
import { MemoryDatabase, MOVIE_RADAR_TABLES } from "@/lib/db/memory-client";
import { GENRES } from "@/lib/constants";
import { demoMovies } from "@/lib/tmdb/demo-catalogue";

/**
 * DEMO MODE store — in-memory, per server process, reset on restart.
 * All cinemas, accounts and bookings below are FICTIONAL sample data.
 */
export const DEMO_ACCOUNTS = {
  admin: { email: "admin@demo.movieradar.test", password: "demo-admin-pass" },
  owner: { email: "owner@demo.movieradar.test", password: "demo-owner-pass" },
};

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")): string {
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

function iso(days: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function bootstrapUserRows(db: MemoryDatabase, userId: string, displayName: string | null, cityId: string | null) {
  db.table("profiles").push({ id: userId, display_name: displayName, city_id: cityId, avatar_url: null, is_suspended: false, last_seen_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  db.table("user_preferences").push({ user_id: userId, favourite_genre_ids: [], interests: [], allow_interaction_signals: false, onboarding_completed_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  db.table("notification_preferences").push({
    user_id: userId, email_enabled: true, whatsapp_enabled: false, whatsapp_phone_e164: null, whatsapp_phone_verified_at: null,
    booking_alerts: true, release_reminders: true, weekly_digest: false, marketing_opt_in: false,
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  });
}

export function seedDemo(db: MemoryDatabase) {
  const now = new Date().toISOString();
  const vizag = randomUUID();
  db.table("cities").push(
    { id: vizag, slug: "visakhapatnam", name: "Visakhapatnam", state: "Andhra Pradesh", country_code: "IN", timezone: "Asia/Kolkata", primary_language: "te", is_active: true, created_at: now, updated_at: now },
    { id: randomUUID(), slug: "vijayawada", name: "Vijayawada", state: "Andhra Pradesh", country_code: "IN", timezone: "Asia/Kolkata", primary_language: "te", is_active: false, created_at: now, updated_at: now },
  );
  for (const g of GENRES) db.table("genres").push({ ...g });

  const movieIds = new Map<number, string>();
  for (const m of demoMovies()) {
    const id = randomUUID();
    movieIds.set(m.tmdbId, id);
    db.table("movies").push({
      id, tmdb_id: m.tmdbId, title: m.title, original_title: m.originalTitle, original_language: m.originalLanguage, overview: m.overview,
      release_date: m.releaseDate, runtime_minutes: null, poster_path: null, backdrop_path: null, popularity: m.popularity,
      vote_average: m.voteAverage, vote_count: m.voteCount, last_synced_at: now, created_at: now, updated_at: now,
    });
    for (const g of m.genreIds) db.table("movie_genres").push({ movie_id: id, genre_id: g });
  }

  const cinemaRows = [
    { slug: "demo-harbour-lights", name: "Harbour Lights Cinema (Demo)", locality: "Demo Beach Road", screens: 4, amenities: ["Dolby Atmos", "Recliners", "Parking"] },
    { slug: "demo-hilltop-talkies", name: "Hilltop Talkies (Demo)", locality: "Demo Hill Colony", screens: 1, amenities: ["Single screen", "Balcony seating"] },
    { slug: "demo-seaview-multiplex", name: "Seaview Multiplex (Demo)", locality: "Demo Junction", screens: 6, amenities: ["IMAX-style screen", "Food court", "Wheelchair access"] },
    { slug: "demo-new-cinema", name: "Lotus Screens (Demo, pending verification)", locality: "Demo Market Street", screens: 2, amenities: [], pending: true },
  ];
  const cinemaIds: string[] = [];
  for (const c of cinemaRows) {
    const id = randomUUID();
    cinemaIds.push(id);
    db.table("cinemas").push({
      id, city_id: vizag, slug: c.slug, name: c.name,
      address: `${c.locality}, Visakhapatnam — fictional demo address, not a real venue`,
      locality: c.locality, postal_code: null, latitude: null, longitude: null, map_url: null, website_url: null,
      official_booking_url: `https://example.com/demo-booking/${c.slug}`, screens: c.screens, amenities: c.amenities,
      verification_status: c.pending ? "pending" : "verified", verified_at: c.pending ? null : now, verified_by: null,
      verification_source: c.pending ? null : "Demo data", submitted_by: null, created_at: now, updated_at: now,
    });
  }

  const ownerSource = randomUUID();
  const adminSource = randomUUID();
  db.table("booking_sources").push(
    { id: ownerSource, name: "Harbour Lights — owner dashboard (Demo)", kind: "cinema_owner_manual", provider_key: "manual", cinema_id: cinemaIds[0], base_url: null, config: {}, is_active: true, is_verified: true, last_sync_at: null, last_sync_status: null, last_sync_error: null, created_by: null, created_at: now, updated_at: now },
    { id: adminSource, name: "Admin-verified links (Demo)", kind: "admin_verified_link", provider_key: "admin_link", cinema_id: null, base_url: null, config: {}, is_active: true, is_verified: true, last_sync_at: null, last_sync_status: null, last_sync_error: null, created_by: null, created_at: now, updated_at: now },
  );

  const t = (n: number) => movieIds.get(900_000_000 + n)!;
  const shows: [number, number, number, string | null, string][] = [
    // [cinemaIndex, movieSeed, dayOffset, time, status]
    [0, 1, 0, "18:30", "BOOKINGS_OPEN"], [0, 1, 1, "21:45", "BOOKINGS_OPEN"], [0, 4, 0, "15:00", "SOLD_OUT"],
    [1, 2, 0, "14:00", "BOOKINGS_OPEN"], [1, 1, 0, "20:30", "BOOKINGS_OPEN"], [2, 18, 1, "19:00", "BOOKINGS_OPEN"],
    [2, 10, 0, "11:00", "BOOKINGS_OPEN"], [2, 22, 2, null, "NOT_YET_AVAILABLE"], [0, 22, 2, null, "NOT_YET_AVAILABLE"],
    [0, 9, 4, null, "NOT_YET_AVAILABLE"], [2, 3, 9, null, "UPCOMING"],
  ];
  for (const [ci, seed, day, time, status] of shows) {
    db.table("showtimes").push({
      id: randomUUID(), cinema_id: cinemaIds[ci], movie_id: t(seed), show_date: iso(day), show_time: time, screen_name: null,
      format: "2D", language: null, availability: status,
      booking_url: status === "BOOKINGS_OPEN" ? `https://example.com/demo-booking/${cinemaRows[ci].slug}/${seed}` : null,
      booking_source_id: ci === 0 ? ownerSource : adminSource, source_reference: null, verification_status: "verified",
      last_checked_at: now, updated_by: null, created_at: now, updated_at: now,
    });
  }

  // Demo accounts
  const adminId = randomUUID();
  const ownerId = randomUUID();
  db.table("auth_users").push(
    { id: adminId, email: DEMO_ACCOUNTS.admin.email, password_hash: hashPassword(DEMO_ACCOUNTS.admin.password), email_confirmed_at: now, created_at: now },
    { id: ownerId, email: DEMO_ACCOUNTS.owner.email, password_hash: hashPassword(DEMO_ACCOUNTS.owner.password), email_confirmed_at: now, created_at: now },
  );
  bootstrapUserRows(db, adminId, "Demo Admin", vizag);
  bootstrapUserRows(db, ownerId, "Demo Cinema Owner", vizag);
  db.table("admin_roles").push({ user_id: adminId, role: "super_admin", granted_by: null, created_at: now });
  db.table("cinema_owners").push({
    id: randomUUID(), user_id: ownerId, cinema_id: cinemaIds[0], status: "approved", business_name: "Harbour Lights Entertainment (Demo)",
    contact_name: "Demo Owner", contact_email: DEMO_ACCOUNTS.owner.email, contact_phone: null, role_at_cinema: "owner",
    proof_description: "Demo data — no real ownership documents.", reviewed_by: adminId, reviewed_at: now, review_notes: null, created_at: now, updated_at: now,
  });
}

const globalStore = globalThis as unknown as { __movieRadarDemoDb?: MemoryDatabase };

export function demoDb(): MemoryDatabase {
  if (!globalStore.__movieRadarDemoDb) {
    const db = new MemoryDatabase(MOVIE_RADAR_TABLES);
    seedDemo(db);
    globalStore.__movieRadarDemoDb = db;
  }
  return globalStore.__movieRadarDemoDb;
}
