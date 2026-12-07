-- WC27 Gym Plan: database schema for Supabase.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Every player can only read and write their own rows (row-level security).

-- ---------- Tables ----------
create table if not exists public.settings (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,         -- gym equipment, sessions per phase, weekly numbers, ratios, own exercises
  updated_at timestamptz not null,                       -- set by the phone; newest wins
  synced_at  timestamptz not null default now()          -- set by the server; used to fetch changes
);

create table if not exists public.tests (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lift       text not null check (lift in ('sq', 'bp', 'pp', 'pc', 'dl')),
  kg         numeric(6, 2) not null check (kg > 0 and kg < 1000),
  wk         smallint not null check (wk between 0 and 18),
  date       date not null,
  deleted    boolean not null default false,
  updated_at timestamptz not null,
  synced_at  timestamptz not null default now()
);

create table if not exists public.logs (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wk         smallint not null check (wk between 0 and 18),
  sid        text not null,                              -- session id from the player's plan
  ph         text not null check (ph in ('test', 'acc', 'trf', 'rea', 'tap')),
  date       date not null,
  wod        text,                                       -- coach workout id, if the session was one
  wkg        numeric(6, 2),                              -- main load for a coach workout
  items      jsonb not null default '[]'::jsonb,         -- [{ex, kg, done}]
  deleted    boolean not null default false,
  updated_at timestamptz not null,
  synced_at  timestamptz not null default now()
);

create index if not exists tests_user_synced on public.tests (user_id, synced_at);
create index if not exists logs_user_synced  on public.logs  (user_id, synced_at);

-- ---------- Newest change wins, and the server stamps synced_at ----------
create or replace function public.keep_newest()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;                     -- rows can never move to another player
    if new.updated_at < old.updated_at then
      old.synced_at := clock_timestamp();           -- an older edit from another device: keep the newer row,
      return old;                                   -- and re-stamp it so that device downloads the winner
    end if;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists settings_keep_newest on public.settings;
create trigger settings_keep_newest before insert or update on public.settings
  for each row execute function public.keep_newest();
drop trigger if exists tests_keep_newest on public.tests;
create trigger tests_keep_newest before insert or update on public.tests
  for each row execute function public.keep_newest();
drop trigger if exists logs_keep_newest on public.logs;
create trigger logs_keep_newest before insert or update on public.logs
  for each row execute function public.keep_newest();

-- ---------- Row-level security: each player sees only their own data ----------
alter table public.settings enable row level security;
alter table public.tests    enable row level security;
alter table public.logs     enable row level security;

drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own tests" on public.tests;
create policy "own tests" on public.tests for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own logs" on public.logs;
create policy "own logs" on public.logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Nobody signed out can touch anything.
revoke all on public.settings, public.tests, public.logs from anon;
grant select, insert, update, delete on public.settings, public.tests, public.logs to authenticated;

-- ---------- Exercise GIF mapping (admins write, everyone reads) ----------
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.app_admins enable row level security;
drop policy if exists "see own admin row" on public.app_admins;
create policy "see own admin row" on public.app_admins for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.app_admins from anon;
grant select on public.app_admins to authenticated;

create table if not exists public.gif_map (
  ex_id      text primary key,          -- our exercise id, e.g. 'sq'
  edb_id     text,                      -- ExerciseDB exerciseId (null = no good GIF)
  name       text,                      -- ExerciseDB exercise name
  gif        text check (gif is null or gif like 'https://%'),
  updated_at timestamptz not null default now()
);
alter table public.gif_map enable row level security;
drop policy if exists "anyone reads gif map" on public.gif_map;
create policy "anyone reads gif map" on public.gif_map for select to anon, authenticated using (true);
drop policy if exists "admins write gif map" on public.gif_map;
create policy "admins write gif map" on public.gif_map for all to authenticated
  using (exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())));
revoke all on public.gif_map from anon;
grant select on public.gif_map to anon;
grant select, insert, update, delete on public.gif_map to authenticated;

-- Make yourself admin (find your id in Authentication -> Users):
-- insert into public.app_admins (user_id) values ('<your-user-id>');
