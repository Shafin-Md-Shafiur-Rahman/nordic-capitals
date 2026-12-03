-- Year-end balances carried forward to the next year.
--
-- Amounts are from the player's side: positive means the club owes the player
-- (e.g. a loan not yet repaid), negative means the player owes the club.
-- A carry-forward closes year Y (its balance moves out) and opens year Y+1 with
-- a "Previous year balance"; the player's all-time totals don't change.

create table public.balance_carryovers (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  from_year integer not null check (from_year between 2000 and 2100),
  amount numeric(12, 2) not null check (amount <> 0),
  created_at timestamptz not null default now(),
  unique (player_id, from_year)
);

-- A payment (or repayment) can be marked as settling a previous year balance.
alter table public.player_transactions
  add column carryover_id uuid references public.balance_carryovers (id) on delete set null;

create index player_transactions_carryover_id_idx on public.player_transactions (carryover_id);

alter table public.balance_carryovers enable row level security;
revoke all on table public.balance_carryovers from public, anon, authenticated;
grant select, insert, delete on table public.balance_carryovers to authenticated;

create policy "Admins manage balance carry-forwards" on public.balance_carryovers
  for all to authenticated
  using ((select private.can_access('players')))
  with check ((select private.can_access('players')));
create policy "Reports read balance carry-forwards" on public.balance_carryovers
  for select to authenticated
  using ((select private.can_access('reports')) or (select private.can_access('dashboard')));
create policy "Players read their own carry-forwards" on public.balance_carryovers
  for select to authenticated
  using (
    player_id = (select private.my_player_id())
    and (select private.can_access('my_payments'))
  );

-- Each player's balance per year, from the player's side.
--   charges, payments, loans, repayments: that year's totals (positive numbers)
--   carried_in:  previous year balance brought into this year (signed)
--   balance:     carried_in + payments + loans - repayments - charges
--   carried_out: amount carried forward from this year to the next, if done
--   open_balance: balance not yet carried forward
create view public.player_year_balances
with (security_invoker = true)
as
with events as (
  select player_id,
         extract(year from coalesce(charge_month, (created_at at time zone 'Europe/Helsinki')::date))::integer as year,
         'charge'::text as kind,
         amount
  from public.player_charges
  union all
  select player_id, extract(year from paid_on)::integer, kind::text, amount
  from public.player_transactions
),
activity as (
  select player_id, year,
         coalesce(sum(amount) filter (where kind = 'charge'), 0) as charges,
         coalesce(sum(amount) filter (where kind in ('monthly_payment', 'one_time_payment')), 0) as payments,
         coalesce(sum(amount) filter (where kind = 'loan'), 0) as loans,
         coalesce(sum(amount) filter (where kind = 'loan_repayment'), 0) as repayments
  from events
  group by player_id, year
),
years as (
  select player_id, year from activity
  union
  select player_id, from_year + 1 from public.balance_carryovers
  union
  select player_id, from_year from public.balance_carryovers
)
select
  y.player_id,
  y.year,
  coalesce(a.charges, 0)::numeric(12, 2) as charges,
  coalesce(a.payments, 0)::numeric(12, 2) as payments,
  coalesce(a.loans, 0)::numeric(12, 2) as loans,
  coalesce(a.repayments, 0)::numeric(12, 2) as repayments,
  coalesce(cin.amount, 0)::numeric(12, 2) as carried_in,
  cin.id as carried_in_id,
  (coalesce(cin.amount, 0) + coalesce(a.payments, 0) + coalesce(a.loans, 0)
    - coalesce(a.repayments, 0) - coalesce(a.charges, 0))::numeric(12, 2) as balance,
  cout.amount as carried_out,
  cout.id as carried_out_id,
  (coalesce(cin.amount, 0) + coalesce(a.payments, 0) + coalesce(a.loans, 0)
    - coalesce(a.repayments, 0) - coalesce(a.charges, 0)
    - coalesce(cout.amount, 0))::numeric(12, 2) as open_balance
from years y
left join activity a on a.player_id = y.player_id and a.year = y.year
left join public.balance_carryovers cin on cin.player_id = y.player_id and cin.from_year + 1 = y.year
left join public.balance_carryovers cout on cout.player_id = y.player_id and cout.from_year = y.year;

revoke all on table public.player_year_balances from public, anon;
grant select on table public.player_year_balances to authenticated;

-- Carries the chosen players' balances for p_year forward to p_year + 1.
-- Players with a zero balance, or already carried forward, are skipped.
-- Returns how many were carried forward.
create function public.carry_forward_balances(p_year integer, p_player_ids uuid[])
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  inserted integer;
begin
  insert into public.balance_carryovers (player_id, from_year, amount)
  select b.player_id, p_year, b.balance
  from public.player_year_balances b
  where b.year = p_year
    and b.player_id = any (p_player_ids)
    and b.carried_out is null
    and b.balance <> 0
  on conflict (player_id, from_year) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

revoke all on function public.carry_forward_balances(integer, uuid[]) from public, anon;
grant execute on function public.carry_forward_balances(integer, uuid[]) to authenticated;
