-- Lets a signed-in player look up their own player id (for expense claims),
-- even when the "my_profile" module is switched off. Returns null for anyone
-- who isn't linked to a player.
create function public.my_player_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select private.my_player_id();
$$;

revoke all on function public.my_player_id() from public, anon;
grant execute on function public.my_player_id() to authenticated;
