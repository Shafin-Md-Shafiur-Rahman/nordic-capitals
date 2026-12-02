-- The sign-up form inserts players as the anon role, and the players table's
-- check constraints call these validators. They only check text formats and
-- read no data. The private schema is not exposed through the API.
grant usage on schema private to anon;
grant execute on function private.is_valid_fi_reference(text), private.is_valid_hetu(text),
  private.fi_reference_check_digit(text) to anon;
