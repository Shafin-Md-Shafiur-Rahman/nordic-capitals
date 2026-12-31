-- The club's bank account for the player Payments page. Players can't read
-- club_settings (it holds admin settings too), so they get just these three.
create function public.club_payment_details()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'account_name', nullif(trim(account_name), ''),
    'iban', nullif(trim(iban), ''),
    'bic', nullif(trim(bic), ''))
  from public.club_settings
  where id = 1;
$$;
revoke all on function public.club_payment_details() from public, anon;
grant execute on function public.club_payment_details() to authenticated;
