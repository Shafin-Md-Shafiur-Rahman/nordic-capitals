-- One player can hold several management roles (e.g. Vice President and Event
-- Manager), each its own entry linked to the same player.
alter table public.management_members drop constraint management_members_player_id_key;
create index management_members_player_id_idx on public.management_members (player_id);
