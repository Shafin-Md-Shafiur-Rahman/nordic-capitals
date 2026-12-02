-- Player expense claims: a player who paid for something for the club submits
-- the receipt. An admin with the "expense_claims" module pays them back, adds
-- the payment receipt and marks it paid, which also records a club expense.

create type public.expense_claim_status as enum ('pending', 'paid', 'rejected');

create table public.expense_claims (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 150),
  category_id uuid not null references public.expense_categories (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  spent_on date not null,
  -- Files in the private expense-receipts bucket.
  receipt_path text not null check (receipt_path ~ '^claims/[0-9a-f-]{36}/[a-z0-9_.-]{1,120}$'),
  status public.expense_claim_status not null default 'pending',
  paid_on date,
  payment_receipt_path text
    check (payment_receipt_path is null or payment_receipt_path ~ '^payments/[a-z0-9_.-]{1,120}$'),
  expense_id uuid unique references public.expenses (id) on delete set null,
  admin_note text check (admin_note is null or length(admin_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'paid' or paid_on is not null)
);

create index expense_claims_player_id_idx on public.expense_claims (player_id);
create index expense_claims_status_idx on public.expense_claims (status);
create index expense_claims_category_id_idx on public.expense_claims (category_id);

create trigger expense_claims_set_updated_at before update on public.expense_claims
  for each row execute function private.set_updated_at();

alter table public.expense_claims enable row level security;
revoke all on table public.expense_claims from public, anon, authenticated;
grant select on table public.expense_claims to authenticated;
grant insert (player_id, title, category_id, amount, spent_on, receipt_path)
  on table public.expense_claims to authenticated;
-- Admins can only reject or add a note directly; paying goes through the function.
grant update (status, admin_note) on table public.expense_claims to authenticated;
grant delete on table public.expense_claims to authenticated;

create policy "Players submit their own claims" on public.expense_claims
  for insert to authenticated
  with check (
    player_id = (select private.my_player_id())
    and (select private.can_access('submit_expenses'))
    and status = 'pending'
    and receipt_path like 'claims/' || (select auth.uid())::text || '/%'
  );

create policy "Players read their own claims" on public.expense_claims
  for select to authenticated
  using (player_id = (select private.my_player_id()));

create policy "Players delete their own pending claims" on public.expense_claims
  for delete to authenticated
  using (player_id = (select private.my_player_id()) and status = 'pending');

create policy "Claim admins read claims" on public.expense_claims
  for select to authenticated using ((select private.can_access('expense_claims')));

create policy "Claim admins reject claims" on public.expense_claims
  for update to authenticated
  using ((select private.can_access('expense_claims')) and status = 'pending')
  with check ((select private.can_access('expense_claims')) and status in ('pending', 'rejected'));

-- Marks a pending claim paid and records the club expense in one go.
create function public.pay_expense_claim(
  p_claim_id uuid,
  p_paid_on date,
  p_payment_receipt_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  claim public.expense_claims;
  player_name text;
  new_expense_id uuid;
begin
  if not private.can_access('expense_claims') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select * into claim from public.expense_claims where id = p_claim_id for update;
  if not found or claim.status <> 'pending' then
    raise exception 'That claim was not found or is not pending' using errcode = 'P0002';
  end if;

  select trim(first_name) || ' ' || trim(last_name) into player_name
  from public.players where id = claim.player_id;

  insert into public.expenses (category_id, amount, spent_on, description)
  values (claim.category_id, claim.amount, coalesce(p_paid_on, claim.spent_on),
          left(claim.title || ' (paid back to ' || player_name || ')', 500))
  returning id into new_expense_id;

  update public.expense_claims
  set status = 'paid',
      paid_on = coalesce(p_paid_on, (now() at time zone 'Europe/Helsinki')::date),
      payment_receipt_path = p_payment_receipt_path,
      expense_id = new_expense_id
  where id = p_claim_id;

  return new_expense_id;
end;
$$;

revoke all on function public.pay_expense_claim(uuid, date, text) from public, anon;
grant execute on function public.pay_expense_claim(uuid, date, text) to authenticated;

-- Private receipts. Players add and read files in their own folder
-- (claims/<their user id>/); claim admins read everything and add payment
-- receipts under payments/.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('expense-receipts', 'expense-receipts', false, 5242880,
   array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

create policy "Players upload their own receipts" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'expense-receipts'
    and (select private.can_access('submit_expenses'))
    and name like 'claims/' || (select auth.uid())::text || '/%');
create policy "Players read their own receipts" on storage.objects
  for select to authenticated
  using (bucket_id = 'expense-receipts'
    and name like 'claims/' || (select auth.uid())::text || '/%');
create policy "Claim admins read receipts" on storage.objects
  for select to authenticated
  using (bucket_id = 'expense-receipts' and (select private.can_access('expense_claims')));
create policy "Claim admins upload payment receipts" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'expense-receipts'
    and (select private.can_access('expense_claims'))
    and name like 'payments/%');
