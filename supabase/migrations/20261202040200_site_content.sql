-- Website content edited from the dashboard: management (board) members,
-- media partners and upcoming matches / tournaments. Everyone can read them.
--
--   management_members, events: admins with the "site_content" module edit.
--   media_partners:             super admins only.
-- Photos and logos go in the public site-media bucket.

create table public.management_members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  role text not null check (length(trim(role)) between 1 and 100),
  photo_path text check (photo_path is null or photo_path ~ '^[a-z0-9/_.-]{1,200}$'),
  facebook_url text check (facebook_url is null or facebook_url ~* '^https://([a-z0-9-]+\.)*(facebook\.com|fb\.com)/'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or phone ~ '^\+?[0-9 ]{5,20}$'),
  whatsapp text check (whatsapp is null or whatsapp ~ '^\+?[0-9 ]{5,20}$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.media_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  description text check (description is null or length(description) <= 150),
  logo_path text check (logo_path is null or logo_path ~ '^[a-z0-9/_.-]{1,200}$'),
  website_url text check (website_url is null or website_url ~* '^https?://'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create type public.event_kind as enum ('match', 'tournament');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  kind public.event_kind not null default 'match',
  name text not null check (length(trim(name)) between 1 and 150),
  starts_on date not null,
  ends_on date check (ends_on is null or ends_on >= starts_on),
  start_time time,
  location text check (location is null or length(location) <= 200),
  map_url text check (map_url is null or map_url ~* '^https://'),
  notes text check (notes is null or length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index events_starts_on_idx on public.events (starts_on);

create trigger management_members_set_updated_at before update on public.management_members
  for each row execute function private.set_updated_at();
create trigger media_partners_set_updated_at before update on public.media_partners
  for each row execute function private.set_updated_at();
create trigger events_set_updated_at before update on public.events
  for each row execute function private.set_updated_at();

alter table public.management_members enable row level security;
alter table public.media_partners enable row level security;
alter table public.events enable row level security;

revoke all on table public.management_members, public.media_partners, public.events
  from public, anon, authenticated;
grant select on table public.management_members, public.media_partners, public.events
  to anon, authenticated;
grant insert, update, delete on table public.management_members, public.media_partners, public.events
  to authenticated;

create policy "Anyone can read management" on public.management_members
  for select to anon, authenticated using (true);
create policy "Anyone can read media partners" on public.media_partners
  for select to anon, authenticated using (true);
create policy "Anyone can read events" on public.events
  for select to anon, authenticated using (true);

create policy "Site content admins add management" on public.management_members
  for insert to authenticated with check ((select private.can_access('site_content')));
create policy "Site content admins edit management" on public.management_members
  for update to authenticated
  using ((select private.can_access('site_content')))
  with check ((select private.can_access('site_content')));
create policy "Site content admins remove management" on public.management_members
  for delete to authenticated using ((select private.can_access('site_content')));

create policy "Site content admins add events" on public.events
  for insert to authenticated with check ((select private.can_access('site_content')));
create policy "Site content admins edit events" on public.events
  for update to authenticated
  using ((select private.can_access('site_content')))
  with check ((select private.can_access('site_content')));
create policy "Site content admins remove events" on public.events
  for delete to authenticated using ((select private.can_access('site_content')));

create policy "Super admins add media partners" on public.media_partners
  for insert to authenticated with check ((select private.is_super_admin()));
create policy "Super admins edit media partners" on public.media_partners
  for update to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));
create policy "Super admins remove media partners" on public.media_partners
  for delete to authenticated using ((select private.is_super_admin()));

-- Start with what the site shows today.
insert into public.media_partners (name, description, sort_order) values
  ('Somoy News TV', 'Official electronic media partner', 1),
  ('Daily Jugantor', 'Official multimedia partner', 2);

insert into public.management_members (name, role, sort_order) values
  ('Shafiur Rahaman Shafin', 'President', 1),
  ('Mohiuddin Modhu', 'Vice President, Admin', 2),
  ('Mahmudur Rahman Mehedi', 'Vice President, Cricket Operations', 3),
  ('Faysal Ahmmed Shakil', 'Vice President, Logistics', 4),
  ('Md Ahsan Khan Shanto', 'Vice President, Finance', 5),
  ('Md Jobaer Hossain Jobaer', 'Vice President, Discipline', 6),
  ('Md Santo Hossan', 'Captain', 7),
  ('Md Mahmudur Rahman', 'Vice-captain', 8),
  ('Mahbub Nabi Shakil', 'Club Manager', 9),
  ('Ashik E Alahi', 'Club Manager', 10),
  ('Mohammad Al Amin Hossain', 'Event Manager', 11),
  ('Md Abdullah Al Zayed', 'Event Manager', 12),
  ('Md Jobaer Hossain', 'Event Manager', 13),
  ('Hassan Aqib Sium', 'Adviser', 14);

-- Public bucket for management photos and partner logos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('site-media', 'site-media', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']);

create policy "Site content admins list site media" on storage.objects
  for select to authenticated
  using (bucket_id = 'site-media'
    and ((select private.can_access('site_content')) or (select private.is_super_admin())));
create policy "Site content admins upload site media" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-media'
    and ((select private.can_access('site_content')) or (select private.is_super_admin())));
create policy "Site content admins replace site media" on storage.objects
  for update to authenticated
  using (bucket_id = 'site-media'
    and ((select private.can_access('site_content')) or (select private.is_super_admin())))
  with check (bucket_id = 'site-media'
    and ((select private.can_access('site_content')) or (select private.is_super_admin())));
create policy "Site content admins delete site media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'site-media'
    and ((select private.can_access('site_content')) or (select private.is_super_admin())));
