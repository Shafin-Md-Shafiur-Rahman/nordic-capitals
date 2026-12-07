-- 1. Birthday: taken from the henkilötunnus, but an admin can set it by hand.
-- 2. Subscriptions: an optional last month, for a plan and for each player.
-- 3. Budget projection: month by month income, expenses and balance.

-- ---------------------------------------------------------------------------
-- 1. Birthday override
-- ---------------------------------------------------------------------------

alter table public.players add column birth_date_manual boolean not null default false;
grant update (date_of_birth, birth_date_manual) on public.players to authenticated;

create or replace function private.players_birth_date_from_hetu()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Set by hand: keep the admin's date (without one, go back to the code).
  if new.birth_date_manual and new.date_of_birth is not null then
    return new;
  end if;
  new.birth_date_manual := false;
  new.date_of_birth := private.hetu_birth_date(new.ssn);
  return new;
end;
$$;

drop trigger players_birth_date_from_hetu on public.players;
create trigger players_birth_date_from_hetu
  before insert or update of ssn, date_of_birth, birth_date_manual on public.players
  for each row execute function private.players_birth_date_from_hetu();

-- ---------------------------------------------------------------------------
-- 2. Last month to charge
-- ---------------------------------------------------------------------------

alter table public.subscriptions add column end_month date;
alter table public.subscriptions add constraint subscriptions_end_after_start
  check (end_month is null or end_month >= start_month);

alter table public.subscription_members add column end_month date;
alter table public.subscription_members add constraint subscription_members_end_after_start
  check (end_month is null or end_month >= start_month);

-- Ending a plan earlier removes its charges after the new last month.
create function private.subscriptions_trim_charges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.end_month is not null then
    delete from public.player_charges
    where subscription_id = new.id and charge_month > new.end_month;
  end if;
  return new;
end;
$$;

create trigger subscriptions_trim_charges
  after update of end_month on public.subscriptions
  for each row execute function private.subscriptions_trim_charges();

create or replace function public.generate_subscription_charges(p_month date default null)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  target_month date := date_trunc('month', coalesce(p_month, private.current_month()))::date;
  inserted integer;
begin
  insert into public.player_charges (player_id, subscription_id, charge_month, amount, description)
  select m.player_id, s.id, target_month, s.amount,
         s.name || ' ' || to_char(target_month, 'MM/YYYY')
  from public.subscriptions s
  join public.subscription_members m on m.subscription_id = s.id
  join public.players p on p.id = m.player_id
  where s.status = 'active'
    and s.start_month <= target_month
    and (s.end_month is null or s.end_month >= target_month)
    and m.start_month <= target_month
    and (m.end_month is null or m.end_month >= target_month)
    and p.is_active
  on conflict (player_id, subscription_id, charge_month) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

drop function public.set_player_subscription(uuid, uuid, date);

create function public.set_player_subscription(
  p_player_id uuid,
  p_subscription_id uuid,
  p_start_month date default null,
  p_end_month date default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  first_month date := date_trunc('month', coalesce(p_start_month, private.current_month()))::date;
  last_month date := date_trunc('month', p_end_month)::date;
  old_plan uuid;
  plan public.subscriptions;
  added integer := 0;
begin
  if not (private.can_access('subscriptions') or private.can_access('registrations')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if last_month is not null and last_month < first_month then
    raise exception 'The last month is before the first month' using errcode = '22023';
  end if;

  select subscription_id into old_plan
  from public.subscription_members where player_id = p_player_id;

  if old_plan is not null and p_subscription_id is not null and old_plan <> p_subscription_id then
    delete from public.player_charges
    where player_id = p_player_id and subscription_id = old_plan and charge_month >= first_month;
  end if;

  delete from public.subscription_members where player_id = p_player_id;
  if p_subscription_id is null then
    return 0;
  end if;

  select * into plan from public.subscriptions where id = p_subscription_id;
  if not found then
    raise exception 'That subscription was not found' using errcode = 'P0002';
  end if;

  insert into public.subscription_members (subscription_id, player_id, start_month, end_month)
  values (p_subscription_id, p_player_id, first_month, last_month);

  -- Months after the player's last month aren't charged.
  if last_month is not null then
    delete from public.player_charges
    where player_id = p_player_id and subscription_id = p_subscription_id
      and charge_month > last_month;
  end if;

  if plan.status = 'active' then
    insert into public.player_charges (player_id, subscription_id, charge_month, amount, description)
    select p.id, plan.id, g.month::date, plan.amount,
           plan.name || ' ' || to_char(g.month, 'MM/YYYY')
    from public.players p
    cross join generate_series(
      greatest(first_month, plan.start_month),
      least(private.current_month(), coalesce(last_month, 'infinity'::date),
            coalesce(plan.end_month, 'infinity'::date)),
      interval '1 month'
    ) as g(month)
    where p.id = p_player_id and p.is_active
    on conflict (player_id, subscription_id, charge_month) do nothing;
    get diagnostics added = row_count;
  end if;
  return added;
end;
$$;
revoke all on function public.set_player_subscription(uuid, uuid, date, date) from public, anon;
grant execute on function public.set_player_subscription(uuid, uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Budget projection
-- ---------------------------------------------------------------------------

alter table public.admin_role_modules drop constraint admin_role_modules_module_check;
alter table public.admin_role_modules add constraint admin_role_modules_module_check
  check (module in (
    'dashboard', 'players', 'registrations', 'forms', 'club_contacts', 'birthdays',
    'notifications',
    'payment_record', 'reports', 'year_end', 'finance', 'budget', 'expense_claims',
    'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins'
  ));

insert into public.admin_role_modules (role_id, module)
select role_id, 'budget' from public.admin_role_modules where module = 'finance'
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
    'payment_record', 'reports', 'year_end', 'finance', 'budget', 'expense_claims',
    'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;

-- One row per month, from the club's first record up to December of p_year:
--   actual_income        everything received (other income + player payments)
--   actual_expense       everything paid (expenses + paid instalments)
--   other_income         income other than player payments (sponsors etc.),
--                        also when entered ahead for a future month
--   unpaid_instalments   instalments due that month and not yet paid
--   expected_subscriptions  what active plans charge that month
-- The page uses actual figures for months that are over and projected ones
-- (expected subscriptions + other income, expenses + unpaid instalments) for
-- this month and later.
create function public.budget_months(p_year integer)
returns table (
  month date,
  is_closed boolean,
  actual_income numeric,
  actual_expense numeric,
  other_income numeric,
  unpaid_instalments numeric,
  expected_subscriptions numeric,
  paying_players integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  first_month date;
  last_month date := make_date(p_year, 12, 1);
begin
  if not private.can_access('budget') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_year < 2000 or p_year > 2100 then
    raise exception 'Choose a year between 2000 and 2100' using errcode = '22023';
  end if;

  select date_trunc('month', least(
    make_date(p_year, 1, 1),
    (select min(received_on) from public.incomes),
    (select min(paid_on) from public.player_transactions
      where kind in ('monthly_payment', 'one_time_payment')),
    (select min(spent_on) from public.expenses),
    (select min(paid_on) from public.instalments),
    (select min(due_date) from public.instalments)
  ))::date into first_month;

  return query
  with months as (
    select g::date as m from generate_series(first_month, last_month, interval '1 month') g
  )
  select
    mo.m,
    mo.m < private.current_month(),
    coalesce((select sum(i.amount) from public.incomes i
      where date_trunc('month', i.received_on) = mo.m), 0)
    + coalesce((select sum(t.amount) from public.player_transactions t
      where t.kind in ('monthly_payment', 'one_time_payment')
        and date_trunc('month', t.paid_on) = mo.m), 0),
    coalesce((select sum(e.amount) from public.expenses e
      where date_trunc('month', e.spent_on) = mo.m), 0)
    + coalesce((select sum(n.amount) from public.instalments n
      where n.paid_on is not null and date_trunc('month', n.paid_on) = mo.m), 0),
    coalesce((select sum(i.amount) from public.incomes i
      where date_trunc('month', i.received_on) = mo.m), 0),
    coalesce((select sum(n.amount) from public.instalments n
      where n.paid_on is null and date_trunc('month', n.due_date) = mo.m), 0),
    coalesce((select sum(s.amount)
      from public.subscription_members sm
      join public.subscriptions s on s.id = sm.subscription_id
      join public.players p on p.id = sm.player_id
      where s.status = 'active' and p.is_active and p.status = 'approved'
        and s.start_month <= mo.m and (s.end_month is null or s.end_month >= mo.m)
        and sm.start_month <= mo.m and (sm.end_month is null or sm.end_month >= mo.m)), 0),
    (select count(*)::integer
      from public.subscription_members sm
      join public.subscriptions s on s.id = sm.subscription_id
      join public.players p on p.id = sm.player_id
      where s.status = 'active' and p.is_active and p.status = 'approved'
        and s.start_month <= mo.m and (s.end_month is null or s.end_month >= mo.m)
        and sm.start_month <= mo.m and (sm.end_month is null or sm.end_month >= mo.m))
  from months mo
  order by mo.m;
end;
$$;
revoke all on function public.budget_months(integer) from public, anon;
grant execute on function public.budget_months(integer) to authenticated;
