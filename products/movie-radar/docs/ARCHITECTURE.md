# Architecture

Movie Radar is a single Next.js (App Router) application backed by Supabase.

```
Browser ──► Next.js (Vercel)
             ├─ Server Components: pages read data through repositories (src/lib/db/repo)
             ├─ Server Actions (src/features/*/actions.ts): every mutation, Zod-validated, guarded
             ├─ Route handlers (src/app/api): search, webhooks, cron, provider ingest, unsubscribe
             └─ proxy.ts: session refresh + protected-route redirects
                 │
                 ├─► Supabase Postgres (RLS on every table) + Supabase Auth
                 ├─► TMDB (server-side only, cached, rate-limited)
                 ├─► Resend (email)            ─┐  only via the notification queue
                 └─► WhatsApp Cloud API (Meta) ─┘
```

## Folders

| Path | Purpose |
|---|---|
| `src/app` | Routes. Public pages, `/dashboard`, `/owner`, `/admin`, API routes, SEO files |
| `src/features/<area>/actions.ts` | Server actions per area (auth, user, owner, admin, public) + `guard.ts` (auth, RBAC, rate limits) |
| `src/lib/db` | Supabase clients, the in-memory demo client, repositories |
| `src/lib/tmdb` | TMDB client (caching, throttling, retries) and the fictional demo catalogue |
| `src/lib/recommendations` | Movie DNA engine (`engine.ts`: pure, explainable ranking) and candidate generation (`service.ts`) |
| `src/lib/booking` | Ticket Radar: provider adapters, availability recording, event detection |
| `src/lib/notifications` | Consent ledger, queue fan-out, dispatcher, transports, templates, webhooks |
| `src/lib/security` | HMAC/signature checks, signed tokens, rate limiting, sanitisation |
| `supabase/migrations` | Schema, RLS policies, reference data |
| `tests` | Vitest unit/integration tests; `scripts/test-rls.mjs` (Postgres RLS); `scripts/e2e.mjs` (browser journeys) |

## Two data backends, one code path

Repositories take a `Db` (`from(table)` query builder). In production that is supabase-js. Without
Supabase credentials in development (or with `NEXT_PUBLIC_DEMO_MODE=true`) it is `MemoryDatabase`,
an in-memory implementation of the subset of the query builder we use, seeded with clearly labelled
fictional data. Tests use the same in-memory backend, so business logic is tested end to end.

Each request gets two clients: `user` (RLS applies as the signed-in user) and `service` (bypasses
RLS; only used after an explicit permission check in a server action, job or verified webhook).

## Ticket Radar pipeline

1. **Observation** — an availability snapshot arrives from a provider adapter: owner portal
   (`manual`), admin (`admin_link`), signed push (`authorised_push` / `licensed_push` via
   `/api/providers/ingest`) or a polled authorised feed (`authorised_feed`).
2. **Verification** — `isVerifiedObservation` requires an active, verified source whose adapter is
   configured, a verified cinema, the source to cover that cinema, and an https booking link for
   `BOOKINGS_OPEN`. Anything else is stored as pending and never shown as available.
3. **Event detection** — `detectTransition` compares the previous verified status with the new one
   (e.g. `NOT_YET_AVAILABLE → BOOKINGS_OPEN`). Events carry a unique idempotency key
   (cinema, movie, date, time, screen, type), so repeats never create a second event.
4. **Fan-out** — followers of the movie (city match, preferred cinemas respected) get one queue row
   per channel with an idempotency key per user/channel/movie/cinema/date. The consent gate
   (`canNotify`: preferences, verified phone, latest consent record, not suspended) is checked here
   **and again at send time**.
5. **Dispatch** — `processQueue` claims rows atomically, sends through Resend/WhatsApp, logs every
   attempt, retries transient failures with exponential backoff (max 5) and marks permanent failures.
   Runs right after an event (`after()`), and from cron as a safety net.
6. **Feedback** — Resend and WhatsApp webhooks update delivery status; WhatsApp `STOP` and email
   complaints revoke consent immediately.

## Recommendations

`engine.ts` scores candidates from the user's stated Movie DNA (languages, genres, people, interests,
cinemas with verified shows) plus popularity and recency, and returns human-readable reasons
("Because you like Telugu thrillers"). Watchlist signals are used only if the user opted in.
New users get a cold-start mix (popular in the city's language, trending, upcoming). The `Ranker`
interface allows swapping in a learned model later without touching callers.

## Security model

- RLS on every table (tested against real Postgres by `npm run test:rls`).
- Server actions validate input with Zod, check auth/permission/ownership, and are rate limited.
- RBAC roles: `super_admin`, `admin`, `moderator`, `analyst` (`src/lib/admin/permissions.ts`).
- Webhooks verify signatures (Meta `X-Hub-Signature-256`, Resend/Svix, our HMAC for ingest) with
  timing-safe comparison and timestamp tolerance; bodies are size-capped.
- Secrets live only in environment variables; booking sources store env var *names*, not tokens.
- Audit log for admin/owner actions; error events and job runs for operations.
- The in-memory rate limiter is per server instance. For multi-region scale, move it to a shared
  store (e.g. Postgres or Redis).
