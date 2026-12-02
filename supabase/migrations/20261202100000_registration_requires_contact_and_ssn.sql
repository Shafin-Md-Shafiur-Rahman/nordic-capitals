-- The sign-up form now asks for phone, WhatsApp and henkilötunnus (all required).
-- Visitors still can't read any player data back; only admins see the SSN.

grant insert (ssn) on table public.players to anon, authenticated;

-- Keep the SSN a visitor typed in (it used to be cleared on sign-up).
create or replace function private.players_registration_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    new.status := 'pending';
    new.is_active := false;
    new.user_id := null;
    new.photo_path := null;
    new.leadership := null;
    new.registered_at := now();
  end if;
  return new;
end;
$$;

drop policy "Anyone can register as a player" on public.players;
create policy "Anyone can register as a player" on public.players
  for insert to anon, authenticated
  with check (
    status = 'pending'
    and (registration_photo_path is null or registration_photo_path like 'registrations/%')
    and (selfie_path is null or selfie_path like 'registrations/%')
    and nullif(trim(phone), '') is not null
    and nullif(trim(whatsapp), '') is not null
    and ssn is not null
  );
