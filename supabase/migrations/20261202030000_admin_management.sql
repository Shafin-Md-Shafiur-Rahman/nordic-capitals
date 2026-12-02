-- Admin management: admins can be switched off, and the "admin" role gets
-- access to the day-to-day pages.
--
-- Who can do what after this migration:
--   super_admin (active): everything, including managing admins, club
--                         branding and the payment account.
--   admin (active):       players, payments, subscriptions, finance and
--                         notification templates. Not admins, club or
--                         payment account settings.
--   inactive / no role:   nothing.
--
-- Adding admins and switching them on/off happens in the admin-users Edge
-- Function (it needs the service role to create accounts), never from the
-- browser directly. user_roles stays read-only for signed-in users.

alter table public.user_roles
  add column is_active boolean not null default true,
  add column updated_at timestamptz not null default now();

create trigger user_roles_set_updated_at
  before update on public.user_roles
  for each row execute function private.set_updated_at();

-- Only active super admins count from now on.
create or replace function private.is_super_admin()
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
      and is_active
  );
$$;

-- Active super admins and active admins.
create function private.is_admin()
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
      and role in ('super_admin', 'admin')
      and is_active
  );
$$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- Day-to-day tables: open them to admins as well as super admins.
-- The existing policies are changed in place (no drop) and renamed.
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('players', 'Super admins manage players'),
      ('subscriptions', 'Super admins manage subscriptions'),
      ('subscription_members', 'Super admins manage subscription members'),
      ('player_charges', 'Super admins manage player charges'),
      ('player_transactions', 'Super admins manage player transactions'),
      ('income_categories', 'Super admins manage income categories'),
      ('expense_categories', 'Super admins manage expense categories'),
      ('incomes', 'Super admins manage incomes'),
      ('expenses', 'Super admins manage expenses'),
      ('instalment_plans', 'Super admins manage instalment plans'),
      ('instalments', 'Super admins manage instalments'),
      ('message_templates', 'Super admins manage message templates')
    ) as v(table_name, old_policy)
  loop
    execute format(
      'alter policy %I on public.%I
         using ((select private.is_admin())) with check ((select private.is_admin()))',
      t.old_policy, t.table_name
    );
    execute format(
      'alter policy %I on public.%I rename to %I',
      t.old_policy, t.table_name, 'Admins manage ' || replace(t.table_name, '_', ' ')
    );
  end loop;
end;
$$;

-- club_settings holds the payment account and notification switches.
-- Super admins keep full access (existing policy); admins can also read it,
-- because payment reminders need the IBAN.
create policy "Admins read club settings" on public.club_settings
  for select to authenticated
  using ((select private.is_admin()));
