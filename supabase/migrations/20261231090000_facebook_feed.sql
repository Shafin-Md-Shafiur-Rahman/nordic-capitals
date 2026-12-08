-- Latest Facebook page posts for the home page. The Page access token stays
-- in the private schema: only the facebook-posts Edge Function (service role)
-- reads it. Admins with the "club" module see whether it's connected.
create table private.facebook_feed (
  id int primary key default 1 check (id = 1),
  page_id text,
  page_name text,
  page_token text,
  connected_at timestamptz,
  posts jsonb not null default '[]'::jsonb,
  fetched_at timestamptz,
  last_error text
);
insert into private.facebook_feed (id) values (1);

create function public.facebook_feed_get()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select to_jsonb(f) from private.facebook_feed f where id = 1;
$$;
revoke all on function public.facebook_feed_get() from public, anon, authenticated;
grant execute on function public.facebook_feed_get() to service_role;

-- Saves posts and/or an error; with p_connect also stores the page and token.
create function public.facebook_feed_save(
  p_posts jsonb default null,
  p_error text default null,
  p_page_id text default null,
  p_page_name text default null,
  p_page_token text default null,
  p_connect boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.facebook_feed set
    page_id = case when p_connect then p_page_id else page_id end,
    page_name = case when p_connect then p_page_name else page_name end,
    page_token = case when p_connect then p_page_token else page_token end,
    connected_at = case when p_connect then now() else connected_at end,
    posts = coalesce(p_posts, posts),
    fetched_at = case when p_posts is not null or p_error is not null then now() else fetched_at end,
    last_error = p_error
  where id = 1;
end;
$$;
revoke all on function public.facebook_feed_save(jsonb, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.facebook_feed_save(jsonb, text, text, text, text, boolean)
  to service_role;

create function public.facebook_feed_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare f private.facebook_feed;
begin
  if not private.can_access('club') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into f from private.facebook_feed where id = 1;
  return jsonb_build_object(
    'connected', f.page_token is not null,
    'page_name', f.page_name,
    'connected_at', f.connected_at,
    'fetched_at', f.fetched_at,
    'last_error', f.last_error,
    'post_count', jsonb_array_length(f.posts)
  );
end;
$$;
grant execute on function public.facebook_feed_status() to authenticated;

create function public.facebook_feed_disconnect()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_access('club') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update private.facebook_feed set
    page_id = null, page_name = null, page_token = null, connected_at = null,
    posts = '[]'::jsonb, fetched_at = null, last_error = null
  where id = 1;
end;
$$;
grant execute on function public.facebook_feed_disconnect() to authenticated;
