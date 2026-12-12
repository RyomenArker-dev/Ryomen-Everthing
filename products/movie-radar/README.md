# Movie Radar

**Never miss a movie. Never miss a ticket.**

Personalised movie discovery and verified ticket-booking alerts, launching in Visakhapatnam
(Andhra Pradesh, India) for Telugu, Hindi, English, Tamil, Malayalam and Kannada films. Alerts by
email and WhatsApp.

- **Discover** — search and filter by genre, language, release date, rating, popularity and
  "bookable in my city"; trending, upcoming and Telugu rails.
- **My Movie DNA** — languages, genres, actors, directors, cinemas and interests drive explainable
  recommendations ("Because you like Telugu thrillers"), with cold-start support.
- **Ticket Radar** — follow movies and cinemas; get one alert when a *verified* source reports
  that bookings opened. No scraping, no guessing: unconnected cinemas say
  "Live availability not connected yet."
- **Cinema owner portal** — verified owners publish shows, availability and official booking links.
- **Admin** — users and roles, cinemas, owner approvals, availability, booking sources, movies,
  notification queue and logs, opt-in campaigns, integration health, audit log and analytics.

Stack: Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS 4 · Supabase (Postgres,
Auth, RLS) · TMDB · Resend · WhatsApp Cloud API · Zod · Vitest · Playwright · Vercel.

## Quick start (demo mode, no accounts needed)

```bash
cd products/movie-radar
npm install
npm run dev            # http://localhost:3000
```

Without credentials the app runs in **demo mode**: an in-memory database with fictional,
clearly-labelled movies and cinemas, and simulated email/WhatsApp (nothing is sent). Demo logins:

| Role | Email | Password |
|---|---|---|
| Super admin | `admin@demo.movieradar.test` | `demo-admin-pass` |
| Cinema owner (Harbour Lights, demo) | `owner@demo.movieradar.test` | `demo-owner-pass` |

Try it: sign up → set your Movie DNA → open *Mind Games* → turn on alerts (verify WhatsApp with the
on-screen development code) → sign in as the owner in another browser → mark *Mind Games* as
Bookings Open at Harbour Lights → your notification history shows the simulated alerts.

## Configuration

Copy `.env.example` to `.env.local` and fill in what you have. Each integration switches on when its
variables are present; see [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) for set-up steps
(Supabase migrations and email templates, first admin, TMDB, Resend, WhatsApp templates/webhooks,
cron jobs).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` · `npm run typecheck` | ESLint · TypeScript |
| `npm test` | Unit and integration tests (Vitest, in-memory backend) |
| `npm run test:rls` | Row Level Security tests on a throwaway Postgres (`RLS_DATABASE_URL`) |
| `npm run test:e2e` | Browser journeys + responsive checks (run `NEXT_PUBLIC_DEMO_MODE=true npm run build` first) |
| `npm run check` | lint + typecheck + tests + production build |

## Docs

- [Architecture](docs/ARCHITECTURE.md) — modules, data flow, Ticket Radar pipeline, security model
- [Integrations](docs/INTEGRATIONS.md) — Supabase, TMDB, Resend, WhatsApp, cron
- [Availability providers](docs/PROVIDERS.md) — adapter interface and signed ingest API
- [Deployment](docs/DEPLOYMENT.md) — Vercel steps and go-live checklist

## Data and attribution

Movie data and images: [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not
endorsed or certified by TMDB. TMDB is never used as a source of ticket availability.

## Status

Built and tested locally in demo mode and against a local Postgres for RLS. **Not yet tested against
live Supabase, TMDB, Resend or WhatsApp** — follow the checklists in the docs before launch. The
privacy policy and terms are drafts that need legal review.
