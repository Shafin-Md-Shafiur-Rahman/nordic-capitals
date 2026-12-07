-- 1. Inactive players: unpaid charges don't count; what they paid still does.
-- 2. Birthdays: super admins can delete sent-wish records; birthday admins
--    can set a player's birthday.
-- 3. Contact form on the website, with an inbox and replies for admins.
-- 4. Work to do: admins give tasks to players (and management linked to a
--    player); the player marks them done with a note; admins review them.

-- ---------------------------------------------------------------------------
-- 1. Inactive players
-- ---------------------------------------------------------------------------

-- For an inactive player, charges count only as far as they were paid, so
-- they owe nothing more (a credit from paying ahead stays).
create or replace view public.player_balances with (security_invoker = true) as
select p.id as player_id,
  (case when p.is_active then coalesce(c.charged, 0)
        else least(coalesce(c.charged, 0), coalesce(t.paid, 0)) end)::numeric(12,2) as total_charged,
  coalesce(t.paid, 0)::numeric(12,2) as total_paid,
  coalesce(t.loaned, 0)::numeric(12,2) as total_loaned,
  coalesce(t.loan_repaid, 0)::numeric(12,2) as total_loan_repaid,
  (coalesce(t.loaned, 0) - coalesce(t.loan_repaid, 0))::numeric(12,2) as loan_outstanding,
  ((case when p.is_active then coalesce(c.charged, 0)
         else least(coalesce(c.charged, 0), coalesce(t.paid, 0)) end)
    - coalesce(t.paid, 0))::numeric(12,2) as owes
from public.players p
left join (
  select player_id, sum(amount) as charged from public.player_charges group by player_id
) c on c.player_id = p.id
left join (
  select player_id,
    sum(amount) filter (where kind in ('monthly_payment', 'one_time_payment')) as paid,
    sum(amount) filter (where kind = 'loan') as loaned,
    sum(amount) filter (where kind = 'loan_repayment') as loan_repaid
  from public.player_transactions group by player_id
) t on t.player_id = p.id;

-- Year by year the same way.
create or replace view public.player_year_balances with (security_invoker = true) as
WITH events AS (
         SELECT player_charges.player_id,
            (EXTRACT(year FROM COALESCE(player_charges.charge_month, ((player_charges.created_at AT TIME ZONE 'Europe/Helsinki'::text))::date)))::integer AS year,
            'charge'::text AS kind,
            player_charges.amount
           FROM player_charges
        UNION ALL
         SELECT player_transactions.player_id,
            (EXTRACT(year FROM player_transactions.paid_on))::integer AS "extract",
            (player_transactions.kind)::text AS kind,
            player_transactions.amount
           FROM player_transactions
        ), activity AS (
         SELECT events.player_id,
            events.year,
            COALESCE(sum(events.amount) FILTER (WHERE (events.kind = 'charge'::text)), (0)::numeric) AS charges,
            COALESCE(sum(events.amount) FILTER (WHERE (events.kind = ANY (ARRAY['monthly_payment'::text, 'one_time_payment'::text]))), (0)::numeric) AS payments,
            COALESCE(sum(events.amount) FILTER (WHERE (events.kind = 'loan'::text)), (0)::numeric) AS loans,
            COALESCE(sum(events.amount) FILTER (WHERE (events.kind = 'loan_repayment'::text)), (0)::numeric) AS repayments
           FROM events
          GROUP BY events.player_id, events.year
        ), years AS (
         SELECT activity.player_id,
            activity.year
           FROM activity
        UNION
         SELECT balance_carryovers.player_id,
            (balance_carryovers.from_year + 1)
           FROM balance_carryovers
        UNION
         SELECT balance_carryovers.player_id,
            balance_carryovers.from_year
           FROM balance_carryovers
        )
 SELECT y.player_id,
    y.year,
    (COALESCE(CASE WHEN pl.is_active THEN a.charges ELSE LEAST(a.charges, a.payments) END, (0)::numeric))::numeric(12,2) AS charges,
    (COALESCE(a.payments, (0)::numeric))::numeric(12,2) AS payments,
    (COALESCE(a.loans, (0)::numeric))::numeric(12,2) AS loans,
    (COALESCE(a.repayments, (0)::numeric))::numeric(12,2) AS repayments,
    (COALESCE(cin.amount, (0)::numeric))::numeric(12,2) AS carried_in,
    cin.id AS carried_in_id,
    (((((COALESCE(cin.amount, (0)::numeric) + COALESCE(a.payments, (0)::numeric)) + COALESCE(a.loans, (0)::numeric)) - COALESCE(a.repayments, (0)::numeric)) - COALESCE(CASE WHEN pl.is_active THEN a.charges ELSE LEAST(a.charges, a.payments) END, (0)::numeric)))::numeric(12,2) AS balance,
    cout.amount AS carried_out,
    cout.id AS carried_out_id,
    ((((((COALESCE(cin.amount, (0)::numeric) + COALESCE(a.payments, (0)::numeric)) + COALESCE(a.loans, (0)::numeric)) - COALESCE(a.repayments, (0)::numeric)) - COALESCE(CASE WHEN pl.is_active THEN a.charges ELSE LEAST(a.charges, a.payments) END, (0)::numeric)) - COALESCE(cout.amount, (0)::numeric)))::numeric(12,2) AS open_balance
   FROM ((((years y
     LEFT JOIN players pl ON ((pl.id = y.player_id)))
     LEFT JOIN activity a ON (((a.player_id = y.player_id) AND (a.year = y.year))))
     LEFT JOIN balance_carryovers cin ON (((cin.player_id = y.player_id) AND ((cin.from_year + 1) = y.year))))
     LEFT JOIN balance_carryovers cout ON (((cout.player_id = y.player_id) AND (cout.from_year = y.year))));

-- ---------------------------------------------------------------------------
-- 2. Birthdays
-- ---------------------------------------------------------------------------

grant delete on table public.birthday_wishes to authenticated;
create policy "Super admins delete wishes" on public.birthday_wishes
  for delete to authenticated using ((select private.is_super_admin()));

-- A date sets the birthday by hand; null takes it from the personal code again.
create function public.set_player_birthday(p_player_id uuid, p_date date)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  result date;
begin
  if not (private.can_access('birthdays') or private.can_access('players')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.players
  set birth_date_manual = p_date is not null, date_of_birth = p_date
  where id = p_player_id
  returning date_of_birth into result;
  if not found then
    raise exception 'That player was not found' using errcode = 'P0002';
  end if;
  return result;
end;
$$;
revoke all on function public.set_player_birthday(uuid, date) from public, anon;
grant execute on function public.set_player_birthday(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Permissions for 3 and 4
-- ---------------------------------------------------------------------------

alter table public.admin_role_modules drop constraint admin_role_modules_module_check;
alter table public.admin_role_modules add constraint admin_role_modules_module_check
  check (module in (
    'dashboard', 'players', 'registrations', 'forms', 'club_contacts', 'birthdays',
    'communication', 'inbox', 'tasks', 'notifications',
    'payment_record', 'reports', 'year_end', 'finance', 'budget', 'expense_claims',
    'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins'
  ));

insert into public.admin_role_modules (role_id, module)
select role_id, m from public.admin_role_modules, unnest(array['inbox', 'tasks']) as m
where module = 'notifications'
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
    'communication', 'inbox', 'tasks', 'notifications',
    'payment_record', 'reports', 'year_end', 'finance', 'budget', 'expense_claims',
    'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;

-- ---------------------------------------------------------------------------
-- 3. Contact form
-- ---------------------------------------------------------------------------

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  subject text check (subject is null or char_length(subject) <= 200),
  message text not null check (char_length(message) between 1 and 5000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index contact_messages_created_at on public.contact_messages (created_at desc);
alter table public.contact_messages enable row level security;
revoke all on table public.contact_messages from public, anon, authenticated;
grant select, delete on table public.contact_messages to authenticated;
grant update (read_at) on table public.contact_messages to authenticated;
create policy "Inbox admins read messages" on public.contact_messages
  for select to authenticated using ((select private.can_access('inbox')));
create policy "Inbox admins mark messages" on public.contact_messages
  for update to authenticated
  using ((select private.can_access('inbox'))) with check ((select private.can_access('inbox')));
create policy "Inbox admins delete messages" on public.contact_messages
  for delete to authenticated using ((select private.can_access('inbox')));

create table public.contact_replies (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.contact_messages (id) on delete cascade,
  body text not null,
  sent_by uuid references auth.users (id) on delete set null,
  sent_by_email text,
  created_at timestamptz not null default now()
);
alter table public.contact_replies enable row level security;
revoke all on table public.contact_replies from public, anon, authenticated;
grant select on table public.contact_replies to authenticated;
create policy "Inbox admins read replies" on public.contact_replies
  for select to authenticated using ((select private.can_access('inbox')));

-- The website sends messages through this. At most 3 an hour from one
-- address and 30 an hour in all, to keep spam down.
create function public.submit_contact_message(
  p_name text, p_email text, p_phone text, p_subject text, p_message text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if (select count(*) from public.contact_messages
      where lower(email) = lower(trim(p_email)) and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.contact_messages
      where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many messages. Try again later.' using errcode = 'P0001';
  end if;
  insert into public.contact_messages (name, email, phone, subject, message)
  values (trim(p_name), trim(p_email), nullif(trim(p_phone), ''), nullif(trim(p_subject), ''),
          trim(p_message))
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.submit_contact_message(text, text, text, text, text) from public;
grant execute on function public.submit_contact_message(text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Work to do
-- ---------------------------------------------------------------------------

create table public.work_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  description text check (description is null or char_length(description) <= 5000),
  assignee_player_id uuid not null references public.players (id) on delete cascade,
  -- Set when the task was given to someone as a management member.
  management_member_id uuid references public.management_members (id) on delete set null,
  due_date date,
  status text not null default 'open' check (status in ('open', 'done', 'received', 'finished')),
  done_note text check (done_note is null or char_length(done_note) <= 5000),
  done_at timestamptz,
  reviewed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index work_tasks_assignee on public.work_tasks (assignee_player_id);
create trigger work_tasks_set_updated_at before update on public.work_tasks
  for each row execute function private.set_updated_at();

alter table public.work_tasks enable row level security;
revoke all on table public.work_tasks from public, anon, authenticated;
grant select, insert, update, delete on table public.work_tasks to authenticated;
create policy "Task admins manage tasks" on public.work_tasks
  for all to authenticated
  using ((select private.can_access('tasks'))) with check ((select private.can_access('tasks')));
create policy "Players read their tasks" on public.work_tasks
  for select to authenticated
  using (assignee_player_id = (select private.my_player_id()));

-- The player marks their task done (or changes their note while it waits).
create function public.complete_work_task(p_task_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if char_length(coalesce(p_note, '')) > 5000 then
    raise exception 'The note is too long' using errcode = '22023';
  end if;
  update public.work_tasks
  set status = 'done', done_note = nullif(trim(p_note), ''), done_at = now()
  where id = p_task_id
    and assignee_player_id = private.my_player_id()
    and status in ('open', 'done');
  if not found then
    raise exception 'That task was not found or is already reviewed' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.complete_work_task(uuid, text) from public, anon;
grant execute on function public.complete_work_task(uuid, text) to authenticated;
