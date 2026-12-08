-- Jersey numbers on the "Join the club" form and on the player's own profile,
-- checked against the numbers active club players already wear. People who
-- aren't club players yet only learn that a number is taken; signed-in
-- players (and admins) also see who has it.

grant insert (jersey_number) on table public.players to anon;

-- The active, approved player wearing this number (other than the caller).
create function private.jersey_owner(p_number int, p_exclude uuid)
returns table (id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.first_name || ' ' || p.last_name
  from public.players p
  where p.jersey_number = p_number
    and p.status = 'approved'
    and p.is_active
    and p.id is distinct from p_exclude
  order by p.first_name
  limit 1;
$$;

-- { "taken": bool, "owner": name or null }. The owner's name only goes to
-- signed-in club players and admins.
create function public.jersey_number_status(p_number int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := private.my_player_id();
  o record;
begin
  if p_number is null or p_number < 0 or p_number > 999 then
    return jsonb_build_object('taken', false, 'owner', null);
  end if;
  select * into o from private.jersey_owner(p_number, me);
  if o.id is null then
    return jsonb_build_object('taken', false, 'owner', null);
  end if;
  return jsonb_build_object(
    'taken', true,
    'owner', case
      when private.is_admin()
        or exists (select 1 from public.players where id = me and status = 'approved')
      then o.name
    end
  );
end;
$$;
revoke all on function public.jersey_number_status(int) from public;
grant execute on function public.jersey_number_status(int) to anon, authenticated;

-- A registration can't take a number a club player already wears.
create function private.players_registration_jersey()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pending' and new.jersey_number is not null
     and exists (select 1 from private.jersey_owner(new.jersey_number, new.id)) then
    raise exception 'Jersey number % is already taken', new.jersey_number using errcode = '23505',
      hint = 'jersey_taken';
  end if;
  return new;
end;
$$;
create trigger players_registration_jersey
  before insert on public.players
  for each row execute function private.players_registration_jersey();

-- Players set their own jersey number too.
drop function public.update_my_profile(text, text, text, text, text, text, public.playing_role, text, boolean);
create function public.update_my_profile(
  p_phone text,
  p_whatsapp text,
  p_address text,
  p_postal_code text,
  p_city text,
  p_suomi_sports_id text,
  p_playing_role public.playing_role,
  p_playing_style text,
  p_is_wicketkeeper boolean,
  p_jersey_number int default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.my_player_id();
  o record;
begin
  if me is null or not private.can_access('my_profile') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if nullif(trim(p_phone), '') is null or nullif(trim(p_whatsapp), '') is null then
    raise exception 'Phone and WhatsApp are required' using errcode = '23514';
  end if;
  if p_jersey_number is not null then
    if p_jersey_number < 0 or p_jersey_number > 999 then
      raise exception 'The jersey number should be 0 to 999' using errcode = '23514';
    end if;
    select * into o from private.jersey_owner(p_jersey_number, me);
    if o.id is not null then
      raise exception 'Jersey number % is already worn by %', p_jersey_number, o.name
        using errcode = '23505', hint = 'jersey_taken';
    end if;
  end if;

  update public.players set
    phone = trim(p_phone),
    whatsapp = trim(p_whatsapp),
    address = nullif(trim(p_address), ''),
    postal_code = nullif(trim(p_postal_code), ''),
    city = nullif(trim(p_city), ''),
    suomi_sports_id = nullif(trim(p_suomi_sports_id), ''),
    playing_role = p_playing_role,
    playing_style = nullif(trim(p_playing_style), ''),
    is_wicketkeeper = coalesce(p_is_wicketkeeper, false),
    jersey_number = p_jersey_number
  where id = me;
end;
$$;
revoke all on function public.update_my_profile(text, text, text, text, text, text, public.playing_role, text, boolean, int) from public, anon;
grant execute on function public.update_my_profile(text, text, text, text, text, text, public.playing_role, text, boolean, int) to authenticated;
