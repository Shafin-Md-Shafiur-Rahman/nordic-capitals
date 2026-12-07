-- Work to do: a task can go to several people. "Individual" tasks are created
-- one per person; a "group" task is one task shared by its members, and any
-- member can mark it done for the group.

create table public.work_task_assignees (
  task_id uuid not null references public.work_tasks (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  -- Set when the person was chosen as a management member.
  management_member_id uuid references public.management_members (id) on delete set null,
  primary key (task_id, player_id)
);
create index work_task_assignees_player on public.work_task_assignees (player_id);

insert into public.work_task_assignees (task_id, player_id, management_member_id)
select id, assignee_player_id, management_member_id
from public.work_tasks
where assignee_player_id is not null
on conflict do nothing;

-- The old single-person columns stay for now (nullable) but are no longer used.
alter table public.work_tasks alter column assignee_player_id drop not null;
alter table public.work_tasks
  add column is_group boolean not null default false,
  add column done_by uuid references public.players (id) on delete set null;

create function private.is_task_member(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.work_task_assignees
    where task_id = p_task_id and player_id = private.my_player_id()
  );
$$;
revoke all on function private.is_task_member(uuid) from public, anon;
grant execute on function private.is_task_member(uuid) to authenticated;

alter table public.work_task_assignees enable row level security;
revoke all on table public.work_task_assignees from public, anon, authenticated;
grant select, insert, update, delete on table public.work_task_assignees to authenticated;
create policy "Task admins manage assignees" on public.work_task_assignees
  for all to authenticated
  using ((select private.can_access('tasks'))) with check ((select private.can_access('tasks')));
create policy "Players read their assignments" on public.work_task_assignees
  for select to authenticated
  using (player_id = (select private.my_player_id()));

drop policy "Players read their tasks" on public.work_tasks;
create policy "Players read their tasks" on public.work_tasks
  for select to authenticated
  using (private.is_task_member(id));

-- Any member marks the task done (or changes the note while it waits).
create or replace function public.complete_work_task(p_task_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if char_length(coalesce(p_note, '')) > 5000 then
    raise exception 'The note is too long' using errcode = '22023';
  end if;
  if not private.is_task_member(p_task_id) then
    raise exception 'That task was not found' using errcode = 'P0002';
  end if;
  update public.work_tasks
  set status = 'done',
      done_note = nullif(trim(p_note), ''),
      done_at = now(),
      done_by = private.my_player_id()
  where id = p_task_id and status in ('open', 'done');
  if not found then
    raise exception 'That task is already reviewed' using errcode = 'P0002';
  end if;
end;
$$;

-- A player's tasks with the names of everyone on them. Players see their own;
-- admins (for "View as player") see anyone's.
create function public.player_work_tasks(p_player_id uuid)
returns table (
  id uuid,
  title text,
  description text,
  due_date date,
  status text,
  is_group boolean,
  done_note text,
  done_at timestamptz,
  done_by_name text,
  members jsonb,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.title, t.description, t.due_date, t.status, t.is_group, t.done_note, t.done_at,
    (select d.first_name || ' ' || d.last_name from public.players d where d.id = t.done_by),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'player_id', p.id,
        'name', p.first_name || ' ' || p.last_name,
        'role', m.role
      ) order by p.first_name, p.last_name)
      from public.work_task_assignees a
      join public.players p on p.id = a.player_id
      left join public.management_members m on m.id = a.management_member_id
      where a.task_id = t.id
    ), '[]'::jsonb),
    t.created_at
  from public.work_tasks t
  where exists (
      select 1 from public.work_task_assignees a
      where a.task_id = t.id and a.player_id = p_player_id
    )
    and (p_player_id = private.my_player_id() or private.is_admin())
  order by t.created_at desc;
$$;
revoke all on function public.player_work_tasks(uuid) from public, anon;
grant execute on function public.player_work_tasks(uuid) to authenticated;

insert into public.message_templates (channel, purpose, name, subject, body, body_html)
values (
  'email',
  'work_task_assigned',
  'Task assigned',
  'New task for you: {{task_title}}',
  $txt$Hi {{first_name}},

You have a new task from Nordic Capitals.

Task: {{task_title}}
Type: {{task_type}}
Due date: {{task_due_date}}
{{task_members_line}}
{{task_description}}

See it and mark it done on your player page: {{portal_link}}

Nordic Capitals$txt$,
  $html$<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;color:#1e293b;border:1px solid #e8edf3;border-radius:8px;overflow:hidden;">
  <div style="background:#011555;padding:22px 24px;text-align:center;">
    <img src="https://ypzbrtutofcjfzwzosoi.supabase.co/storage/v1/object/public/club-assets/logo-1796177416061.png" alt="Nordic Capitals" width="80" style="display:block;width:80px;height:auto;margin:0 auto 10px;border:0;">
    <h1 style="font-size:21px;font-weight:800;letter-spacing:1.2px;color:#ffffff;margin:0;">NORDIC CAPITALS</h1>
  </div>
  <div style="padding:30px 28px;">
    <p style="font-size:16px;margin:0 0 12px;">Hi {{first_name}},</p>
    <p style="font-size:15px;line-height:1.7;color:#475569;margin:0 0 20px;">You have a new task from Nordic Capitals.</p>
    <div style="border:1px solid #e8edf3;border-top:4px solid #D4AF37;border-radius:8px;padding:18px 20px;margin:0 0 22px;">
      <h2 style="font-size:20px;line-height:1.3;color:#071B45;margin:0 0 12px;">{{task_title}}</h2>
      <table style="font-size:14px;color:#475569;border-collapse:collapse;margin:0 0 12px;">
        <tr><td style="padding:3px 14px 3px 0;font-weight:bold;color:#071B45;">Type</td><td style="padding:3px 0;">{{task_type}}</td></tr>
        <tr><td style="padding:3px 14px 3px 0;font-weight:bold;color:#071B45;">Due date</td><td style="padding:3px 0;">{{task_due_date}}</td></tr>
        <tr><td style="padding:3px 14px 3px 0;font-weight:bold;color:#071B45;vertical-align:top;">Group members</td><td style="padding:3px 0;">{{task_members}}</td></tr>
      </table>
      <p style="font-size:15px;line-height:1.7;color:#1e293b;margin:0;white-space:pre-wrap;">{{task_description}}</p>
    </div>
    <p style="text-align:center;margin:0 0 22px;"><a href="{{portal_link}}" style="display:inline-block;background:#011555;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 26px;border-radius:6px;">Open my player page</a></p>
    <p style="font-size:14px;color:#475569;margin:0;">When it's done, mark it done there and add a note for the board.<br><br>Best regards,<br><strong style="color:#071B45;">Nordic Capitals</strong></p>
  </div>
  <div style="background:#011555;padding:16px 20px;text-align:center;">
    <p style="font-size:12px;font-weight:bold;letter-spacing:1.5px;color:#ffffff;margin:0;">NORDIC CAPITALS</p>
  </div>
</div>$html$
)
on conflict (channel, purpose) do nothing;
