-- Club payment account, notification switches and message templates.
-- Super admins only. Nothing is sent yet: sending needs an email / WhatsApp
-- provider, which is a later step.

-- Exactly one row (id = 1).
create table public.club_settings (
  id smallint primary key default 1 check (id = 1),
  account_name text check (account_name is null or length(account_name) <= 100),
  iban text check (iban is null or private.is_valid_iban(iban)),
  bic text check (bic is null or bic ~ '^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$'),
  email_notifications_enabled boolean not null default false,
  whatsapp_notifications_enabled boolean not null default false,
  -- Day of the month payment reminders go out, once sending is set up.
  reminder_day integer not null default 5 check (reminder_day between 1 and 28),
  updated_at timestamptz not null default now()
);

create trigger club_settings_set_updated_at
  before update on public.club_settings
  for each row execute function private.set_updated_at();

insert into public.club_settings (id) values (1);

create type public.notification_channel as enum ('email', 'whatsapp');

create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  channel public.notification_channel not null,
  purpose text not null default 'payment_reminder' check (purpose ~ '^[a-z_]{1,50}$'),
  -- Email only.
  subject text check (subject is null or length(subject) <= 200),
  body text not null check (length(body) between 1 and 5000),
  updated_at timestamptz not null default now(),
  unique (channel, purpose),
  check (channel = 'email' or subject is null)
);

create trigger message_templates_set_updated_at
  before update on public.message_templates
  for each row execute function private.set_updated_at();

insert into public.message_templates (channel, purpose, subject, body) values
  ('email', 'payment_reminder', 'Nordic Capitals: payment reminder',
   E'Hi {{first_name}},\n\nThis is a reminder that you have {{amount_due}} to pay to Nordic Capitals.\n\nAccount: {{account_name}}\nIBAN: {{iban}}\nBIC: {{bic}}\nReference: {{reference_number}}\n\nThanks!\nNordic Capitals'),
  ('whatsapp', 'payment_reminder', null,
   E'Hi {{first_name}}, you have {{amount_due}} to pay to Nordic Capitals. IBAN {{iban}}, reference {{reference_number}}. Thanks!');

-- Access: super admins only.
alter table public.club_settings enable row level security;
alter table public.message_templates enable row level security;

revoke all on table public.club_settings, public.message_templates
from public, anon, authenticated;

grant select on table public.club_settings, public.message_templates to authenticated;
grant update (account_name, iban, bic, email_notifications_enabled,
              whatsapp_notifications_enabled, reminder_day)
  on table public.club_settings to authenticated;
grant update (subject, body) on table public.message_templates to authenticated;

create policy "Super admins manage club settings" on public.club_settings
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Super admins manage message templates" on public.message_templates
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));
