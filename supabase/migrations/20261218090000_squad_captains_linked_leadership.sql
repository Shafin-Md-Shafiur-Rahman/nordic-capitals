-- 1. Squad lists: the first player is the captain, the second the vice-captain,
--    a wicket keeper tick for anyone, and a maximum number of players per question.
-- 2. The club page's team leadership (management members with the role Captain or
--    Vice-captain) and the squad page's leadership (players.leadership) are kept the
--    same: changing either one changes the other.

CREATE OR REPLACE FUNCTION public.submit_form(p_form_id uuid, p_answers jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  f public.forms;
  field jsonb;
  ftype text;
  fid text;
  v jsonb;
  t text;
  max_len integer;
  saved jsonb := '[]'::jsonb;
  new_id uuid;
  r jsonb;
  squad jsonb;
  p_name text;
  p_role text;
  p_jersey text;
begin
  select * into f from public.forms where id = p_form_id and is_open;
  if not found then
    raise exception 'This form is closed.' using errcode = 'P0001';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Invalid answers.' using errcode = '22023';
  end if;
  if octet_length(p_answers::text) > 100000 then
    raise exception 'The answers are too long.' using errcode = '22023';
  end if;

  for field in select * from jsonb_array_elements(f.fields) loop
    ftype := field->>'type';
    fid := field->>'id';
    if ftype = 'heading' then
      continue;
    end if;
    v := p_answers->fid;
    if v = 'null'::jsonb then
      v := null;
    end if;

    if ftype = 'file' then
      if v is not null then
        if jsonb_typeof(v) <> 'object'
           or split_part(v->>'path', '/', 1) <> f.id::text
           or not exists (
             select 1 from storage.objects o
             where o.bucket_id = 'form-uploads' and o.name = v->>'path')
        then
          raise exception 'Upload "%" again.', field->>'label' using errcode = '22023';
        end if;
        v := jsonb_build_object(
          'path', v->>'path',
          'name', left(coalesce(v->>'name', 'file'), 200),
          'type', left(coalesce(v->>'type', ''), 100),
          'size', coalesce((v->>'size')::bigint, 0));
      end if;
    elsif ftype = 'squad' then
      -- A list of players: the first is the captain, the second the vice-captain,
      -- the rest players. Anyone can also be wicket keeper. Empty rows are skipped.
      if v is not null and jsonb_typeof(v) <> 'array' then
        raise exception 'Fill in "%" again.', field->>'label' using errcode = '22023';
      end if;
      squad := '[]'::jsonb;
      for r in select * from jsonb_array_elements(coalesce(v, '[]'::jsonb)) loop
        if jsonb_typeof(r) <> 'object' then
          continue;
        end if;
        p_name := nullif(btrim(coalesce(r->>'name', '')), '');
        p_jersey := nullif(btrim(coalesce(r->>'jersey', '')), '');
        if p_name is null then
          if p_jersey is not null then
            raise exception 'Add the player name for jersey number % in "%".', p_jersey,
              field->>'label' using errcode = '22023';
          end if;
          continue;
        end if;
        if char_length(p_name) > 120 then
          raise exception 'A player name in "%" is too long.', field->>'label' using errcode = '22023';
        end if;
        p_role := case jsonb_array_length(squad)
          when 0 then 'Captain' when 1 then 'Vice-Captain' else 'Player' end;
        if coalesce(r->>'role', p_role) <> p_role then
          raise exception 'The first player is the captain and the second the vice-captain in "%". Fill in those rows first.',
            field->>'label' using errcode = '22023';
        end if;
        if p_jersey is not null and p_jersey !~ '^\d{1,3}$' then
          raise exception 'The jersey number for % should be a number up to 999.', p_name
            using errcode = '22023';
        end if;
        squad := squad || jsonb_build_array(jsonb_build_object(
          'name', p_name, 'role', p_role,
          'keeper', coalesce((r->>'keeper')::boolean, false),
          'jersey', p_jersey));
      end loop;
      max_len := least(greatest(coalesce((field->>'max')::int, 40), 2), 40);
      if jsonb_array_length(squad) > max_len then
        raise exception '"%" can have at most % players.', field->>'label', max_len
          using errcode = '22023';
      end if;
      if jsonb_array_length(squad) = 1 then
        raise exception 'Add the vice-captain in "%".', field->>'label' using errcode = '22023';
      end if;
      if exists (
        select 1 from jsonb_array_elements(squad) e
        where e->>'jersey' is not null
        group by e->>'jersey' having count(*) > 1
      ) then
        raise exception 'Two players in "%" have the same jersey number.', field->>'label'
          using errcode = '22023';
      end if;
      v := case when jsonb_array_length(squad) = 0 then null else squad end;
    elsif ftype = 'checkbox' then
      v := to_jsonb(coalesce(v = 'true'::jsonb, false));
      if (field->>'required')::boolean and v = 'false'::jsonb then
        raise exception 'Tick "%".', field->>'label' using errcode = '22023';
      end if;
    else
      t := case when v is null then null else btrim(v #>> '{}') end;
      if t = '' then
        t := null;
      end if;
      if t is not null then
        max_len := case when ftype = 'textarea' then 5000 else 500 end;
        if char_length(t) > max_len then
          raise exception '"%" is too long.', field->>'label' using errcode = '22023';
        end if;
        if ftype = 'date' and t !~ '^\d{4}-\d{2}-\d{2}$' then
          raise exception 'Pick a date for "%".', field->>'label' using errcode = '22023';
        end if;
        if ftype = 'email' and t !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
          raise exception 'Enter a valid email address for "%".', field->>'label'
            using errcode = '22023';
        end if;
        if ftype = 'number' and t !~ '^-?\d+([.,]\d+)?$' then
          raise exception 'Enter a number for "%".', field->>'label' using errcode = '22023';
        end if;
        if ftype = 'select' and not exists (
             select 1 from jsonb_array_elements_text(coalesce(field->'options', '[]'::jsonb)) o
             where o = t) then
          raise exception 'Choose an option for "%".', field->>'label' using errcode = '22023';
        end if;
      end if;
      v := to_jsonb(t);
    end if;

    if (field->>'required')::boolean and (v is null or v = 'null'::jsonb) then
      raise exception 'Answer "%".', field->>'label' using errcode = '22023';
    end if;

    saved := saved || jsonb_build_array(jsonb_build_object(
      'id', fid, 'type', ftype, 'label', field->>'label', 'value', coalesce(v, 'null'::jsonb)));
  end loop;

  insert into public.form_submissions (form_id, answers) values (f.id, saved)
  returning id into new_id;
  return new_id;
end;
$function$;;

create or replace function private.leadership_of_role(p_role text)
returns public.player_leadership
language sql
immutable
set search_path = ''
as $$
  select case
    when p_role ~* '^\s*vice[\s-]*captain\s*$' then 'vice_captain'::public.player_leadership
    when p_role ~* '^\s*captain\s*$' then 'captain'::public.player_leadership
  end;
$$;

-- Player leadership changed: move or add the matching club page entry.
create or replace function private.players_sync_leadership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row uuid;
begin
  if tg_op = 'UPDATE' and new.leadership is not distinct from old.leadership then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.leadership is not null then
    delete from public.management_members
    where player_id = new.id and private.leadership_of_role(role) = old.leadership;
  end if;
  if new.leadership is null or exists (
    select 1 from public.management_members
    where player_id = new.id and private.leadership_of_role(role) = new.leadership
  ) then
    return null;
  end if;

  select id into v_row from public.management_members
  where private.leadership_of_role(role) = new.leadership
  order by sort_order limit 1;
  if v_row is not null then
    -- The contact details and photo come from the new player.
    update public.management_members set
      player_id = new.id, name = new.first_name || ' ' || new.last_name,
      email = null, phone = null, whatsapp = null, photo_path = null, facebook_url = null
    where id = v_row;
  else
    insert into public.management_members (name, role, player_id, sort_order)
    values (
      new.first_name || ' ' || new.last_name,
      case new.leadership when 'captain' then 'Captain' else 'Vice-captain' end,
      new.id,
      (select coalesce(max(sort_order), 0) + 1 from public.management_members));
  end if;
  return null;
end;
$$;

create trigger players_sync_leadership
  after insert or update of leadership on public.players
  for each row execute function private.players_sync_leadership();

-- Club page captain or vice-captain changed: give the linked player that leadership.
create or replace function private.management_sync_leadership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  l_old public.player_leadership;
  l_new public.player_leadership;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    l_old := private.leadership_of_role(old.role);
    if l_old is not null and old.player_id is not null and (
      tg_op = 'DELETE'
      or old.player_id is distinct from new.player_id
      or l_old is distinct from private.leadership_of_role(new.role)
    ) and not exists (
      select 1 from public.management_members
      where player_id = old.player_id and private.leadership_of_role(role) = l_old
        and id <> old.id
    ) then
      update public.players set leadership = null
      where id = old.player_id and leadership = l_old;
    end if;
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    l_new := private.leadership_of_role(new.role);
    if l_new is not null and new.player_id is not null and not exists (
      select 1 from public.players where id = new.player_id and leadership = l_new
    ) then
      update public.players set leadership = null
      where leadership = l_new and id <> new.player_id;
      update public.players set leadership = l_new where id = new.player_id;
    end if;
  end if;
  return null;
end;
$$;

create trigger management_members_sync_leadership
  after insert or update of role, player_id or delete on public.management_members
  for each row execute function private.management_sync_leadership();
