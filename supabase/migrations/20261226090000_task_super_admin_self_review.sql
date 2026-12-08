-- Work to do: a super admin on a task may review (and finish) it themselves;
-- other admins on a task can only submit it.

create or replace function private.work_tasks_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if new.status in ('received', 'finished', 'open')
     and private.is_task_member(new.id)
     and not private.is_super_admin() then
    raise exception 'You''re on this task, so someone else has to review it'
      using errcode = '42501';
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
