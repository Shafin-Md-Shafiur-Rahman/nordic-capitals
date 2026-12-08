-- Achievements: fixed placings, an order admins can drag, and the club's
-- active season (the year the site shows first). Club communication: a list
-- of clubs with their Facebook page, used by contacts for the club name.

-- ---------------------------------------------------------------------------
-- Active season
-- ---------------------------------------------------------------------------
alter table public.club_profile
  add column active_season smallint not null default extract(year from now())::smallint
    check (active_season between 2000 and 2100);

-- ---------------------------------------------------------------------------
-- Achievements: placings and order
-- ---------------------------------------------------------------------------

-- Best first.
create function private.placing_rank(p_title text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_title
    when 'Champion' then 1
    when 'Runner-Up' then 2
    when 'Semi Finalist' then 3
    when 'Knock out' then 4
    when 'Group Stage' then 5
    else 6
  end;
$$;

update public.achievements set title = 'Runner-Up' where lower(title) in ('runner-up', 'runner up', 'runners-up');
update public.achievements set title = 'Champion' where lower(title) in ('champion', 'champions', 'winner', 'winners');
update public.achievements set title = 'Semi Finalist' where lower(title) in ('semi finalist', 'semi-finalist', 'semi-finalists', 'semi finalists');
update public.achievements set title = 'Group Stage' where lower(title) = 'group stage';
update public.achievements set title = 'Knock out' where lower(title) in ('knock out', 'knockout', 'knock-out');

alter table public.achievements
  add constraint achievements_placing check (
    title in ('Champion', 'Runner-Up', 'Semi Finalist', 'Group Stage', 'Knock out')
  );

alter table public.achievements add column sort_order int;
update public.achievements a
set sort_order = o.n
from (
  select id, row_number() over (order by private.placing_rank(title), achieved_on desc) as n
  from public.achievements
) o
where o.id = a.id;
alter table public.achievements alter column sort_order set not null;
create index achievements_sort_order on public.achievements (sort_order);

-- A new achievement goes after the others with the same or a better placing.
create function private.achievements_place_new()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.sort_order is null then
    select coalesce(max(sort_order), 0) + 1 into new.sort_order
    from public.achievements
    where private.placing_rank(title) <= private.placing_rank(new.title);
    update public.achievements set sort_order = sort_order + 1 where sort_order >= new.sort_order;
  end if;
  return new;
end;
$$;
create trigger achievements_place_new
  before insert on public.achievements
  for each row execute function private.achievements_place_new();

-- Saves the order the admin dragged: the ids, first to last.
create function public.reorder_achievements(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_access('achievements') then
    raise exception 'You don''t have permission to do that' using errcode = '42501';
  end if;
  update public.achievements a
  set sort_order = o.n
  from unnest(p_ids) with ordinality as o(id, n)
  where a.id = o.id;
end;
$$;
revoke all on function public.reorder_achievements(uuid[]) from public, anon;
grant execute on function public.reorder_achievements(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Club list for Club communication
-- ---------------------------------------------------------------------------
create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 150),
  facebook_url text check (facebook_url is null or char_length(facebook_url) <= 300),
  website_url text check (website_url is null or char_length(website_url) <= 300),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index clubs_name_key on public.clubs (lower(btrim(name)));

create trigger clubs_set_updated_at
  before update on public.clubs
  for each row execute function private.set_updated_at();

alter table public.clubs enable row level security;
revoke all on table public.clubs from public, anon, authenticated;
grant select, insert, update, delete on table public.clubs to authenticated;
create policy "Club communication admins manage clubs" on public.clubs
  for all to authenticated
  using ((select private.can_access('club_contacts')))
  with check ((select private.can_access('club_contacts')));

-- Contacts point at a club; the club's name is copied to club_name.
alter table public.club_contacts
  add column club_id uuid references public.clubs (id) on delete set null;
create index club_contacts_club_id on public.club_contacts (club_id);

-- Any club names already typed on contacts become clubs.
insert into public.clubs (name, facebook_url, website_url)
select distinct on (lower(btrim(club_name))) btrim(club_name), club_facebook, club_website
from public.club_contacts
where club_name is not null and btrim(club_name) <> ''
order by lower(btrim(club_name)), club_facebook nulls last
on conflict do nothing;
update public.club_contacts c
set club_id = k.id
from public.clubs k
where lower(btrim(c.club_name)) = lower(btrim(k.name));

create function private.club_contacts_copy_club_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.club_id is not null then
    select name into new.club_name from public.clubs where id = new.club_id;
  end if;
  return new;
end;
$$;
create trigger club_contacts_copy_club_name
  before insert or update of club_id on public.club_contacts
  for each row execute function private.club_contacts_copy_club_name();

create function private.clubs_rename_contacts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.club_contacts set club_name = new.name where club_id = new.id;
  return new;
end;
$$;
create trigger clubs_rename_contacts
  after update of name on public.clubs
  for each row execute function private.clubs_rename_contacts();

-- 0 means "place it for me" (so inserts don't need to send an order).
alter table public.achievements alter column sort_order set default 0;
create or replace function private.achievements_place_new()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.sort_order, 0) <= 0 then
    select coalesce(max(sort_order), 0) + 1 into new.sort_order
    from public.achievements
    where private.placing_rank(title) <= private.placing_rank(new.title);
    update public.achievements set sort_order = sort_order + 1 where sort_order >= new.sort_order;
  end if;
  return new;
end;
$$;
