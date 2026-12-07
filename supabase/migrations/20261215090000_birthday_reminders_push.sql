-- 1. Birthday reminders: the day before a player's birthday, every management
--    member (except the birthday person) gets an email.
-- 2. Push notifications to installed apps / browsers (Web Push).

alter table public.birthday_settings
  add column remind_management boolean not null default true;

create table public.birthday_reminders (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  birthday date not null,
  recipient_email text not null,
  recipient_name text,
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  attempts integer not null default 1,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (player_id, birthday, recipient_email)
);
alter table public.birthday_reminders enable row level security;
revoke all on table public.birthday_reminders from public, anon, authenticated;
grant select on table public.birthday_reminders to authenticated;
create policy "Birthday admins read reminders" on public.birthday_reminders
  for select to authenticated using ((select private.can_access('birthdays')));

insert into public.message_templates (channel, purpose, name, subject, body, body_html)
values (
  'email',
  'birthday_reminder',
  'Birthday reminder (management)',
  'Tomorrow is {{player_name}}''s birthday 🎂',
  $txt$Hi {{first_name}},

A reminder: tomorrow, {{birthday_date}}, is {{player_name}}'s birthday. They turn {{turning}}.

Don't forget to wish them a happy birthday!

Nordic Capitals$txt$,
  $html$<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;color:#1e293b;border:1px solid #e8edf3;border-radius:8px;overflow:hidden;">
  <div style="background:#011555;padding:22px 24px;text-align:center;">
    <img src="https://ypzbrtutofcjfzwzosoi.supabase.co/storage/v1/object/public/club-assets/logo-1796177416061.png" alt="Nordic Capitals" width="80" style="display:block;width:80px;height:auto;margin:0 auto 10px;border:0;">
    <h1 style="font-size:21px;font-weight:800;letter-spacing:1.2px;color:#ffffff;margin:0;">NORDIC CAPITALS</h1>
  </div>
  <div style="padding:30px 28px;text-align:center;">
    <p style="font-size:40px;line-height:1;margin:0 0 12px;">🎂</p>
    <p style="font-size:16px;margin:0 0 12px;text-align:left;">Hi {{first_name}},</p>
    <p style="font-size:15px;line-height:1.7;color:#475569;margin:0 0 18px;text-align:left;">A reminder for the board: tomorrow is a birthday in the club.</p>
    <div style="border:1px solid #e8edf3;border-top:4px solid #D4AF37;border-radius:8px;padding:18px 20px;margin:0 0 20px;">
      <h2 style="font-size:22px;line-height:1.3;color:#071B45;margin:0 0 6px;">{{player_name}}</h2>
      <p style="font-size:15px;color:#475569;margin:0;">{{birthday_date}} · turns {{turning}}</p>
    </div>
    <p style="font-size:15px;line-height:1.7;color:#475569;margin:0 0 20px;">Don't forget to wish them a happy birthday!</p>
    <p style="font-size:14px;color:#475569;margin:0;">Best regards,<br><strong style="color:#071B45;">Nordic Capitals</strong></p>
  </div>
  <div style="background:#011555;padding:16px 20px;text-align:center;">
    <p style="font-size:12px;font-weight:bold;letter-spacing:1.5px;color:#ffffff;margin:0;">NORDIC CAPITALS</p>
  </div>
</div>$html$
)
on conflict (channel, purpose) do nothing;

-- Push subscriptions: one per browser/app install, owned by the signed-in user.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 2000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (user_agent is null or char_length(user_agent) <= 500),
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);
create index push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on table public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
create policy "Users manage their push subscriptions" on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- The public half of the push key; the email function creates the pair on first use.
create function public.push_public_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select value from private.app_secrets where name = 'vapid_public';
$$;
grant execute on function public.push_public_key() to anon, authenticated;

-- For the email function (service role only): read and create the key pair.
create function public.push_keys()
returns table (public_key text, private_key text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select value from private.app_secrets where name = 'vapid_public'),
    (select value from private.app_secrets where name = 'vapid_private');
$$;
revoke all on function public.push_keys() from public, anon, authenticated;
grant execute on function public.push_keys() to service_role;

create function public.save_push_keys(p_public text, p_private text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.app_secrets (name, value)
  values ('vapid_public', p_public), ('vapid_private', p_private)
  on conflict (name) do nothing;
$$;
revoke all on function public.save_push_keys(text, text) from public, anon, authenticated;
grant execute on function public.save_push_keys(text, text) to service_role;

-- Users (with an active role) allowed to use a module, for notifications.
create function public.users_with_module(p_module text)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ur.user_id from public.user_roles ur
  where ur.is_active and public.user_can_access(ur.user_id, p_module);
$$;
revoke all on function public.users_with_module(text) from public, anon, authenticated;
grant execute on function public.users_with_module(text) to service_role;

-- A new contact message notifies the admins who read the inbox.
create function private.contact_message_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://ypzbrtutofcjfzwzosoi.supabase.co/functions/v1/send-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_IzOvjcMC5JF8kNqOg55XeQ_vIA11H4n',
      'Authorization', 'Bearer sb_publishable_IzOvjcMC5JF8kNqOg55XeQ_vIA11H4n',
      'x-cron-secret', (select value from private.app_secrets where name = 'cron')
    ),
    body := jsonb_build_object('action', 'contact_push', 'messageId', new.id)
  );
  return new;
exception when others then
  -- Never block the message because the notification couldn't be queued.
  return new;
end;
$$;
create trigger contact_messages_push
  after insert on public.contact_messages
  for each row execute function private.contact_message_push();
