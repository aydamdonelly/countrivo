/*
 * "Forget this browser", the daily cleanup and the sweep of party rooms, run as the database runs them.
 *
 *   node scripts/check-cleanup.mjs <port>
 *
 * The port is that of a purely local database that holds every countrivo_* migration and answers POST /__sql with
 * {rows} or {error}. Only 127.0.0.1 is spoken to. Every row in here is made up, and the check leaves none behind.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const port = Number(process.argv[2]);
if (!Number.isInteger(port)) { console.error("usage: node scripts/check-cleanup.mjs <port of a local database>"); process.exit(2); }

async function sql(text) {
  const answer = await fetch(`http://127.0.0.1:${port}/__sql`, { method: "POST", body: text }).then(response => response.json());
  if (answer.error) throw new Error(`${answer.error.message ?? JSON.stringify(answer.error)}\n${text.slice(0, 300)}`);
  return answer.rows ?? [];
}
const one = async text => Object.values((await sql(text))[0] ?? {})[0];
const count = async text => Number(await one(text));

let checks = 0;
const is = (value, expected, what) => { assert.equal(value, expected, what); checks++; };

const hex = (seed) => seed.repeat(64).slice(0, 64);
const me = randomUUID(), other = randomUUID(), day = "2020-01-02";

/** One row in every table that knows a browser, for this device. */
async function rows(device, mark) {
  const run = await one(`insert into countrivo_runs(session_id, device_id, game_slug, mode, date_key, edition, seed, status, score_raw, score_max, score_sort_value, score_display, display_name)
    values ('${randomUUID()}', '${device}', 'pinpoint', 'daily', '${day}', 'check', 1, 'complete', 10, 1200, 10, '10 of 1,200', 'Check ${mark}') returning id`);
  const feedback = await one(`insert into countrivo_site_feedback(device_id, submission_id, scope, context, message) values ('${device}', '${randomUUID()}', 'site', 'site', 'A made-up message.') returning id`);
  const room = await one(`insert into countrivo_party_rooms(code) values ('${mark === "me" ? "BCDF" : "GHJK"}') returning id`);
  await sql(`insert into countrivo_party_members(room_id, device_id, display_name, is_host) values (${room}, '${device}', 'Check', true)`);
  await sql(`insert into countrivo_party_attempts(device_id, kind) values ('${device}', 'open')`);
  await sql(`insert into countrivo_name_events(device_id, ip_hash, date_key) values ('${device}', '${hex("a")}', '${day}')`);
  await sql(`insert into countrivo_usage_events(event_key, device_id, event) values ('check:${device}', '${device}', 'page_view')`);
  await sql(`insert into countrivo_week_guesses(week_key, device_id, lat, lon, distance_km) values ('2020-01-06', '${device}', 1, 2, 3)`);
  await sql(`insert into countrivo_push_tokens(token, device_id) values ('${hex(mark === "me" ? "a" : "9")}', '${device}')`);
  await sql(`insert into countrivo_transfer_attempts(device_id, network_hash, ok) values ('${device}', '${hex("b")}', false)`);
  await sql(`insert into countrivo_transfer_codes(code_hash, device_id, expires_at) values ('${hex(mark === "me" ? "c" : "d")}', '${device}', now() + interval '10 minutes')`);
  await sql(`insert into countrivo_feedback_votes(feedback_id, device_id, value) values (${feedback}, '${device}', 1)`);
  await sql(`insert into countrivo_feedback_vote_requests(device_id, request_id, feedback_id, value) values ('${device}', '${randomUUID()}', ${feedback}, 1)`);
  await sql(`insert into countrivo_feedback_reports(feedback_id, device_id, ip_hash, reason) values (${feedback}, '${device}', '${hex("e")}', 'Spam or advertising')`);
  return { run, feedback, room };
}

const knows = await sql(`select table_name t, column_name c from information_schema.columns where table_schema = 'public' and data_type = 'uuid' and column_name in ('device_id', 'viewer_id', 'publisher_id', 'used_by') order by 1, 2`);
const left = async device => { const found = {}; for (const { t, c } of knows) { const n = await count(`select count(*) from ${t} where ${c} = '${device}'`); if (n) found[`${t}.${c}`] = n; } return found; };

try {
  /* ── Forget this browser ─────────────────────────────────────────────────────────────────── */
  const mine = await rows(me, "me"), theirs = await rows(other, "other");
  // The two have met: each reported and blocked the other, voted on the other's idea, and one took over a code.
  await sql(`insert into countrivo_name_reports(run_id, device_id, reason) values (${mine.run}, '${other}', 'A made-up reason'), (${theirs.run}, '${me}', 'A made-up reason')`);
  await sql(`insert into countrivo_publisher_blocks(viewer_id, publisher_id) values ('${me}', '${other}'), ('${other}', '${me}')`);
  await sql(`insert into countrivo_feedback_votes(feedback_id, device_id, value) values (${theirs.feedback}, '${me}', -1), (${mine.feedback}, '${other}', 1)`);
  await sql(`insert into countrivo_transfer_codes(code_hash, device_id, expires_at, used_at, used_by) values ('${hex("f")}', '${randomUUID()}', now(), now(), '${me}')`);
  await sql(`insert into countrivo_publisher_bans(device_id) values ('${me}')`);
  const before = await left(me), others = await left(other);
  const expected = knows.map(({ t, c }) => `${t}.${c}`);
  assert.deepEqual(expected.filter(name => !before[name]), [], "the check has a row in every table that knows a browser"); checks++;

  await sql(`select countrivo_forget_device('${me}')`);
  // A ban outlives the browser on purpose.
  assert.deepEqual(await left(me), { "countrivo_publisher_bans.device_id": 1 }, "nothing else is left of the browser"); checks++;
  // The action deletes the reminder token itself as well: a database without the function's newest form would keep it.
  const action = readFileSync(new URL("../src/app/actions/anonymous-games.ts", import.meta.url), "utf8");
  assert.match(action, /countrivo_push_tokens"\)\.delete\(\)\.eq\("device_id", device\)/, "the action deletes the reminder token"); checks++;
  const after = await left(other);
  for (const [name, n] of Object.entries(others)) {
    // What the other one did to the forgotten browser went with it: the report on its name, the vote on its idea, the block.
    const gone = { "countrivo_name_reports.device_id": 1, "countrivo_feedback_votes.device_id": 1, "countrivo_publisher_blocks.viewer_id": 1, "countrivo_publisher_blocks.publisher_id": 1 }[name] ?? 0;
    is(after[name] ?? 0, n - gone, `${name} of somebody else`);
  }
  is(await count(`select count(*) from countrivo_party_rooms where id = ${mine.room}`), 1, "the room stays for its guests");
  await sql(`select countrivo_forget_device('${me}')`);
  checks++; // a second time is no error

  /* ── The sweep of party rooms ────────────────────────────────────────────────────────────── */
  const room = async (code, expires) => one(`insert into countrivo_party_rooms(code, expires_at) values ('${code}', now() + interval '${expires}') returning id`);
  const fresh = await room("MNPQ", "1 hour"), over = await room("RSTV", "-5 minutes"), old = await room("WXYZ", "-61 minutes");
  await sql(`insert into countrivo_party_members(room_id, device_id) values (${old}, '${other}'), (${fresh}, '${other}')`);
  await sql(`insert into countrivo_party_attempts(device_id, kind, created_at) values ('${other}', 'look', now() - interval '25 hours'), ('${other}', 'join', now() - interval '23 hours')`);
  is(Number(await one(`select countrivo_party_sweep()`)) >= 1, true, "the sweep says how many rooms it removed");
  const state = async id => (await sql(`select closed from countrivo_party_rooms where id = ${id}`))[0]?.closed;
  is(await state(fresh), false, "a room that is on stays open");
  is(await state(over), true, "a room whose time is up is closed");
  is(await state(old), undefined, "an hour later it is gone");
  is(await count(`select count(*) from countrivo_party_members where room_id = ${old}`), 0, "with the names of its players");
  is(await count(`select count(*) from countrivo_party_members where room_id = ${fresh}`), 1, "nobody else is touched");
  is(await count(`select count(*) from countrivo_party_attempts where device_id = '${other}' and kind = 'look'`), 0, "attempts go after a day");
  is(await count(`select count(*) from countrivo_party_attempts where device_id = '${other}' and kind = 'join'`), 1, "and not before");
  await sql(`insert into countrivo_party_rooms(code) values ('RSTV')`);
  checks++; // the letters of a closed room can be given out again

  /* ── The daily cleanup ───────────────────────────────────────────────────────────────────── */
  const aged = async (key, age) => sql(`insert into countrivo_usage_events(event_key, device_id, event, created_at) values ('check:${key}', '${other}', 'page_view', now() - interval '${age}')`);
  const kept = async key => count(`select count(*) from countrivo_usage_events where event_key = 'check:${key}'`);
  await aged("old", "91 days"); await aged("recent", "89 days");
  await sql(`insert into countrivo_transfer_codes(code_hash, device_id, created_at, expires_at) values ('${hex("1")}', '${other}', now() - interval '25 hours', now() - interval '24 hours')`);
  await sql(`insert into countrivo_transfer_attempts(device_id, network_hash, ok, created_at) values ('${other}', '${hex("2")}', true, now() - interval '25 hours')`);
  const late = await room("BCDG", "-2 hours");
  const guesser = randomUUID();
  await sql(`insert into countrivo_week_guesses(week_key, device_id, lat, lon, distance_km, network_hash, created_at) values ('2020-01-13', '${guesser}', 1, 2, 3, '${hex("3")}', now() - interval '49 hours'), ('2020-01-13', '${other}', 1, 2, 3, '${hex("4")}', now() - interval '47 hours')`);
  await sql(`insert into countrivo_usage_maintenance(singleton) values (true) on conflict do nothing`);
  await sql(`update countrivo_usage_maintenance set next_cleanup_at = now() - interval '1 second' where singleton`);
  await sql(`select countrivo_maintain_usage()`);
  is(await kept("old"), 0, "usage rows go after 90 days");
  is(await kept("recent"), 1, "and not before");
  is(await count(`select count(*) from countrivo_transfer_codes where code_hash = '${hex("1")}'`), 0, "used transfer codes go after a day");
  is(await count(`select count(*) from countrivo_transfer_attempts where network_hash = '${hex("2")}'`), 0, "and their attempts");
  is(await one(`select network_hash is null from countrivo_week_guesses where week_key = '2020-01-13' and device_id = '${guesser}'`), true, "a guess of the week forgets its network after two days");
  is(await one(`select network_hash is not null from countrivo_week_guesses where week_key = '2020-01-13' and device_id = '${other}'`), true, "and not before");
  is(await state(late), undefined, "the cleanup sweeps the party rooms too");
  is(await one(`select next_cleanup_at > now() + interval '23 hours' from countrivo_usage_maintenance where singleton`), true, "the next one is a day away");
  await aged("again", "91 days");
  await sql(`select countrivo_maintain_usage()`);
  is(await kept("again"), 1, "within the day it does nothing");

  /* ── Nobody but the server may call them ─────────────────────────────────────────────────── */
  for (const name of ["countrivo_forget_device(uuid)", "countrivo_maintain_usage()", "countrivo_party_sweep()"]) for (const role of ["anon", "authenticated"])
    is(await one(`select has_function_privilege('${role}', 'public.${name}', 'execute')`), false, `${role} cannot call ${name}`);
  console.log(`Forgetting and cleaning up: ${checks} checks passed on a local database.`);
} finally {
  for (const device of [me, other]) await sql(`select countrivo_forget_device('${device}')`).catch(() => undefined);
  await sql(`delete from countrivo_publisher_bans where device_id = '${me}'`).catch(() => undefined);
  await sql(`delete from countrivo_party_rooms where code in ('BCDF', 'GHJK', 'MNPQ', 'RSTV', 'WXYZ', 'BCDG')`).catch(() => undefined);
  await sql(`delete from countrivo_transfer_codes where code_hash = '${hex("f")}'`).catch(() => undefined);
}
