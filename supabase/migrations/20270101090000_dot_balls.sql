-- Dot balls: faced while batting, bowled while bowling. Null when the source
-- didn't give them (CricHeroes leaderboards don't), so percentages only count
-- matches where they are known.
alter table public.cricket_player_stats
  add column dots_faced int check (dots_faced >= 0),
  add column dots_bowled int check (dots_bowled >= 0);
-- import_cricket_match also saves dot balls.
CREATE OR REPLACE FUNCTION public.import_cricket_match(p_match jsonb, p_players jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
      catches, caught_behind, run_outs, stumpings, dots_faced, dots_bowled)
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
      coalesce((p ->> 'run_outs')::int, 0), coalesce((p ->> 'stumpings')::int, 0),
      (p ->> 'dots_faced')::int, (p ->> 'dots_bowled')::int);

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
$function$;
