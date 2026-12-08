-- Achievements pick their tournament from the tournament list, and can add a
-- new one to it, so achievement admins may read and add tournaments.
create policy "Achievement admins read tournaments" on public.cricket_tournaments
  for select to authenticated
  using ((select private.can_access('achievements')));
create policy "Achievement admins add tournaments" on public.cricket_tournaments
  for insert to authenticated
  with check ((select private.can_access('achievements')));
