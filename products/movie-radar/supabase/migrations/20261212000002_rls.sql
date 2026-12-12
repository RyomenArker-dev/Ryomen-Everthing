-- =====================================================================
-- Movie Radar — Row Level Security
-- Principle: users touch only their own rows; public catalogue data is
-- readable; anything that drives notifications (showtimes, events, queue)
-- is written only by the server with the service role after checks in code.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Role helper functions (security definer so policies can call them
-- without granting direct access to admin_roles / cinema_owners).
-- ---------------------------------------------------------------------
create or replace function public.is_admin(min_role public.admin_role default 'moderator')
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admin_roles r
    where r.user_id = auth.uid()
      and case min_role
            when 'super_admin' then r.role = 'super_admin'
            when 'admin' then r.role in ('super_admin', 'admin')
            when 'moderator' then r.role in ('super_admin', 'admin', 'moderator')
            else true
          end
  );
$$;

create or replace function public.owns_cinema(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.cinema_owners o
    where o.user_id = auth.uid() and o.cinema_id = target and o.status = 'approved'
  );
$$;

revoke all on function public.is_admin(public.admin_role) from public;
revoke all on function public.owns_cinema(uuid) from public;
grant execute on function public.is_admin(public.admin_role) to authenticated, anon;
grant execute on function public.owns_cinema(uuid) to authenticated, anon;

-- Non-admin edits to identity fields of a cinema send it back for verification.
create or replace function public.cinemas_reverify_on_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin('moderator') then
    if new.name is distinct from old.name or new.address is distinct from old.address
       or new.latitude is distinct from old.latitude or new.longitude is distinct from old.longitude
       or new.official_booking_url is distinct from old.official_booking_url then
      new.verification_status := 'pending';
      new.verified_at := null;
      new.verified_by := null;
    end if;
    -- Non-admins can never self-verify.
    if new.verification_status = 'verified' and old.verification_status <> 'verified' then
      new.verification_status := old.verification_status;
    end if;
  end if;
  return new;
end $$;
create trigger cinemas_reverify before update on public.cinemas
  for each row execute function public.cinemas_reverify_on_change();

-- ---------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------
alter table public.cities enable row level security;
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.genres enable row level security;
alter table public.movies enable row level security;
alter table public.movie_genres enable row level security;
alter table public.cinemas enable row level security;
alter table public.cinema_owners enable row level security;
alter table public.booking_sources enable row level security;
alter table public.showtimes enable row level security;
alter table public.ticket_availability_events enable row level security;
alter table public.user_preferences enable row level security;
alter table public.preferred_languages enable row level security;
alter table public.preferred_actors enable row level security;
alter table public.preferred_directors enable row level security;
alter table public.preferred_cinemas enable row level security;
alter table public.watchlists enable row level security;
alter table public.followed_movies enable row level security;
alter table public.followed_cinemas enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_consents enable row level security;
alter table public.phone_verifications enable row level security;
alter table public.notification_queue enable row level security;
alter table public.notification_logs enable row level security;
alter table public.campaigns enable row level security;
alter table public.audit_logs enable row level security;
alter table public.error_events enable row level security;
alter table public.job_runs enable row level security;

-- ---------------------------------------------------------------------
-- Public catalogue
-- ---------------------------------------------------------------------
create policy cities_read on public.cities for select using (is_active or public.is_admin());
create policy genres_read on public.genres for select using (true);
create policy movies_read on public.movies for select using (true);
create policy movie_genres_read on public.movie_genres for select using (true);

create policy cinemas_read on public.cinemas for select using (
  verification_status = 'verified' or submitted_by = auth.uid() or public.owns_cinema(id) or public.is_admin()
);
create policy cinemas_submit on public.cinemas for insert to authenticated with check (
  submitted_by = auth.uid() and verification_status = 'pending'
);
create policy cinemas_owner_update on public.cinemas for update to authenticated
  using (public.owns_cinema(id) or public.is_admin())
  with check (public.owns_cinema(id) or public.is_admin());

create policy showtimes_read on public.showtimes for select using (
  (verification_status = 'verified'
    and exists (select 1 from public.cinemas c where c.id = cinema_id and c.verification_status = 'verified'))
  or public.owns_cinema(cinema_id) or public.is_admin('analyst')
);

create policy tae_read on public.ticket_availability_events for select using (
  is_verified or public.owns_cinema(cinema_id) or public.is_admin('analyst')
);

create policy booking_sources_read on public.booking_sources for select to authenticated using (
  public.is_admin('analyst') or (cinema_id is not null and public.owns_cinema(cinema_id))
);

-- ---------------------------------------------------------------------
-- Profiles and roles
-- ---------------------------------------------------------------------
create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.is_admin('analyst'));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and is_suspended = false);

create policy admin_roles_read on public.admin_roles for select to authenticated using (
  user_id = auth.uid() or public.is_admin('admin')
);

create policy cinema_owners_read on public.cinema_owners for select to authenticated using (
  user_id = auth.uid() or public.is_admin()
);
create policy cinema_owners_apply on public.cinema_owners for insert to authenticated with check (
  user_id = auth.uid() and status = 'pending' and reviewed_by is null
);

-- ---------------------------------------------------------------------
-- User-owned data: full CRUD on own rows only
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'user_preferences', 'preferred_languages', 'preferred_actors', 'preferred_directors',
    'preferred_cinemas', 'watchlists', 'followed_movies', 'followed_cinemas', 'notification_preferences'
  ] loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', t || '_own_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = auth.uid())', t || '_own_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_own_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = auth.uid())', t || '_own_delete', t);
  end loop;
end $$;

-- WhatsApp phone verification state may only be set by the server.
create or replace function public.protect_phone_verification() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and current_setting('role', true) <> 'service_role' then
    if tg_op = 'INSERT' then
      new.whatsapp_phone_verified_at := null;
    elsif new.whatsapp_phone_e164 is distinct from old.whatsapp_phone_e164 then
      new.whatsapp_phone_verified_at := null;
      new.whatsapp_enabled := false;
    elsif new.whatsapp_phone_verified_at is distinct from old.whatsapp_phone_verified_at then
      new.whatsapp_phone_verified_at := old.whatsapp_phone_verified_at;
    end if;
    if new.whatsapp_enabled and new.whatsapp_phone_verified_at is null then
      new.whatsapp_enabled := false;
    end if;
  end if;
  return new;
end $$;
create trigger notification_preferences_protect before insert or update on public.notification_preferences
  for each row execute function public.protect_phone_verification();

-- Consent ledger: users may read and append their own records, never edit or delete.
create policy consents_own_select on public.notification_consents for select to authenticated using (user_id = auth.uid());
create policy consents_own_insert on public.notification_consents for insert to authenticated with check (
  user_id = auth.uid() and source = 'web_form'
);

create policy notification_logs_own_select on public.notification_logs for select to authenticated using (
  user_id = auth.uid() or public.is_admin('analyst')
);

-- ---------------------------------------------------------------------
-- Admin-only reads (writes go through the service role)
-- ---------------------------------------------------------------------
create policy campaigns_admin_read on public.campaigns for select to authenticated using (public.is_admin('analyst'));
create policy audit_logs_admin_read on public.audit_logs for select to authenticated using (public.is_admin('admin'));
create policy error_events_admin_read on public.error_events for select to authenticated using (public.is_admin('analyst'));
create policy job_runs_admin_read on public.job_runs for select to authenticated using (public.is_admin('analyst'));
-- notification_queue and phone_verifications: no policies → no access except the service role.
