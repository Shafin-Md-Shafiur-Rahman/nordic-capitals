-- When an admin changes a player's email, change the email they sign in with
-- too (it lives in auth.users and was left behind before).

create function private.players_sync_login_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(new.email));
begin
  if new.user_id is null or v_email is null or v_email = '' then
    return new;
  end if;
  if exists (
    select 1 from auth.users
    where lower(email) = v_email and id <> new.user_id
  ) then
    raise exception 'Another account already signs in with %', v_email
      using errcode = '23505';
  end if;
  update auth.users
  set email = v_email, updated_at = now()
  where id = new.user_id and lower(coalesce(email, '')) <> v_email;
  update auth.identities
  set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(v_email)), updated_at = now()
  where user_id = new.user_id and provider = 'email'
    and lower(coalesce(identity_data ->> 'email', '')) <> v_email;
  return new;
end;
$$;

create trigger players_sync_login_email
  after update of email, user_id on public.players
  for each row
  when (old.email is distinct from new.email or old.user_id is distinct from new.user_id)
  execute function private.players_sync_login_email();

-- Bring existing accounts in line with what admins already saved.
with fix as (
  select p.user_id, lower(trim(p.email)) as email
  from public.players p
  join auth.users u on u.id = p.user_id
  where p.email is not null and trim(p.email) <> ''
    and lower(trim(p.email)) <> lower(coalesce(u.email, ''))
    and not exists (
      select 1 from auth.users o
      where lower(o.email) = lower(trim(p.email)) and o.id <> p.user_id
    )
), users as (
  update auth.users u set email = fix.email, updated_at = now()
  from fix where u.id = fix.user_id
  returning u.id
)
update auth.identities i
set identity_data = jsonb_set(i.identity_data, '{email}', to_jsonb(fix.email)), updated_at = now()
from fix
where i.user_id = fix.user_id and i.provider = 'email';
