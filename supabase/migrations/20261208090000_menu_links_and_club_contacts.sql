-- 1. Menu links: admins add links (e.g. to an open form) to the website's
--    main menu, optionally highlighted with an animation.
-- 2. Club communication: an admin-only address book of contacts at other clubs.
-- 3. "Registration received" email says what happens next.

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

alter table public.admin_role_modules drop constraint admin_role_modules_module_check;
alter table public.admin_role_modules add constraint admin_role_modules_module_check
  check (module in (
    'dashboard', 'players', 'registrations', 'forms', 'club_contacts', 'notifications',
    'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins'
  ));

-- Roles that edit news can edit the menu too, to start with.
insert into public.admin_role_modules (role_id, module)
select role_id, 'menu_links' from public.admin_role_modules where module = 'news'
on conflict do nothing;

create or replace function public.my_modules()
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select m
  from unnest(array[
    'dashboard', 'players', 'registrations', 'forms', 'club_contacts', 'notifications',
    'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'menu_links',
    'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;

-- ---------------------------------------------------------------------------
-- Menu links
-- ---------------------------------------------------------------------------

create table public.site_menu_links (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(btrim(label)) between 1 and 40),
  -- A page on this site ("/forms/winter-camp") or a full https:// address.
  url text not null check (
    char_length(url) <= 500
    and (url ~ '^/[^/]' or url = '/' or url ~ '^https://[^\s]+$')
  ),
  new_tab boolean not null default false,
  -- Shown with an animated highlight in the menu.
  highlight boolean not null default false,
  is_visible boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.site_menu_links enable row level security;
revoke all on table public.site_menu_links from public, anon, authenticated;
grant select on table public.site_menu_links to anon, authenticated;
grant insert, update, delete on table public.site_menu_links to authenticated;

create policy "Anyone reads visible menu links" on public.site_menu_links
  for select to anon, authenticated using (is_visible);
create policy "Menu admins manage menu links" on public.site_menu_links
  for all to authenticated
  using ((select private.can_access('menu_links')))
  with check ((select private.can_access('menu_links')));

-- ---------------------------------------------------------------------------
-- Club communication
-- ---------------------------------------------------------------------------

create table public.club_contacts (
  id uuid primary key default gen_random_uuid(),
  club_name text check (club_name is null or char_length(club_name) <= 150),
  role text check (role is null or char_length(role) <= 100),
  person_name text check (person_name is null or char_length(person_name) <= 150),
  phone text check (phone is null or char_length(phone) <= 40),
  whatsapp text check (whatsapp is null or char_length(whatsapp) <= 40),
  whatsapp_same_as_phone boolean not null default false,
  email text check (email is null or (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  facebook_id text check (facebook_id is null or char_length(facebook_id) <= 300),
  club_facebook text check (club_facebook is null or char_length(club_facebook) <= 300),
  club_website text check (club_website is null or char_length(club_website) <= 300),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Every field is optional, but an empty card is no use.
  check (coalesce(club_name, person_name, phone, whatsapp, email, facebook_id,
                  club_facebook, club_website, notes) is not null)
);
create index club_contacts_club_name_idx on public.club_contacts (lower(club_name));

create trigger club_contacts_set_updated_at
  before update on public.club_contacts
  for each row execute function private.set_updated_at();

alter table public.club_contacts enable row level security;
revoke all on table public.club_contacts from public, anon, authenticated;
grant select, insert, update, delete on table public.club_contacts to authenticated;

create policy "Club communication admins manage contacts" on public.club_contacts
  for all to authenticated
  using ((select private.can_access('club_contacts')))
  with check ((select private.can_access('club_contacts')));

-- ---------------------------------------------------------------------------
-- "Registration received" email
-- ---------------------------------------------------------------------------

update public.message_templates
set
  body = replace(
    body,
    'Our club management will review your details and get back to you.',
    'Once an admin approves it, you''ll get a link to set up your player account, where you can see your payments and submit expenses.'),
  body_html = replace(
    body_html,
    'Our club management will review your submitted details and get back to you with an update regarding your registration.',
    'Once an admin approves it, you''ll get a link to set up your player account, where you can see your payments and submit expenses.')
where channel = 'email' and purpose = 'registration_received';

-- Form subtitles can have formatting and line breaks now: room for the marks.
alter table public.forms drop constraint forms_subtitle_check;
alter table public.forms add constraint forms_subtitle_check
  check (subtitle is null or char_length(subtitle) <= 1000);
