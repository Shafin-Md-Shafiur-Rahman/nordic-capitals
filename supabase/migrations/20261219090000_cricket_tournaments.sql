-- Tournaments for Performance: a name to pick when importing a match, and an
-- optional link to the tournament page (e.g. on CricHeroes).

create table public.cricket_tournaments (
  name text primary key check (char_length(btrim(name)) between 1 and 200),
  link text check (link is null or (link ~* '^https?://' and char_length(link) <= 500)),
  created_at timestamptz not null default now()
);

insert into public.cricket_tournaments (name)
select distinct tournament from public.cricket_matches
on conflict do nothing;

alter table public.cricket_tournaments enable row level security;
revoke all on table public.cricket_tournaments from public, anon, authenticated;
grant select, insert, update, delete on table public.cricket_tournaments to authenticated;

create policy "Performance admins manage tournaments" on public.cricket_tournaments
  for all to authenticated
  using ((select private.can_access('performance')))
  with check ((select private.can_access('performance')));
create policy "Players read tournaments" on public.cricket_tournaments
  for select to authenticated
  using ((select private.my_player_id()) is not null);

-- Renaming a tournament renames it on its matches too.
alter table public.cricket_matches
  add constraint cricket_matches_tournament_fkey foreign key (tournament)
  references public.cricket_tournaments (name) on update cascade;

-- A match saved with a new tournament name adds the tournament.
create or replace function private.cricket_add_tournament()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.cricket_tournaments (name) values (new.tournament)
  on conflict do nothing;
  return new;
end;
$$;

create trigger cricket_matches_add_tournament
  before insert or update of tournament on public.cricket_matches
  for each row execute function private.cricket_add_tournament();
