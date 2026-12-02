-- Temporary: the previous site build approves with a list of subscriptions.
-- Keeps it working until the new build (one plan + start month) is live.
-- No default on p_subscription_ids, so calls with only p_player_id use the new function.
create function public.approve_registration(p_player_id uuid, p_subscription_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.approve_registration(
    p_player_id,
    p_subscription_ids[1],
    private.current_month()
  );
end;
$$;

revoke all on function public.approve_registration(uuid, uuid[]) from public, anon;
grant execute on function public.approve_registration(uuid, uuid[]) to authenticated;
