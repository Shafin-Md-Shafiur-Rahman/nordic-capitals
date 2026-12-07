-- The date of birth always comes from the personal code (henkilötunnus);
-- it can't be typed in. No valid code means no date.

revoke update (date_of_birth) on public.players from authenticated;

create or replace function private.players_birth_date_from_hetu()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.date_of_birth := private.hetu_birth_date(new.ssn);
  return new;
end;
$$;

update public.players set date_of_birth = private.hetu_birth_date(ssn);
