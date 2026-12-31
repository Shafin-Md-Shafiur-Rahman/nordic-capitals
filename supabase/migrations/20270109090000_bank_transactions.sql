-- Holvi transactions of the club account, shown on the admin Financial page
-- (Bank transactions tab). The nightly scheduled task sends the balance and
-- recent transactions to private.import_bank_snapshot through the Supabase
-- management API; nothing in the app writes them.
create table public.bank_transactions (
  id uuid primary key, -- Holvi transaction uuid
  booked_on date not null,
  amount numeric(12, 2) not null, -- signed: + money in, - money out
  currency text not null default 'EUR',
  counterparty text,
  description text,
  reference text,
  imported_at timestamptz not null default now()
);
create index bank_transactions_booked_on on public.bank_transactions (booked_on desc);
alter table public.bank_transactions enable row level security;
revoke all on public.bank_transactions from anon, authenticated;
grant select on public.bank_transactions to authenticated;
create policy "Finance admins read bank transactions"
  on public.bank_transactions for select to authenticated
  using ((select private.can_access('finance')));

-- p: {"account_name","iban","balance":{"amount","currency"},
--     "transactions":[{"id","booked_on","amount","direction":"in"|"out",
--                      "currency","counterparty","description","reference"}]}
create function private.import_bank_snapshot(p jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  n int;
begin
  insert into public.bank_balance (id, account_name, iban, amount, currency, fetched_at)
  values (1, p->>'account_name', p->>'iban', (p#>>'{balance,amount}')::numeric,
          coalesce(p#>>'{balance,currency}', 'EUR'), now())
  on conflict (id) do update set
    account_name = excluded.account_name, iban = excluded.iban, amount = excluded.amount,
    currency = excluded.currency, fetched_at = excluded.fetched_at;

  insert into public.bank_transactions
    (id, booked_on, amount, currency, counterparty, description, reference)
  select (t->>'id')::uuid, (t->>'booked_on')::date,
         abs((t->>'amount')::numeric) * case when t->>'direction' = 'out' then -1 else 1 end,
         coalesce(t->>'currency', 'EUR'),
         nullif(trim(t->>'counterparty'), ''), nullif(trim(t->>'description'), ''),
         nullif(trim(t->>'reference'), '')
  from jsonb_array_elements(coalesce(p->'transactions', '[]')) t
  on conflict (id) do update set
    booked_on = excluded.booked_on, amount = excluded.amount, currency = excluded.currency,
    counterparty = excluded.counterparty, description = excluded.description,
    reference = excluded.reference;
  get diagnostics n = row_count;

  return jsonb_build_object('balance', (p#>>'{balance,amount}')::numeric, 'transactions', n);
end;
$$;
revoke all on function private.import_bank_snapshot(jsonb) from public, anon, authenticated;
