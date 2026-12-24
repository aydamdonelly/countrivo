-- Party rooms (24 December 2026): one player opens a room, friends come in with a link or a four-letter code,
-- everybody plays the same quick game at the same server time. No account. Nothing of a room reaches
-- countrivo_runs, the leaderboards, the streak or the day.
--
-- Idempotent. Service role only: no anon or authenticated access to any object. A room lives two hours.
-- Every function answers with jsonb; a refusal is {"error": "..."} and never an exception, so the attempt that
-- is counted for the rate limit stays written.
--
--   countrivo_party_open    a room and its host
--   countrivo_party_join    a guest (the limit of 12 is exact: the room row is locked)
--   countrivo_party_state   the ONE read of a poll: room, own row, players. It also settles a race whose clock
--                           has run out, hands the room on when the host is gone and keeps "seen" fresh.
--   countrivo_party_start   the host starts a round: the action deals the questions from a new seed and hands
--                           over the answer key; the key and the seed never leave the service role.
--   countrivo_party_answer  one answer, judged here against the key under a lock on the player's row;
--                           a repeated or late request changes nothing.
--   countrivo_party_game    the host picks another game in the lobby
--   countrivo_party_leave   leave, or (host) remove somebody
--   countrivo_party_sweep   closes rooms that are over, deletes them an hour later
--
-- Four letters only hold when nobody can search them. Joining and looking are counted; the three calls that are
-- for people in the room (start, game, leave) answer somebody who is not in it as if there were no such room.
begin;

create table if not exists public.countrivo_party_rooms (
  id bigint generated always as identity primary key,
  -- Consonants only and no L: no word can appear, and nothing is mixed up with I, 1, O or 0.
  code text not null check (code ~ '^[BCDFGHJKMNPQRSTVWXYZ]{4}$'),
  game text not null default 'flags' check (game in ('flags', 'higher', 'capitals')),
  status text not null default 'lobby' check (status in ('lobby', 'running', 'finished')),
  round integer not null default 0 check (round between 0 and 1000),
  seed bigint,
  -- The right option of every question of the running round, in order. Service role only.
  answer_key smallint[],
  seconds integer not null default 60 check (seconds between 10 and 300),
  lock_ms integer not null default 2000 check (lock_ms between 0 and 10000),
  starts_at timestamptz,
  ends_at timestamptz,
  finished_at timestamptz,
  winner_member_id bigint,
  closed boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '2 hours'
);
-- A code is unique among the rooms that are open; a closed room gives its letters back.
create unique index if not exists countrivo_party_open_code on public.countrivo_party_rooms(code) where not closed;
create index if not exists countrivo_party_rooms_expiry on public.countrivo_party_rooms(expires_at);

create table if not exists public.countrivo_party_members (
  id bigint generated always as identity primary key,
  room_id bigint not null references public.countrivo_party_rooms(id) on delete cascade,
  device_id uuid not null,
  -- Null is a guest without a name (a browser that may not publish names plays as Guest).
  display_name text check (display_name is null or char_length(display_name) between 2 and 20),
  place_country_code text check (place_country_code is null or place_country_code ~ '^[A-Z]{3}$'),
  is_host boolean not null default false,
  -- The first round this member plays: somebody who comes in during a race watches it and plays the next one.
  joined_round integer not null default 1,
  position integer not null default 0 check (position >= 0),
  correct integer not null default 0 check (correct >= 0),
  wrong integer not null default 0 check (wrong >= 0),
  streak integer not null default 0,
  best_streak integer not null default 0,
  fastest_ms integer,
  fastest_position integer,
  asked_at timestamptz,
  locked_until timestamptz,
  reached_at timestamptz,
  last_position integer,
  last_choice smallint,
  last_correct boolean,
  wins integer not null default 0,
  points integer not null default 0,
  rounds integer not null default 0,
  removed_at timestamptz,
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  unique (room_id, device_id)
);
create index if not exists countrivo_party_members_device on public.countrivo_party_members(device_id);

-- What the rate limits count: rooms opened, joins, and looks at a room by somebody who is not in it.
create table if not exists public.countrivo_party_attempts (
  id bigint generated always as identity primary key,
  device_id uuid not null,
  network_hash text,
  kind text not null check (kind in ('open', 'join', 'look')),
  created_at timestamptz not null default now()
);
create index if not exists countrivo_party_attempts_device on public.countrivo_party_attempts(device_id, created_at desc);
create index if not exists countrivo_party_attempts_network on public.countrivo_party_attempts(network_hash, created_at desc);

alter table public.countrivo_party_rooms enable row level security;
alter table public.countrivo_party_members enable row level security;
alter table public.countrivo_party_attempts enable row level security;
revoke all on public.countrivo_party_rooms, public.countrivo_party_members, public.countrivo_party_attempts from public, anon, authenticated;
grant all on public.countrivo_party_rooms, public.countrivo_party_members, public.countrivo_party_attempts to service_role;
revoke all on sequence public.countrivo_party_rooms_id_seq, public.countrivo_party_members_id_seq, public.countrivo_party_attempts_id_seq from public, anon, authenticated;
grant usage, select on sequence public.countrivo_party_rooms_id_seq, public.countrivo_party_members_id_seq, public.countrivo_party_attempts_id_seq to service_role;

-- How long after the clock an answer that was already on its way still counts. A race is settled after it.
create or replace function public.countrivo_party_grace() returns interval
language sql immutable set search_path = public as $$ select interval '800 milliseconds' $$;

-- Counts an attempt and says whether this device or this network has had too many of its kind.
create or replace function public.countrivo_party_throttled(p_device uuid, p_network text, p_kind text,
  p_window interval, p_device_limit integer, p_network_limit integer)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.countrivo_party_attempts
      where device_id = p_device and kind = p_kind and created_at > now() - p_window) >= p_device_limit then
    return true;
  end if;
  if p_network is not null and (select count(*) from public.countrivo_party_attempts
      where network_hash = p_network and kind = p_kind and created_at > now() - p_window) >= p_network_limit then
    return true;
  end if;
  insert into public.countrivo_party_attempts(device_id, network_hash, kind) values (p_device, p_network, p_kind);
  return false;
end;
$$;

create or replace function public.countrivo_party_sweep() returns integer
language plpgsql security definer set search_path = public as $$
declare removed integer;
begin
  update public.countrivo_party_rooms set closed = true where not closed and expires_at <= now();
  delete from public.countrivo_party_rooms where expires_at < now() - interval '1 hour';
  get diagnostics removed = row_count;
  delete from public.countrivo_party_attempts where created_at < now() - interval '1 day';
  return removed;
end;
$$;

-- Open a room. The action draws the code and tries another one when it is taken (error "code_taken").
create or replace function public.countrivo_party_open(p_device uuid, p_code text, p_game text, p_name text, p_place text, p_network text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_room bigint; v_name text := p_name;
begin
  perform pg_advisory_xact_lock(hashtextextended('party-open|' || p_device::text, 0));
  perform public.countrivo_party_sweep();
  if exists (select 1 from public.countrivo_party_rooms where code = p_code and not closed) then
    return jsonb_build_object('error', 'code_taken');
  end if;
  if public.countrivo_party_throttled(p_device, p_network, 'open', interval '1 hour', 8, 40) then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  -- A browser that may not publish names plays as a guest.
  if exists (select 1 from public.countrivo_publisher_bans where device_id = p_device) then v_name := null; end if;
  insert into public.countrivo_party_rooms(code, game) values (p_code, p_game) returning id into v_room;
  insert into public.countrivo_party_members(room_id, device_id, display_name, place_country_code, is_host, joined_round)
    values (v_room, p_device, v_name, p_place, true, 1);
  return jsonb_build_object('ok', true, 'code', p_code, 'guest', v_name is null);
end;
$$;

-- Join. The lock on the room row makes the limit of twelve exact. Coming back (same browser) changes the name only.
-- Two people of one name could not be told apart by anybody else in the room, so the second gets a number.
create or replace function public.countrivo_party_join(p_device uuid, p_code text, p_name text, p_place text, p_network text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_room public.countrivo_party_rooms; v_member public.countrivo_party_members; v_name text := p_name;
begin
  if public.countrivo_party_throttled(p_device, p_network, 'join', interval '10 minutes', 20, 120) then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  select * into v_room from public.countrivo_party_rooms where code = p_code and not closed for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if v_room.expires_at <= now() then return jsonb_build_object('error', 'over'); end if;
  if exists (select 1 from public.countrivo_publisher_bans where device_id = p_device) then v_name := null; end if;
  for v_number in 2..12 loop
    exit when not exists (select 1 from public.countrivo_party_members where room_id = v_room.id and device_id <> p_device
      and removed_at is null and lower(display_name) = lower(v_name));
    v_name := rtrim(left(p_name, 17)) || ' ' || v_number;
  end loop;
  select * into v_member from public.countrivo_party_members where room_id = v_room.id and device_id = p_device;
  if found then
    if v_member.removed_at is not null then return jsonb_build_object('error', 'removed'); end if;
    update public.countrivo_party_members set display_name = v_name, place_country_code = p_place, seen_at = now() where id = v_member.id;
    return jsonb_build_object('ok', true, 'code', p_code, 'guest', v_name is null);
  end if;
  if (select count(*) from public.countrivo_party_members where room_id = v_room.id and removed_at is null) >= 12 then
    return jsonb_build_object('error', 'full');
  end if;
  insert into public.countrivo_party_members(room_id, device_id, display_name, place_country_code, joined_round, is_host)
    values (v_room.id, p_device, v_name, p_place, v_room.round + 1,
      not exists (select 1 from public.countrivo_party_members where room_id = v_room.id and removed_at is null and is_host));
  return jsonb_build_object('ok', true, 'code', p_code, 'guest', v_name is null);
end;
$$;

-- The winner, decided once, under a lock on the room: most right answers, and among equals whoever got there first.
create or replace function public.countrivo_party_settle(p_room bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_room public.countrivo_party_rooms; v_winner bigint;
begin
  select * into v_room from public.countrivo_party_rooms where id = p_room for update;
  if not found or v_room.status <> 'running' or now() < v_room.ends_at + public.countrivo_party_grace() then return; end if;
  select id into v_winner from public.countrivo_party_members
    where room_id = p_room and removed_at is null and joined_round <= v_room.round and correct > 0
    order by correct desc, reached_at asc nulls last, id limit 1;
  update public.countrivo_party_rooms set status = 'finished', finished_at = now(), winner_member_id = v_winner where id = p_room;
  update public.countrivo_party_members
    set wins = wins + case when id = v_winner then 1 else 0 end, points = points + correct, rounds = rounds + 1
    where room_id = p_room and removed_at is null and joined_round <= v_room.round;
end;
$$;

-- The room always has one host who is there: the one who has waited longest takes over.
create or replace function public.countrivo_party_rehost(p_room bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_next bigint;
begin
  perform 1 from public.countrivo_party_rooms where id = p_room for update;
  if exists (select 1 from public.countrivo_party_members
      where room_id = p_room and removed_at is null and is_host and seen_at > now() - interval '20 seconds') then return; end if;
  select id into v_next from public.countrivo_party_members where room_id = p_room and removed_at is null
    order by (seen_at > now() - interval '10 seconds') desc, joined_at, id limit 1;
  if v_next is null then return; end if;
  update public.countrivo_party_members set is_host = (id = v_next) where room_id = p_room and is_host <> (id = v_next);
end;
$$;

-- The one read of a poll. Seed and answer key are in the answer for the server action only; it never passes them on.
create or replace function public.countrivo_party_state(p_device uuid, p_code text, p_network text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_room public.countrivo_party_rooms; v_me public.countrivo_party_members; v_host public.countrivo_party_members;
begin
  select * into v_room from public.countrivo_party_rooms where code = p_code and not closed order by id desc limit 1;
  if found then
    select * into v_me from public.countrivo_party_members where room_id = v_room.id and device_id = p_device;
  end if;
  -- Somebody who is not in the room: every look is counted, hit or miss, so a code cannot be searched for.
  if v_room.id is null or v_me.id is null or v_me.removed_at is not null then
    -- A player whose room has closed is told so; that is no look at a foreign room.
    if v_room.id is null and exists (select 1 from public.countrivo_party_members m join public.countrivo_party_rooms r on r.id = m.room_id
        where r.code = p_code and r.closed and m.device_id = p_device and m.removed_at is null) then
      return jsonb_build_object('error', 'over');
    end if;
    if public.countrivo_party_throttled(p_device, p_network, 'look', interval '10 minutes', 30, 150) then
      return jsonb_build_object('error', 'rate_limited');
    end if;
    if v_room.id is null then return jsonb_build_object('error', 'not_found'); end if;
    if v_room.expires_at <= now() then return jsonb_build_object('error', 'over'); end if;
    if v_me.removed_at is not null then return jsonb_build_object('error', 'removed'); end if;
    return jsonb_build_object('door', true, 'code', v_room.code, 'game', v_room.game, 'status', v_room.status,
      'count', (select count(*) from public.countrivo_party_members where room_id = v_room.id and removed_at is null),
      'host', (select display_name from public.countrivo_party_members where room_id = v_room.id and removed_at is null and is_host limit 1));
  end if;
  if v_room.expires_at <= now() then return jsonb_build_object('error', 'over'); end if;

  if v_room.status = 'running' and now() >= v_room.ends_at + public.countrivo_party_grace() then
    perform public.countrivo_party_settle(v_room.id);
    select * into v_room from public.countrivo_party_rooms where id = v_room.id;
    select * into v_me from public.countrivo_party_members where id = v_me.id;
  end if;
  select * into v_host from public.countrivo_party_members where room_id = v_room.id and removed_at is null and is_host limit 1;
  if v_host.id is null or (v_room.status <> 'running' and v_host.id <> v_me.id and v_host.seen_at < now() - interval '20 seconds') then
    perform public.countrivo_party_rehost(v_room.id);
    select * into v_me from public.countrivo_party_members where id = v_me.id;
  end if;
  if v_me.seen_at < now() - interval '3 seconds' then
    update public.countrivo_party_members set seen_at = now() where id = v_me.id;
  end if;

  return jsonb_build_object(
    'code', v_room.code, 'game', v_room.game, 'status', v_room.status, 'round', v_room.round,
    'seed', v_room.seed, 'key', to_jsonb(v_room.answer_key), 'seconds', v_room.seconds, 'lockMs', v_room.lock_ms,
    'now', (extract(epoch from now()) * 1000)::bigint,
    'startsAt', (extract(epoch from v_room.starts_at) * 1000)::bigint,
    'endsAt', (extract(epoch from v_room.ends_at) * 1000)::bigint,
    'expiresAt', (extract(epoch from v_room.expires_at) * 1000)::bigint,
    'winner', v_room.winner_member_id,
    'me', jsonb_build_object('id', v_me.id, 'lockedUntil', (extract(epoch from v_me.locked_until) * 1000)::bigint,
      'lastPosition', v_me.last_position, 'lastChoice', v_me.last_choice, 'lastCorrect', v_me.last_correct),
    'players', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.display_name, 'place', m.place_country_code, 'host', m.is_host,
        'playing', m.joined_round <= v_room.round, 'position', m.position, 'correct', m.correct, 'wrong', m.wrong,
        'bestStreak', m.best_streak, 'fastestMs', m.fastest_ms, 'fastestPosition', m.fastest_position,
        'reachedAt', (extract(epoch from m.reached_at) * 1000)::bigint,
        'wins', m.wins, 'points', m.points, 'rounds', m.rounds,
        'away', m.id <> v_me.id and m.seen_at < now() - interval '12 seconds')
        order by m.joined_at, m.id)
      from public.countrivo_party_members m where m.room_id = v_room.id and m.removed_at is null), '[]'::jsonb));
end;
$$;

-- The host starts round p_round. A second press (or a second tab) asks for a round that already runs and changes nothing.
create or replace function public.countrivo_party_start(p_device uuid, p_code text, p_round integer, p_game text,
  p_seed bigint, p_key smallint[], p_seconds integer, p_lock_ms integer, p_countdown_ms integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_room public.countrivo_party_rooms; v_host boolean; v_starts timestamptz;
begin
  select * into v_room from public.countrivo_party_rooms where code = p_code and not closed for update;
  if found then
    select is_host into v_host from public.countrivo_party_members where room_id = v_room.id and device_id = p_device and removed_at is null;
  end if;
  if v_host is null then return jsonb_build_object('error', 'not_found'); end if;
  if not v_host then return jsonb_build_object('error', 'not_host'); end if;
  if v_room.status = 'running' or v_room.round <> p_round - 1 then return jsonb_build_object('error', 'stale'); end if;
  v_starts := now() + make_interval(secs => p_countdown_ms / 1000.0);
  if v_room.expires_at <= v_starts + make_interval(secs => p_seconds) then return jsonb_build_object('error', 'over'); end if;
  update public.countrivo_party_rooms set status = 'running', round = p_round, game = p_game, seed = p_seed, answer_key = p_key,
      seconds = p_seconds, lock_ms = p_lock_ms, starts_at = v_starts, ends_at = v_starts + make_interval(secs => p_seconds),
      finished_at = null, winner_member_id = null
    where id = v_room.id;
  update public.countrivo_party_members set position = 0, correct = 0, wrong = 0, streak = 0, best_streak = 0,
      fastest_ms = null, fastest_position = null, asked_at = v_starts, locked_until = null, reached_at = null,
      last_position = null, last_choice = null, last_correct = null
    where room_id = v_room.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- One answer. Judged against the key under a lock on the player's row, so two requests for the same question
-- (a double tap, a second tab, a retry) count once. Answers with the state of the room, like a poll.
create or replace function public.countrivo_party_answer(p_device uuid, p_code text, p_round integer, p_position integer, p_choice integer, p_network text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_room public.countrivo_party_rooms; v_me public.countrivo_party_members; v_right boolean; v_ms integer; v_total integer; v_note text := null;
begin
  select * into v_room from public.countrivo_party_rooms where code = p_code and not closed order by id desc limit 1;
  if found then
    select * into v_me from public.countrivo_party_members
      where room_id = v_room.id and device_id = p_device and removed_at is null for update;
  end if;
  if v_room.id is not null and v_me.id is not null then
    v_total := coalesce(array_length(v_room.answer_key, 1), 0);
    if v_room.status <> 'running' or v_room.round <> p_round or now() < v_room.starts_at
        or now() >= v_room.ends_at + public.countrivo_party_grace() then v_note := 'closed';
    elsif v_me.joined_round > v_room.round then v_note := 'watching';
    elsif v_me.position <> p_position or v_me.position >= v_total then v_note := 'stale';
    elsif v_me.locked_until is not null and v_me.locked_until > now() then v_note := 'paused';
    else
      v_right := v_room.answer_key[p_position + 1] = p_choice;
      v_ms := greatest(0, (extract(epoch from now() - greatest(v_me.asked_at, v_room.starts_at)) * 1000)::integer);
      update public.countrivo_party_members set
          position = position + 1,
          correct = correct + case when v_right then 1 else 0 end,
          wrong = wrong + case when v_right then 0 else 1 end,
          streak = case when v_right then streak + 1 else 0 end,
          best_streak = case when v_right then greatest(best_streak, streak + 1) else best_streak end,
          fastest_ms = case when v_right and (fastest_ms is null or v_ms < fastest_ms) then v_ms else fastest_ms end,
          fastest_position = case when v_right and (fastest_ms is null or v_ms < fastest_ms) then p_position else fastest_position end,
          reached_at = case when v_right then now() else reached_at end,
          locked_until = case when v_right then null else now() + make_interval(secs => v_room.lock_ms / 1000.0) end,
          asked_at = case when v_right then now() else now() + make_interval(secs => v_room.lock_ms / 1000.0) end,
          last_position = p_position, last_choice = p_choice, last_correct = v_right, seen_at = now()
        where id = v_me.id;
      -- Everybody through every question: the clock need not run out.
      if v_me.position + 1 >= v_total and not exists (select 1 from public.countrivo_party_members
          where room_id = v_room.id and removed_at is null and joined_round <= v_room.round and position < v_total) then
        update public.countrivo_party_rooms set ends_at = least(ends_at, now()) where id = v_room.id;
      end if;
    end if;
  end if;
  return public.countrivo_party_state(p_device, p_code, p_network) || jsonb_build_object('note', v_note);
end;
$$;

create or replace function public.countrivo_party_game(p_device uuid, p_code text, p_game text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_room public.countrivo_party_rooms; v_host boolean;
begin
  select * into v_room from public.countrivo_party_rooms where code = p_code and not closed for update;
  if found then
    select is_host into v_host from public.countrivo_party_members where room_id = v_room.id and device_id = p_device and removed_at is null;
  end if;
  if v_host is null then return jsonb_build_object('error', 'not_found'); end if;
  if not v_host then return jsonb_build_object('error', 'not_host'); end if;
  if v_room.status = 'running' then return jsonb_build_object('error', 'stale'); end if;
  update public.countrivo_party_rooms set game = p_game where id = v_room.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Leave the room (p_member null), or as the host remove somebody: a removed player cannot come back into this room.
-- Whoever is in no such room has left it: that is the answer for a wrong code and for a stranger alike.
create or replace function public.countrivo_party_leave(p_device uuid, p_code text, p_member bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_room public.countrivo_party_rooms; v_me public.countrivo_party_members;
begin
  select * into v_room from public.countrivo_party_rooms where code = p_code and not closed for update;
  if found then
    select * into v_me from public.countrivo_party_members where room_id = v_room.id and device_id = p_device and removed_at is null;
  end if;
  if v_me.id is null then return jsonb_build_object('ok', true, 'left', true); end if;
  if p_member is null or p_member = v_me.id then
    delete from public.countrivo_party_members where id = v_me.id;
    if not exists (select 1 from public.countrivo_party_members where room_id = v_room.id and removed_at is null) then
      update public.countrivo_party_rooms set closed = true where id = v_room.id;
    elsif v_me.is_host then
      perform public.countrivo_party_rehost(v_room.id);
    end if;
    return jsonb_build_object('ok', true, 'left', true);
  end if;
  if not v_me.is_host then return jsonb_build_object('error', 'not_host'); end if;
  update public.countrivo_party_members set removed_at = now(), is_host = false where id = p_member and room_id = v_room.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- The daily cleanup runs the sweep too, and "Delete my name and results" takes a browser out of every room:
-- 20261224120000_countrivo_forget_and_cleanup.sql, the last file of this release, holds both functions whole.

revoke all on function public.countrivo_party_grace() from public, anon, authenticated;
revoke all on function public.countrivo_party_throttled(uuid, text, text, interval, integer, integer) from public, anon, authenticated;
revoke all on function public.countrivo_party_sweep() from public, anon, authenticated;
revoke all on function public.countrivo_party_open(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.countrivo_party_join(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.countrivo_party_settle(bigint) from public, anon, authenticated;
revoke all on function public.countrivo_party_rehost(bigint) from public, anon, authenticated;
revoke all on function public.countrivo_party_state(uuid, text, text) from public, anon, authenticated;
revoke all on function public.countrivo_party_start(uuid, text, integer, text, bigint, smallint[], integer, integer, integer) from public, anon, authenticated;
revoke all on function public.countrivo_party_answer(uuid, text, integer, integer, integer, text) from public, anon, authenticated;
revoke all on function public.countrivo_party_game(uuid, text, text) from public, anon, authenticated;
revoke all on function public.countrivo_party_leave(uuid, text, bigint) from public, anon, authenticated;
grant execute on function public.countrivo_party_grace() to service_role;
grant execute on function public.countrivo_party_throttled(uuid, text, text, interval, integer, integer) to service_role;
grant execute on function public.countrivo_party_sweep() to service_role;
grant execute on function public.countrivo_party_open(uuid, text, text, text, text, text) to service_role;
grant execute on function public.countrivo_party_join(uuid, text, text, text, text) to service_role;
grant execute on function public.countrivo_party_settle(bigint) to service_role;
grant execute on function public.countrivo_party_rehost(bigint) to service_role;
grant execute on function public.countrivo_party_state(uuid, text, text) to service_role;
grant execute on function public.countrivo_party_start(uuid, text, integer, text, bigint, smallint[], integer, integer, integer) to service_role;
grant execute on function public.countrivo_party_answer(uuid, text, integer, integer, integer, text) to service_role;
grant execute on function public.countrivo_party_game(uuid, text, text) to service_role;
grant execute on function public.countrivo_party_leave(uuid, text, bigint) to service_role;

notify pgrst, 'reload schema';
commit;
