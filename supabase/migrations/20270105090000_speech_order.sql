-- Order of speeches 2-4 on the home page (the President's is always first).
alter table public.public_speeches
  add column position int not null default 0 check (position between 0 and 10);
update public.public_speeches set position = slot;
