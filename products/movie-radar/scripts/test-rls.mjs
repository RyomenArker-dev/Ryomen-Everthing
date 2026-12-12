#!/usr/bin/env node
// Applies every migration to a throwaway PostgreSQL database (with a minimal
// stand-in for Supabase's auth schema) and checks the Row Level Security rules.
//
// Usage: RLS_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:rls
// The database user needs permission to create and drop databases.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const adminUrl = process.env.RLS_DATABASE_URL;
if (!adminUrl) {
  console.log("RLS_DATABASE_URL not set — skipping RLS tests (untested).");
  process.exit(0);
}

const dbName = `movie_radar_rls_${Date.now()}`;
const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
await admin.query(`create database ${dbName}`);

const url = new URL(adminUrl);
url.pathname = `/${dbName}`;
const db = new pg.Client({ connectionString: url.toString() });
await db.connect();

let passed = 0;
let failed = 0;
function check(name, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

async function as(userId, fn) {
  await db.query("begin");
  try {
    if (userId === "anon") {
      await db.query("set local role anon");
    } else {
      await db.query("set local role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    }
    return await fn();
  } finally {
    await db.query("rollback");
  }
}

async function attempt(userId, sql, params = []) {
  try {
    const res = await as(userId, () => db.query(sql, params));
    return { ok: true, rows: res.rows, rowCount: res.rowCount };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

try {
  await db.query(readFileSync(join(root, "supabase/tests/auth_stub.sql"), "utf8"));
  const migrations = readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort();
  for (const file of migrations) {
    await db.query(readFileSync(join(root, "supabase/migrations", file), "utf8"));
  }
  await db.query(readFileSync(join(root, "supabase/tests/grants.sql"), "utf8"));
  console.log(`Applied ${migrations.length} migrations to ${dbName}`);

  const alice = "00000000-0000-4000-8000-00000000000a";
  const bob = "00000000-0000-4000-8000-00000000000b";
  const adminUser = "00000000-0000-4000-8000-0000000000ad";
  const owner = "00000000-0000-4000-8000-0000000000c0";
  for (const [id, email] of [[alice, "alice@example.test"], [bob, "bob@example.test"], [adminUser, "admin@example.test"], [owner, "owner@example.test"]]) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  }
  await db.query("insert into public.admin_roles (user_id, role) values ($1, 'admin')", [adminUser]);

  const city = (await db.query("select id from cities where slug = 'visakhapatnam'")).rows[0].id;
  const verified = (await db.query(
    "insert into cinemas (city_id, slug, name, address, verification_status) values ($1, 'test-verified', 'Test Verified', 'Test address 1', 'verified') returning id",
    [city],
  )).rows[0].id;
  const pending = (await db.query(
    "insert into cinemas (city_id, slug, name, address, submitted_by) values ($1, 'test-pending', 'Test Pending', 'Test address 2', $2) returning id",
    [city, owner],
  )).rows[0].id;
  await db.query(
    "insert into cinema_owners (user_id, cinema_id, status, business_name, contact_name, contact_email, proof_description) values ($1, $2, 'approved', 'Biz', 'Owner', 'owner@example.test', 'Proof of ownership document')",
    [owner, verified],
  );
  const movie = (await db.query("insert into movies (tmdb_id, title) values (1, 'Test Movie') returning id")).rows[0].id;
  await db.query(
    "insert into showtimes (cinema_id, movie_id, show_date, availability, verification_status) values ($1, $2, current_date, 'BOOKINGS_OPEN', 'verified'), ($1, $2, current_date + 1, 'BOOKINGS_OPEN', 'pending')",
    [verified, movie],
  );
  await db.query("insert into watchlists (user_id, movie_id) values ($1, $2)", [alice, movie]);

  console.log("\nTrigger: new user bootstrap");
  const profile = await db.query("select city_id from profiles where id = $1", [alice]);
  check("profile created with Visakhapatnam as city", profile.rows[0]?.city_id === city);
  const np = await db.query("select whatsapp_enabled from notification_preferences where user_id = $1", [alice]);
  check("notification preferences default WhatsApp off", np.rows[0]?.whatsapp_enabled === false);

  console.log("\nPublic catalogue");
  let r = await attempt("anon", "select slug from cinemas");
  check("anon sees only verified cinemas", r.ok && r.rows.length === 1 && r.rows[0].slug === "test-verified", JSON.stringify(r));
  r = await attempt("anon", "select id from showtimes");
  check("anon sees only verified showtimes", r.ok && r.rows.length === 1, JSON.stringify(r));
  r = await attempt("anon", "select slug from cities");
  check("anon sees only active cities", r.ok && r.rows.length === 1);
  r = await attempt("anon", "insert into movies (tmdb_id, title) values (2, 'x')");
  check("anon cannot write movies", !r.ok);

  console.log("\nUser-owned data");
  r = await attempt(bob, "select * from watchlists");
  check("bob cannot see alice's watchlist", r.ok && r.rows.length === 0);
  r = await attempt(alice, "select * from watchlists");
  check("alice sees her watchlist", r.ok && r.rows.length === 1);
  r = await attempt(bob, "insert into watchlists (user_id, movie_id) values ($1, $2)", [alice, movie]);
  check("bob cannot insert into alice's watchlist", !r.ok);
  r = await attempt(bob, "delete from watchlists where user_id = $1", [alice]);
  check("bob cannot delete alice's watchlist rows", r.ok && r.rowCount === 0);
  r = await attempt(alice, "update profiles set display_name = 'Hacked' where id = $1", [bob]);
  check("alice cannot update bob's profile", r.ok && r.rowCount === 0);
  r = await attempt(alice, "select * from profiles");
  check("alice sees only her own profile", r.ok && r.rows.length === 1);

  console.log("\nNotifications and consent");
  r = await attempt(alice, "update notification_preferences set whatsapp_phone_e164 = '+919999999999', whatsapp_phone_verified_at = now(), whatsapp_enabled = true where user_id = $1 returning whatsapp_phone_verified_at, whatsapp_enabled", [alice]);
  check("user cannot self-verify a WhatsApp number", r.ok && r.rows[0].whatsapp_phone_verified_at === null && r.rows[0].whatsapp_enabled === false, JSON.stringify(r));
  r = await attempt(alice, "insert into notification_consents (user_id, channel, purpose, status, source, consent_text) values ($1, 'whatsapp', 'booking_alerts', 'granted', 'web_form', 'I agree')", [alice]);
  check("user can record own consent", r.ok);
  r = await attempt(alice, "insert into notification_consents (user_id, channel, purpose, status, source, consent_text) values ($1, 'whatsapp', 'booking_alerts', 'granted', 'web_form', 'I agree')", [bob]);
  check("user cannot record consent for someone else", !r.ok);
  r = await attempt(alice, "insert into notification_consents (user_id, channel, purpose, status, source, consent_text) values ($1, 'whatsapp', 'booking_alerts', 'granted', 'admin', 'x')", [alice]);
  check("user cannot forge an admin consent source", !r.ok);
  r = await attempt(alice, "select * from notification_queue");
  check("users cannot read the notification queue", r.ok && r.rows.length === 0);
  r = await attempt(alice, "insert into ticket_availability_events (cinema_id, movie_id, show_date, event_type, new_status, idempotency_key, is_verified) values ($1, $2, current_date, 'bookings_opened', 'BOOKINGS_OPEN', 'x', true)", [verified, movie]);
  check("users cannot create availability events", !r.ok);
  r = await attempt(alice, "update showtimes set availability = 'SOLD_OUT'");
  check("users cannot change showtimes", r.ok && r.rowCount === 0 || !r.ok);

  console.log("\nCinema owners");
  r = await attempt(owner, "select id from showtimes");
  check("owner sees verified and pending showtimes of own cinema", r.ok && r.rows.length === 2);
  r = await attempt(owner, "update cinemas set address = 'New address 99' where id = $1 returning verification_status", [verified]);
  check("owner address change resets verification", r.ok && r.rows[0]?.verification_status === "pending", JSON.stringify(r));
  r = await attempt(owner, "update cinemas set verification_status = 'verified' where id = $1 returning verification_status", [pending]);
  check("owner cannot verify an unowned pending cinema", r.ok && r.rowCount === 0);
  r = await attempt(bob, "update cinemas set name = 'Hijacked' where id = $1", [verified]);
  check("other users cannot edit cinemas", r.ok && r.rowCount === 0);
  r = await attempt(bob, "insert into cinemas (city_id, slug, name, address, submitted_by, verification_status) values ($1, 'self-verified', 'Self', 'Somewhere 1', $2, 'verified')", [city, bob]);
  check("users cannot submit pre-verified cinemas", !r.ok);
  r = await attempt(bob, "insert into cinema_owners (user_id, cinema_id, status, business_name, contact_name, contact_email, proof_description) values ($1, $2, 'approved', 'B', 'Bob', 'b@example.test', 'I promise I own it')", [bob, verified]);
  check("users cannot self-approve cinema ownership", !r.ok);
  r = await attempt(bob, "insert into cinema_owners (user_id, cinema_id, business_name, contact_name, contact_email, proof_description) values ($1, $2, 'Bob Biz', 'Bob', 'b@example.test', 'Trade licence number on file')", [bob, verified]);
  check("users can apply for cinema ownership (pending)", r.ok);

  console.log("\nAdmins");
  r = await attempt(adminUser, "select id from cinemas");
  check("admin sees all cinemas", r.ok && r.rows.length === 2);
  r = await attempt(adminUser, "select * from audit_logs");
  check("admin can read audit logs", r.ok);
  r = await attempt(alice, "select * from audit_logs");
  check("users cannot read audit logs", r.ok && r.rows.length === 0);
  r = await attempt(alice, "insert into admin_roles (user_id, role) values ($1, 'super_admin')", [alice]);
  check("users cannot grant themselves admin roles", !r.ok);
} catch (error) {
  failed++;
  console.error("RLS test run failed:", error);
} finally {
  await db.end();
  await admin.query(`drop database if exists ${dbName}`);
  await admin.end();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
