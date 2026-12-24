-- A one-time code takes a device's identity (name, streak, results) to another device, and the page "You" reads a
-- device's places. No account and no address: the code is random, lives ten minutes and works once.
-- Idempotent. Service role only.
begin;

-- Only a keyed hash of a code is kept (HMAC-SHA-256 under a server secret, made in the action): a reader of this
-- table can neither use a code nor guess one offline.
create table if not exists public.countrivo_transfer_codes (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  device_id uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  used_at timestamptz,
  used_by uuid
);
create index if not exists countrivo_transfer_codes_device on public.countrivo_transfer_codes(device_id, created_at desc);

create table if not exists public.countrivo_transfer_attempts (
  id bigint generated always as identity primary key,
  device_id uuid not null,
  network_hash text not null check (network_hash ~ '^[0-9a-f]{64}$'),
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists countrivo_transfer_attempts_device on public.countrivo_transfer_attempts(device_id, created_at desc);
create index if not exists countrivo_transfer_attempts_network on public.countrivo_transfer_attempts(network_hash, created_at desc);

alter table public.countrivo_transfer_codes enable row level security;
alter table public.countrivo_transfer_attempts enable row level security;
revoke all on public.countrivo_transfer_codes, public.countrivo_transfer_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.countrivo_transfer_codes, public.countrivo_transfer_attempts to service_role;
revoke all on sequence public.countrivo_transfer_attempts_id_seq from public, anon, authenticated;
grant usage, select on sequence public.countrivo_transfer_attempts_id_seq to service_role;
comment on table public.countrivo_transfer_codes is 'One-time codes that move a device identity: keyed hash, device, ten minutes, single use. Never the code itself.';
comment on table public.countrivo_transfer_attempts is 'Tries to take a transfer code, per device and daily network hash, for throttling. Deleted after a day.';

-- A new code ends every earlier unused one of the same device. At most five an hour.
create or replace function public.countrivo_transfer_issue(p_device uuid, p_code_hash text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_expires timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('transfer|' || p_device::text, 0));
  if (select count(*) from public.countrivo_transfer_codes where device_id = p_device and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'transfer_issue_throttled';
  end if;
  -- The earlier rows stay for the count above; they only stop working.
  update public.countrivo_transfer_codes set expires_at = now() where device_id = p_device and used_at is null and expires_at > now();
  delete from public.countrivo_transfer_codes where created_at < now() - interval '1 day';
  insert into public.countrivo_transfer_codes(code_hash, device_id) values (p_code_hash, p_device) returning expires_at into v_expires;
  return v_expires;
end;
$$;

-- Takes a code: one statement marks it used and hands out its device, so two takers cannot both win.
-- Returns null for a code that is wrong, used or expired, and counts that try. After 8 failed tries of a device or
-- 20 of a network within an hour nothing is looked up at all, not even a right code.
create or replace function public.countrivo_transfer_redeem(p_code_hash text, p_device uuid, p_network text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_source uuid;
begin
  if p_device is null or p_network is null then raise exception 'transfer_invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('transfer-try|' || p_device::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('transfer-net|' || p_network, 0));
  if (select count(*) from public.countrivo_transfer_attempts where not ok and device_id = p_device and created_at > now() - interval '1 hour') >= 8
    or (select count(*) from public.countrivo_transfer_attempts where not ok and network_hash = p_network and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'transfer_throttled';
  end if;
  -- A browser that may not publish names does not get another identity this way.
  if exists(select 1 from public.countrivo_publisher_bans where device_id = p_device) then raise exception 'transfer_banned'; end if;
  -- The code of this very device changes nothing and is not used up.
  if exists(select 1 from public.countrivo_transfer_codes where code_hash = p_code_hash and device_id = p_device and used_at is null and expires_at > now()) then
    raise exception 'transfer_same_device';
  end if;
  update public.countrivo_transfer_codes set used_at = now(), used_by = p_device
    where code_hash = p_code_hash and used_at is null and expires_at > now() and device_id <> p_device
    returning device_id into v_source;
  insert into public.countrivo_transfer_attempts(device_id, network_hash, ok) values (p_device, p_network, v_source is not null);
  delete from public.countrivo_transfer_attempts where created_at < now() - interval '1 day';
  return v_source;
end;
$$;

revoke all on function public.countrivo_transfer_issue(uuid, text) from public, anon, authenticated;
revoke all on function public.countrivo_transfer_redeem(text, uuid, text) from public, anon, authenticated;
grant execute on function public.countrivo_transfer_issue(uuid, text) to service_role;
grant execute on function public.countrivo_transfer_redeem(text, uuid, text) to service_role;

-- The places a device reached on the daily boards of the last 120 days, one row per finished daily:
-- one more than the results strictly ahead on the same board, among everyone who finished it.
create or replace function public.countrivo_device_places(p_device uuid)
returns table(game_slug text, date_key date, place integer, players integer)
language sql stable security definer set search_path = public as $$
  select r.game_slug, r.date_key,
    1 + (select count(*) from public.countrivo_runs o where o.game_slug = r.game_slug and o.date_key = r.date_key and o.edition = r.edition
      and o.mode = 'daily' and o.status = 'complete' and o.display_name is not null and not o.moderation_hidden and o.score_sort_value > r.score_sort_value)::integer,
    (select count(*) from public.countrivo_runs o where o.game_slug = r.game_slug and o.date_key = r.date_key and o.edition = r.edition
      and o.mode = 'daily' and o.status = 'complete' and o.display_name is not null and not o.moderation_hidden)::integer
  from public.countrivo_runs r
  where r.device_id = p_device and r.mode = 'daily' and r.status = 'complete' and r.display_name is not null and not r.moderation_hidden
    and r.date_key >= current_date - 120
    -- A game that brought nothing has no place (scoredNothing in src/lib/day-table.ts). Blind Pick's best is 0.
    and (r.score_sort_value > 0 or r.game_slug = 'blind-pick');
$$;
revoke all on function public.countrivo_device_places(uuid) from public, anon, authenticated;
grant execute on function public.countrivo_device_places(uuid) to service_role;

-- Forgetting a device forgets its codes and its tries too: 20261224120000_countrivo_forget_and_cleanup.sql,
-- the last file of this release, holds that function whole.

notify pgrst, 'reload schema';
commit;
