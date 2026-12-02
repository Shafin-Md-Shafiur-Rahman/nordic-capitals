-- Club income, expenses and instalment expenses. Super admins only.

create table public.income_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.incomes (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.income_categories (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  received_on date not null default (now() at time zone 'Europe/Helsinki')::date,
  description text check (description is null or length(description) <= 500),
  created_at timestamptz not null default now()
);

create index incomes_category_id_idx on public.incomes (category_id);
create index incomes_received_on_idx on public.incomes (received_on);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.expense_categories (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  spent_on date not null default (now() at time zone 'Europe/Helsinki')::date,
  description text check (description is null or length(description) <= 500),
  created_at timestamptz not null default now()
);

create index expenses_category_id_idx on public.expenses (category_id);
create index expenses_spent_on_idx on public.expenses (spent_on);

-- An expense paid in N monthly instalments. The instalment rows are created
-- automatically when the plan is inserted.
create table public.instalment_plans (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.expense_categories (id) on delete restrict,
  description text not null check (length(trim(description)) between 1 and 200),
  total_amount numeric(12, 2) not null check (total_amount > 0),
  instalment_count integer not null check (instalment_count between 1 and 120),
  -- Day of the month each instalment is due. 29–31 fall back to the last
  -- day in shorter months.
  due_day integer not null check (due_day between 1 and 31),
  start_month date not null check (extract(day from start_month) = 1),
  created_at timestamptz not null default now()
);

create index instalment_plans_category_id_idx on public.instalment_plans (category_id);

create table public.instalments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.instalment_plans (id) on delete cascade,
  instalment_number integer not null check (instalment_number >= 1),
  due_date date not null,
  amount numeric(12, 2) not null check (amount > 0),
  -- Null until it's marked paid. Paid instalments count as expenses on this date.
  paid_on date,
  unique (plan_id, instalment_number)
);

create index instalments_due_date_idx on public.instalments (due_date);
create index instalments_paid_on_idx on public.instalments (paid_on);

-- Splits the total into equal instalments; the last one takes the leftover cents.
-- security definer because signed-in users can't insert instalments directly;
-- only a super admin can insert the plan that fires it (RLS on instalment_plans).
create function private.instalment_plans_create_instalments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  each_amount numeric(12, 2) := trunc(new.total_amount / new.instalment_count, 2);
  month_start date;
  i integer;
begin
  for i in 1 .. new.instalment_count loop
    month_start := (new.start_month + make_interval(months => i - 1))::date;
    insert into public.instalments (plan_id, instalment_number, due_date, amount)
    values (
      new.id,
      i,
      least(
        month_start + (new.due_day - 1),
        (month_start + interval '1 month' - interval '1 day')::date
      ),
      case
        when i = new.instalment_count
          then new.total_amount - each_amount * (new.instalment_count - 1)
        else each_amount
      end
    );
  end loop;
  return new;
end;
$$;

create trigger instalment_plans_create_instalments
  after insert on public.instalment_plans
  for each row execute function private.instalment_plans_create_instalments();

-- Everything that counts as income, for the dashboard: income entries plus
-- player payments (loans are not income).
create view public.income_entries
with (security_invoker = true)
as
select i.id, 'income'::text as source, i.received_on as entry_date, i.amount,
       c.name as category, i.description
from public.incomes i
join public.income_categories c on c.id = i.category_id
union all
select t.id, 'player_payment', t.paid_on, t.amount, 'Player payments', t.note
from public.player_transactions t
where t.kind in ('monthly_payment', 'one_time_payment');

-- Everything that counts as an expense: expense entries plus paid instalments.
create view public.expense_entries
with (security_invoker = true)
as
select e.id, 'expense'::text as source, e.spent_on as entry_date, e.amount,
       c.name as category, e.description
from public.expenses e
join public.expense_categories c on c.id = e.category_id
union all
select i.id, 'instalment', i.paid_on, i.amount, c.name,
       p.description || ' (' || i.instalment_number || '/' || p.instalment_count || ')'
from public.instalments i
join public.instalment_plans p on p.id = i.plan_id
join public.expense_categories c on c.id = p.category_id
where i.paid_on is not null;

-- Access: super admins only.
alter table public.income_categories enable row level security;
alter table public.expense_categories enable row level security;
alter table public.incomes enable row level security;
alter table public.expenses enable row level security;
alter table public.instalment_plans enable row level security;
alter table public.instalments enable row level security;

revoke all on table
  public.income_categories, public.expense_categories, public.incomes, public.expenses,
  public.instalment_plans, public.instalments, public.income_entries, public.expense_entries
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.income_categories, public.expense_categories, public.incomes, public.expenses
to authenticated;
-- Amounts and dates of a plan are fixed once created; delete and re-add to change them.
grant select, insert, delete on table public.instalment_plans to authenticated;
grant update (description, category_id) on table public.instalment_plans to authenticated;
-- Instalments are created by the trigger; only the paid date can change.
grant select on table public.instalments to authenticated;
grant update (paid_on) on table public.instalments to authenticated;
grant select on table public.income_entries, public.expense_entries to authenticated;

create policy "Super admins manage income categories" on public.income_categories
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage expense categories" on public.expense_categories
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage incomes" on public.incomes
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage expenses" on public.expenses
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage instalment plans" on public.instalment_plans
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage instalments" on public.instalments
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

-- Starter categories; they can be renamed or removed in the dashboard.
insert into public.income_categories (name) values
  ('Sponsorship'), ('Grants'), ('Events'), ('Donations'), ('Other');

insert into public.expense_categories (name) values
  ('Field rent'), ('Equipment'), ('Travel'), ('Referees'), ('League fees'), ('Other');
