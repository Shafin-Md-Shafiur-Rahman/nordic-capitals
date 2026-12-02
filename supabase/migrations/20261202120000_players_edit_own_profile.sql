-- Players edit their own profile from the player page. They can't update the
-- players table directly (the column grants there are for admins and include
-- status, leadership and other fields players must not change), so these
-- functions update only the fields a player may change, on their own row.

create function public.update_my_profile(
  p_phone text,
  p_whatsapp text,
  p_address text,
  p_postal_code text,
  p_city text,
  p_suomi_sports_id text,
  p_playing_role public.playing_role,
  p_playing_style text,
  p_is_wicketkeeper boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.my_player_id();
begin
  if me is null or not private.can_access('my_profile') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if nullif(trim(p_phone), '') is null or nullif(trim(p_whatsapp), '') is null then
    raise exception 'Phone and WhatsApp are required' using errcode = '23514';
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
    is_wicketkeeper = coalesce(p_is_wicketkeeper, false)
  where id = me;
end;
$$;

-- Sets the player's public profile photo to a file they uploaded to their own
-- folder in squad-photos. Returns the previous path so the page can remove it.
create function public.set_my_photo(p_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := private.my_player_id();
  previous text;
begin
  if me is null or not private.can_access('my_profile') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_path is not null and p_path not like me::text || '/%' then
    raise exception 'That photo is not in your folder' using errcode = '42501';
  end if;
  select photo_path into previous from public.players where id = me;
  update public.players set photo_path = p_path where id = me;
  return previous;
end;
$$;

revoke all on function public.update_my_profile(text, text, text, text, text, text, public.playing_role, text, boolean) from public, anon;
grant execute on function public.update_my_profile(text, text, text, text, text, text, public.playing_role, text, boolean) to authenticated;
revoke all on function public.set_my_photo(text) from public, anon;
grant execute on function public.set_my_photo(text) to authenticated;

-- Players may add and remove photos in their own folder (<player id>/...).
create policy "Players add their own squad photo" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'squad-photos'
    and (storage.foldername(name))[1] = (select private.my_player_id())::text
    and (select private.can_access('my_profile'))
  );

create policy "Players delete their own squad photo" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'squad-photos'
    and (storage.foldername(name))[1] = (select private.my_player_id())::text
    and (select private.can_access('my_profile'))
  );

-- Removing a file through the storage API also needs to see it.
create policy "Players list their own squad photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'squad-photos'
    and (storage.foldername(name))[1] = (select private.my_player_id())::text
  );
