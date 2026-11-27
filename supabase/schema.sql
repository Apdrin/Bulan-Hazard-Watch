-- ============================================================
-- Bulan Hazard Watch - Supabase schema
-- Run this whole file once: Supabase > SQL Editor > New query > Run
-- ============================================================

-- 1. TABLES -------------------------------------------------

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  role        text not null default 'resident' check (role in ('resident', 'staff')),
  created_at  timestamptz not null default now()
);

-- Every hazard item the system knows about: earthquakes (USGS), weather
-- alerts (Open-Meteo), related news (RSS) and advisories typed in by staff.
create table if not exists public.hazard_events (
  id             bigserial primary key,
  external_id    text not null unique,            -- prevents saving the same item twice
  type           text not null check (type in ('Earthquake', 'Weather', 'News', 'Other')),
  source         text not null,                   -- USGS, Open-Meteo, Inquirer, Barangay Staff, ...
  title          text not null,
  description    text,
  magnitude      numeric,
  distance_km    numeric,
  level          text not null default 'Info' check (level in ('Info', 'Advisory', 'Warning')),
  status         text not null default 'Logged'
                 check (status in ('Logged', 'New', 'Acknowledged', 'Advisory Posted', 'Resolved')),
  staff_note     text,
  advisory_text  text,
  url            text,
  occurred_at    timestamptz not null,
  handled_by     uuid references public.profiles(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint advisory_needs_text check (status <> 'Advisory Posted' or advisory_text is not null)
);

create index if not exists hazard_events_occurred_idx on public.hazard_events(occurred_at desc);
create index if not exists hazard_events_status_idx   on public.hazard_events(status);

-- Latest weather fetched from Open-Meteo (one row per refresh)
create table if not exists public.weather_snapshots (
  id          bigserial primary key,
  fetched_at  timestamptz not null default now(),
  data        jsonb not null
);

-- 2. AUTO-CREATE A PROFILE WHEN SOMEONE REGISTERS -----------
-- Everyone starts as 'resident'. Staff accounts are promoted manually (see README).

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    'resident'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. HELPER: IS THE CURRENT USER STAFF? ---------------------

create or replace function public.is_staff()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'staff'
  );
$$;

-- 4. KEEP updated_at CURRENT --------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists hazard_events_touch on public.hazard_events;
create trigger hazard_events_touch
  before update on public.hazard_events
  for each row execute function public.touch_updated_at();

-- 5. ROW LEVEL SECURITY -------------------------------------

alter table public.profiles          enable row level security;
alter table public.hazard_events     enable row level security;
alter table public.weather_snapshots enable row level security;

-- profiles: read your own; staff can read everyone
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_staff());

-- hazard_events: every logged-in user can read; only staff can add or change
drop policy if exists "events read" on public.hazard_events;
create policy "events read" on public.hazard_events
  for select to authenticated using (true);

drop policy if exists "events staff insert" on public.hazard_events;
create policy "events staff insert" on public.hazard_events
  for insert to authenticated with check (public.is_staff());

drop policy if exists "events staff update" on public.hazard_events;
create policy "events staff update" on public.hazard_events
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- weather_snapshots: every logged-in user can read; only staff can add
drop policy if exists "weather read" on public.weather_snapshots;
create policy "weather read" on public.weather_snapshots
  for select to authenticated using (true);

drop policy if exists "weather staff insert" on public.weather_snapshots;
create policy "weather staff insert" on public.weather_snapshots
  for insert to authenticated with check (public.is_staff());

-- 6. TABLE PRIVILEGES ---------------------------------------
-- Grants permit these operations at the SQL level; RLS above still
-- limits residents to reads and staff to the allowed writes.

grant usage on schema public to authenticated;
grant execute on function public.is_staff() to authenticated;

grant select on public.profiles, public.hazard_events, public.weather_snapshots
  to authenticated;
grant insert, update on public.hazard_events to authenticated;
grant insert on public.weather_snapshots to authenticated;
grant usage, select on sequence
  public.hazard_events_id_seq, public.weather_snapshots_id_seq
  to authenticated;
