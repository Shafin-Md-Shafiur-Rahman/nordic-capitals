-- 1. An admin can also be a player: their admin account is linked to a player
--    (players.user_id) and keeps its admin role. On the player page they get
--    the same player modules as players (as switched on under Permissions).
-- 2. "Sign-in link" email template, sent after approval with {{sign_in_link}}.

create or replace function private.can_access(p_module text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    left join public.role_module_access m
      on m.role = r.role and m.module = p_module
    where r.user_id = (select auth.uid())
      and r.is_active
      and (r.role = 'super_admin' or coalesce(m.allowed, false))
  )
  or (
    p_module in ('my_profile', 'my_payments', 'submit_expenses')
    and exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.is_active and r.role = 'admin'
    )
    and exists (select 1 from public.players p where p.user_id = (select auth.uid()))
    and exists (
      select 1 from public.role_module_access m
      where m.role = 'player' and m.module = p_module and m.allowed
    )
  );
$$;

insert into public.message_templates (channel, purpose, name, subject, body, body_html) values
  ('email', 'sign_in_link', 'Sign-in link', 'Your Nordic Capitals player page',
   E'Hi {{first_name}},\n\nYour player page is ready. Use this link to sign in and set your password:\n\n{{sign_in_link}}\n\nThe link works once and expires after 24 hours. If it has expired, ask the club for a new one.\n\nNordic Capitals',
   $html$<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;color:#1e293b;border:1px solid #e8edf3;border-radius:8px;overflow:hidden;">
  <div style="background:#011555;padding:25px 24px;text-align:center;">
    <img src="https://ypzbrtutofcjfzwzosoi.supabase.co/storage/v1/object/public/club-assets/logo-1796177416061.png" alt="Nordic Capitals" width="95" style="display:block;width:95px;height:auto;margin:0 auto 12px;border:0;">
    <h1 style="font-size:23px;font-weight:800;letter-spacing:1.2px;color:#ffffff;margin:0;">NORDIC CAPITALS</h1>
  </div>
  <div style="padding:32px 28px;">
    <h2 style="font-size:25px;line-height:1.3;color:#071B45;margin:0 0 22px;">Your player page is ready</h2>
    <p style="font-size:15px;line-height:1.7;margin:0 0 15px;">Hi {{first_name}},</p>
    <p style="font-size:15px;line-height:1.8;color:#475569;margin:0 0 22px;">Use the button below to sign in for the first time and set your password. On your player page you can see your payments and submit expense claims.</p>
    <p style="margin:0 0 22px;"><a href="{{sign_in_link}}" style="display:inline-block;background:#071B45;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:6px;">Sign in to my player page</a></p>
    <p style="font-size:13px;line-height:1.7;color:#64748b;margin:0;">The link works once and expires after 24 hours. If it has expired, ask the club for a new one.</p>
  </div>
  <div style="background:#011555;padding:19px 20px;text-align:center;">
    <p style="font-size:12px;font-weight:bold;letter-spacing:1.5px;color:#ffffff;margin:0;">NORDIC CAPITALS</p>
  </div>
</div>$html$)
on conflict (channel, purpose) do nothing;
