-- A management member linked to a player shows that player's profile photo and
-- contact details on the club page, whether or not the player is in the squad.
--
-- player_photo_path copies players.photo_path (public squad-photos bucket).
-- Email, phone and WhatsApp are filled from the player when the link is made,
-- and follow later changes on the player unless an admin typed something else.

alter table public.management_members
  add column player_photo_path text
    check (player_photo_path is null or player_photo_path ~ '^[a-z0-9/_.-]{1,200}$');

-- Contact values in the format the management table accepts, or null.
create function private.management_phone(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when value is null then null
    when regexp_replace(value, '[^0-9+ ]', '', 'g') ~ '^\+?[0-9 ]{5,20}$'
      then regexp_replace(value, '[^0-9+ ]', '', 'g')
  end;
$$;

-- On link (insert, or player_id changed): copy the player's photo and fill
-- empty contact fields.
create function private.management_link_player()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.players;
begin
  if new.player_id is null then
    new.player_photo_path := null;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.player_id is not distinct from old.player_id then
    return new;
  end if;

  select * into p from public.players where id = new.player_id;
  if not found then
    return new;
  end if;
  new.player_photo_path := p.photo_path;
  new.email := coalesce(nullif(trim(new.email), ''),
    case when p.email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then p.email end);
  new.phone := coalesce(nullif(trim(new.phone), ''), private.management_phone(p.phone));
  new.whatsapp := coalesce(nullif(trim(new.whatsapp), ''),
    private.management_phone(coalesce(p.whatsapp, p.phone)));
  return new;
end;
$$;

create trigger management_members_link_player
  before insert or update of player_id on public.management_members
  for each row execute function private.management_link_player();

-- When a linked player's photo or contact details change, update the board
-- entry. A field an admin changed by hand (no longer equal to the player's old
-- value) is left alone.
create function private.players_sync_management()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.management_members m set
    player_photo_path = new.photo_path,
    email = case
      when m.email is null or m.email = old.email then
        case when new.email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then new.email else m.email end
      else m.email end,
    phone = case
      when m.phone is null or m.phone = private.management_phone(old.phone) then
        coalesce(private.management_phone(new.phone), m.phone)
      else m.phone end,
    whatsapp = case
      when m.whatsapp is null
        or m.whatsapp = private.management_phone(coalesce(old.whatsapp, old.phone)) then
        coalesce(private.management_phone(coalesce(new.whatsapp, new.phone)), m.whatsapp)
      else m.whatsapp end
  where m.player_id = new.id;
  return new;
end;
$$;

create trigger players_sync_management
  after update of photo_path, email, phone, whatsapp on public.players
  for each row
  when (old.photo_path is distinct from new.photo_path
        or old.email is distinct from new.email
        or old.phone is distinct from new.phone
        or old.whatsapp is distinct from new.whatsapp)
  execute function private.players_sync_management();

revoke all on function private.management_phone(text) from public, anon;
grant execute on function private.management_phone(text) to authenticated, service_role;

-- Fill in the members already linked.
update public.management_members m
set player_photo_path = p.photo_path,
    email = coalesce(m.email, case when p.email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then p.email end),
    phone = coalesce(m.phone, private.management_phone(p.phone)),
    whatsapp = coalesce(m.whatsapp, private.management_phone(coalesce(p.whatsapp, p.phone)))
from public.players p
where p.id = m.player_id;
