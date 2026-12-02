-- The Edge Functions use the service role. Updating players runs check
-- constraints that call private helpers (reference number, henkilötunnus), so the
-- service role needs to run them too. Without this, the functions couldn't link
-- sign-in accounts or record sent emails ("permission denied for function
-- is_valid_fi_reference").
grant usage on schema private to service_role;
grant execute on all functions in schema private to service_role;
