-- A name that is kept is not a change of name (24 December 2026).
-- Every finished daily of a browser takes the name and flag its player chose last (src/server/remembered-name.ts).
-- Until now each of these counted like a name typed anew: after nine games nine of the ten changes an hour were used
-- up, and the second correction of a typo was refused. From here on the two limits look at changes only. A ban, a
-- closed board and the length of the name are checked as before.
-- One address may name 150 browsers a day instead of ten: a school class, a hall of residence and a mobile network
-- stand behind one address, and the eleventh of them was told to come back tomorrow. Every name still needs a daily
-- played to its end, and the limit per browser, the ban and the report button stay.
-- Who finished a daily just before midnight may still put a name on it on the day after. The board of that day is over
-- for playing, not for signing; until now the form refused a name typed one minute too late.
-- Idempotent. Service role only. The newest definition before this one is that of 20261027090000.
begin;
set local lock_timeout = '3s';

create or replace function public.countrivo_publish_name(p_run_id bigint, p_device uuid, p_ip text, p_day date, p_edition text, p_name text, p_place text)
returns setof public.countrivo_runs language plpgsql security definer set search_path = public as $$
declare chosen public.countrivo_runs; kept boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('publisher|' || p_device::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_ip || p_day::text, 0));
  if exists(select 1 from public.countrivo_publisher_bans where device_id = p_device) then raise exception 'publisher_banned'; end if;
  select * into chosen from public.countrivo_runs where id = p_run_id and device_id = p_device and status = 'complete' for update;
  if not found or (chosen.mode = 'daily' and not (chosen.date_key = p_day - 1 or (chosen.date_key = p_day and chosen.edition = p_edition))) then raise exception 'board_closed'; end if;
  if char_length(p_name) < 2 or char_length(p_name) > 20 then raise exception 'invalid_name'; end if;
  -- The name and flag this browser published last, on whichever of its results.
  select last.display_name = p_name and last.place_country_code is not distinct from p_place into kept
  from public.countrivo_runs last where last.device_id = p_device and last.published_at is not null
  order by last.published_at desc, last.id desc limit 1;
  if kept is not true then
    if (select count(*) from public.countrivo_name_events where device_id = p_device and created_at > now() - interval '1 hour') >= 10 then raise exception 'name_throttled'; end if;
    if not exists(select 1 from public.countrivo_name_events where device_id = p_device and ip_hash = p_ip and date_key = p_day)
      and (select count(distinct device_id) from public.countrivo_name_events where ip_hash = p_ip and date_key = p_day) >= 150 then raise exception 'network_throttled'; end if;
    insert into public.countrivo_name_events(device_id, ip_hash, date_key) values (p_device, p_ip, p_day);
  end if;
  return query update public.countrivo_runs set display_name = p_name, place_country_code = p_place, published_at = now() where id = p_run_id and device_id = p_device returning *;
end;
$$;
revoke all on function public.countrivo_publish_name(bigint, uuid, text, date, text, text, text) from public, anon, authenticated;
grant execute on function public.countrivo_publish_name(bigint, uuid, text, date, text, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
