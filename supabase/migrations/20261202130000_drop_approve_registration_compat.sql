-- Both site builds now approve with one plan and a start month, so the
-- temporary list-of-subscriptions version is no longer needed.
drop function if exists public.approve_registration(uuid, uuid[]);
