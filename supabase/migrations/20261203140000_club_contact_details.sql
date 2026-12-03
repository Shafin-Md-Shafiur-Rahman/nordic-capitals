-- Club contact details and facts, edited on the dashboard's Club page and used
-- everywhere on the site (footer, contact, club and home pages).
alter table public.club_profile
  add column email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add column phone text check (phone is null or phone ~ '^\+?[0-9 ]{5,20}$'),
  add column facebook_url text check (facebook_url is null or facebook_url ~* '^https://([a-z0-9-]+\.)*(facebook\.com|fb\.com)/'),
  add column instagram_url text check (instagram_url is null or instagram_url ~* '^https://([a-z0-9-]+\.)*instagram\.com/'),
  add column website_url text check (website_url is null or website_url ~* '^https?://'),
  -- Finnish business ID (Y-tunnus), e.g. 1234567-8.
  add column business_id text check (business_id is null or business_id ~ '^[0-9]{7}-[0-9]$'),
  add column founded_on date;

update public.club_profile set
  email = 'nordiccapitals@gmail.com',
  facebook_url = 'https://www.facebook.com/nordic.capitals',
  website_url = 'https://nordiccapitals.fi',
  founded_on = '2026-02-26'
where id = 1;

grant update (email, phone, facebook_url, instagram_url, website_url, business_id, founded_on)
  on table public.club_profile to authenticated;
