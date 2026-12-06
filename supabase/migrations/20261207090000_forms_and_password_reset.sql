-- 1. Forms: admins build registration forms (banner, title, subtitle and
--    fields: text, date, photo / PDF upload and more). Anyone can fill in an
--    open form at /forms/<slug>; admins read the responses.
-- 2. Password reset from the sign-in page: the email template and a throttle.

-- ---------------------------------------------------------------------------
-- Permission
-- ---------------------------------------------------------------------------

alter table public.admin_role_modules drop constraint admin_role_modules_module_check;
alter table public.admin_role_modules add constraint admin_role_modules_module_check
  check (module in (
    'dashboard', 'players', 'registrations', 'forms', 'notifications',
    'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins'
  ));

-- Roles that handle registrations get Forms too, to start with.
insert into public.admin_role_modules (role_id, module)
select role_id, 'forms' from public.admin_role_modules where module = 'registrations'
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
    'dashboard', 'players', 'registrations', 'forms', 'notifications',
    'reports', 'year_end', 'finance', 'expense_claims', 'subscriptions', 'logistics',
    'management', 'matches', 'news', 'achievements', 'home_pictures', 'partners', 'sponsors',
    'permissions', 'payment_account', 'club', 'admins',
    'my_profile', 'my_payments', 'submit_expenses'
  ]) as m
  where private.can_access(m);
$$;

-- ---------------------------------------------------------------------------
-- Forms
-- ---------------------------------------------------------------------------

-- fields is a list of
--   { id, type, label, required, help?, options?, accept? }
-- type: heading | text | textarea | email | phone | number | date | select | checkbox | file
-- options: choices for "select"; accept: "image" | "pdf" | "both" for "file".
create table public.forms (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  title text not null check (char_length(btrim(title)) between 1 and 150),
  subtitle text check (subtitle is null or char_length(subtitle) <= 300),
  intro text check (intro is null or char_length(intro) <= 5000),
  banner_path text,
  fields jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array'),
  success_message text check (success_message is null or char_length(success_message) <= 1000),
  is_open boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index forms_slug_key on public.forms (slug);

create trigger forms_set_updated_at
  before update on public.forms
  for each row execute function private.set_updated_at();

-- Same rule as news: a slug from the title, made unique with a number.
create function private.forms_set_slug()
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
  while exists (select 1 from public.forms where slug = candidate and id <> new.id) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  new.slug := candidate;
  return new;
end;
$$;

create trigger forms_set_slug
  before insert or update of slug on public.forms
  for each row execute function private.forms_set_slug();

-- Each response keeps the questions as they were when it was sent:
-- answers is a list of { id, type, label, value }. A file value is
-- { path, name, type, size } in the private form-uploads bucket.
create table public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms (id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'array'),
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);
create index form_submissions_form_id_idx on public.form_submissions (form_id, created_at desc);

alter table public.forms enable row level security;
alter table public.form_submissions enable row level security;

revoke all on table public.forms, public.form_submissions from public, anon, authenticated;
grant select on table public.forms to anon, authenticated;
grant insert, update, delete on table public.forms to authenticated;
grant select, update, delete on table public.form_submissions to authenticated;

create policy "Anyone reads open forms" on public.forms
  for select to anon, authenticated
  using (is_open);
create policy "Form admins manage forms" on public.forms
  for all to authenticated
  using ((select private.can_access('forms')))
  with check ((select private.can_access('forms')));

create policy "Form admins read responses" on public.form_submissions
  for select to authenticated using ((select private.can_access('forms')));
create policy "Form admins update responses" on public.form_submissions
  for update to authenticated
  using ((select private.can_access('forms')))
  with check ((select private.can_access('forms')));
create policy "Form admins delete responses" on public.form_submissions
  for delete to authenticated using ((select private.can_access('forms')));

-- Uploaded photos and PDFs. Private: only form admins can open them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('form-uploads', 'form-uploads', false, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- Uploads go to <form id>/<uuid>.<ext>, and only for an open form.
create policy "Anyone uploads to an open form" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'form-uploads'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|pdf)$'
    and exists (
      select 1 from public.forms f
      where f.id::text = split_part(name, '/', 1) and f.is_open
    )
  );
create policy "Form admins read uploads" on storage.objects
  for select to authenticated
  using (bucket_id = 'form-uploads' and (select private.can_access('forms')));
create policy "Form admins delete uploads" on storage.objects
  for delete to authenticated
  using (bucket_id = 'form-uploads' and (select private.can_access('forms')));

-- Sends a response. Checks the form is open, required questions are answered,
-- dates, emails and numbers are valid and files were uploaded to this form.
create function public.submit_form(p_form_id uuid, p_answers jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

revoke all on function public.submit_form(uuid, jsonb) from public;
grant execute on function public.submit_form(uuid, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Password reset
-- ---------------------------------------------------------------------------

-- When reset links were asked for, so one address can't be flooded.
-- Only the send-email function (service role) uses it.
create table public.password_reset_requests (
  id bigint generated always as identity primary key,
  email text not null,
  requested_at timestamptz not null default now()
);
create index password_reset_requests_email_idx
  on public.password_reset_requests (email, requested_at desc);
alter table public.password_reset_requests enable row level security;
revoke all on table public.password_reset_requests from public, anon, authenticated;

insert into public.message_templates (channel, purpose, name, subject, body, body_html)
values (
  'email',
  'password_reset',
  'Password reset',
  'Reset your Nordic Capitals password',
  E'Hi {{first_name}},\n\nUse this link to choose a new password:\n{{reset_link}}\n\nThe link works once and expires after 24 hours. If you didn''t ask for this, ignore this email; your password stays the same.\n\nNordic Capitals',
  $html$<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;color:#1e293b;border:1px solid #e8edf3;border-radius:8px;overflow:hidden;">
  <div style="background:#011555;padding:25px 24px;text-align:center;">
    <img src="https://ypzbrtutofcjfzwzosoi.supabase.co/storage/v1/object/public/club-assets/logo-1796177416061.png" alt="Nordic Capitals" width="95" style="display:block;width:95px;height:auto;margin:0 auto 12px;border:0;">
    <h1 style="font-size:23px;font-weight:800;letter-spacing:1.2px;color:#ffffff;margin:0;">NORDIC CAPITALS</h1>
  </div>
  <div style="padding:32px 28px;">
    <h2 style="font-size:25px;line-height:1.3;color:#071B45;margin:0 0 22px;">Reset your password</h2>
    <p style="font-size:15px;line-height:1.7;margin:0 0 15px;">Hi {{first_name}},</p>
    <p style="font-size:15px;line-height:1.8;color:#475569;margin:0 0 22px;">We got a request to reset the password for your Nordic Capitals account. Use the button below to choose a new one.</p>
    <p style="margin:0 0 22px;"><a href="{{reset_link}}" style="display:inline-block;background:#071B45;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:6px;">Choose a new password</a></p>
    <p style="font-size:13px;line-height:1.7;color:#64748b;margin:0;">The link works once and expires after 24 hours. If you didn't ask for this, ignore this email; your password stays the same.</p>
  </div>
  <div style="background:#011555;padding:19px 20px;text-align:center;">
    <p style="font-size:12px;font-weight:bold;letter-spacing:1.5px;color:#ffffff;margin:0;">NORDIC CAPITALS</p>
  </div>
</div>$html$
);
