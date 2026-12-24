/*
 * The device transfer against a LOCAL database (localdb/serve-local.sh): reuse, expiry, brute force, races,
 * who may call what, and what is stored. Refuses every host that is not this machine.
 *
 *   tsx scripts/check-device-transfer.ts [database-port, default 4420]
 */
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { groupTransferCode, readTransferCode, transferCodeFrom, TRANSFER_ALPHABET, TRANSFER_BITS, TRANSFER_LENGTH, TRANSFER_MINUTES } from "../src/lib/transfer-code";
import { hashTransferCode, randomTransferCode } from "../src/lib/transfer-hash";

const port = Number(process.argv[2] ?? process.env.COUNTRIVO_LOCAL_DB_PORT ?? 4420);
const base = `http://127.0.0.1:${port}`;
if (!Number.isInteger(port) || port < 1024) throw new Error("Give the port of the local database");

let passed = 0, failed = 0;
function ok(value: unknown, label: string): void {
  if (value) passed += 1;
  else { failed += 1; console.error(`FAIL ${label}`); }
}

const SECRET = "check-device-transfer-secret-made-up-0123456789abcdef";
const service = createClient(base, "local-service-key-made-up", { auth: { persistSession: false, autoRefreshToken: false } });
const anon = createClient(base, "local-anon-key-made-up", { auth: { persistSession: false, autoRefreshToken: false } });
const network = (): string => hashTransferCode(randomUUID(), SECRET);

async function sql(query: string): Promise<Record<string, unknown>[]> {
  const reply = await fetch(`${base}/__sql`, { method: "POST", body: query });
  const body = await reply.json() as { rows?: Record<string, unknown>[]; error?: string };
  if (!reply.ok || body.error) throw new Error(`sql failed: ${body.error ?? reply.status}`);
  return body.rows ?? [];
}
async function issue(device: string): Promise<{ code: string; error: string | null; expires: number }> {
  const code = randomTransferCode();
  const { data, error } = await service.rpc("countrivo_transfer_issue", { p_device: device, p_code_hash: hashTransferCode(code, SECRET) });
  return { code, error: error?.message ?? null, expires: Date.parse(String(data)) };
}
async function redeem(code: string, device: string, net = network()): Promise<{ source: string | null; error: string | null }> {
  const { data, error } = await service.rpc("countrivo_transfer_redeem", { p_code_hash: hashTransferCode(code, SECRET), p_device: device, p_network: net });
  return { source: typeof data === "string" ? data : null, error: error?.message ?? null };
}

async function main(): Promise<void> {
  const health = await fetch(`${base}/__health`).then(reply => reply.ok).catch(() => false);
  if (!health) throw new Error(`No local database on ${port}. Start one with localdb/serve-local.sh; this check never runs anywhere else.`);

  // The code itself
  ok(TRANSFER_BITS >= 50 && TRANSFER_BITS === TRANSFER_LENGTH * Math.log2(TRANSFER_ALPHABET.length), `a code carries ${TRANSFER_BITS} random bits`);
  ok(new Set(TRANSFER_ALPHABET).size === 32 && !/[01IO]/.test(TRANSFER_ALPHABET), "32 different signs, none of 0 1 I O");
  const tally = new Map<string, number>();
  for (let byte = 0; byte < 256; byte += 1) { const sign = transferCodeFrom(new Uint8Array(TRANSFER_LENGTH).fill(byte))[0]; tally.set(sign, (tally.get(sign) ?? 0) + 1); }
  ok(tally.size === 32 && [...tally.values()].every(count => count === 8), "every sign is equally likely");
  const sample = Array.from({ length: 2000 }, randomTransferCode);
  ok(new Set(sample).size === sample.length && sample.every(code => code.length === TRANSFER_LENGTH), "2000 fresh codes, all different, all twelve signs");
  const one = sample[0];
  ok(groupTransferCode(one) === `${one.slice(0, 4)} ${one.slice(4, 8)} ${one.slice(8)}`, "shown in three groups of four");
  ok(readTransferCode(groupTransferCode(one).toLowerCase()) === one && readTransferCode(`${one.slice(0, 4)}-${one.slice(4, 8)}-${one.slice(8)}`) === one, "read back in any case, with spaces or dashes");
  for (const bad of ["", one.slice(1), `${one}A`, `${one.slice(0, 11)}0`, `${one.slice(0, 11)}O`, `${one.slice(0, 11)}!`, 12, null, "A".repeat(41)]) ok(readTransferCode(bad) === null, `not a code: ${String(bad).slice(0, 16)}`);
  ok(hashTransferCode(one, SECRET) !== hashTransferCode(one, `${SECRET}x`) && /^[0-9a-f]{64}$/.test(hashTransferCode(one, SECRET)), "the stored value depends on the secret");
  let short = false; try { hashTransferCode(one, "short"); } catch { short = true; }
  ok(short, "a short secret is refused");

  // Issue and take
  const source = randomUUID(), target = randomUUID();
  const first = await issue(source);
  ok(first.error === null && Math.abs(first.expires - Date.now() - TRANSFER_MINUTES * 60_000) < 30_000, `a code lives ${TRANSFER_MINUTES} minutes`);
  const stored = await sql(`select * from countrivo_transfer_codes where device_id = '${source}'`);
  ok(stored.length === 1 && !JSON.stringify(stored).includes(first.code) && stored[0].code_hash === hashTransferCode(first.code, SECRET), "the table holds the keyed hash and never the code");
  const wrong = await redeem(randomTransferCode(), target);
  ok(wrong.source === null && wrong.error === null, "a wrong code gets nothing and no reason");
  const same = await redeem(first.code, source);
  ok(same.error?.includes("transfer_same_device"), "a device cannot take its own code");
  const taken = await redeem(first.code, target);
  ok(taken.source === source, "the right code hands out the identity it belongs to");
  const again = await redeem(first.code, target);
  ok(again.source === null, "the same code a second time: nothing");
  ok((await redeem(first.code, randomUUID())).source === null, "the same code from a third device: nothing");
  const used = await sql(`select used_by, used_at from countrivo_transfer_codes where device_id = '${source}'`);
  ok(used[0]?.used_by === target && used[0]?.used_at, "the row remembers when and by whom it was used");

  // Expiry
  const old = await issue(source);
  await sql(`update countrivo_transfer_codes set expires_at = now() - interval '1 second' where code_hash = '${hashTransferCode(old.code, SECRET)}'`);
  ok((await redeem(old.code, randomUUID())).source === null, "a code past its ten minutes: nothing");
  const stale = await issue(source), fresh = await issue(source);
  ok((await redeem(stale.code, randomUUID())).source === null, "a new code ends the one before it");
  ok((await redeem(fresh.code, randomUUID())).source === source, "the newest code works");

  // No more than five codes an hour
  const eager = randomUUID();
  const made = [];
  for (let index = 0; index < 6; index += 1) made.push(await issue(eager));
  ok(made.slice(0, 5).every(code => code.error === null) && made[5].error?.includes("transfer_issue_throttled"), "the sixth code within an hour is refused");
  ok((await sql(`select count(*)::int as n from countrivo_transfer_codes where device_id = '${eager}' and used_at is null and expires_at > now()`))[0]?.n === 1, "only one code of a device is alive at a time");

  // Guessing: a device
  const guesser = randomUUID(), victim = randomUUID();
  const prize = await issue(victim);
  for (let index = 0; index < 8; index += 1) await redeem(randomTransferCode(), guesser);
  const locked = await redeem(prize.code, guesser);
  ok(locked.error?.includes("transfer_throttled") && locked.source === null, "after eight wrong tries a device is refused, even with the right code");
  ok((await sql(`select used_at from countrivo_transfer_codes where code_hash = '${hashTransferCode(prize.code, SECRET)}'`))[0]?.used_at === null, "and the code it was refused is not used up");
  // Guessing: a network with many devices
  const net = network();
  for (let index = 0; index < 20; index += 1) await redeem(randomTransferCode(), randomUUID(), net);
  ok((await redeem(prize.code, randomUUID(), net)).error?.includes("transfer_throttled"), "after twenty wrong tries a network is refused, whatever device asks");
  ok((await redeem(prize.code, randomUUID())).source === victim, "somebody else, somewhere else, is not held up by that");
  // What guessing is worth: 8 tries an hour against 2^60 codes that each live ten minutes.
  ok(8 / 2 ** TRANSFER_BITS < 1e-17, "eight tries an hour against 2^60 codes");

  // A race for one code
  const racer = randomUUID();
  const contested = await issue(racer);
  const results = await Promise.all(Array.from({ length: 12 }, () => redeem(contested.code, randomUUID())));
  ok(results.filter(result => result.source === racer).length === 1 && results.filter(result => result.source === null && !result.error).length === 11, "twelve devices at once: exactly one gets it");
  // A race of codes for one device
  const hasty = randomUUID();
  const burst = await Promise.all(Array.from({ length: 8 }, () => issue(hasty)));
  ok(burst.filter(code => code.error === null).length === 5, "eight requests at once: five codes, never more");
  ok((await sql(`select count(*)::int as n from countrivo_transfer_codes where device_id = '${hasty}' and used_at is null and expires_at > now()`))[0]?.n === 1, "and one of them alive");

  // Who may not
  const banned = randomUUID(), honest = randomUUID();
  await sql(`insert into countrivo_publisher_bans(device_id) values ('${banned}')`);
  const forBanned = await issue(honest);
  ok((await redeem(forBanned.code, banned)).error?.includes("transfer_banned"), "a banned browser cannot take another identity");
  await sql(`delete from countrivo_publisher_bans where device_id = '${banned}'`);
  const anonIssue = await anon.rpc("countrivo_transfer_issue", { p_device: randomUUID(), p_code_hash: hashTransferCode(randomTransferCode(), SECRET) });
  const anonRedeem = await anon.rpc("countrivo_transfer_redeem", { p_code_hash: hashTransferCode(forBanned.code, SECRET), p_device: randomUUID(), p_network: network() });
  const anonPlaces = await anon.rpc("countrivo_device_places", { p_device: honest });
  const anonRead = await anon.from("countrivo_transfer_codes").select("*").limit(1);
  const anonTries = await anon.from("countrivo_transfer_attempts").select("*").limit(1);
  ok(anonIssue.error && anonRedeem.error && anonPlaces.error, "the public key can call none of the functions");
  ok((anonRead.error || !anonRead.data?.length) && (anonTries.error || !anonTries.data?.length), "the public key reads neither table");
  ok((await redeem(forBanned.code, randomUUID())).source === honest, "the code the public key tried is untouched");
  const grants = await sql(`select grantee, privilege_type from information_schema.role_table_grants where table_name in ('countrivo_transfer_codes','countrivo_transfer_attempts') and grantee in ('anon','authenticated','PUBLIC')`);
  const security = await sql(`select relname, relrowsecurity from pg_class where relname in ('countrivo_transfer_codes','countrivo_transfer_attempts')`);
  ok(grants.length === 0 && security.length === 2 && security.every(row => row.relrowsecurity === true), "row level security on, no grant to anon or authenticated");
  const execs = await sql(`select p.proname, r.rolname from pg_proc p cross join pg_roles r where p.proname in ('countrivo_transfer_issue','countrivo_transfer_redeem','countrivo_device_places','countrivo_forget_device') and r.rolname in ('anon','authenticated') and has_function_privilege(r.rolname, p.oid, 'execute')`);
  ok(execs.length === 0, "no function is executable by anon or authenticated");

  // Forgetting a device forgets its codes and tries
  await issue(source);
  await service.rpc("countrivo_forget_device", { p_device_id: source });
  await service.rpc("countrivo_forget_device", { p_device_id: guesser });
  ok((await sql(`select 1 from countrivo_transfer_codes where device_id = '${source}' or used_by = '${source}'`)).length === 0, "forgetting a device deletes its codes");
  ok((await sql(`select 1 from countrivo_transfer_attempts where device_id = '${guesser}'`)).length === 0, "and its tries");

  // The places of a device agree with a count by hand
  const anyRun = (await sql(`select device_id, game_slug, date_key::text as day, edition, score_sort_value from countrivo_runs where mode = 'daily' and status = 'complete' and display_name is not null and not moderation_hidden order by id limit 1`))[0];
  if (anyRun) {
    const { data } = await service.rpc("countrivo_device_places", { p_device: anyRun.device_id });
    const day = String(anyRun.day).slice(0, 10);
    const row = Array.isArray(data) ? data.find((place: { game_slug: string; date_key: string }) => place.game_slug === anyRun.game_slug && String(place.date_key).slice(0, 10) === day) : null;
    const byHand = (await sql(`select count(*) filter (where score_sort_value > ${Number(anyRun.score_sort_value)})::int as ahead, count(*)::int as n from countrivo_runs where game_slug = '${anyRun.game_slug}' and date_key = '${day}' and edition = '${anyRun.edition}' and mode = 'daily' and status = 'complete' and display_name is not null and not moderation_hidden`))[0];
    ok(row && Number(row.place) === Number(byHand.ahead) + 1 && Number(row.players) === Number(byHand.n), "a place is one more than the results ahead, among everyone on that board");
  }

  // Leave nothing behind
  await sql(`delete from countrivo_transfer_codes where device_id in ('${eager}','${victim}','${racer}','${hasty}','${honest}','${source}')`);
  await sql(`delete from countrivo_transfer_attempts where created_at > now() - interval '10 minutes'`);

  console.log(`device transfer: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}

main().catch(error => { console.error(error); process.exit(1); });
