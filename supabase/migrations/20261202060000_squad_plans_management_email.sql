-- 1. Squad: only players with a playing role are listed.
-- 2. Subscriptions: one plan per player, each with its own first charged month.
-- 3. Management members can be linked to a player.
-- 4. Email: HTML templates and the sending provider (Gmail SMTP or Resend).

-- ---------------------------------------------------------------------------
-- 1. Squad
-- ---------------------------------------------------------------------------

create or replace function private.sync_public_squad()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.public_squad where player_id = old.id;
    return old;
  end if;

  if new.status = 'approved' and new.is_active and new.show_in_squad
     and new.playing_role is not null then
    insert into public.public_squad as s
      (player_id, display_name, playing_role, playing_style, is_wicketkeeper, leadership, photo_path)
    values
      (new.id, trim(new.first_name) || ' ' || trim(new.last_name), new.playing_role,
       new.playing_style, new.is_wicketkeeper, new.leadership, new.photo_path)
    on conflict (player_id) do update set
      display_name = excluded.display_name,
      playing_role = excluded.playing_role,
      playing_style = excluded.playing_style,
      is_wicketkeeper = excluded.is_wicketkeeper,
      leadership = excluded.leadership,
      photo_path = excluded.photo_path;
  else
    delete from public.public_squad where player_id = new.id;
  end if;
  return new;
end;
$$;

delete from public.public_squad where playing_role is null;

-- ---------------------------------------------------------------------------
-- 2. One subscription plan per player
-- ---------------------------------------------------------------------------

-- First month this player is charged on this plan (1st of the month).
alter table public.subscription_members add column start_month date;

update public.subscription_members m
set start_month = greatest(
  s.start_month,
  date_trunc('month', m.added_at at time zone 'Europe/Helsinki')::date
)
from public.subscriptions s
where s.id = m.subscription_id;

alter table public.subscription_members
  alter column start_month set not null,
  alter column start_month set default private.current_month(),
  add constraint subscription_members_start_month_check check (extract(day from start_month) = 1),
  add constraint subscription_members_one_plan unique (player_id);

drop index if exists public.subscription_members_player_id_idx;

-- Monthly run: charge each member from their own start month.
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
    and m.start_month <= target_month
    and p.is_active
  on conflict (player_id, subscription_id, charge_month) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

-- Puts a player on a plan (or takes them off with p_subscription_id null).
-- Switching plans keeps every earlier charge and payment; only the old plan's
-- charges from the new start month onwards are removed, so a month is never
-- charged twice. A start month in the past is charged up to this month.
-- Returns the number of charges added.
create function public.set_player_subscription(
  p_player_id uuid,
  p_subscription_id uuid,
  p_start_month date default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  first_month date := date_trunc('month', coalesce(p_start_month, private.current_month()))::date;
  old_plan uuid;
  plan public.subscriptions;
  added integer := 0;
begin
  if not (private.can_access('subscriptions') or private.can_access('registrations')) then
    raise exception 'Not allowed' using errcode = '42501';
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

  insert into public.subscription_members (subscription_id, player_id, start_month)
  values (p_subscription_id, p_player_id, first_month);

  if plan.status = 'active' then
    insert into public.player_charges (player_id, subscription_id, charge_month, amount, description)
    select p.id, plan.id, g.month::date, plan.amount,
           plan.name || ' ' || to_char(g.month, 'MM/YYYY')
    from public.players p
    cross join generate_series(
      greatest(first_month, plan.start_month), private.current_month(), interval '1 month'
    ) as g(month)
    where p.id = p_player_id and p.is_active
    on conflict (player_id, subscription_id, charge_month) do nothing;
    get diagnostics added = row_count;
  end if;
  return added;
end;
$$;

revoke all on function public.set_player_subscription(uuid, uuid, date) from public, anon;
grant execute on function public.set_player_subscription(uuid, uuid, date) to authenticated;

-- Approving now takes one plan and the month the player starts paying.
drop function public.approve_registration(uuid, uuid[]);

create function public.approve_registration(
  p_player_id uuid,
  p_subscription_id uuid default null,
  p_start_month date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_access('registrations') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  update public.players
  set status = 'approved', is_active = true
  where id = p_player_id and status <> 'approved';
  if not found then
    raise exception 'That registration was not found or is already approved' using errcode = 'P0002';
  end if;

  if p_subscription_id is not null then
    perform public.set_player_subscription(p_player_id, p_subscription_id, p_start_month);
  end if;
end;
$$;

revoke all on function public.approve_registration(uuid, uuid, date) from public, anon;
grant execute on function public.approve_registration(uuid, uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Management linked to a player
-- ---------------------------------------------------------------------------

alter table public.management_members
  add column player_id uuid unique references public.players (id) on delete set null;

-- ---------------------------------------------------------------------------
-- 4. Email templates and sending
-- ---------------------------------------------------------------------------

-- HTML version of each email. The plain body stays as the text fallback.
alter table public.message_templates
  add column name text check (name is null or length(trim(name)) between 1 and 100),
  add column body_html text check (body_html is null or length(body_html) <= 100000);

update public.message_templates set name = 'Payment reminder' where purpose = 'payment_reminder';

update public.message_templates
set body_html = $html$<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#0d1b33;max-width:560px">
  <p>Hi {{first_name}},</p>
  <p>This is a reminder that you have <strong>{{amount_due}}</strong> to pay to Nordic Capitals.</p>
  <table style="border-collapse:collapse;margin:16px 0">
    <tr><td style="padding:4px 16px 4px 0;color:#5b6577">Account</td><td>{{account_name}}</td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#5b6577">IBAN</td><td>{{iban}}</td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#5b6577">BIC</td><td>{{bic}}</td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#5b6577">Reference</td><td><strong>{{reference_number}}</strong></td></tr>
  </table>
  <p>Thanks!<br>Nordic Capitals</p>
</div>$html$
where channel = 'email' and purpose = 'payment_reminder';

insert into public.message_templates (channel, purpose, name, subject, body, body_html) values
  ('email', 'registration_received', 'Registration received',
   'Nordic Capitals: we got your registration',
   E'Hi {{first_name}},\n\nThanks for registering with Nordic Capitals. The club will review your details and get back to you.\n\nNordic Capitals',
   $html$<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#0d1b33;max-width:560px">
  <p>Hi {{first_name}},</p>
  <p>Thanks for registering with Nordic Capitals. The club will review your details and get back to you.</p>
  <p>Nordic Capitals</p>
</div>$html$),
  ('email', 'registration_approved', 'Registration approved',
   'Welcome to Nordic Capitals',
   E'Hi {{first_name}},\n\nYour registration has been approved. Welcome to the club!\n\nYour bank reference for payments is {{reference_number}}.\n\nNordic Capitals',
   $html$<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#0d1b33;max-width:560px">
  <p>Hi {{first_name}},</p>
  <p>Your registration has been approved. Welcome to the club!</p>
  <p>Your bank reference for payments is <strong>{{reference_number}}</strong>.</p>
  <p>Nordic Capitals</p>
</div>$html$)
on conflict (channel, purpose) do nothing;

grant insert (channel, purpose, name, subject, body, body_html),
      update (name, subject, body, body_html),
      delete
  on table public.message_templates to authenticated;

-- Which provider sends club email. Passwords and API keys are kept apart in
-- private.email_secrets, which no signed-in user can read.
create type public.email_provider as enum ('gmail', 'resend');

create table public.email_settings (
  id smallint primary key default 1 check (id = 1),
  provider public.email_provider,
  from_name text check (from_name is null or length(trim(from_name)) between 1 and 100),
  from_email text check (from_email is null or from_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  reply_to text check (reply_to is null or reply_to ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- Gmail account that signs in to smtp.gmail.com.
  gmail_user text check (gmail_user is null or gmail_user ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  gmail_password_set boolean not null default false,
  resend_api_key_set boolean not null default false,
  updated_at timestamptz not null default now()
);

create trigger email_settings_set_updated_at
  before update on public.email_settings
  for each row execute function private.set_updated_at();

insert into public.email_settings (id) values (1);

create table private.email_secrets (
  provider public.email_provider primary key,
  secret text not null check (length(secret) between 1 and 500),
  updated_at timestamptz not null default now()
);

revoke all on table private.email_secrets from public, anon, authenticated;

alter table public.email_settings enable row level security;
revoke all on table public.email_settings from public, anon, authenticated;
grant select on table public.email_settings to authenticated;
grant update (provider, from_name, from_email, reply_to, gmail_user)
  on table public.email_settings to authenticated;

create policy "Super admins manage email settings" on public.email_settings
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

-- Saves (or clears, with null) the Gmail app password or Resend API key.
create function public.set_email_secret(p_provider public.email_provider, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if p_secret is null or trim(p_secret) = '' then
    delete from private.email_secrets where provider = p_provider;
  else
    insert into private.email_secrets (provider, secret)
    values (p_provider, trim(p_secret))
    on conflict (provider) do update set secret = excluded.secret, updated_at = now();
  end if;

  update public.email_settings
  set gmail_password_set = exists (select 1 from private.email_secrets where provider = 'gmail'),
      resend_api_key_set = exists (select 1 from private.email_secrets where provider = 'resend')
  where id = 1;
end;
$$;

revoke all on function public.set_email_secret(public.email_provider, text) from public, anon;
grant execute on function public.set_email_secret(public.email_provider, text) to authenticated;

-- Read by the send-email Edge Function only (service role).
create function public.email_secret_for_sending(p_provider public.email_provider)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select secret from private.email_secrets where provider = p_provider;
$$;

revoke all on function public.email_secret_for_sending(public.email_provider)
  from public, anon, authenticated;
grant execute on function public.email_secret_for_sending(public.email_provider) to service_role;
