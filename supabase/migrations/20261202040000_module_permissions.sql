-- Module permissions: the super admin decides which parts of the dashboard
-- admins can use, and which parts of the player portal players can use.
--
-- Active super admins can always use everything. Admins, club, payment
-- account and permissions stay super-admin only and are not listed here.
--
-- The database enforces this, not just the menu: the day-to-day policies are
-- changed in place (no drop) to check private.can_access(<module>).

create table public.role_module_access (
  role public.app_role not null check (role in ('admin', 'player')),
  module text not null check (module in (
    -- dashboard modules (admins)
    'dashboard', 'players', 'subscriptions', 'finance', 'reports',
    'registrations', 'expense_claims', 'notifications', 'site_content',
    -- portal modules (players)
    'my_profile', 'my_payments', 'submit_expenses'
  )),
  allowed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (role, module)
);

create trigger role_module_access_set_updated_at
  before update on public.role_module_access
  for each row execute function private.set_updated_at();

-- Defaults: admins get every dashboard module, players get the portal.
insert into public.role_module_access (role, module, allowed) values
  ('admin', 'dashboard', true),
  ('admin', 'players', true),
  ('admin', 'subscriptions', true),
  ('admin', 'finance', true),
  ('admin', 'reports', true),
  ('admin', 'registrations', true),
  ('admin', 'expense_claims', true),
  ('admin', 'notifications', true),
  ('admin', 'site_content', true),
  ('player', 'my_profile', true),
  ('player', 'my_payments', true),
  ('player', 'submit_expenses', true);

-- True when the signed-in user may use the module.
create function private.can_access(p_module text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    left join public.role_module_access m
      on m.role = r.role and m.module = p_module
    where r.user_id = (select auth.uid())
      and r.is_active
      and (r.role = 'super_admin' or coalesce(m.allowed, false))
  );
$$;

-- Any active account (super admin, admin or player).
create function private.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and is_active
  );
$$;

revoke all on function private.can_access(text), private.is_member() from public, anon;
grant execute on function private.can_access(text), private.is_member() to authenticated;

alter table public.role_module_access enable row level security;
revoke all on table public.role_module_access from public, anon, authenticated;
grant select on table public.role_module_access to authenticated;
grant update (allowed) on table public.role_module_access to authenticated;

-- Everyone signed in can see the switches (the menus need them).
create policy "Members read module access" on public.role_module_access
  for select to authenticated
  using ((select private.is_member()));

create policy "Super admins change module access" on public.role_module_access
  for update to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

-- ---------------------------------------------------------------------------
-- Day-to-day tables: check the module instead of "any admin".
-- ---------------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('players', 'players'),
      ('player_charges', 'players'),
      ('player_transactions', 'players'),
      ('subscriptions', 'subscriptions'),
      ('subscription_members', 'subscriptions'),
      ('income_categories', 'finance'),
      ('expense_categories', 'finance'),
      ('incomes', 'finance'),
      ('expenses', 'finance'),
      ('instalment_plans', 'finance'),
      ('instalments', 'finance'),
      ('message_templates', 'notifications')
    ) as v(table_name, module)
  loop
    execute format(
      'alter policy %I on public.%I using ((select private.can_access(%L)))
         with check ((select private.can_access(%L)))',
      'Admins manage ' || replace(t.table_name, '_', ' '), t.table_name, t.module, t.module
    );
  end loop;
end;
$$;

-- Read-only access that other modules need.

-- Player names and subscriptions show up on most admin pages.
create policy "Admins read players" on public.players
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read subscriptions" on public.subscriptions
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read subscription members" on public.subscription_members
  for select to authenticated using ((select private.is_admin()));

-- The due report reads balances (charges and payments) and the templates.
create policy "Reports read player charges" on public.player_charges
  for select to authenticated using ((select private.can_access('reports')));
create policy "Reports read player transactions" on public.player_transactions
  for select to authenticated using ((select private.can_access('reports')));
create policy "Reports read message templates" on public.message_templates
  for select to authenticated using ((select private.can_access('reports')));

-- The dashboard shows income and expense totals.
create policy "Dashboard reads incomes" on public.incomes
  for select to authenticated using ((select private.can_access('dashboard')));
create policy "Dashboard reads expenses" on public.expenses
  for select to authenticated using ((select private.can_access('dashboard')));
create policy "Dashboard reads instalment plans" on public.instalment_plans
  for select to authenticated using ((select private.can_access('dashboard')));
create policy "Dashboard reads instalments" on public.instalments
  for select to authenticated using ((select private.can_access('dashboard')));
create policy "Dashboard reads player transactions" on public.player_transactions
  for select to authenticated using ((select private.can_access('dashboard')));
create policy "Dashboard reads expense categories" on public.expense_categories
  for select to authenticated using ((select private.can_access('dashboard')));
create policy "Dashboard reads income categories" on public.income_categories
  for select to authenticated using ((select private.can_access('dashboard')));

-- Expense category names are needed by players submitting a claim.
create policy "Members read expense categories" on public.expense_categories
  for select to authenticated using ((select private.is_member()));
