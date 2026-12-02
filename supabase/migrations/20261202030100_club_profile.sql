-- Club name, logo, favicon and banner photo, shown on the public site.
-- Everyone (including signed-out visitors) can read this; only super admins
-- can change it. Nothing personal or financial is stored here.

create table public.club_profile (
  id smallint primary key default 1 check (id = 1),
  club_name text not null default 'Nordic Capitals'
    check (length(trim(club_name)) between 1 and 80),
  -- Paths inside the club-assets storage bucket, e.g. "logo-1733130000.png".
  logo_path text check (logo_path is null or logo_path ~ '^[a-z0-9-]+\.(png|jpg|jpeg|webp|ico)$'),
  favicon_path text check (favicon_path is null or favicon_path ~ '^[a-z0-9-]+\.(png|jpg|jpeg|webp|ico)$'),
  banner_path text check (banner_path is null or banner_path ~ '^[a-z0-9-]+\.(png|jpg|jpeg|webp)$'),
  updated_at timestamptz not null default now()
);

create trigger club_profile_set_updated_at
  before update on public.club_profile
  for each row execute function private.set_updated_at();

insert into public.club_profile (id) values (1);

alter table public.club_profile enable row level security;

revoke all on table public.club_profile from public, anon, authenticated;
grant select on table public.club_profile to anon, authenticated;
grant update (club_name, logo_path, favicon_path, banner_path)
  on table public.club_profile to authenticated;

create policy "Anyone can read the club profile" on public.club_profile
  for select to anon, authenticated
  using (true);

create policy "Super admins update the club profile" on public.club_profile
  for update to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

-- Public bucket for the images: files are readable by URL. Only super admins
-- can list, upload, replace or delete (Storage needs select to delete).
-- No SVG (it can carry scripts). Max 5 MB per file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'club-assets', 'club-assets', true, 5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon']
);

create policy "Super admins list club assets" on storage.objects
  for select to authenticated
  using (bucket_id = 'club-assets' and (select private.is_super_admin()));

create policy "Super admins upload club assets" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'club-assets' and (select private.is_super_admin()));

create policy "Super admins replace club assets" on storage.objects
  for update to authenticated
  using (bucket_id = 'club-assets' and (select private.is_super_admin()))
  with check (bucket_id = 'club-assets' and (select private.is_super_admin()));

create policy "Super admins delete club assets" on storage.objects
  for delete to authenticated
  using (bucket_id = 'club-assets' and (select private.is_super_admin()));
