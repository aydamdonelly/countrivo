-- "Delete my name and results" and the daily cleanup, each whole, in the last file of the release (24 December 2026).
-- Four tables came with this release that know a browser: codes to move to another device (080000), the guess of the
-- week (090000), and seats and attempts in party rooms (100000). The two functions that have to know all of them are
-- defined here and in no other file of the release, so running an earlier file again changes neither.
-- Idempotent. Service role only. It refuses to run before the files whose tables it empties.
begin;
set local lock_timeout = '3s';

do $$
declare missing text;
begin
  select string_agg(name, ', ') into missing
  from unnest(array['countrivo_transfer_codes', 'countrivo_transfer_attempts', 'countrivo_week_guesses',
    'countrivo_party_rooms', 'countrivo_party_members', 'countrivo_party_attempts', 'countrivo_push_tokens']) as name
  where to_regclass('public.' || name) is null;
  if missing is not null then raise exception 'Apply the files 20261224080000 to 20261224110000 first. Missing: %', missing; end if;
end;
$$;

-- Every table that knows a browser, one line each. The newest definition before this one is that of
-- 20261028190000_countrivo_feedback_moderation.sql. A later migration must keep every line.
create or replace function public.countrivo_forget_device(p_device_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.countrivo_transfer_codes where device_id = p_device_id or used_by = p_device_id;
  delete from public.countrivo_transfer_attempts where device_id = p_device_id;
  delete from public.countrivo_week_guesses where device_id = p_device_id;
  delete from public.countrivo_party_members where device_id = p_device_id;
  delete from public.countrivo_party_attempts where device_id = p_device_id;
  delete from public.countrivo_push_tokens where device_id = p_device_id;
  delete from public.countrivo_feedback_reports where device_id = p_device_id;
  delete from public.countrivo_usage_events where device_id = p_device_id;
  delete from public.countrivo_feedback_vote_requests where device_id = p_device_id;
  delete from public.countrivo_feedback_votes where device_id = p_device_id;
  delete from public.countrivo_site_feedback where device_id = p_device_id;
  delete from public.countrivo_publisher_blocks where viewer_id = p_device_id or publisher_id = p_device_id;
  delete from public.countrivo_name_events where device_id = p_device_id;
  delete from public.countrivo_name_reports where device_id = p_device_id or run_id in (select id from public.countrivo_runs where device_id = p_device_id);
  delete from public.countrivo_runs where device_id = p_device_id;
  -- Existing moderation-ban identifiers remain; removed posts cascade their reports and votes.
end;
$$;

-- The daily cleanup of the usage rows (20261027120000, at most once a day, set off by any visit) also closes and
-- deletes rooms that are over, so that a quiet week does not keep the names of the last one, and drops used transfer
-- codes, old tries and the network hashes of the week's guesses.
create or replace function public.countrivo_maintain_usage()
returns void language plpgsql security definer set search_path = public as $$
declare removed bigint;
begin
  if (select next_cleanup_at > now() from public.countrivo_usage_maintenance where singleton) then return; end if;
  if not pg_try_advisory_xact_lock(hashtextextended('countrivo-usage-cleanup', 0)) then return; end if;
  if (select next_cleanup_at > now() from public.countrivo_usage_maintenance where singleton) then return; end if;
  with expired as (select event_key from public.countrivo_usage_events where created_at < now() - interval '90 days' order by created_at limit 10000)
  delete from public.countrivo_usage_events e using expired where e.event_key = expired.event_key;
  get diagnostics removed = row_count;
  perform public.countrivo_party_sweep();
  delete from public.countrivo_transfer_codes where created_at < now() - interval '1 day';
  delete from public.countrivo_transfer_attempts where created_at < now() - interval '1 day';
  update public.countrivo_week_guesses set network_hash = null where network_hash is not null and created_at < now() - interval '2 days';
  update public.countrivo_usage_maintenance set next_cleanup_at = now() + case when removed = 10000 then interval '1 minute' else interval '1 day' end where singleton;
end;
$$;

revoke all on function public.countrivo_forget_device(uuid) from public, anon, authenticated;
revoke all on function public.countrivo_maintain_usage() from public, anon, authenticated;
grant execute on function public.countrivo_forget_device(uuid) to service_role;
grant execute on function public.countrivo_maintain_usage() to service_role;

notify pgrst, 'reload schema';
commit;
