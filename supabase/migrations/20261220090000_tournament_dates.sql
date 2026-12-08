-- Tournament dates: when it starts and (optionally) ends.
alter table public.cricket_tournaments
  add column start_date date,
  add column end_date date,
  add constraint cricket_tournaments_dates_check
    check (end_date is null or start_date is null or end_date >= start_date);

-- Fill in dates from the matches already imported.
update public.cricket_tournaments t set
  start_date = d.first, end_date = nullif(d.last, d.first)
from (
  select tournament, min(match_date) first, max(match_date) last
  from public.cricket_matches group by tournament
) d
where d.tournament = t.name and t.start_date is null;
