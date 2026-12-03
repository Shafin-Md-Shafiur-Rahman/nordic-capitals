-- Custom admin roles: the super admin creates named roles (e.g. "Treasurer")
-- and ticks which dashboard modules each role can use. Every admin account is
-- given one role. Super admins still use everything.
--
-- An admin without a role (none today) falls back to the old shared switches
-- in role_module_access, so nothing breaks while roles are being set up.

create table public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create unique index admin_roles_name_key on public.admin_roles (lower(btrim(name)));

create table public.admin_role_modules (
  role_id uuid not null references public.admin_roles (id) on delete cascade,
  module text not null check (module in (
    'dashboard', 'players', 'subscriptions', 'finance', 'reports',
    'registrations', 'expense_claims', 'notifications', 'site_content'
  )),
  primary key (role_id, module)
);

-- A role in use can't be deleted: move its admins to another role first.
alter table public.user_roles
  add column admin_role_id uuid references public.admin_roles (id) on delete restrict;

create index user_roles_admin_role_id_idx on public.user_roles (admin_role_id);

-- Start with an "Admin" role holding today's admin switches.
with r as (
  insert into public.admin_roles (name) values ('Admin') returning id
)
insert into public.admin_role_modules (role_id, module)
select r.id, m.module
from r, public.role_module_access m
where m.role = 'admin' and m.allowed;

update public.user_roles
set admin_role_id = (select id from public.admin_roles where name = 'Admin')
where role = 'admin' and admin_role_id is null;

-- True when the signed-in user may use the module.
create or replace function private.can_access(p_module text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    where r.user_id = (select auth.uid())
      and r.is_active
      and (
        r.role = 'super_admin'
        or (
          r.role = 'admin' and r.admin_role_id is not null
          and exists (
            select 1 from public.admin_role_modules m
            where m.role_id = r.admin_role_id and m.module = p_module
          )
        )
        or (
          r.admin_role_id is null and r.role in ('admin', 'player')
          and exists (
            select 1 from public.role_module_access m
            where m.role = r.role and m.module = p_module and m.allowed
          )
        )
      )
  )
  or (
    -- An admin who is also a player gets the player modules players have.
    p_module in ('my_profile', 'my_payments', 'submit_expenses')
    and exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.is_active and r.role = 'admin'
    )
    and exists (select 1 from public.players p where p.user_id = (select auth.uid()))
    and exists (
      select 1 from public.role_module_access m
      where m.role = 'player' and m.module = p_module and m.allowed
    )
  );
$$;

-- The modules the signed-in user may use, for the menus.
create function public.my_modules()
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select m
  from unnest(array[
    'dashboard', 'players', 'subscriptions', 'finance', 'reports',
    'registrations', 'expense_claims', 'notifications', 'site_content',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;

revoke all on function public.my_modules() from public, anon;
grant execute on function public.my_modules() to authenticated;

alter table public.admin_roles enable row level security;
alter table public.admin_role_modules enable row level security;
revoke all on table public.admin_roles, public.admin_role_modules from public, anon, authenticated;
grant select, insert, update, delete on table public.admin_roles, public.admin_role_modules
  to authenticated;
grant select, insert, update, delete on table public.admin_roles, public.admin_role_modules
  to service_role;

create policy "Admins read admin roles" on public.admin_roles
  for select to authenticated using ((select private.is_admin()));
create policy "Super admins manage admin roles" on public.admin_roles
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Admins read admin role modules" on public.admin_role_modules
  for select to authenticated using ((select private.is_admin()));
create policy "Super admins manage admin role modules" on public.admin_role_modules
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));
