-- Work to do: an admin can send finished work back for rework with feedback.
-- Each time is kept as history, with the note the person had written.

create table public.work_task_reworks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.work_tasks (id) on delete cascade,
  note text not null check (char_length(note) between 1 and 5000),
  previous_note text,
  previous_done_at timestamptz,
  previous_done_by uuid references public.players (id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index work_task_reworks_task on public.work_task_reworks (task_id, created_at);

alter table public.work_task_reworks enable row level security;
revoke all on table public.work_task_reworks from public, anon, authenticated;
grant select, delete on table public.work_task_reworks to authenticated;
create policy "Task admins read reworks" on public.work_task_reworks
  for select to authenticated using ((select private.can_access('tasks')));
create policy "Task admins delete reworks" on public.work_task_reworks
  for delete to authenticated using ((select private.can_access('tasks')));
create policy "Players read their reworks" on public.work_task_reworks
  for select to authenticated using (private.is_task_member(task_id));

-- Sends the task back to "To do" with the feedback.
create function public.request_work_task_rework(p_task_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.work_tasks;
begin
  if not private.can_access('tasks') then
    raise exception 'You don''t have permission to do that' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_note, ''))) = 0 then
    raise exception 'Write what needs to be redone' using errcode = '22023';
  end if;
  if char_length(p_note) > 5000 then
    raise exception 'The note is too long' using errcode = '22023';
  end if;
  select * into t from public.work_tasks where id = p_task_id for update;
  if not found then
    raise exception 'That task was not found' using errcode = 'P0002';
  end if;
  if t.status = 'open' then
    raise exception 'That task isn''t marked done yet' using errcode = '22023';
  end if;
  insert into public.work_task_reworks (task_id, note, previous_note, previous_done_at, previous_done_by)
  values (t.id, trim(p_note), t.done_note, t.done_at, t.done_by);
  update public.work_tasks
  set status = 'open', done_note = null, done_at = null, done_by = null, reviewed_at = null
  where id = t.id;
end;
$$;
revoke all on function public.request_work_task_rework(uuid, text) from public, anon;
grant execute on function public.request_work_task_rework(uuid, text) to authenticated;

-- The player's list now carries the rework history too.
drop function public.player_work_tasks(uuid);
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
  reworks jsonb,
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
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'note', r.note,
        'previous_note', r.previous_note,
        'previous_done_at', r.previous_done_at,
        'created_at', r.created_at
      ) order by r.created_at desc)
      from public.work_task_reworks r
      where r.task_id = t.id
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
  'work_task_rework',
  'Task needs rework',
  'Rework needed: {{task_title}}',
  $txt$Hi {{first_name}},

The board has looked at your work on this task and asked for some rework.

Task: {{task_title}}
Due date: {{task_due_date}}
{{task_members_line}}
Feedback from the board:
{{rework_note}}

See it and mark it done again on your player page: {{portal_link}}

Nordic Capitals$txt$,
  $html$<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;color:#1e293b;border:1px solid #e8edf3;border-radius:8px;overflow:hidden;">
  <div style="background:#011555;padding:22px 24px;text-align:center;">
    <img src="https://ypzbrtutofcjfzwzosoi.supabase.co/storage/v1/object/public/club-assets/logo-1796177416061.png" alt="Nordic Capitals" width="80" style="display:block;width:80px;height:auto;margin:0 auto 10px;border:0;">
    <h1 style="font-size:21px;font-weight:800;letter-spacing:1.2px;color:#ffffff;margin:0;">NORDIC CAPITALS</h1>
  </div>
  <div style="padding:30px 28px;">
    <p style="font-size:16px;margin:0 0 12px;">Hi {{first_name}},</p>
    <p style="font-size:15px;line-height:1.7;color:#475569;margin:0 0 20px;">The board has looked at your work on this task and asked for some rework.</p>
    <div style="border:1px solid #e8edf3;border-top:4px solid #D4AF37;border-radius:8px;padding:18px 20px;margin:0 0 22px;">
      <h2 style="font-size:20px;line-height:1.3;color:#071B45;margin:0 0 12px;">{{task_title}}</h2>
      <table style="font-size:14px;color:#475569;border-collapse:collapse;margin:0 0 12px;">
        <tr><td style="padding:3px 14px 3px 0;font-weight:bold;color:#071B45;">Type</td><td style="padding:3px 0;">{{task_type}}</td></tr>
        <tr><td style="padding:3px 14px 3px 0;font-weight:bold;color:#071B45;">Due date</td><td style="padding:3px 0;">{{task_due_date}}</td></tr>
        <tr><td style="padding:3px 14px 3px 0;font-weight:bold;color:#071B45;vertical-align:top;">Group members</td><td style="padding:3px 0;">{{task_members}}</td></tr>
      </table>
      <p style="font-size:15px;line-height:1.7;color:#1e293b;margin:0 0 14px;white-space:pre-wrap;">{{task_description}}</p>
      <div style="background:#fff7ed;border-left:4px solid #ea580c;border-radius:6px;padding:12px 14px;">
        <p style="font-size:13px;font-weight:bold;color:#9a3412;margin:0 0 4px;">Feedback from the board</p>
        <p style="font-size:15px;line-height:1.7;color:#1e293b;margin:0;white-space:pre-wrap;">{{rework_note}}</p>
      </div>
    </div>
    <p style="text-align:center;margin:0 0 22px;"><a href="{{portal_link}}" style="display:inline-block;background:#011555;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 26px;border-radius:6px;">Open my player page</a></p>
    <p style="font-size:14px;color:#475569;margin:0;">When the rework is done, mark it done again there and add a note for the board.<br><br>Best regards,<br><strong style="color:#071B45;">Nordic Capitals</strong></p>
  </div>
  <div style="background:#011555;padding:16px 20px;text-align:center;">
    <p style="font-size:12px;font-weight:bold;letter-spacing:1.5px;color:#ffffff;margin:0;">NORDIC CAPITALS</p>
  </div>
</div>$html$
)
on conflict (channel, purpose) do nothing;
