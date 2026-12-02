-- Each account has at most one role. Accounts without a row have no admin access.
-- Roles are assigned from the Supabase SQL editor or trusted server code only.

create type public.app_role as enum ('super_admin', 'admin', 'player');

create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now()
);

alter table public.user_roles enable row level security;

-- Remove Supabase's default grants, then allow signed-in users to read only.
revoke all on table public.user_roles from public, anon, authenticated;
grant select on table public.user_roles to authenticated;
grant select, insert, update, delete on table public.user_roles to service_role;

-- There are deliberately no insert, update or delete policies.
create policy "Users can read their own role"
  on public.user_roles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
