-- Shared helpers for the club admin tables.
--
-- They live in a "private" schema, which the Supabase API doesn't expose, so
-- nobody can call them through /rest/v1/rpc. Signed-in users only get what the
-- RLS policies and check constraints need to run.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- True when the signed-in user has the super_admin role.
-- security definer so it can read user_roles even though RLS only shows
-- each user their own row; search_path is fixed so it can't be hijacked.
create function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'super_admin'
  );
$$;

-- Finnish bank reference check digit (viitenumero): weights 7, 3, 1 repeat
-- from the rightmost digit of the base; the check digit takes the sum up to
-- the next multiple of ten.
create function private.fi_reference_check_digit(base text)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  weights constant integer[] := array[7, 3, 1];
  total integer := 0;
  i integer;
begin
  if base !~ '^[0-9]+$' then
    return null;
  end if;
  for i in 0 .. length(base) - 1 loop
    total := total + substr(base, length(base) - i, 1)::integer * weights[(i % 3) + 1];
  end loop;
  return (10 - total % 10) % 10;
end;
$$;

create function private.is_valid_fi_reference(ref text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select ref ~ '^[1-9][0-9]{7}$'
    and right(ref, 1)::integer = private.fi_reference_check_digit(left(ref, 7));
$$;

-- Finnish personal identity code (henkilötunnus), e.g. 131052-308T.
-- Checks the format, the century sign and the mod-31 control character.
create function private.is_valid_hetu(code text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  n bigint;
begin
  if code !~ '^(0[1-9]|[12][0-9]|3[01])(0[1-9]|1[0-2])[0-9]{2}[-+A-FU-Y][0-9]{3}[0-9A-FHJ-NPR-Y]$' then
    return false;
  end if;
  n := (substr(code, 1, 6) || substr(code, 8, 3))::bigint;
  return substr('0123456789ABCDEFHJKLMNPRSTUVWXY', (n % 31)::integer + 1, 1) = substr(code, 11, 1);
end;
$$;

-- IBAN: country code, check digits, then the mod-97 check.
create function private.is_valid_iban(iban text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  rearranged text;
  ch text;
  remainder integer := 0;
  digits text;
  i integer;
  j integer;
begin
  if iban !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' then
    return false;
  end if;
  rearranged := substr(iban, 5) || substr(iban, 1, 4);
  for i in 1 .. length(rearranged) loop
    ch := substr(rearranged, i, 1);
    if ch ~ '[A-Z]' then
      digits := (ascii(ch) - 55)::text;
    else
      digits := ch;
    end if;
    for j in 1 .. length(digits) loop
      remainder := (remainder * 10 + substr(digits, j, 1)::integer) % 97;
    end loop;
  end loop;
  return remainder = 1;
end;
$$;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- The current month in Finnish time, as the first day of the month.
create function private.current_month()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', now() at time zone 'Europe/Helsinki')::date;
$$;

revoke all on all functions in schema private from public, anon;
grant execute on function
  private.is_super_admin(),
  private.fi_reference_check_digit(text),
  private.is_valid_fi_reference(text),
  private.is_valid_hetu(text),
  private.is_valid_iban(text),
  private.current_month()
to authenticated;
