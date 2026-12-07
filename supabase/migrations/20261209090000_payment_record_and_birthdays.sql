-- 1. Payment record: a menu to find a player and record a payment, with its
--    own permission.
-- 2. Birthdays: date of birth (from the henkilötunnus), a Birthdays menu, the
--    next three on the dashboard, and a birthday email sent automatically at
--    midnight Helsinki time.

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

alter table public.admin_role_modules drop constraint admin_role_modules_module_check;
alter table public.admin_role_modules add constraint admin_role_modules_module_check
  check (module in (
    'dashboard', 'players', 'registrations', 'forms', 'club_contacts', 'birthdays',
    'notifications',
    'payment_record', 'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions',
    'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins'
  ));

-- Roles that manage players get both, to start with.
insert into public.admin_role_modules (role_id, module)
select role_id, m from public.admin_role_modules,
  unnest(array['payment_record', 'birthdays']) as m
where module = 'players'
on conflict do nothing;

create or replace function public.my_modules()
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select m
  from unnest(array[
    'dashboard', 'players', 'registrations', 'forms', 'club_contacts', 'birthdays',
    'notifications',
    'payment_record', 'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions',
    'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;

-- ---------------------------------------------------------------------------
-- Payment record
-- ---------------------------------------------------------------------------

-- Admins can already read players. The balance view needs charges and payments.
create policy "Payment record reads player charges" on public.player_charges
  for select to authenticated using ((select private.can_access('payment_record')));
create policy "Payment record reads player transactions" on public.player_transactions
  for select to authenticated using ((select private.can_access('payment_record')));
create policy "Payment record adds player transactions" on public.player_transactions
  for insert to authenticated with check ((select private.can_access('payment_record')));

-- ---------------------------------------------------------------------------
-- Birthdays
-- ---------------------------------------------------------------------------

-- "131052-308T" -> 1952-10-13. The sign before the last four characters gives
-- the century: + 1800s; - Y X W V U 1900s; A B C D E F 2000s.
create function private.hetu_birth_date(code text)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  century integer;
begin
  if code is null or not private.is_valid_hetu(upper(code)) then
    return null;
  end if;
  century := case
    when substr(code, 7, 1) = '+' then 1800
    when substr(upper(code), 7, 1) in ('-', 'Y', 'X', 'W', 'V', 'U') then 1900
    else 2000
  end;
  return make_date(
    century + substr(code, 5, 2)::integer,
    substr(code, 3, 2)::integer,
    substr(code, 1, 2)::integer);
exception when others then
  return null;
end;
$$;

alter table public.players add column date_of_birth date
  check (date_of_birth is null or date_of_birth between '1900-01-01' and '2100-01-01');
grant update (date_of_birth) on public.players to authenticated;

-- A valid henkilötunnus fills the date of birth; without one it can be typed in.
create function private.players_birth_date_from_hetu()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  born date := private.hetu_birth_date(new.ssn);
begin
  if born is not null then
    new.date_of_birth := born;
  end if;
  return new;
end;
$$;

create trigger players_birth_date_from_hetu
  before insert or update of ssn, date_of_birth on public.players
  for each row execute function private.players_birth_date_from_hetu();

update public.players set date_of_birth = private.hetu_birth_date(ssn) where ssn is not null;

-- On/off switch for the automatic birthday email.
create table public.birthday_settings (
  id integer primary key default 1 check (id = 1),
  auto_send boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.birthday_settings (id) values (1);

alter table public.birthday_settings enable row level security;
revoke all on table public.birthday_settings from public, anon, authenticated;
grant select, update on table public.birthday_settings to authenticated;
create policy "Birthday admins read settings" on public.birthday_settings
  for select to authenticated using ((select private.can_access('birthdays')));
create policy "Birthday admins change settings" on public.birthday_settings
  for update to authenticated
  using ((select private.can_access('birthdays')))
  with check ((select private.can_access('birthdays')));

-- One birthday email per player per year. The send-email function writes it.
create table public.birthday_wishes (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  year integer not null,
  status text not null check (status in ('sending', 'sent', 'failed')),
  error text,
  attempts integer not null default 1,
  automatic boolean not null default true,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (player_id, year)
);
alter table public.birthday_wishes enable row level security;
revoke all on table public.birthday_wishes from public, anon, authenticated;
grant select on table public.birthday_wishes to authenticated;
create policy "Birthday admins read wishes" on public.birthday_wishes
  for select to authenticated using ((select private.can_access('birthdays')));

-- The next birthdays of approved, active players (Helsinki dates). The
-- dashboard card shows names and dates only, so anyone with the Dashboard or
-- Birthdays permission can use it.
create function public.upcoming_birthdays(p_limit integer default 3)
returns table (
  player_id uuid,
  first_name text,
  last_name text,
  photo_path text,
  date_of_birth date,
  next_birthday date,
  turning integer,
  days_until integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with today as (
    select (now() at time zone 'Europe/Helsinki')::date as d
  ),
  dates as (
    select
      p.id, p.first_name, p.last_name, p.photo_path, p.date_of_birth,
      -- This year's birthday (29 February is on the 28th in other years).
      (make_date(extract(year from t.d)::integer, 1, 1)
        + (least(extract(day from p.date_of_birth)::integer,
                 extract(day from (make_date(extract(year from t.d)::integer,
                   extract(month from p.date_of_birth)::integer, 1)
                   + interval '1 month - 1 day'))::integer) - 1)
        + ((extract(month from p.date_of_birth)::integer - 1) * interval '1 month'))::date
        as this_year,
      t.d as today
    from public.players p, today t
    where p.status = 'approved' and p.is_active and p.date_of_birth is not null
  ),
  next as (
    select d.*,
      case when d.this_year >= d.today then d.this_year
        else (make_date(extract(year from d.today)::integer + 1, 1, 1)
          + (least(extract(day from d.date_of_birth)::integer,
                   extract(day from (make_date(extract(year from d.today)::integer + 1,
                     extract(month from d.date_of_birth)::integer, 1)
                     + interval '1 month - 1 day'))::integer) - 1)
          + ((extract(month from d.date_of_birth)::integer - 1) * interval '1 month'))::date
      end as next_birthday
    from dates d
  )
  select n.id, n.first_name, n.last_name, n.photo_path, n.date_of_birth, n.next_birthday,
    (extract(year from n.next_birthday) - extract(year from n.date_of_birth))::integer,
    (n.next_birthday - n.today)::integer
  from next n
  where (select private.can_access('dashboard')) or (select private.can_access('birthdays'))
  order by n.next_birthday, n.first_name
  limit greatest(coalesce(p_limit, 3), 1);
$$;
revoke all on function public.upcoming_birthdays(integer) from public, anon;
grant execute on function public.upcoming_birthdays(integer) to authenticated;

insert into public.message_templates (channel, purpose, name, subject, body, body_html)
values (
  'email',
  'birthday',
  'Birthday wish',
  'Happy birthday, {{first_name}}! 🎉',
  E'Hi {{first_name}},\n\nHappy birthday from everyone at Nordic Capitals! We hope your day is full of joy, and your new year full of runs, wickets and good times with the team.\n\nHave a great day!\n\nNordic Capitals',
  $html$<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;color:#1e293b;border:1px solid #e8edf3;border-radius:8px;overflow:hidden;">
  <div style="background:#011555;padding:25px 24px;text-align:center;">
    <img src="https://ypzbrtutofcjfzwzosoi.supabase.co/storage/v1/object/public/club-assets/logo-1796177416061.png" alt="Nordic Capitals" width="95" style="display:block;width:95px;height:auto;margin:0 auto 12px;border:0;">
    <h1 style="font-size:23px;font-weight:800;letter-spacing:1.2px;color:#ffffff;margin:0;">NORDIC CAPITALS</h1>
  </div>
  <div style="padding:36px 28px;text-align:center;">
    <p style="font-size:44px;line-height:1;margin:0 0 14px;">🎂</p>
    <h2 style="font-size:28px;line-height:1.3;color:#071B45;margin:0 0 18px;">Happy birthday, {{first_name}}!</h2>
    <p style="font-size:15px;line-height:1.8;color:#475569;margin:0 0 16px;">Everyone at Nordic Capitals wishes you a wonderful day. We hope the year ahead is full of joy, runs, wickets and great times with the team.</p>
    <p style="display:inline-block;background:#F6EFD9;color:#7A5A12;font-weight:700;font-size:14px;padding:10px 18px;border-radius:999px;margin:6px 0 20px;">Have a great day! 🏏</p>
    <p style="font-size:14px;color:#475569;margin:0;">With best wishes,<br><strong style="color:#071B45;">Nordic Capitals</strong></p>
  </div>
  <div style="background:#011555;padding:19px 20px;text-align:center;">
    <p style="font-size:12px;font-weight:bold;letter-spacing:1.5px;color:#ffffff;margin:0;">NORDIC CAPITALS</p>
  </div>
</div>$html$
);

-- ---------------------------------------------------------------------------
-- Automatic sending: every hour on the hour, the database asks the send-email
-- function to send today's birthday emails. The function sends them in the
-- first run after midnight Helsinki time (summer and winter time alike), and
-- retries any that failed later the same day. It sends each one only once.
-- ---------------------------------------------------------------------------

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table private.app_secrets (
  name text primary key,
  value text not null
);
revoke all on table private.app_secrets from public;
insert into private.app_secrets (name, value)
values ('cron', encode(extensions.gen_random_bytes(32), 'hex'));

-- The function checks the shared secret with this (service role only).
create function public.check_cron_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.app_secrets where name = 'cron' and value = p_secret);
$$;
revoke all on function public.check_cron_secret(text) from public, anon, authenticated;
grant execute on function public.check_cron_secret(text) to service_role;

select cron.schedule(
  'birthday-wishes',
  '0 * * * *',
  $cron$
  select net.http_post(
    url := 'https://ypzbrtutofcjfzwzosoi.supabase.co/functions/v1/send-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_IzOvjcMC5JF8kNqOg55XeQ_vIA11H4n',
      'Authorization', 'Bearer sb_publishable_IzOvjcMC5JF8kNqOg55XeQ_vIA11H4n',
      'x-cron-secret', (select value from private.app_secrets where name = 'cron')
    ),
    body := '{"action":"birthday_run"}'::jsonb
  );
  $cron$
);
