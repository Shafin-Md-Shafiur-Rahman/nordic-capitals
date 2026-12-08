-- Speeches 2-4 can be from someone who isn't in Management: their name is typed in.
alter table public.public_speeches
  add column person_name text check (person_name is null or char_length(btrim(person_name)) between 1 and 100);
