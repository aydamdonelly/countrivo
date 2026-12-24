-- This week's place: one guess per device and week, and the board of the week.
-- A week is named by its Monday in Europe/Berlin. The place itself is content of the application
-- (src/data/weekly-places.json); the database only keeps where a device put its pin and how far off it was.
-- Clues need no table: a clue is "this device finished a daily game on that day", which countrivo_runs knows.
-- Idempotent. Service role only. Apply before the deploy; code that is live before it never calls these.
begin;
set local lock_timeout = '3s';

create table if not exists public.countrivo_week_guesses (
  week_key date not null check (extract(isodow from week_key) = 1),
  device_id uuid not null,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  -- Great-circle distance to the place, computed by the server. The client never sends it.
  distance_km double precision not null check (distance_km >= 0 and distance_km <= 20100),
  -- The salted hash of the network the guess came from. The salt changes every day and the daily cleanup empties
  -- the column after two days: it only stops one network from sending guesses without end.
  network_hash text,
  created_at timestamptz not null default now(),
  primary key (week_key, device_id)
);
create index if not exists countrivo_week_guesses_device on public.countrivo_week_guesses(device_id);
create index if not exists countrivo_week_guesses_network on public.countrivo_week_guesses(network_hash) where network_hash is not null;
alter table public.countrivo_week_guesses enable row level security;
revoke all on public.countrivo_week_guesses from public, anon, authenticated;
grant all on public.countrivo_week_guesses to service_role;

-- The one write of the weekly round. A device guesses once: a second call (a second tab, a double tap, a race of
-- two requests) changes nothing and gets the stored guess back with fresh = false. The server passes its own Berlin
-- date, because it and not the database owns the clock of the games; a guess outside Friday to Sunday is refused here too.
-- A browser that keeps no cookie is a new device with every request, so new guesses are counted per network as well:
-- 120 a day, room for a school or a hall of residence behind one address.
create or replace function public.countrivo_week_guess(p_week date, p_device uuid, p_lat double precision, p_lon double precision, p_km double precision, p_today date, p_network text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare made integer := 0; stored public.countrivo_week_guesses;
begin
  if p_today is null or p_today < p_week + 4 or p_today > p_week + 6 then raise exception 'week_closed'; end if;
  if p_network is null then raise exception 'week_invalid'; end if;
  if not exists (select 1 from public.countrivo_week_guesses where week_key = p_week and device_id = p_device) then
    perform pg_advisory_xact_lock(hashtextextended('week-net|' || p_network, 0));
    if (select count(*) from public.countrivo_week_guesses where network_hash = p_network) >= 120 then raise exception 'week_throttled'; end if;
    insert into public.countrivo_week_guesses(week_key, device_id, lat, lon, distance_km, network_hash)
      values (p_week, p_device, p_lat, p_lon, p_km, p_network) on conflict (week_key, device_id) do nothing;
    get diagnostics made = row_count;
  end if;
  select * into stored from public.countrivo_week_guesses where week_key = p_week and device_id = p_device;
  return jsonb_build_object('fresh', made > 0, 'lat', stored.lat, 'lon', stored.lon, 'km', stored.distance_km);
end;
$$;
revoke all on function public.countrivo_week_guess(date, uuid, double precision, double precision, double precision, date, text) from public, anon, authenticated;
grant execute on function public.countrivo_week_guess(date, uuid, double precision, double precision, double precision, date, text) to service_role;

-- The board of one week: how many guessed, the nearest p_limit, and the asking device's own row and place.
-- On the board stand the guesses of players: devices that finished a daily game in that week, before or after the
-- guess. Anybody may guess and is told how far off they were, but a guess alone, from a browser opened for it, takes
-- nobody's place: its own answer carries rank null until the device has played.
-- Names are the ones the devices carry on the daily boards right now: the name of the latest published daily
-- result, none for a guest name, a hidden result or a publisher the asking device has blocked. A banned
-- publisher's guess is on nobody's board but its own. Device ids never leave this function.
create or replace function public.countrivo_week_board(p_week date, p_device uuid default null, p_limit integer default 3)
returns jsonb language sql stable security definer set search_path = public as $$
  with guesses as materialized (
    select g.device_id, g.lat, g.lon, g.distance_km, g.created_at,
      exists (select 1 from public.countrivo_runs r where r.device_id = g.device_id and r.mode = 'daily' and r.status = 'complete'
        and not r.archived and r.date_key between p_week and p_week + 6) as plays
    from public.countrivo_week_guesses g
    where g.week_key = p_week
      and (g.device_id = p_device or not exists (select 1 from public.countrivo_publisher_bans b where b.device_id = g.device_id))
  ), named as (
    select distinct on (r.device_id) r.device_id, r.display_name, r.place_country_code, r.moderation_hidden
    from public.countrivo_runs r
    where r.device_id in (select device_id from guesses where plays) and r.mode = 'daily' and r.status = 'complete' and r.published_at is not null
    order by r.device_id, r.published_at desc, r.id desc
  ), ranked as (
    select g.device_id, g.distance_km,
      rank() over (order by g.distance_km) as place,
      row_number() over (order by g.distance_km, g.created_at, g.device_id) as position,
      (n.display_name is not null and not n.moderation_hidden and n.display_name not like 'guest-%'
        and not exists (select 1 from public.countrivo_publisher_blocks k where k.viewer_id = p_device and k.publisher_id = g.device_id)) as shown,
      n.display_name, n.place_country_code
    from guesses g left join named n on n.device_id = g.device_id
    where g.plays
  )
  select jsonb_build_object(
    'count', (select count(*) from ranked),
    'you', (select jsonb_build_object('rank', (select place from ranked where device_id = p_device), 'km', distance_km, 'lat', lat, 'lon', lon) from guesses where device_id = p_device),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'rank', place, 'km', distance_km, 'you', device_id = p_device,
        'name', case when shown then display_name end,
        'place', case when shown then place_country_code end
      ) order by position) from ranked where position <= greatest(0, least(50, p_limit)) or device_id = p_device), '[]'::jsonb)
  );
$$;
revoke all on function public.countrivo_week_board(date, uuid, integer) from public, anon, authenticated;
grant execute on function public.countrivo_week_board(date, uuid, integer) to service_role;

-- "Delete my name and results" takes the guesses along: 20261224120000_countrivo_forget_and_cleanup.sql, the last
-- file of this release, holds that function whole.

notify pgrst, 'reload schema';
commit;
