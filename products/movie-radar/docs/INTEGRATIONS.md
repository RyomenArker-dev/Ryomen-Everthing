# Integrations

Every integration is optional in local demo mode and is implemented up to its configuration
boundary: without credentials the app shows a clear "not connected" state (admin → Health) and never
pretends to send or fetch anything. Nothing below has been tested against the live services from
this repository — treat each as **untested until you complete its checklist**.

## Supabase (database, auth)

1. Create a project. Copy the URL, anon key and service-role key into the environment
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
2. Apply the migrations in order (`supabase/migrations/*.sql`), e.g. with the Supabase CLI:
   `supabase link --project-ref <ref> && supabase db push`, or paste them into the SQL editor.
3. **Auth → URL configuration:** Site URL = `NEXT_PUBLIC_APP_URL`; add redirect URLs
   `<APP_URL>/auth/callback` and `<APP_URL>/auth/confirm`.
4. **Auth → Email templates** (so links go through our server routes):
   - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dna`
   - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/auth/update-password`
5. **Auth → SMTP:** Supabase's built-in mailer is heavily rate limited. For production, set custom
   SMTP (Resend provides SMTP credentials) so verification and reset emails are delivered.
6. **Google sign-in (optional):** enable the Google provider in Supabase with your Google OAuth
   client, then set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`.
7. **First admin.** Sign up normally, then run in the SQL editor (replace the email):
   ```sql
   insert into public.admin_roles (user_id, role)
   select id, 'super_admin' from auth.users where email = 'owner@your-domain.example';
   ```
   After that, manage roles in **Admin → Users**.
8. **Cinemas.** No cinemas are seeded. Add real Visakhapatnam cinemas in **Admin → Cinemas**, check
   each address and booking link against an official source, and record that source when verifying.

## TMDB (movie metadata)

- Create a free API key at themoviedb.org (Settings → API) and set `TMDB_API_KEY` (v3 key or v4
  read token). Calls are server-side only, cached (1–24 h), throttled and retried on 429.
- The footer and About page carry the required TMDB attribution and logo link.
- TMDB is used only for metadata. **It is never used as a source of ticket availability.**

## Resend (email)

1. Add and verify your sending domain in Resend; set `RESEND_API_KEY` and
   `EMAIL_FROM="Movie Radar <alerts@your-domain>"`.
2. Webhook: add endpoint `<APP_URL>/api/webhooks/resend` for `email.delivered`, `email.bounced`,
   `email.complained`, `email.delivery_delayed`, `email.failed`; copy the signing secret into
   `RESEND_WEBHOOK_SECRET`.
3. Emails send with an idempotency key, `List-Unsubscribe` (one-click, RFC 8058, handled by
   `POST /api/unsubscribe`) and a visible unsubscribe link. Complaints turn email off for that user.

Templates (`src/lib/notifications/templates/email.ts`): welcome, verification notice, booking open,
release reminder, weekly recommendations, account notices and opt-in campaigns.

## WhatsApp Cloud API (Meta)

1. In Meta Business Manager create a WhatsApp Business Account and phone number. Set
   `WHATSAPP_ACCESS_TOKEN` (a System User permanent token) and `WHATSAPP_PHONE_NUMBER_ID`.
2. **Submit message templates** (business-initiated messages must use approved templates).
   Names default to the values below; override with the `WHATSAPP_TEMPLATE_*` variables.

   | Env var (default name) | Category | Body |
   |---|---|---|
   | `WHATSAPP_TEMPLATE_BOOKING_OPEN` (`booking_open_alert`) | Utility | `MOVIE RADAR 🎬` / `Tickets are LIVE!` / `Your followed movie is now available for booking in {{1}}.` / `Cinema: {{2}}` / `Movie: {{3}}` / `Showtime: {{4}}` / `Booking: {{5}}` / `Book now!` / `Reply STOP to stop these alerts.` |
   | `WHATSAPP_TEMPLATE_RELEASE_REMINDER` (`release_reminder`) | Utility | `MOVIE RADAR 🎬` / `{{1}} releases on {{2}}. We'll message you when verified bookings open in {{3}}.` / `Reply STOP to stop these alerts.` |
   | `WHATSAPP_TEMPLATE_OTP` (`phone_verification_code`) | Authentication | Meta's authentication template with a copy-code button (`{{1}}` = code). |

   (`/` marks a line break.) Exact bodies live in `src/lib/notifications/templates/whatsapp.ts`.
   Template language defaults to `en` (`WHATSAPP_TEMPLATE_LANGUAGE`).
3. **Webhook:** callback URL `<APP_URL>/api/webhooks/whatsapp`, verify token = `WHATSAPP_VERIFY_TOKEN`,
   subscribe to `messages`. Set `WHATSAPP_APP_SECRET` (App settings → Basic) so signatures are checked.
4. Opt-in rules implemented: explicit consent checkbox with recorded text, OTP phone verification,
   per-purpose consent ledger, `STOP`/`UNSUBSCRIBE`/`CANCEL`/… replies revoke all WhatsApp consent,
   messages only about followed movies/cinemas, duplicates prevented by idempotency keys.

## Background jobs

| Job | Route | What it does |
|---|---|---|
| `dispatch` | `/api/cron/dispatch` | Fans out pending events, sends due queue rows, releases stuck rows |
| `sync-providers` | `/api/cron/sync-providers` | Polls configured authorised feeds |
| `release-reminders` | `/api/cron/release-reminders` | Queues reminders for tomorrow's releases |
| `weekly-digest` | `/api/cron/weekly-digest` | Queues weekly recommendations for opted-in users |

All require `Authorization: Bearer $CRON_SECRET`. Alerts are also dispatched immediately after an
availability event, so the cron is a safety net. `vercel.json` schedules each job once a day, which
works on every Vercel plan. For faster retries and feed polling run them more often — e.g. hourly
with a paid Vercel plan, or free with a scheduled GitHub Actions workflow:

```yaml
on: { schedule: [{ cron: "*/10 * * * *" }] }
jobs:
  dispatch:
    runs-on: ubuntu-latest
    steps:
      - run: curl -fsS -X POST -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}" https://<your-domain>/api/cron/dispatch
```

Admins can also run any job from **Admin → Notifications**.
