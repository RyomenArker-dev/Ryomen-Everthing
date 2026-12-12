# Deployment

> Deploying is an outbound action. Nothing in this repository deploys automatically; follow these
> steps only once the owner has approved going live.

## 1. Pre-flight (local)

```bash
npm ci
npm run check            # lint + typecheck + unit/integration tests
npm run build            # production build
RLS_DATABASE_URL=postgres://… npm run test:rls        # optional: RLS policies on a throwaway Postgres
NEXT_PUBLIC_DEMO_MODE=true npm run build && npm run test:e2e   # browser journeys in demo mode
```

`test:rls` creates and drops its own temporary database; point it at a local/disposable Postgres,
never at production.

## 2. Services

Set up Supabase, TMDB, Resend and (optionally) WhatsApp as described in
[INTEGRATIONS.md](INTEGRATIONS.md). Supabase and `APP_SECRET` are required in production. Without
Supabase a production build still serves public pages, but with empty "unavailable" states and no
sign-in; without `APP_SECRET`, sending emails with unsubscribe links fails loudly. Demo data is never
used in production unless `NEXT_PUBLIC_DEMO_MODE=true`.

## 3. Vercel

1. Import the repository and set **Root Directory** to `products/movie-radar`.
2. Framework preset: Next.js. Node.js 20.9 or newer.
3. Add environment variables from `.env.example` for Production (and Preview if used).
   - Never set `NEXT_PUBLIC_DEMO_MODE=true` on the production site.
   - Set `NEXT_PUBLIC_APP_URL` to the final https domain.
   - Generate `APP_SECRET`, `CRON_SECRET` and `PROVIDER_INGEST_SECRET` with 32+ random bytes.
4. Deploy. `vercel.json` registers the daily cron jobs; Vercel sends `CRON_SECRET` automatically.
5. Point webhooks at the production domain (Resend, Meta) and update Supabase Auth URLs.

## 4. After the first deploy

- [ ] Sign up, confirm the email, then grant yourself `super_admin` (INTEGRATIONS.md → First admin).
- [ ] Admin → Health: every required integration shows "configured".
- [ ] Add and verify real cinemas (with evidence) and their booking sources.
- [ ] Follow a movie with a test account, record a verified opening, confirm the email/WhatsApp
      arrives and appears in Admin → Notifications with status `sent`/`delivered`.
- [ ] Reply STOP from the test WhatsApp number and confirm WhatsApp is turned off.
- [ ] Click an email unsubscribe link and confirm the preference is off.
- [ ] Set `CONTACT_EMAIL` and have the privacy policy and terms reviewed by a lawyer.

## Preview / demo deployments

A preview can run entirely on demo data with `NEXT_PUBLIC_DEMO_MODE=true` and no other variables.
Demo data lives in memory per server instance, resets on cold start, and no message is ever sent.
