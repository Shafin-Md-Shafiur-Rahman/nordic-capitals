-- When the "Registration received" email went to a new registration, so it
-- is sent at most once. Set by the send-email Edge Function.
alter table public.players add column registration_email_sent_at timestamptz;
