-- Management: hide chosen details from the public site, and sync linked
-- members from their player profiles on demand.

alter table public.management_members
  add column hide_photo boolean not null default false,
  add column hide_email boolean not null default false,
  add column hide_phone boolean not null default false,
  add column hide_whatsapp boolean not null default false,
  add column hide_facebook boolean not null default false;

-- What the public site reads: hidden details come back empty. Runs as its
-- owner, so visitors never touch the table (and its hidden values) directly.
create view public.management_public
with (security_invoker = false) as
select
  id, name, role, sort_order, player_id, created_at, updated_at,
  hide_photo as photo_hidden,
  case when hide_photo then null else photo_path end as photo_path,
  case when hide_photo then null else player_photo_path end as player_photo_path,
  case when hide_email then null else email end as email,
  case when hide_phone then null else phone end as phone,
  case when hide_whatsapp then null else whatsapp end as whatsapp,
  case when hide_facebook then null else facebook_url end as facebook_url
from public.management_members;

grant select on public.management_public to anon, authenticated;

-- The full table (with hidden values) is for admins only.
drop policy "Anyone can read management" on public.management_members;
create policy "Admins read management" on public.management_members
  for select to authenticated
  using ((select private.is_admin()));
revoke select on public.management_members from anon;

-- Copies each linked member's name, photo, email, phone and WhatsApp from the
-- player's profile, replacing what was typed on the board. Empty or invalid
-- player values keep the board's value. One member with p_member_id, else all.
create function public.sync_management_from_players(p_member_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_name text;
  v_email text;
  v_phone text;
  v_whatsapp text;
  v_changed text[];
  v_updated int := 0;
  v_fields text[] := '{}';
begin
  if not private.can_access('management') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  for r in
    select m.id, m.name, m.email, m.phone, m.whatsapp, m.player_photo_path,
           p.first_name, p.last_name, p.email as p_email, p.phone as p_phone,
           p.whatsapp as p_whatsapp, p.photo_path as p_photo
    from public.management_members m
    join public.players p on p.id = m.player_id
    where p_member_id is null or m.id = p_member_id
  loop
    v_name := coalesce(
      nullif(left(trim(coalesce(r.first_name, '') || ' ' || coalesce(r.last_name, '')), 100), ''),
      r.name);
    v_email := case when r.p_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then r.p_email else r.email end;
    v_phone := coalesce(private.management_phone(r.p_phone), r.phone);
    v_whatsapp := coalesce(private.management_phone(coalesce(r.p_whatsapp, r.p_phone)), r.whatsapp);

    v_changed := array_remove(array[
      case when v_name is distinct from r.name then 'name' end,
      case when r.p_photo is distinct from r.player_photo_path then 'photo' end,
      case when v_email is distinct from r.email then 'email' end,
      case when v_phone is distinct from r.phone then 'phone' end,
      case when v_whatsapp is distinct from r.whatsapp then 'WhatsApp' end
    ], null);

    if cardinality(v_changed) > 0 then
      update public.management_members set
        name = v_name,
        player_photo_path = r.p_photo,
        email = v_email,
        phone = v_phone,
        whatsapp = v_whatsapp,
        updated_at = now()
      where id = r.id;
      v_updated := v_updated + 1;
      v_fields := v_fields || v_changed;
    end if;
  end loop;

  return jsonb_build_object(
    'updated', v_updated,
    'fields', coalesce((select jsonb_agg(distinct f) from unnest(v_fields) f), '[]'::jsonb));
end;
$$;

revoke all on function public.sync_management_from_players(uuid) from public, anon;
grant execute on function public.sync_management_from_players(uuid) to authenticated;
