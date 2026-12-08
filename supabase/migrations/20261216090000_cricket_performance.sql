-- Performance: match stats imported from CricHeroes leaderboard CSVs.
-- Only Nordic Capitals players are stored; the opponent is kept as a name and score.

create table public.cricket_matches (
  id uuid primary key default gen_random_uuid(),
  tournament text not null check (char_length(tournament) between 1 and 200),
  match_date date,
  opponent text not null check (char_length(opponent) between 1 and 200),
  our_runs integer check (our_runs >= 0),
  our_wickets integer check (our_wickets between 0 and 11),
  our_balls integer check (our_balls >= 0),
  opp_runs integer check (opp_runs >= 0),
  opp_wickets integer check (opp_wickets between 0 and 11),
  opp_balls integer check (opp_balls >= 0),
  result text not null default 'unknown'
    check (result in ('won', 'lost', 'tied', 'no_result', 'unknown')),
  result_text text check (result_text is null or char_length(result_text) <= 200),
  source_reference text check (source_reference is null or char_length(source_reference) <= 300),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cricket_matches_date on public.cricket_matches (match_date desc);
create trigger cricket_matches_set_updated_at before update on public.cricket_matches
  for each row execute function private.set_updated_at();

-- One row per Nordic Capitals player in a match. player_id is empty for guests.
create table public.cricket_player_stats (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.cricket_matches (id) on delete cascade,
  player_id uuid references public.players (id) on delete set null,
  source_player_id bigint,
  name text not null check (char_length(name) between 1 and 200),
  is_captain boolean not null default false,
  is_keeper boolean not null default false,
  batted boolean not null default false,
  runs integer not null default 0 check (runs >= 0),
  balls_faced integer not null default 0 check (balls_faced >= 0),
  fours integer not null default 0 check (fours >= 0),
  sixes integer not null default 0 check (sixes >= 0),
  not_out boolean not null default false,
  bowled boolean not null default false,
  balls_bowled integer not null default 0 check (balls_bowled >= 0),
  maidens integer not null default 0 check (maidens >= 0),
  runs_conceded integer not null default 0 check (runs_conceded >= 0),
  wickets integer not null default 0 check (wickets >= 0),
  catches integer not null default 0 check (catches >= 0),
  caught_behind integer not null default 0 check (caught_behind >= 0),
  run_outs integer not null default 0 check (run_outs >= 0),
  stumpings integer not null default 0 check (stumpings >= 0),
  unique (match_id, source_player_id)
);
create index cricket_player_stats_match on public.cricket_player_stats (match_id);
create index cricket_player_stats_player on public.cricket_player_stats (player_id);

-- Remembers which club player (or guest) a CricHeroes player is, for the next import.
create table public.cricket_name_links (
  source_player_id bigint primary key,
  source_name text not null,
  player_id uuid references public.players (id) on delete cascade,
  is_guest boolean not null default false,
  updated_at timestamptz not null default now(),
  check (is_guest or player_id is not null)
);

alter table public.cricket_matches enable row level security;
alter table public.cricket_player_stats enable row level security;
alter table public.cricket_name_links enable row level security;
revoke all on table public.cricket_matches, public.cricket_player_stats, public.cricket_name_links
  from public, anon, authenticated;
grant select, insert, update, delete
  on table public.cricket_matches, public.cricket_player_stats, public.cricket_name_links
  to authenticated;

create policy "Performance admins manage matches" on public.cricket_matches
  for all to authenticated
  using ((select private.can_access('performance')))
  with check ((select private.can_access('performance')));
create policy "Players read matches" on public.cricket_matches
  for select to authenticated
  using ((select private.my_player_id()) is not null);

create policy "Performance admins manage stats" on public.cricket_player_stats
  for all to authenticated
  using ((select private.can_access('performance')))
  with check ((select private.can_access('performance')));
create policy "Players read stats" on public.cricket_player_stats
  for select to authenticated
  using ((select private.my_player_id()) is not null);

create policy "Performance admins manage name links" on public.cricket_name_links
  for all to authenticated
  using ((select private.can_access('performance')))
  with check ((select private.can_access('performance')));

-- Saves a whole match in one go and remembers the name choices.
create function public.import_cricket_match(p_match jsonb, p_players jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  p jsonb;
begin
  if not private.can_access('performance') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  insert into public.cricket_matches (
    tournament, match_date, opponent, our_runs, our_wickets, our_balls,
    opp_runs, opp_wickets, opp_balls, result, result_text, source_reference)
  values (
    trim(p_match ->> 'tournament'), nullif(p_match ->> 'match_date', '')::date,
    trim(p_match ->> 'opponent'),
    (p_match ->> 'our_runs')::int, (p_match ->> 'our_wickets')::int, (p_match ->> 'our_balls')::int,
    (p_match ->> 'opp_runs')::int, (p_match ->> 'opp_wickets')::int, (p_match ->> 'opp_balls')::int,
    coalesce(p_match ->> 'result', 'unknown'), nullif(trim(p_match ->> 'result_text'), ''),
    nullif(trim(p_match ->> 'source_reference'), ''))
  returning id into v_id;

  for p in select * from jsonb_array_elements(p_players) loop
    insert into public.cricket_player_stats (
      match_id, player_id, source_player_id, name, is_captain, is_keeper,
      batted, runs, balls_faced, fours, sixes, not_out,
      bowled, balls_bowled, maidens, runs_conceded, wickets,
      catches, caught_behind, run_outs, stumpings)
    values (
      v_id, nullif(p ->> 'player_id', '')::uuid, (p ->> 'source_player_id')::bigint, p ->> 'name',
      coalesce((p ->> 'is_captain')::boolean, false), coalesce((p ->> 'is_keeper')::boolean, false),
      coalesce((p ->> 'batted')::boolean, false), coalesce((p ->> 'runs')::int, 0),
      coalesce((p ->> 'balls_faced')::int, 0), coalesce((p ->> 'fours')::int, 0),
      coalesce((p ->> 'sixes')::int, 0), coalesce((p ->> 'not_out')::boolean, false),
      coalesce((p ->> 'bowled')::boolean, false), coalesce((p ->> 'balls_bowled')::int, 0),
      coalesce((p ->> 'maidens')::int, 0), coalesce((p ->> 'runs_conceded')::int, 0),
      coalesce((p ->> 'wickets')::int, 0),
      coalesce((p ->> 'catches')::int, 0), coalesce((p ->> 'caught_behind')::int, 0),
      coalesce((p ->> 'run_outs')::int, 0), coalesce((p ->> 'stumpings')::int, 0));

    if p ->> 'source_player_id' is not null then
      insert into public.cricket_name_links (source_player_id, source_name, player_id, is_guest)
      values ((p ->> 'source_player_id')::bigint, p ->> 'name',
              nullif(p ->> 'player_id', '')::uuid, nullif(p ->> 'player_id', '') is null)
      on conflict (source_player_id) do update
        set source_name = excluded.source_name, player_id = excluded.player_id,
            is_guest = excluded.is_guest, updated_at = now();
    end if;
  end loop;

  return v_id;
end;
$$;
revoke all on function public.import_cricket_match(jsonb, jsonb) from public, anon;
grant execute on function public.import_cricket_match(jsonb, jsonb) to authenticated;

-- Changing who a CricHeroes name is also fixes every match already imported.
create function public.set_cricket_name_link(p_source_player_id bigint, p_player_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not private.can_access('performance') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.cricket_name_links
    set player_id = p_player_id, is_guest = p_player_id is null, updated_at = now()
    where source_player_id = p_source_player_id;
  update public.cricket_player_stats
    set player_id = p_player_id
    where source_player_id = p_source_player_id;
end;
$$;
revoke all on function public.set_cricket_name_link(bigint, uuid) from public, anon;
grant execute on function public.set_cricket_name_link(bigint, uuid) to authenticated;

-- Permission: a new "performance" module, given to roles that manage matches.
alter table public.admin_role_modules drop constraint admin_role_modules_module_check;
alter table public.admin_role_modules add constraint admin_role_modules_module_check
  check (module in (
    'dashboard', 'players', 'registrations', 'forms', 'club_contacts', 'birthdays',
    'communication', 'inbox', 'tasks', 'notifications',
    'payment_record', 'reports', 'year_end', 'finance', 'budget', 'expense_claims',
    'subscriptions', 'logistics',
    'management', 'matches', 'performance', 'news', 'achievements', 'home_pictures',
    'menu_links', 'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins'
  ));

insert into public.admin_role_modules (role_id, module)
select role_id, 'performance' from public.admin_role_modules
where module = 'matches'
on conflict do nothing;

create or replace function public.my_modules()
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select m
  from unnest(array[
    'dashboard', 'players', 'registrations', 'forms', 'club_contacts', 'birthdays',
    'communication', 'inbox', 'tasks', 'notifications',
    'payment_record', 'reports', 'year_end', 'finance', 'budget', 'expense_claims',
    'subscriptions', 'logistics',
    'management', 'matches', 'performance', 'news', 'achievements', 'home_pictures',
    'menu_links', 'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;
