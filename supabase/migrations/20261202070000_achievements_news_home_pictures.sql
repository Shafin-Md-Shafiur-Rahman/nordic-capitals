-- Website content edited from the dashboard (site_content module), readable by everyone:
--   achievements:  honours; the one marked best is the home page "Best finish".
--   news_posts:    club news; published posts show on the site, newest first.
--   home_pictures: photos that fade in behind the home page header.

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  -- The placing, e.g. "Runner-up", "Champions".
  title text not null check (length(trim(title)) between 1 and 60),
  -- The competition, e.g. "Finn-Bangla Cricket Tournament 2026".
  competition text not null check (length(trim(competition)) between 1 and 150),
  -- When, as shown on the site, e.g. "Summer 2026".
  season text check (season is null or length(trim(season)) between 1 and 60),
  -- For ordering, newest first.
  achieved_on date not null,
  is_best boolean not null default false,
  notes text check (notes is null or length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- At most one achievement is the best.
create unique index achievements_one_best on public.achievements (is_best) where is_best;

create table public.news_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 150),
  summary text not null check (length(trim(summary)) between 1 and 500),
  body text check (body is null or length(body) <= 10000),
  image_path text check (image_path is null or image_path ~ '^[a-z0-9/_.-]{1,200}$'),
  published_on date not null default (now() at time zone 'Europe/Helsinki')::date,
  -- Shown instead of the date when only the month is known, e.g. "November 2026".
  date_label text check (date_label is null or length(trim(date_label)) between 1 and 40),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index news_posts_published_idx on public.news_posts (published_on desc) where is_published;

create table public.home_pictures (
  id uuid primary key default gen_random_uuid(),
  image_path text not null check (image_path ~ '^[a-z0-9/_.-]{1,200}$'),
  -- Describes the photo for screen readers.
  alt text check (alt is null or length(alt) <= 200),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create trigger achievements_set_updated_at before update on public.achievements
  for each row execute function private.set_updated_at();
create trigger news_posts_set_updated_at before update on public.news_posts
  for each row execute function private.set_updated_at();

alter table public.achievements enable row level security;
alter table public.news_posts enable row level security;
alter table public.home_pictures enable row level security;

revoke all on table public.achievements, public.news_posts, public.home_pictures
  from public, anon, authenticated;
grant select on table public.achievements, public.news_posts, public.home_pictures
  to anon, authenticated;
grant insert, update, delete on table public.achievements, public.news_posts, public.home_pictures
  to authenticated;

create policy "Anyone can read achievements" on public.achievements
  for select to anon, authenticated using (true);
create policy "Site content admins manage achievements" on public.achievements
  for all to authenticated
  using ((select private.can_access('site_content')))
  with check ((select private.can_access('site_content')));

-- Visitors only see published posts; site content admins see drafts too.
create policy "Anyone can read published news" on public.news_posts
  for select to anon, authenticated using (is_published);
create policy "Site content admins manage news" on public.news_posts
  for all to authenticated
  using ((select private.can_access('site_content')))
  with check ((select private.can_access('site_content')));

create policy "Anyone can read home pictures" on public.home_pictures
  for select to anon, authenticated using (true);
create policy "Site content admins manage home pictures" on public.home_pictures
  for all to authenticated
  using ((select private.can_access('site_content')))
  with check ((select private.can_access('site_content')));

-- Marks one achievement as the best and clears the flag on the others.
create function public.set_best_achievement(p_achievement_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.achievements set is_best = false where is_best and id <> p_achievement_id;
  update public.achievements set is_best = true where id = p_achievement_id;
end;
$$;

revoke all on function public.set_best_achievement(uuid) from public, anon;
grant execute on function public.set_best_achievement(uuid) to authenticated;

-- Content that was written into the site until now.
insert into public.achievements (title, competition, season, achieved_on, is_best) values
  ('Runner-up', 'Finn-Bangla Cricket Tournament 2026', 'Summer 2026', '2026-07-31', true);

insert into public.news_posts (title, summary, published_on, date_label, is_published) values
  ('Cricket moves indoors for winter',
   'The squad is keeping its rhythm through the Finnish winter with indoor sessions until the outdoor season returns.',
   '2026-11-30', null, true),
  ('Practice match against Helsinki Fighters',
   'An indoor practice match against Helsinki Fighters at Myllypuro Halli on Sunday 29 November, starting at 20:00.',
   '2026-11-28', null, true),
  ('Media partners for the 2027 season',
   'Somoy News TV joins as official electronic media partner and Daily Jugantor as official multimedia partner.',
   '2026-11-02', 'November 2026', true),
  ('Kamrul Hasan joins the club',
   'All-rounder Kamrul Hasan has officially joined Nordic Capitals.',
   '2026-11-01', 'November 2026', true),
  ('Managing Board 2027 announced',
   'Md Santo Hossan continues as captain with Md Mahmudur Rahman as vice-captain, and the club named two club managers for 2027.',
   '2026-10-31', null, true),
  ('Fall Soiree featured on Channel i',
   'Channel i and Somoy TV covered the club''s autumn celebration for audiences in Bangladesh.',
   '2026-10-29', null, true),
  ('Proud Players 2026',
   'Fifteen players were recognised for the performances that made the 2026 season.',
   '2026-10-27', null, true),
  ('Nordic Fall Soiree',
   'Members and families came together on 25 October for an evening of colours, culture and a gala dinner.',
   '2026-10-26', null, true),
  ('Annual General Meeting 2026',
   'Members met for the 2026 Annual General Meeting.',
   '2026-10-13', null, true),
  ('Runner-up at Finn-Bangla 2026',
   'Nordic Capitals finished as runner-up at the Finn-Bangla Cricket Tournament 2026, in the club''s first season.',
   '2026-07-31', null, true);
