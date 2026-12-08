-- A signed-in player's own number is taken too: say it's theirs instead of "free".
create or replace function public.jersey_number_status(p_number integer)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  me uuid := private.my_player_id();
  o record;
begin
  if p_number is null or p_number < 0 or p_number > 999 then
    return jsonb_build_object('taken', false, 'owner', null, 'mine', false);
  end if;
  select * into o from private.jersey_owner(p_number, null);
  if o.id is null then
    return jsonb_build_object('taken', false, 'owner', null, 'mine', false);
  end if;
  return jsonb_build_object(
    'taken', true,
    'mine', me is not null and o.id = me,
    'owner', case
      when private.is_admin()
        or exists (select 1 from public.players where id = me and status = 'approved')
      then o.name
    end
  );
end;
$$;
