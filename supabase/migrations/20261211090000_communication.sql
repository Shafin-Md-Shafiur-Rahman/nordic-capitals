-- Communication: admins write an email (plain text or HTML) and send it to
-- players, admins and management, picked one by one or by group.

alter table public.admin_role_modules drop constraint admin_role_modules_module_check;
alter table public.admin_role_modules add constraint admin_role_modules_module_check
  check (module in (
    'dashboard', 'players', 'registrations', 'forms', 'club_contacts', 'birthdays',
    'communication', 'notifications',
    'payment_record', 'reports', 'year_end', 'finance', 'budget', 'expense_claims',
    'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins'
  ));

insert into public.admin_role_modules (role_id, module)
select role_id, 'communication' from public.admin_role_modules where module = 'notifications'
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
    'communication', 'notifications',
    'payment_record', 'reports', 'year_end', 'finance', 'budget', 'expense_claims',
    'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;

-- What was sent, by whom and to how many. The send-email function writes it.
create table public.communication_messages (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  format text not null check (format in ('plain', 'html')),
  body text not null,
  audience text not null,
  recipient_count integer not null default 0,
  sent integer not null default 0,
  failed jsonb not null default '[]'::jsonb,
  sent_by uuid references auth.users (id) on delete set null,
  sent_by_email text,
  created_at timestamptz not null default now()
);
alter table public.communication_messages enable row level security;
revoke all on table public.communication_messages from public, anon, authenticated;
grant select, delete on table public.communication_messages to authenticated;
create policy "Communication admins read sent messages" on public.communication_messages
  for select to authenticated using ((select private.can_access('communication')));
create policy "Communication admins delete sent messages" on public.communication_messages
  for delete to authenticated using ((select private.can_access('communication')));
