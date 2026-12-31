-- The club's Holvi bank balance, shown on the admin Financial page. A daily
-- scheduled task (midnight Helsinki time) reads it from Holvi and writes it
-- here through the Supabase management API; nothing in the app writes it.
create table public.bank_balance (
  id smallint primary key default 1 check (id = 1),
  account_name text not null,
  iban text,
  amount numeric(12, 2) not null,
  currency text not null default 'EUR',
  fetched_at timestamptz not null default now()
);
alter table public.bank_balance enable row level security;
revoke all on public.bank_balance from anon, authenticated;
grant select on public.bank_balance to authenticated;
create policy "Finance admins read the bank balance"
  on public.bank_balance for select to authenticated
  using ((select private.can_access('finance')));
