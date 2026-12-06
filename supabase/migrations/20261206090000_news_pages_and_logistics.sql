-- 1. News as a blog: every post gets its own page at /news/<slug>.
-- 2. Logistics: club equipment by category, damage and loss reports, and
--    lending items to players.

-- ---------------------------------------------------------------------------
-- News pages
-- ---------------------------------------------------------------------------

-- "Runner-up at Finn-Bangla 2026" -> "runner-up-at-finn-bangla-2026".
create function private.slugify(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(
      trim(both '-' from regexp_replace(
        lower(translate(value, 'äöåéèüÄÖÅÉÈÜ', 'aoaeeuaoaeeu')),
        '[^a-z0-9]+', '-', 'g')),
      ''),
    'post');
$$;

alter table public.news_posts add column slug text;

-- New posts get a slug from the headline; a taken slug gets a number added.
-- The slug doesn't change when the headline is edited, so shared links keep working.
create function private.news_posts_set_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  candidate text;
  n integer := 1;
begin
  if new.slug is not null and new.slug <> '' then
    new.slug := private.slugify(new.slug);
  else
    new.slug := private.slugify(new.title);
  end if;
  base := left(new.slug, 80);
  candidate := base;
  while exists (select 1 from public.news_posts where slug = candidate and id <> new.id) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  new.slug := candidate;
  return new;
end;
$$;

create trigger news_posts_set_slug
  before insert or update of slug on public.news_posts
  for each row execute function private.news_posts_set_slug();

-- Existing posts, oldest first so the earliest keeps the plain slug.
do $$
declare
  p record;
begin
  for p in select id from public.news_posts order by published_on, created_at loop
    update public.news_posts set slug = '' where id = p.id;
  end loop;
end;
$$;

alter table public.news_posts alter column slug set not null;
create unique index news_posts_slug_key on public.news_posts (slug);

-- ---------------------------------------------------------------------------
-- Logistics
-- ---------------------------------------------------------------------------

-- New permission for admin roles.
alter table public.admin_role_modules drop constraint admin_role_modules_module_check;
alter table public.admin_role_modules add constraint admin_role_modules_module_check
  check (module in (
    'dashboard', 'players', 'registrations', 'notifications',
    'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins'
  ));

-- Roles that can use Financial get Logistics too, to start with.
insert into public.admin_role_modules (role_id, module)
select role_id, 'logistics' from public.admin_role_modules where module = 'finance'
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
    'dashboard', 'players', 'registrations', 'notifications',
    'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;

-- Categories: only super admins add, rename or remove them.
create table public.logistics_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);
create unique index logistics_categories_name_key
  on public.logistics_categories (lower(btrim(name)));

-- Items: what the club owns and how many. Lendable items can be given to players.
create table public.logistics_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.logistics_categories (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  quantity integer not null default 1 check (quantity between 0 and 100000),
  lendable boolean not null default false,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index logistics_items_category_id_idx on public.logistics_items (category_id);
create unique index logistics_items_name_key
  on public.logistics_items (category_id, lower(btrim(name)));

create trigger logistics_items_set_updated_at
  before update on public.logistics_items
  for each row execute function private.set_updated_at();

create type public.logistics_report_kind as enum ('damaged', 'lost');

-- Damage and loss reports. Each takes that many out of what's usable.
create table public.logistics_reports (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.logistics_items (id) on delete cascade,
  kind public.logistics_report_kind not null,
  quantity integer not null default 1 check (quantity between 1 and 100000),
  happened_on date not null,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index logistics_reports_item_id_idx on public.logistics_reports (item_id);

-- Items lent to players, like a library. Given and returned dates are required.
create table public.logistics_loans (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.logistics_items (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete restrict,
  quantity integer not null default 1 check (quantity between 1 and 1000),
  given_on date not null,
  due_on date,
  returned_on date,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  check (due_on is null or due_on >= given_on),
  check (returned_on is null or returned_on >= given_on)
);
create index logistics_loans_item_id_idx on public.logistics_loans (item_id);
create index logistics_loans_player_id_idx on public.logistics_loans (player_id);

-- Only lendable items can be given out, and not more than are available.
create function private.logistics_check_loan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.logistics_items;
  available integer;
begin
  select * into item from public.logistics_items where id = new.item_id;
  if not item.lendable then
    raise exception 'This item can''t be lent to players.' using errcode = '23514';
  end if;
  if new.returned_on is null then
    select item.quantity
      - coalesce((select sum(quantity) from public.logistics_reports where item_id = item.id), 0)
      - coalesce((select sum(quantity) from public.logistics_loans
                  where item_id = item.id and returned_on is null and id <> new.id), 0)
      into available;
    if new.quantity > available then
      raise exception 'Only % available to lend.', greatest(available, 0) using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger logistics_loans_check
  before insert or update on public.logistics_loans
  for each row execute function private.logistics_check_loan();

-- Per item: how many the club has, damaged, lost, lent out and available.
create view public.logistics_item_summary
with (security_invoker = true)
as
select
  i.id as item_id,
  i.category_id,
  i.quantity as total,
  coalesce(r.damaged, 0)::integer as damaged,
  coalesce(r.lost, 0)::integer as lost,
  coalesce(l.on_loan, 0)::integer as on_loan,
  (i.quantity - coalesce(r.damaged, 0) - coalesce(r.lost, 0) - coalesce(l.on_loan, 0))::integer
    as available
from public.logistics_items i
left join (
  select item_id,
         sum(quantity) filter (where kind = 'damaged') as damaged,
         sum(quantity) filter (where kind = 'lost') as lost
  from public.logistics_reports group by item_id
) r on r.item_id = i.id
left join (
  select item_id, sum(quantity) as on_loan
  from public.logistics_loans where returned_on is null group by item_id
) l on l.item_id = i.id;

alter table public.logistics_categories enable row level security;
alter table public.logistics_items enable row level security;
alter table public.logistics_reports enable row level security;
alter table public.logistics_loans enable row level security;

revoke all on table public.logistics_categories, public.logistics_items,
  public.logistics_reports, public.logistics_loans, public.logistics_item_summary
  from public, anon, authenticated;
grant select, insert, update, delete on table public.logistics_categories, public.logistics_items,
  public.logistics_reports, public.logistics_loans to authenticated;
grant select on table public.logistics_item_summary to authenticated;

create policy "Logistics admins read categories" on public.logistics_categories
  for select to authenticated using ((select private.can_access('logistics')));
create policy "Super admins manage categories" on public.logistics_categories
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy "Logistics admins manage items" on public.logistics_items
  for all to authenticated
  using ((select private.can_access('logistics')))
  with check ((select private.can_access('logistics')));
create policy "Logistics admins manage reports" on public.logistics_reports
  for all to authenticated
  using ((select private.can_access('logistics')))
  with check ((select private.can_access('logistics')));
create policy "Logistics admins manage loans" on public.logistics_loans
  for all to authenticated
  using ((select private.can_access('logistics')))
  with check ((select private.can_access('logistics')));

-- Players see what they have borrowed.
create policy "Players read their own loans" on public.logistics_loans
  for select to authenticated
  using (player_id = (select private.my_player_id()));
create policy "Players read items they borrowed" on public.logistics_items
  for select to authenticated
  using (exists (
    select 1 from public.logistics_loans l
    where l.item_id = logistics_items.id and l.player_id = (select private.my_player_id())
  ));
