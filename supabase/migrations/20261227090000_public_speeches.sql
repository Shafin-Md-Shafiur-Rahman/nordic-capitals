-- Home page speeches: the President's (slot 1, always the President from
-- Management) and three more people chosen from Management (slots 2-4).
-- Edited in the admin "Public speech" page; anyone can read them.

create table public.public_speeches (
  slot smallint primary key check (slot between 1 and 4),
  management_member_id uuid references public.management_members (id) on delete set null,
  -- Shown instead of the member's role when set.
  designation text check (designation is null or char_length(btrim(designation)) between 1 and 100),
  speech text check (speech is null or char_length(speech) <= 1500),
  -- A picture for the home page instead of the member's photo.
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  updated_at timestamptz not null default now()
);

create trigger public_speeches_set_updated_at
  before update on public.public_speeches
  for each row execute function private.set_updated_at();

insert into public.public_speeches (slot) values (1), (2), (3), (4);

alter table public.public_speeches enable row level security;
revoke all on table public.public_speeches from public, anon, authenticated;
grant select on table public.public_speeches to anon, authenticated;
grant update on table public.public_speeches to authenticated;
create policy "Anyone reads speeches" on public.public_speeches
  for select to anon, authenticated using (true);
create policy "Management admins edit speeches" on public.public_speeches
  for update to authenticated
  using ((select private.can_access('management')))
  with check ((select private.can_access('management')));
