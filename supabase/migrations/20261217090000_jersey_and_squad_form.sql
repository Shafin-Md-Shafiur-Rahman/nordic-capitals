-- Jersey numbers for players, and a "squad list" question for forms
-- (player name, role and jersey number per row).

alter table public.players
  add column jersey_number smallint check (jersey_number between 0 and 999);
grant update (jersey_number) on table public.players to authenticated;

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
      -- A list of players: name, role and jersey number. Empty rows are skipped.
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
        p_role := coalesce(nullif(r->>'role', ''), 'Player');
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
        if p_role not in ('Player', 'Captain', 'Vice-Captain', 'Wicket Keeper') then
          raise exception 'Choose a role for % in "%".', p_name, field->>'label'
            using errcode = '22023';
        end if;
        if p_jersey is not null and p_jersey !~ '^\d{1,3}$' then
          raise exception 'The jersey number for % should be a number up to 999.', p_name
            using errcode = '22023';
        end if;
        squad := squad || jsonb_build_array(jsonb_build_object(
          'name', p_name, 'role', p_role, 'jersey', p_jersey));
      end loop;
      if jsonb_array_length(squad) > 40 then
        raise exception '"%" can have at most 40 players.', field->>'label' using errcode = '22023';
      end if;
      if (select count(*) from jsonb_array_elements(squad) e where e->>'role' = 'Captain') > 1 then
        raise exception 'Choose only one captain.' using errcode = '22023';
      end if;
      if (select count(*) from jsonb_array_elements(squad) e where e->>'role' = 'Vice-Captain') > 1 then
        raise exception 'Choose only one vice-captain.' using errcode = '22023';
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
$function$;
