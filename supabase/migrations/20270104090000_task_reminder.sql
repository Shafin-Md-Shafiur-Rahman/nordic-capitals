-- Email template for the "Send reminder" button on open tasks.
insert into public.message_templates (channel, purpose, name, subject, body, body_html)
values (
  'email',
  'work_task_reminder',
  'Task reminder',
  'Reminder: {{task_title}}',
  $txt$Hi {{first_name}},

A friendly reminder: this task is still waiting for you.

Task: {{task_title}}
Due date: {{task_due_date}}
{{task_members_line}}
When it's done, mark it done on your player page: {{portal_link}}

Nordic Capitals$txt$,
  $html$<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;color:#1e293b;border:1px solid #e8edf3;border-radius:8px;overflow:hidden;">
  <div style="background:#011555;padding:22px 24px;text-align:center;">
    <img src="https://ypzbrtutofcjfzwzosoi.supabase.co/storage/v1/object/public/club-assets/logo-1796177416061.png" alt="Nordic Capitals" width="80" style="display:block;width:80px;height:auto;margin:0 auto 10px;border:0;">
    <h1 style="font-size:21px;font-weight:800;letter-spacing:1.2px;color:#ffffff;margin:0;">NORDIC CAPITALS</h1>
  </div>
  <div style="padding:30px 28px;">
    <p style="font-size:16px;margin:0 0 12px;">Hi {{first_name}},</p>
    <p style="font-size:15px;line-height:1.7;color:#475569;margin:0 0 20px;">A friendly reminder: this task is still waiting for you.</p>
    <div style="border:1px solid #e8edf3;border-top:4px solid #D4AF37;border-radius:8px;padding:18px 20px;margin:0 0 22px;">
      <h2 style="font-size:20px;line-height:1.3;color:#071B45;margin:0 0 12px;">{{task_title}}</h2>
      <table style="font-size:14px;color:#475569;border-collapse:collapse;margin:0 0 12px;">
        <tr><td style="padding:3px 14px 3px 0;font-weight:bold;color:#071B45;">Type</td><td style="padding:3px 0;">{{task_type}}</td></tr>
        <tr><td style="padding:3px 14px 3px 0;font-weight:bold;color:#071B45;">Due date</td><td style="padding:3px 0;">{{task_due_date}}</td></tr>
        <tr><td style="padding:3px 14px 3px 0;font-weight:bold;color:#071B45;vertical-align:top;">Group members</td><td style="padding:3px 0;">{{task_members}}</td></tr>
      </table>
      <p style="font-size:15px;line-height:1.7;color:#1e293b;margin:0 0 14px;white-space:pre-wrap;">{{task_description}}</p>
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
