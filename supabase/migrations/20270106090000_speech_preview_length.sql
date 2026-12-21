-- How many characters of a home page speech show before "See more".
alter table public.club_profile
  add column speech_preview_chars int not null default 300
    check (speech_preview_chars between 100 and 2000);

-- The Public speech page (Management module) sets it; the rest of the club
-- profile stays with the Club module.
create function public.set_speech_preview_chars(p_chars int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_access('management') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_chars is null or p_chars < 100 or p_chars > 2000 then
    raise exception 'Choose a number from 100 to 2000.' using errcode = '22023';
  end if;
  update public.club_profile set speech_preview_chars = p_chars where id = 1;
end;
$$;
revoke all on function public.set_speech_preview_chars(int) from public, anon;
grant execute on function public.set_speech_preview_chars(int) to authenticated;
