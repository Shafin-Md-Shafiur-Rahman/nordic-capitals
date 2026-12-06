-- Matches can be for players only: is_public decides whether a match is on the
-- public website. Players (and match admins) see every match in their panel.

alter table public.events add column is_public boolean not null default true;

drop policy "Anyone can read events" on public.events;

create policy "Anyone reads public events" on public.events
  for select to anon, authenticated
  using (is_public);
create policy "Players and match admins read all events" on public.events
  for select to authenticated
  using (
    (select private.my_player_id()) is not null
    or (select private.can_access('matches'))
  );

-- "View as player" in the dashboard shows the player's Matches tab too.
alter policy "Players and match admins read all events" on public.events
  using (
    (select private.my_player_id()) is not null
    or (select private.can_access('matches'))
    or (select private.can_access('players'))
  );
