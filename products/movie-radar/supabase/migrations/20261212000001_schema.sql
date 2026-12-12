-- =====================================================================
-- Movie Radar — core schema
-- Apply with `supabase db push` (or paste into the Supabase SQL editor in order).
-- All tables live in `public`; auth users live in Supabase's `auth.users`.
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------------------------------------------------------------------
-- Enumerated types
-- ---------------------------------------------------------------------
create type public.availability_status as enum (
  'UPCOMING', 'NOT_YET_AVAILABLE', 'BOOKINGS_OPEN', 'SOLD_OUT', 'CANCELLED', 'UNKNOWN'
);
create type public.verification_status as enum ('pending', 'verified', 'rejected');
create type public.booking_source_kind as enum (
  'authorised_cinema_api', 'licensed_platform_api', 'cinema_owner_manual', 'admin_verified_link'
);
create type public.notification_channel as enum ('email', 'whatsapp');
create type public.consent_purpose as enum ('booking_alerts', 'release_reminders', 'weekly_digest', 'marketing');
create type public.consent_status as enum ('granted', 'revoked');
create type public.queue_status as enum ('pending', 'processing', 'sent', 'failed', 'cancelled', 'skipped');
create type public.admin_role as enum ('super_admin', 'admin', 'moderator', 'analyst');
create type public.owner_status as enum ('pending', 'approved', 'rejected', 'revoked');
create type public.campaign_status as enum ('draft', 'queued', 'sent', 'cancelled');

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Geography
-- ---------------------------------------------------------------------
create table public.cities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (char_length(name) between 2 and 80),
  state text not null,
  country_code char(2) not null default 'IN',
  timezone text not null default 'Asia/Kolkata',
  primary_language char(2) not null default 'te',
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger cities_updated before update on public.cities for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  city_id uuid references public.cities (id) on delete set null,
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  is_suspended boolean not null default false,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

create table public.admin_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.admin_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- ---------------------------------------------------------------------
-- Movies (local mirror of TMDB metadata for movies the platform tracks)
-- ---------------------------------------------------------------------
create table public.genres (
  id integer primary key, -- TMDB genre id
  name text not null unique
);

create table public.movies (
  id uuid primary key default gen_random_uuid(),
  tmdb_id integer not null unique check (tmdb_id > 0),
  title text not null,
  original_title text,
  original_language char(2),
  overview text,
  release_date date,
  runtime_minutes integer check (runtime_minutes is null or runtime_minutes between 1 and 600),
  poster_path text,
  backdrop_path text,
  popularity numeric(12, 3),
  vote_average numeric(4, 2) check (vote_average is null or vote_average between 0 and 10),
  vote_count integer,
  last_synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index movies_release_idx on public.movies (release_date);
create index movies_language_idx on public.movies (original_language);
create trigger movies_updated before update on public.movies for each row execute function public.set_updated_at();

create table public.movie_genres (
  movie_id uuid not null references public.movies (id) on delete cascade,
  genre_id integer not null references public.genres (id) on delete cascade,
  primary key (movie_id, genre_id)
);
create index movie_genres_genre_idx on public.movie_genres (genre_id);

-- ---------------------------------------------------------------------
-- Cinemas
-- ---------------------------------------------------------------------
create table public.cinemas (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  name text not null check (char_length(name) between 2 and 120),
  address text not null check (char_length(address) between 5 and 300),
  locality text,
  postal_code text check (postal_code is null or postal_code ~ '^[0-9]{6}$'),
  latitude numeric(9, 6) check (latitude is null or latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude is null or longitude between -180 and 180),
  map_url text check (map_url is null or map_url ~ '^https://'),
  website_url text check (website_url is null or website_url ~ '^https://'),
  official_booking_url text check (official_booking_url is null or official_booking_url ~ '^https://'),
  screens integer check (screens is null or screens between 1 and 50),
  amenities text[] not null default '{}',
  verification_status public.verification_status not null default 'pending',
  verified_at timestamptz,
  verified_by uuid references auth.users (id) on delete set null,
  verification_source text, -- where the address/details were checked (URL or document)
  submitted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cinemas_city_idx on public.cinemas (city_id, verification_status);
create trigger cinemas_updated before update on public.cinemas for each row execute function public.set_updated_at();

create table public.cinema_owners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  cinema_id uuid not null references public.cinemas (id) on delete cascade,
  status public.owner_status not null default 'pending',
  business_name text not null check (char_length(business_name) between 2 and 160),
  contact_name text not null check (char_length(contact_name) between 2 and 120),
  contact_email citext not null,
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+[1-9][0-9]{7,14}$'),
  role_at_cinema text not null default 'owner',
  proof_description text not null check (char_length(proof_description) between 10 and 2000),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, cinema_id)
);
create index cinema_owners_cinema_idx on public.cinema_owners (cinema_id, status);
create trigger cinema_owners_updated before update on public.cinema_owners for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Booking sources and availability
-- ---------------------------------------------------------------------
create table public.booking_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  kind public.booking_source_kind not null,
  provider_key text not null check (provider_key ~ '^[a-z0-9_-]{2,60}$'), -- adapter id in code
  cinema_id uuid references public.cinemas (id) on delete cascade,
  base_url text check (base_url is null or base_url ~ '^https://'),
  config jsonb not null default '{}'::jsonb, -- non-secret config only; secrets live in env vars
  is_active boolean not null default true,
  is_verified boolean not null default false, -- an admin confirmed this source is authorised
  last_sync_at timestamptz,
  last_sync_status text,
  last_sync_error text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index booking_sources_cinema_idx on public.booking_sources (cinema_id);
create trigger booking_sources_updated before update on public.booking_sources for each row execute function public.set_updated_at();

create table public.showtimes (
  id uuid primary key default gen_random_uuid(),
  cinema_id uuid not null references public.cinemas (id) on delete cascade,
  movie_id uuid not null references public.movies (id) on delete cascade,
  show_date date not null,
  show_time time, -- null = availability known only at date level
  screen_name text,
  format text, -- e.g. 2D, 3D, IMAX
  language char(2),
  availability public.availability_status not null default 'UNKNOWN',
  booking_url text check (booking_url is null or booking_url ~ '^https://'),
  booking_source_id uuid references public.booking_sources (id) on delete set null,
  source_reference text, -- provider's own id for this show
  verification_status public.verification_status not null default 'pending',
  last_checked_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint showtimes_slot_unique unique nulls not distinct (cinema_id, movie_id, show_date, show_time, screen_name)
);
create index showtimes_movie_idx on public.showtimes (movie_id, show_date);
create index showtimes_cinema_idx on public.showtimes (cinema_id, show_date);
create trigger showtimes_updated before update on public.showtimes for each row execute function public.set_updated_at();

create table public.ticket_availability_events (
  id uuid primary key default gen_random_uuid(),
  showtime_id uuid references public.showtimes (id) on delete set null,
  cinema_id uuid not null references public.cinemas (id) on delete cascade,
  movie_id uuid not null references public.movies (id) on delete cascade,
  show_date date not null,
  event_type text not null check (event_type in ('bookings_opened', 'sold_out', 'cancelled', 'status_changed')),
  previous_status public.availability_status,
  new_status public.availability_status not null,
  booking_url text,
  booking_source_id uuid references public.booking_sources (id) on delete set null,
  is_verified boolean not null default false,
  idempotency_key text not null unique,
  detected_at timestamptz not null default now(),
  fanout_completed_at timestamptz,
  fanout_count integer not null default 0
);
create index tae_movie_idx on public.ticket_availability_events (movie_id, detected_at desc);
create index tae_pending_fanout_idx on public.ticket_availability_events (detected_at) where fanout_completed_at is null;

-- ---------------------------------------------------------------------
-- Preferences (Movie DNA)
-- ---------------------------------------------------------------------
create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  favourite_genre_ids integer[] not null default '{}',
  interests text[] not null default '{}' check (cardinality(interests) <= 20),
  allow_interaction_signals boolean not null default false, -- consent to use watchlist/follows for ranking
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger user_preferences_updated before update on public.user_preferences for each row execute function public.set_updated_at();

create table public.preferred_languages (
  user_id uuid not null references auth.users (id) on delete cascade,
  language_code char(2) not null check (language_code in ('te', 'hi', 'en', 'ta', 'ml', 'kn')),
  created_at timestamptz not null default now(),
  primary key (user_id, language_code)
);

create table public.preferred_actors (
  user_id uuid not null references auth.users (id) on delete cascade,
  tmdb_person_id integer not null check (tmdb_person_id > 0),
  name text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, tmdb_person_id)
);

create table public.preferred_directors (
  user_id uuid not null references auth.users (id) on delete cascade,
  tmdb_person_id integer not null check (tmdb_person_id > 0),
  name text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, tmdb_person_id)
);

create table public.preferred_cinemas (
  user_id uuid not null references auth.users (id) on delete cascade,
  cinema_id uuid not null references public.cinemas (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, cinema_id)
);

-- ---------------------------------------------------------------------
-- Watchlist and follows
-- ---------------------------------------------------------------------
create table public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  movie_id uuid not null references public.movies (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, movie_id)
);
create index watchlists_movie_idx on public.watchlists (movie_id);

create table public.followed_movies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  movie_id uuid not null references public.movies (id) on delete cascade,
  city_id uuid not null references public.cities (id) on delete restrict,
  notify_bookings boolean not null default true,
  notify_release boolean not null default false,
  channels public.notification_channel[] not null default '{email}' check (cardinality(channels) between 1 and 2),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, movie_id)
);
create index followed_movies_movie_idx on public.followed_movies (movie_id, city_id) where is_active;
create trigger followed_movies_updated before update on public.followed_movies for each row execute function public.set_updated_at();

create table public.followed_cinemas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  cinema_id uuid not null references public.cinemas (id) on delete cascade,
  notify_new_bookings boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, cinema_id)
);
create index followed_cinemas_cinema_idx on public.followed_cinemas (cinema_id);

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email_enabled boolean not null default true,
  whatsapp_enabled boolean not null default false,
  whatsapp_phone_e164 text check (whatsapp_phone_e164 is null or whatsapp_phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp_phone_verified_at timestamptz,
  booking_alerts boolean not null default true,
  release_reminders boolean not null default true,
  weekly_digest boolean not null default false,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index notification_preferences_phone_idx
  on public.notification_preferences (whatsapp_phone_e164) where whatsapp_phone_verified_at is not null;
create trigger notification_preferences_updated before update on public.notification_preferences for each row execute function public.set_updated_at();

-- Append-only consent ledger. The latest row per (user, channel, purpose) is the current state.
create table public.notification_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  channel public.notification_channel not null,
  purpose public.consent_purpose not null,
  status public.consent_status not null,
  source text not null check (source in ('web_form', 'whatsapp_stop', 'email_unsubscribe', 'account_deletion', 'admin')),
  consent_text text not null,
  recipient text, -- masked phone/email at time of consent
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index notification_consents_lookup_idx on public.notification_consents (user_id, channel, purpose, created_at desc);

create table public.phone_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index phone_verifications_user_idx on public.phone_verifications (user_id, created_at desc);

create table public.notification_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  channel public.notification_channel not null,
  template text not null check (template ~ '^[a-z_]{3,60}$'),
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null unique,
  event_id uuid references public.ticket_availability_events (id) on delete set null,
  campaign_id uuid,
  status public.queue_status not null default 'pending',
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notification_queue_due_idx on public.notification_queue (next_attempt_at) where status = 'pending';
create trigger notification_queue_updated before update on public.notification_queue for each row execute function public.set_updated_at();

create table public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid references public.notification_queue (id) on delete set null,
  user_id uuid references auth.users (id) on delete cascade,
  channel public.notification_channel not null,
  template text not null,
  status text not null check (status in ('sent', 'delivered', 'read', 'failed', 'bounced', 'complained', 'simulated', 'skipped')),
  provider text not null,
  provider_message_id text,
  recipient_masked text,
  subject text,
  error text,
  created_at timestamptz not null default now()
);
create index notification_logs_user_idx on public.notification_logs (user_id, created_at desc);
create index notification_logs_provider_msg_idx on public.notification_logs (provider_message_id);

-- ---------------------------------------------------------------------
-- Campaigns (opt-in announcements only)
-- ---------------------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 120),
  subject text not null check (char_length(subject) between 3 and 150),
  body text not null check (char_length(body) between 10 and 5000),
  channel public.notification_channel not null default 'email',
  audience_language char(2),
  audience_genre_id integer references public.genres (id) on delete set null,
  status public.campaign_status not null default 'draft',
  queued_count integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  queued_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger campaigns_updated before update on public.campaigns for each row execute function public.set_updated_at();
alter table public.notification_queue
  add constraint notification_queue_campaign_fk foreign key (campaign_id) references public.campaigns (id) on delete set null;

-- ---------------------------------------------------------------------
-- Operations: audit, errors, job runs
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z_.]{3,80}$'),
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create table public.error_events (
  id uuid primary key default gen_random_uuid(),
  scope text not null,
  message text not null,
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index error_events_created_idx on public.error_events (created_at desc);

create table public.job_runs (
  id uuid primary key default gen_random_uuid(),
  job text not null,
  status text not null check (status in ('ok', 'error')),
  details jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index job_runs_job_idx on public.job_runs (job, started_at desc);

-- ---------------------------------------------------------------------
-- New-user bootstrap: profile, preferences and notification defaults.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, city_id)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''),
    (select id from public.cities where slug = 'visakhapatnam')
  )
  on conflict (id) do nothing;
  insert into public.user_preferences (user_id) values (new.id) on conflict do nothing;
  insert into public.notification_preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();
