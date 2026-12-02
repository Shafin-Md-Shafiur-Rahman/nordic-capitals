-- Players, monthly subscriptions, what players owe (charges) and what they paid.
-- Only super admins can read or change any of it (RLS); signed-out visitors
-- have no grants at all.

-- ---------------------------------------------------------------------------
-- Players
-- ---------------------------------------------------------------------------

-- 7-digit bases for the 8-digit reference numbers (base + check digit).
create sequence private.player_reference_seq
  as integer minvalue 1000000 maxvalue 9999999 start 1000000 no cycle;

create table public.players (
  id uuid primary key default gen_random_uuid(),
  reference_number text not null unique
    check (private.is_valid_fi_reference(reference_number)),
  first_name text not null check (length(trim(first_name)) between 1 and 100),
  last_name text not null check (length(trim(last_name)) between 1 and 100),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or length(phone) <= 30),
  whatsapp text check (whatsapp is null or length(whatsapp) <= 30),
  suomi_sports_id text check (suomi_sports_id is null or length(suomi_sports_id) <= 50),
  -- Henkilötunnus. Sensitive: list views never select it.
  ssn text unique check (ssn is null or private.is_valid_hetu(ssn)),
  address text check (address is null or length(address) <= 200),
  postal_code text check (postal_code is null or postal_code ~ '^[0-9]{5}$'),
  city text check (city is null or length(city) <= 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Always assign the reference number on insert and never let it change.
create function private.players_assign_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
begin
  if tg_op = 'INSERT' then
    base := nextval('private.player_reference_seq')::text;
    new.reference_number := base || private.fi_reference_check_digit(base)::text;
  else
    new.reference_number := old.reference_number;
  end if;
  return new;
end;
$$;

create trigger players_assign_reference
  before insert or update on public.players
  for each row execute function private.players_assign_reference();

create trigger players_set_updated_at
  before update on public.players
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Monthly subscriptions
-- ---------------------------------------------------------------------------

create type public.subscription_status as enum ('active', 'paused', 'ended');

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  amount numeric(10, 2) not null check (amount > 0),
  status public.subscription_status not null default 'active',
  -- First month that is charged (always the 1st of a month).
  start_month date not null default private.current_month()
    check (extract(day from start_month) = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function private.set_updated_at();

create table public.subscription_members (
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete restrict,
  added_at timestamptz not null default now(),
  primary key (subscription_id, player_id)
);

create index subscription_members_player_id_idx on public.subscription_members (player_id);

-- ---------------------------------------------------------------------------
-- Charges: what a player owes the club (monthly fees and one-off charges)
-- ---------------------------------------------------------------------------

create table public.player_charges (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete restrict,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  -- For monthly fees: the month charged (1st of the month).
  charge_month date check (charge_month is null or extract(day from charge_month) = 1),
  amount numeric(10, 2) not null check (amount > 0),
  description text not null check (length(trim(description)) between 1 and 200),
  created_at timestamptz not null default now(),
  -- A subscription charges each player at most once per month.
  unique (player_id, subscription_id, charge_month)
);

create index player_charges_player_id_idx on public.player_charges (player_id);
create index player_charges_subscription_id_idx on public.player_charges (subscription_id);

-- Charges every member of every active subscription for the given month.
-- Safe to run repeatedly: existing charges are skipped. The admin pages run it
-- for the current month when they load. It runs with the caller's rights, so
-- RLS still decides who can insert.
create function public.generate_subscription_charges(p_month date default null)
returns integer
language plpgsql
security invoker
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
    and p.is_active
  on conflict (player_id, subscription_id, charge_month) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

revoke all on function public.generate_subscription_charges(date) from public, anon;
grant execute on function public.generate_subscription_charges(date) to authenticated;

-- ---------------------------------------------------------------------------
-- Player payments and loans
-- ---------------------------------------------------------------------------

create type public.player_transaction_kind as enum (
  'monthly_payment',  -- player paid a monthly fee
  'one_time_payment', -- player paid something else
  'loan',             -- player lent money to the club
  'loan_repayment'    -- club paid a loan back to the player
);

create table public.player_transactions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete restrict,
  kind public.player_transaction_kind not null,
  amount numeric(10, 2) not null check (amount > 0),
  paid_on date not null default (now() at time zone 'Europe/Helsinki')::date,
  -- For monthly payments: which month it covers.
  for_month date check (for_month is null or extract(day from for_month) = 1),
  note text check (note is null or length(note) <= 500),
  created_at timestamptz not null default now()
);

create index player_transactions_player_id_idx on public.player_transactions (player_id);
create index player_transactions_paid_on_idx on public.player_transactions (paid_on);

-- One row per player: totals for the payment tab. owes < 0 means credit.
create view public.player_balances
with (security_invoker = true)
as
select
  p.id as player_id,
  coalesce(c.charged, 0)::numeric(12, 2) as total_charged,
  coalesce(t.paid, 0)::numeric(12, 2) as total_paid,
  coalesce(t.loaned, 0)::numeric(12, 2) as total_loaned,
  coalesce(t.loan_repaid, 0)::numeric(12, 2) as total_loan_repaid,
  (coalesce(t.loaned, 0) - coalesce(t.loan_repaid, 0))::numeric(12, 2) as loan_outstanding,
  (coalesce(c.charged, 0) - coalesce(t.paid, 0))::numeric(12, 2) as owes
from public.players p
left join (
  select player_id, sum(amount) as charged
  from public.player_charges
  group by player_id
) c on c.player_id = p.id
left join (
  select player_id,
         sum(amount) filter (where kind in ('monthly_payment', 'one_time_payment')) as paid,
         sum(amount) filter (where kind = 'loan') as loaned,
         sum(amount) filter (where kind = 'loan_repayment') as loan_repaid
  from public.player_transactions
  group by player_id
) t on t.player_id = p.id;

-- ---------------------------------------------------------------------------
-- Access: super admins only
-- ---------------------------------------------------------------------------

alter table public.players enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_members enable row level security;
alter table public.player_charges enable row level security;
alter table public.player_transactions enable row level security;

revoke all on table
  public.players, public.subscriptions, public.subscription_members,
  public.player_charges, public.player_transactions, public.player_balances
from public, anon, authenticated;

grant select, insert, delete on table public.players to authenticated;
-- Everything except id, reference_number and created_at can be edited.
grant update (first_name, last_name, email, phone, whatsapp, suomi_sports_id, ssn,
              address, postal_code, city, is_active)
  on table public.players to authenticated;
grant select, insert, update, delete on table
  public.subscriptions, public.subscription_members,
  public.player_charges, public.player_transactions
to authenticated;
grant select on table public.player_balances to authenticated;

create policy "Super admins manage players" on public.players
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage subscriptions" on public.subscriptions
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage subscription members" on public.subscription_members
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage player charges" on public.player_charges
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage player transactions" on public.player_transactions
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));
