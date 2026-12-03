-- Sponsors, shown under "Sponsorship" below the media partners on the home and
-- club pages. Same fields as media partners; the description holds the level,
-- e.g. "Title sponsor" or "Co-sponsor". Super admins manage them.

create table public.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  description text check (description is null or length(description) <= 150),
  logo_path text check (logo_path is null or logo_path ~ '^[a-z0-9/_.-]{1,200}$'),
  website_url text check (website_url is null or website_url ~* '^https?://'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger sponsors_set_updated_at before update on public.sponsors
  for each row execute function private.set_updated_at();

alter table public.sponsors enable row level security;
revoke all on table public.sponsors from public, anon, authenticated;
grant select on table public.sponsors to anon, authenticated;
grant insert, update, delete on table public.sponsors to authenticated;

create policy "Anyone can read sponsors" on public.sponsors
  for select to anon, authenticated using (true);
create policy "Super admins add sponsors" on public.sponsors
  for insert to authenticated with check ((select private.is_super_admin()));
create policy "Super admins edit sponsors" on public.sponsors
  for update to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));
create policy "Super admins remove sponsors" on public.sponsors
  for delete to authenticated using ((select private.is_super_admin()));
