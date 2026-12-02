-- Player self-registration, player accounts and the public squad.
--
-- Registration: anyone can submit the sign-up form. It creates a player with
-- status 'pending'. Visitors can't read anything back, and can't send an SSN
-- (a unique SSN would let them test whether someone is already registered).
-- An admin with the "registrations" module approves the player, assigns
-- subscriptions and sends them a one-time sign-in link.
--
-- Squad: public_squad holds only what the website shows (name, playing role,
-- public photo). A trigger keeps it in sync with approved, active players, so
-- the public never reads the players table.

create type public.player_status as enum ('pending', 'approved', 'rejected');
create type public.playing_role as enum ('batter', 'all_rounder', 'bowler');
create type public.player_leadership as enum ('captain', 'vice_captain');

alter table public.players
  add column user_id uuid unique references auth.users (id) on delete set null,
  add column status public.player_status not null default 'approved',
  add column playing_role public.playing_role,
  add column playing_style text check (playing_style is null or length(playing_style) <= 100),
  add column is_wicketkeeper boolean not null default false,
  add column leadership public.player_leadership,
  add column show_in_squad boolean not null default true,
  -- Public photo in the squad-photos bucket (shown on the website).
  add column photo_path text check (photo_path is null or photo_path ~ '^[a-z0-9/_.-]{1,200}$'),
  -- Private files in the player-files bucket, from the sign-up form.
  add column registration_photo_path text
    check (registration_photo_path is null or registration_photo_path ~ '^[a-z0-9/_.-]{1,200}$'),
  add column selfie_path text check (selfie_path is null or selfie_path ~ '^[a-z0-9/_.-]{1,200}$'),
  add column registered_at timestamptz;

create index players_status_idx on public.players (status);

-- Only one captain and one vice-captain at a time.
create unique index players_one_per_leadership on public.players (leadership)
  where leadership is not null;

-- Rows from the sign-up form (anyone who isn't an admin) are always pending,
-- inactive and unlinked, whatever the form sends.
create function private.players_registration_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    new.status := 'pending';
    new.is_active := false;
    new.user_id := null;
    new.ssn := null;
    new.photo_path := null;
    new.leadership := null;
    new.registered_at := now();
  end if;
  return new;
end;
$$;

create trigger players_registration_defaults
  before insert on public.players
  for each row execute function private.players_registration_defaults();

-- Column grants for the sign-up form.
grant insert (first_name, last_name, email, phone, whatsapp, suomi_sports_id,
  address, postal_code, city, playing_role, playing_style, is_wicketkeeper,
  registration_photo_path, selfie_path)
  on table public.players to anon, authenticated;

-- Admins edit the new columns (user_id and status change through functions).
grant update (playing_role, playing_style, is_wicketkeeper, leadership,
  show_in_squad, photo_path, registration_photo_path, selfie_path)
  on table public.players to authenticated;

create policy "Anyone can register as a player" on public.players
  for insert to anon, authenticated
  with check (
    status = 'pending'
    and (registration_photo_path is null or registration_photo_path like 'registrations/%')
    and (selfie_path is null or selfie_path like 'registrations/%')
  );

-- Players see their own row (portal "My profile").
create policy "Players read their own profile" on public.players
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.can_access('my_profile')));

-- Players see their own charges and payments (portal "My payments").
create function private.my_player_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.players where user_id = (select auth.uid());
$$;

revoke all on function private.my_player_id() from public, anon;
grant execute on function private.my_player_id() to authenticated;

create policy "Players read their own charges" on public.player_charges
  for select to authenticated
  using (player_id = (select private.my_player_id()) and (select private.can_access('my_payments')));

create policy "Players read their own transactions" on public.player_transactions
  for select to authenticated
  using (player_id = (select private.my_player_id()) and (select private.can_access('my_payments')));

-- ---------------------------------------------------------------------------
-- Approving and rejecting registrations
-- ---------------------------------------------------------------------------

create function public.approve_registration(p_player_id uuid, p_subscription_ids uuid[] default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_access('registrations') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  update public.players
  set status = 'approved', is_active = true
  where id = p_player_id and status <> 'approved';
  if not found then
    raise exception 'That registration was not found or is already approved' using errcode = 'P0002';
  end if;

  insert into public.subscription_members (subscription_id, player_id)
  select s.id, p_player_id
  from public.subscriptions s
  where s.id = any (coalesce(p_subscription_ids, '{}'))
  on conflict do nothing;
end;
$$;

create function public.reject_registration(p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_access('registrations') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.players set status = 'rejected', is_active = false
  where id = p_player_id and status = 'pending';
  if not found then
    raise exception 'That registration was not found or is no longer pending' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.approve_registration(uuid, uuid[]), public.reject_registration(uuid)
  from public, anon;
grant execute on function public.approve_registration(uuid, uuid[]), public.reject_registration(uuid)
  to authenticated;

-- Pending registrations can be reviewed by the registrations module.
create policy "Registrations read pending players" on public.players
  for select to authenticated
  using ((select private.can_access('registrations')));

-- ---------------------------------------------------------------------------
-- Public squad
-- ---------------------------------------------------------------------------

create table public.public_squad (
  player_id uuid primary key references public.players (id) on delete cascade,
  display_name text not null,
  playing_role public.playing_role,
  playing_style text,
  is_wicketkeeper boolean not null default false,
  leadership public.player_leadership,
  photo_path text
);

alter table public.public_squad enable row level security;
revoke all on table public.public_squad from public, anon, authenticated;
grant select on table public.public_squad to anon, authenticated;

create policy "Anyone can read the squad" on public.public_squad
  for select to anon, authenticated using (true);

create function private.sync_public_squad()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.public_squad where player_id = old.id;
    return old;
  end if;

  if new.status = 'approved' and new.is_active and new.show_in_squad then
    insert into public.public_squad as s
      (player_id, display_name, playing_role, playing_style, is_wicketkeeper, leadership, photo_path)
    values
      (new.id, trim(new.first_name) || ' ' || trim(new.last_name), new.playing_role,
       new.playing_style, new.is_wicketkeeper, new.leadership, new.photo_path)
    on conflict (player_id) do update set
      display_name = excluded.display_name,
      playing_role = excluded.playing_role,
      playing_style = excluded.playing_style,
      is_wicketkeeper = excluded.is_wicketkeeper,
      leadership = excluded.leadership,
      photo_path = excluded.photo_path;
  else
    delete from public.public_squad where player_id = new.id;
  end if;
  return new;
end;
$$;

create trigger players_sync_public_squad
  after insert or update or delete on public.players
  for each row execute function private.sync_public_squad();

-- Fill it from the players that already exist.
insert into public.public_squad
  (player_id, display_name, playing_role, playing_style, is_wicketkeeper, leadership, photo_path)
select id, trim(first_name) || ' ' || trim(last_name), playing_role, playing_style,
  is_wicketkeeper, leadership, photo_path
from public.players
where status = 'approved' and is_active and show_in_squad;

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

-- squad-photos: public player photos. Admins with players or registrations write.
-- player-files: private sign-up photos and selfies. Visitors may only add new
-- files under registrations/ (never read, replace or delete).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('squad-photos', 'squad-photos', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('player-files', 'player-files', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']);

create policy "Admins add squad photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'squad-photos'
    and ((select private.can_access('players')) or (select private.can_access('registrations'))));
create policy "Admins replace squad photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'squad-photos'
    and ((select private.can_access('players')) or (select private.can_access('registrations'))))
  with check (bucket_id = 'squad-photos'
    and ((select private.can_access('players')) or (select private.can_access('registrations'))));
create policy "Admins delete squad photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'squad-photos'
    and ((select private.can_access('players')) or (select private.can_access('registrations'))));
create policy "Admins list squad photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'squad-photos'
    and ((select private.can_access('players')) or (select private.can_access('registrations'))));

create policy "Anyone uploads registration photos" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'player-files' and name like 'registrations/%');
create policy "Admins read player files" on storage.objects
  for select to authenticated
  using (bucket_id = 'player-files'
    and ((select private.can_access('players')) or (select private.can_access('registrations'))));
create policy "Admins delete player files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'player-files'
    and ((select private.can_access('players')) or (select private.can_access('registrations'))));
