-- Work to do: any task admin can mark work received, but only a super admin
-- can mark it finished (or change it once finished). Who received or
-- finished it is kept and shown to admins.

alter table public.work_tasks
  add column received_at timestamptz,
  add column received_by uuid,
  add column received_by_name text,
  add column finished_at timestamptz,
  add column finished_by_name text;

create function private.my_display_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.first_name || ' ' || p.last_name from public.players p
     where p.user_id = auth.uid() limit 1),
    (select u.email::text from auth.users u where u.id = auth.uid())
  );
$$;
revoke all on function private.my_display_name() from public, anon;
grant execute on function private.my_display_name() to authenticated;

create function private.work_tasks_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if (new.status = 'finished' or old.status = 'finished') and not private.is_super_admin() then
    raise exception 'Only a super admin can mark work finished or change finished work'
      using errcode = '42501';
  end if;
  if new.status = 'received' then
    new.received_at := now();
    new.received_by := auth.uid();
    new.received_by_name := private.my_display_name();
  elsif new.status = 'finished' then
    new.finished_at := now();
    new.finished_by_name := private.my_display_name();
  elsif new.status in ('open', 'done') then
    -- Reopened or sent back: the earlier review no longer applies.
    new.received_at := null;
    new.received_by := null;
    new.received_by_name := null;
    new.finished_at := null;
    new.finished_by_name := null;
  end if;
  return new;
end;
$$;
create trigger work_tasks_review
  before update of status on public.work_tasks
  for each row execute function private.work_tasks_review();
