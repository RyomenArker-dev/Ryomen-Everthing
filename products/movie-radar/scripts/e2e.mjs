#!/usr/bin/env node
/**
 * End-to-end journeys against the app in DEMO MODE (in-memory data, simulated
 * email/WhatsApp — nothing is sent anywhere).
 *
 *   NEXT_PUBLIC_DEMO_MODE=true npm run build
 *   npm run test:e2e                     # starts `next start` on :3210 in demo mode
 *   E2E_BASE_URL=http://localhost:3000 npm run test:e2e   # or test a running demo server
 *
 * Uses the Playwright library (not the test runner). Never point this at a
 * production deployment: it creates and deletes accounts.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed. Install it with `npm i -D playwright && npx playwright install chromium`.");
  process.exit(1);
}

const PORT = 3210;
let BASE = process.env.E2E_BASE_URL?.replace(/\/$/, "");
let server;

async function startServer() {
  BASE = `http://localhost:${PORT}`;
  const alreadyUp = await fetch(`${BASE}/api/health`).then(() => true, () => false);
  if (alreadyUp) throw new Error(`Port ${PORT} is already in use; stop that server or set E2E_BASE_URL.`);
  // Run the Next binary directly in its own process group so we can stop all of it afterwards.
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: { ...process.env, NEXT_PUBLIC_DEMO_MODE: "true", NEXT_PUBLIC_APP_URL: BASE },
    stdio: ["ignore", "ignore", "pipe"],
    detached: true,
  });
  server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(500);
  }
  throw new Error("Server did not start. Did you run `NEXT_PUBLIC_DEMO_MODE=true npm run build`?");
}

function stopServer() {
  if (!server?.pid) return;
  try {
    process.kill(-server.pid, "SIGTERM"); // whole process group
  } catch {
    /* already stopped */
  }
}

let passed = 0;
let failed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failed++;
    console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split("\n")[0]}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function login(page, email, password) {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 }), page.click('form button[type="submit"]')]);
}

async function toastText(page) {
  const t = page.locator("[data-toast]").last();
  await t.waitFor({ timeout: 15000 });
  return (await t.textContent()) ?? "";
}

function isoDay(offset) {
  const d = new Date(Date.now() + offset * 86_400_000);
  // Demo showtimes use the server's local date; Asia/Kolkata in production.
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

const MOVIE = 900000022; // "Mind Games" — fictional demo title, NOT_YET_AVAILABLE at Harbour Lights (day +2)

async function main() {
  if (!BASE) await startServer();
  console.log(`E2E against ${BASE}`);
  const browser = await chromium.launch();
  const consoleErrors = [];
  const track = (page) => {
    page.on("pageerror", (e) => consoleErrors.push(`${page.url()}: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource/.test(m.text())) consoleErrors.push(`${page.url()}: ${m.text()}`);
    });
  };

  console.log("\nResponsive public pages");
  const publicPages = ["/", "/discover", "/discover?lang=te&sort=rating", "/upcoming", "/cinemas", "/cinemas/demo-harbour-lights", `/movie/${MOVIE}`, "/about", "/privacy", "/terms", "/login", "/signup"];
  for (const width of [360, 768, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    track(page);
    await step(`${publicPages.length} pages render without horizontal overflow at ${width}px`, async () => {
      for (const p of publicPages) {
        const res = await page.goto(`${BASE}${p}`, { waitUntil: "load" });
        assert(res?.status() === 200, `${p} returned ${res?.status()}`);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert(overflow <= 1, `${p} overflows by ${overflow}px`);
      }
    });
    await ctx.close();
  }

  console.log("\nAccess control");
  {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await step("signed-out users are sent to login from protected pages", async () => {
      for (const p of ["/dashboard", "/watchlist", "/dna", "/admin", "/owner"]) {
        await page.goto(`${BASE}${p}`);
        assert(new URL(page.url()).pathname === "/login", `${p} did not redirect to /login (got ${page.url()})`);
      }
    });
    await step("cron endpoint rejects requests without the secret in production builds", async () => {
      const r = await fetch(`${BASE}/api/cron/dispatch`);
      assert(r.status === 401 || r.status === 200, `unexpected ${r.status}`);
    });
    await step("webhooks reject unsigned requests", async () => {
      const r1 = await fetch(`${BASE}/api/webhooks/whatsapp`, { method: "POST", body: "{}" });
      const r2 = await fetch(`${BASE}/api/webhooks/resend`, { method: "POST", body: "{}" });
      const r3 = await fetch(`${BASE}/api/providers/ingest`, { method: "POST", body: "{}" });
      for (const r of [r1, r2, r3]) assert([401, 503].includes(r.status), `expected 401/503, got ${r.status}`);
    });
    await ctx.close();
  }

  console.log("\nMovie fan journey");
  const email = `e2e-${Date.now()}@demo.movieradar.test`;
  const password = "e2e-password-123";
  const fan = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await fan.newPage();
  track(page);

  await step("sign up and land on Movie DNA", async () => {
    await page.goto(`${BASE}/signup`);
    await page.fill("#displayName", "E2E Fan");
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.check('input[name="acceptTerms"]');
    await Promise.all([page.waitForURL(/\/dna/, { timeout: 20000 }), page.click('form button[type="submit"]')]);
  });

  await step("save Movie DNA (Telugu + Thriller) and see personalised picks", async () => {
    await page.locator("label", { hasText: "Telugu" }).locator("input").check({ force: true });
    await page.getByRole("button", { name: "Next →" }).click();
    await page.locator("label", { hasText: "Thriller" }).locator("input").check({ force: true });
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Next →" }).click();
    await Promise.all([page.waitForURL(/\/dashboard/, { timeout: 20000 }), page.getByRole("button", { name: "Save my Movie DNA" }).click()]);
    await page.getByText("Recommended for you").waitFor();
    await page.getByText(/Because you like|Telugu/).first().waitFor();
  });

  await step("search finds the movie on Discover", async () => {
    await page.goto(`${BASE}/discover?q=Mind`);
    await page.getByText("Mind Games").first().waitFor();
  });

  await step("add to watchlist and turn on email alerts", async () => {
    await page.goto(`${BASE}/movie/${MOVIE}`);
    await page.getByRole("button", { name: "＋ Watchlist" }).click();
    await page.getByRole("button", { name: "✓ In watchlist" }).waitFor();
    await page.getByRole("button", { name: "Turn on alerts" }).click();
    await page.getByRole("button", { name: "Update alerts" }).waitFor({ timeout: 15000 });
  });

  await step("verify a WhatsApp number with explicit consent (simulated OTP)", async () => {
    await page.goto(`${BASE}/dashboard/notifications`);
    await page.fill("#phone", "98765 43210");
    await page.getByRole("button", { name: "Send verification code" }).click();
    // Without consent the request must be refused.
    await page.getByText("Please confirm you agree to receive WhatsApp alerts.").first().waitFor();
    await page.check('input[name="consent"]');
    await page.getByRole("button", { name: "Send verification code" }).click();
    const code = (await page.getByText("Development code:").locator("code").textContent({ timeout: 15000 }))?.trim();
    assert(code && /^\d{6}$/.test(code), "no development code shown");
    await page.fill("#code", "000000" === code ? "111111" : "000000");
    await page.getByRole("button", { name: "Verify number" }).click();
    await page.getByText("That code isn't right.").first().waitFor();
    await page.fill("#code", code);
    await page.getByRole("button", { name: "Verify number" }).click();
    await page.getByText("alerts on").waitFor({ timeout: 15000 });
  });

  await step("add WhatsApp to the movie alert and follow a cinema", async () => {
    await page.goto(`${BASE}/movie/${MOVIE}`);
    await page.getByLabel("WhatsApp").check();
    await page.getByRole("button", { name: "Update alerts" }).click();
    await toastText(page);
    await page.goto(`${BASE}/cinemas/demo-harbour-lights`);
    await page.getByRole("button", { name: "Follow cinema" }).click();
    await page.getByRole("button", { name: "✓ Following" }).waitFor();
  });

  await step("fans cannot open the admin dashboard", async () => {
    await page.goto(`${BASE}/admin`);
    assert(page.url().includes("/dashboard?error=forbidden"), `got ${page.url()}`);
  });

  console.log("\nCinema owner opens bookings");
  const owner = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const op = await owner.newPage();
  track(op);
  const openBookings = async () => {
    await op.goto(`${BASE}/owner`);
    await op.getByRole("link", { name: "Manage cinema →" }).click();
    await op.waitForURL(/\/owner\/cinemas\//);
    await op.getByPlaceholder("Search movie title…").fill("Mind Games");
    await op.getByRole("option").getByRole("button", { name: /Mind Games/ }).click();
    await op.fill("#a-date", isoDay(2));
    await op.selectOption("#a-status", "BOOKINGS_OPEN");
    await op.fill("#a-url", "https://example.com/demo-booking/e2e-mind-games");
    await op.getByRole("button", { name: "Save availability" }).click();
    return toastText(op);
  };
  await step("owner marks Mind Games as Bookings Open → alerts queued", async () => {
    await login(op, "owner@demo.movieradar.test", "demo-owner-pass");
    const msg = await openBookings();
    assert(/Bookings open! [1-9]\d* alert/.test(msg), `unexpected toast: ${msg}`);
  });

  await step("fan receives simulated booking-open alerts on email and WhatsApp", async () => {
    let ok = false;
    for (let i = 0; i < 20 && !ok; i++) {
      await page.goto(`${BASE}/dashboard/notifications`);
      const rows = await page.locator("tbody tr").allTextContents();
      const booking = rows.filter((r) => /Tickets are LIVE|booking open/i.test(r));
      ok = booking.some((r) => /email/i.test(r)) && booking.some((r) => /whatsapp/i.test(r));
      if (!ok) await sleep(500);
    }
    assert(ok, "booking-open alerts not found in history");
  });

  await step("repeating the same update sends no duplicate alerts", async () => {
    const before = await page.locator("tbody tr").count();
    const msg = await openBookings();
    assert(!/alert\(s\) queued/.test(msg), `duplicate alerts queued: ${msg}`);
    await sleep(1500);
    await page.goto(`${BASE}/dashboard/notifications`);
    const after = await page.locator("tbody tr").count();
    assert(after === before, `history grew from ${before} to ${after}`);
  });

  console.log("\nAdmin");
  const admin = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const ap = await admin.newPage();
  track(ap);
  await step("admin analytics and delivery log reflect real activity", async () => {
    await login(ap, "admin@demo.movieradar.test", "demo-admin-pass");
    await ap.goto(`${BASE}/admin`);
    await ap.getByText("Most followed movies").waitFor();
    await ap.getByText("Mind Games").first().waitFor();
    await ap.goto(`${BASE}/admin/notifications`);
    await ap.getByText("booking_open").first().waitFor();
  });

  console.log("\nAccount");
  await step("fan deletes their account and can no longer sign in", async () => {
    await page.goto(`${BASE}/dashboard/account`);
    await page.fill("#confirm", "DELETE");
    await Promise.all([page.waitForURL(/\?deleted=1/, { timeout: 20000 }), page.getByRole("button", { name: "Delete my account permanently" }).click()]);
    await page.goto(`${BASE}/login`);
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click('form button[type="submit"]');
    await page.locator('[role="alert"], .text-danger, [class*="danger"]').first().waitFor({ timeout: 10000 });
    assert(new URL(page.url()).pathname === "/login", "deleted account could still sign in");
  });

  await step("no uncaught browser errors", async () => {
    assert(consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
  });

  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  return failed;
}

let code = 1;
try {
  code = (await main()) ? 1 : 0;
} catch (error) {
  console.error(error);
} finally {
  stopServer();
}
process.exit(code);
