-- rls_auto_enable is an event trigger helper; nobody should call it through /rest/v1/rpc.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
