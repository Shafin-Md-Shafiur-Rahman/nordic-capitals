-- One permission per dashboard menu item, so a role can be given any part of
-- the dashboard, including the parts that used to be super-admin only
-- (Club, Payment account, Media partners, Sponsorship, Permissions, Admins).
-- Super admins still use everything.
--
-- "site_content" is split into its five menus. The database still accepts the
-- old module names: can_access('site_content') is true with any of the five,
-- and can_access('players') is true with Players or Year-end balances (that page
-- reads and writes player balances).

alter table public.admin_role_modules drop constraint admin_role_modules_module_check;

-- Existing roles keep what they had.
insert into public.admin_role_modules (role_id, module)
select role_id, m
from public.admin_role_modules,
     unnest(array['management', 'matches', 'news', 'achievements', 'home_pictures']) as m
where module = 'site_content'
on conflict do nothing;
insert into public.admin_role_modules (role_id, module)
select role_id, 'year_end' from public.admin_role_modules where module = 'players'
on conflict do nothing;
delete from public.admin_role_modules where module = 'site_content';

alter table public.admin_role_modules add constraint admin_role_modules_module_check
  check (module in (
    'dashboard', 'players', 'registrations', 'notifications',
    'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins'
  ));

-- The rule for any user; Edge Functions (service role) use it for the caller.
create function public.user_can_access(p_user uuid, p_module text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    where r.user_id = p_user
      and r.is_active
      and (
        r.role = 'super_admin'
        or (
          r.role = 'admin' and r.admin_role_id is not null
          and exists (
            select 1 from public.admin_role_modules m
            where m.role_id = r.admin_role_id
              and (
                m.module = p_module
                or (p_module = 'site_content'
                    and m.module in ('management', 'matches', 'news', 'achievements', 'home_pictures'))
                or (p_module = 'players' and m.module = 'year_end')
              )
          )
        )
        or (
          r.admin_role_id is null and r.role in ('admin', 'player')
          and exists (
            select 1 from public.role_module_access m
            where m.role = r.role and m.module = p_module and m.allowed
          )
        )
      )
  )
  or (
    -- An admin who is also a player gets the player modules players have.
    p_module in ('my_profile', 'my_payments', 'submit_expenses')
    and exists (
      select 1 from public.user_roles r
      where r.user_id = p_user and r.is_active and r.role = 'admin'
    )
    and exists (select 1 from public.players p where p.user_id = p_user)
    and exists (
      select 1 from public.role_module_access m
      where m.role = 'player' and m.module = p_module and m.allowed
    )
  );
$$;

revoke all on function public.user_can_access(uuid, text) from public, anon, authenticated;
grant execute on function public.user_can_access(uuid, text) to service_role;

create or replace function private.can_access(p_module text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.user_can_access((select auth.uid()), p_module);
$$;

create or replace function public.my_modules()
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select m
  from unnest(array[
    'dashboard', 'players', 'registrations', 'notifications',
    'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;

-- Each website menu checks its own permission.
alter policy "Site content admins manage achievements" on public.achievements
  using ((select private.can_access('achievements')))
  with check ((select private.can_access('achievements')));
alter policy "Site content admins add events" on public.events
  with check ((select private.can_access('matches')));
alter policy "Site content admins edit events" on public.events
  using ((select private.can_access('matches')))
  with check ((select private.can_access('matches')));
alter policy "Site content admins remove events" on public.events
  using ((select private.can_access('matches')));
alter policy "Site content admins manage home pictures" on public.home_pictures
  using ((select private.can_access('home_pictures')))
  with check ((select private.can_access('home_pictures')));
alter policy "Site content admins add management" on public.management_members
  with check ((select private.can_access('management')));
alter policy "Site content admins edit management" on public.management_members
  using ((select private.can_access('management')))
  with check ((select private.can_access('management')));
alter policy "Site content admins remove management" on public.management_members
  using ((select private.can_access('management')));
alter policy "Site content admins manage news" on public.news_posts
  using ((select private.can_access('news')))
  with check ((select private.can_access('news')));

-- Menus that were super-admin only.
alter policy "Super admins add media partners" on public.media_partners
  with check ((select private.can_access('partners')));
alter policy "Super admins edit media partners" on public.media_partners
  using ((select private.can_access('partners')))
  with check ((select private.can_access('partners')));
alter policy "Super admins remove media partners" on public.media_partners
  using ((select private.can_access('partners')));

alter policy "Super admins add sponsors" on public.sponsors
  with check ((select private.can_access('sponsors')));
alter policy "Super admins edit sponsors" on public.sponsors
  using ((select private.can_access('sponsors')))
  with check ((select private.can_access('sponsors')));
alter policy "Super admins remove sponsors" on public.sponsors
  using ((select private.can_access('sponsors')));

alter policy "Super admins update the club profile" on public.club_profile
  using ((select private.can_access('club')))
  with check ((select private.can_access('club')));
alter policy "Super admins upload club assets" on storage.objects
  with check (bucket_id = 'club-assets' and (select private.can_access('club')));
alter policy "Super admins replace club assets" on storage.objects
  using (bucket_id = 'club-assets' and (select private.can_access('club')))
  with check (bucket_id = 'club-assets' and (select private.can_access('club')));
alter policy "Super admins delete club assets" on storage.objects
  using (bucket_id = 'club-assets' and (select private.can_access('club')));
alter policy "Super admins list club assets" on storage.objects
  using (bucket_id = 'club-assets' and (select private.can_access('club')));

alter policy "Super admins manage club settings" on public.club_settings
  using ((select private.can_access('payment_account')))
  with check ((select private.can_access('payment_account')));

alter policy "Super admins change module access" on public.role_module_access
  using ((select private.can_access('permissions')))
  with check ((select private.can_access('permissions')));

alter policy "Super admins manage admin roles" on public.admin_roles
  using ((select private.can_access('admins')))
  with check ((select private.can_access('admins')));
alter policy "Super admins manage admin role modules" on public.admin_role_modules
  using ((select private.can_access('admins')))
  with check ((select private.can_access('admins')));

-- Website pictures (news, home pictures, partner and sponsor logos).
alter policy "Site content admins upload site media" on storage.objects
  with check (bucket_id = 'site-media' and (
    (select private.can_access('site_content'))
    or (select private.can_access('partners'))
    or (select private.can_access('sponsors'))));
alter policy "Site content admins replace site media" on storage.objects
  using (bucket_id = 'site-media' and (
    (select private.can_access('site_content'))
    or (select private.can_access('partners'))
    or (select private.can_access('sponsors'))))
  with check (bucket_id = 'site-media' and (
    (select private.can_access('site_content'))
    or (select private.can_access('partners'))
    or (select private.can_access('sponsors'))));
alter policy "Site content admins delete site media" on storage.objects
  using (bucket_id = 'site-media' and (
    (select private.can_access('site_content'))
    or (select private.can_access('partners'))
    or (select private.can_access('sponsors'))));
alter policy "Site content admins list site media" on storage.objects
  using (bucket_id = 'site-media' and (
    (select private.can_access('site_content'))
    or (select private.can_access('partners'))
    or (select private.can_access('sponsors'))));
