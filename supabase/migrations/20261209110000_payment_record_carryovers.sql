-- Payment record can mark a payment as towards a carried-forward balance.
create policy "Payment record reads balance carry-forwards" on public.balance_carryovers
  for select to authenticated using ((select private.can_access('payment_record')));
