/*
 * This week's place: the calendar, the distance, the content file and the rules that keep the place on the server.
 *   tsx scripts/check-weekly.ts
 * Reads files and runs pure functions. It starts no server and opens no connection.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { WEEK_TEXT, weekRange } from "@/features/weekly/words";
import { createHmac } from "node:crypto";
import { dealWeeks, WEEK_BLOCK } from "@/lib/weekly/deal";
import { distanceKm, isPin, ON_THE_SPOT_KM, onTheSpot, shownKm } from "@/lib/weekly/distance";
import { clueStates, guessOpen, isDateKey, weekOf } from "@/lib/weekly/week";
import { dateOffset } from "@/lib/daily-activity";

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
let checks = 0;
function check(name: string, run: () => void): void {
  try { run(); checks += 1; } catch (error) { console.error(`FAIL ${name}`); throw error; }
}

check("a week runs Monday to Sunday and is named by its Monday", () => {
  assert.deepEqual({ ...weekOf("2026-12-28"), days: undefined }, { weekKey: "2026-12-28", index: 0, phase: "clues", days: undefined });
  assert.equal(weekOf("2026-12-31").phase, "clues");
  assert.equal(weekOf("2026-12-31").index, 3);
  assert.equal(weekOf("2027-01-01").phase, "guess");
  assert.deepEqual([weekOf("2027-01-03").weekKey, weekOf("2027-01-03").index], ["2026-12-28", 6]);
  assert.deepEqual([weekOf("2027-01-04").weekKey, weekOf("2027-01-04").index], ["2027-01-04", 0]);
  // The weeks in which Berlin changes its clocks are seven days like any other.
  assert.deepEqual(weekOf("2027-03-28").days, ["2027-03-22", "2027-03-23", "2027-03-24", "2027-03-25", "2027-03-26", "2027-03-27", "2027-03-28"]);
  assert.equal(weekOf("2027-10-31").weekKey, "2027-10-25");
  assert.equal(dateOffset("2027-02-28", 1), "2027-03-01");
  assert.equal(isDateKey("2026-12-28"), true);
  assert.equal(isDateKey("28.12.2026"), false);
  assert.equal(isDateKey(20261228), false);
});

check("a clue is open only for a day with a finished daily", () => {
  const monday = weekOf("2026-12-28"), wednesday = weekOf("2026-12-30"), friday = weekOf("2027-01-01");
  assert.deepEqual(clueStates(monday, new Set()), ["waiting", "ahead", "ahead", "ahead"]);
  assert.deepEqual(clueStates(monday, new Set(["2026-12-28"])), ["open", "ahead", "ahead", "ahead"]);
  assert.deepEqual(clueStates(wednesday, new Set(["2026-12-28"])), ["open", "missed", "waiting", "ahead"]);
  assert.deepEqual(clueStates(wednesday, new Set(["2026-12-28", "2026-12-30"])), ["open", "missed", "open", "ahead"]);
  assert.deepEqual(clueStates(friday, new Set(["2026-12-29", "2026-12-31"])), ["missed", "open", "missed", "open"]);
  // A daily played on the guess days, or in another week, opens nothing.
  assert.deepEqual(clueStates(friday, new Set(["2027-01-01", "2026-12-27", "2027-01-04"])), ["missed", "missed", "missed", "missed"]);
});

check("the guess is open from Friday to Sunday of its own week", () => {
  assert.equal(guessOpen("2026-12-28", "2026-12-31"), false);
  assert.equal(guessOpen("2026-12-28", "2027-01-01"), true);
  assert.equal(guessOpen("2026-12-28", "2027-01-03"), true);
  assert.equal(guessOpen("2026-12-28", "2027-01-04"), false);
  assert.equal(guessOpen("2026-12-28", "2027-01-08"), false);
});

check("distances are great-circle distances", () => {
  const london = { lat: 51.5074, lon: -0.1278 }, paris = { lat: 48.8566, lon: 2.3522 };
  assert.ok(Math.abs(distanceKm(london, paris) - 343.6) < 1, String(distanceKm(london, paris)));
  assert.equal(distanceKm(paris, paris), 0);
  assert.ok(Math.abs(distanceKm({ lat: 0, lon: 179 }, { lat: 0, lon: -179 }) - 222.4) < 0.5);
  assert.ok(Math.abs(distanceKm({ lat: 90, lon: 0 }, { lat: -90, lon: 0 }) - 20015.1) < 1);
  assert.ok(distanceKm({ lat: 10, lon: 20 }, { lat: -10, lon: -160 }) <= 20015.2);
  assert.equal(shownKm(0), 0);
  assert.equal(shownKm(0.2), 1);
  assert.equal(shownKm(311.6), 312);
  assert.equal(isPin(1, 2), true);
  for (const bad of [[91, 0], [0, 181], [Number.NaN, 0], [0, Number.POSITIVE_INFINITY], ["1", 2], [null, 0]]) assert.equal(isPin(bad[0], bad[1]), false);
});

interface Place { kind: string; name: Record<string, string>; clues: Record<string, string[]>; story: Record<string, string>; countries: string[]; lat: number; lon: number; spotKm: number }
const data: { firstWeek: string; places: Place[] } = JSON.parse(read("src/data/weekly-places.json"));

check("the content file is what its script writes, whole blocks of places without their weeks", () => {
  execFileSync(process.execPath, [path.join(root, "scripts/build-weekly-places.mjs"), "--check"], { stdio: "pipe" });
  assert.ok(data.places.length >= WEEK_BLOCK && data.places.length % WEEK_BLOCK === 0, `${data.places.length} places`);
  assert.equal(weekOf(data.firstWeek).index, 0);
  data.places.forEach(place => {
    assert.ok(place.lat <= 85 && place.lat >= -65, `${place.name.en} is on the map`);
    assert.ok(!("week" in place), `${place.name.en} does not say its week`);
  });
  assert.equal(new Set(data.places.map(place => place.name.en)).size, data.places.length);
});

check("a wide place has its own radius for on the spot, and nothing is on the spot from farther than that", () => {
  assert.equal(ON_THE_SPOT_KM, 25);
  assert.equal(onTheSpot(25.4), true);
  assert.equal(onTheSpot(25.6), false);
  assert.equal(onTheSpot(40, 45), true);
  assert.equal(onTheSpot(45.6, 45), false);
  // A radius below the default never makes a place smaller than the default.
  assert.equal(onTheSpot(20, 5), true);
  for (const place of data.places) assert.ok(Number.isInteger(place.spotKm) && place.spotKm >= ON_THE_SPOT_KM && place.spotKm <= 60, `${place.name.en}: ${place.spotKm} km`);
  const wide = data.places.filter(place => place.spotKm > ON_THE_SPOT_KM);
  assert.ok(wide.length >= 1 && wide.length <= data.places.length / 4, `${wide.length} wide places`);
  // The page and the share sentence judge by the radius of the place, not by the constant.
  assert.match(read("src/server/weekly.ts"), /spotKm: place\.spotKm/);
  assert.match(read("src/features/weekly/week-told.tsx"), /onTheSpot\(you\.km, reveal\.spotKm\)/);
  assert.doesNotMatch(read("src/features/weekly/week-told.tsx") + read("src/features/weekly/words.ts") + read("src/features/weekly/week-round.tsx"), /ON_THE_SPOT_KM/);
  assert.equal(WEEK_TEXT.en.shareText(40, 45), "I found this week’s place on Countrivo. Where would you put your pin?");
  assert.equal(WEEK_TEXT.de.shareText(40, 25), "Ich lag 40 km neben dem Ort der Woche bei Countrivo. Wo würdest du den Pin setzen?");
});

check("the fourth clue leads to the region and not to the name", () => {
  // The script holds the list of what names a place by itself (`banned` in the content file) for all four clues.
  // Here: what the old fourth clues said, so that none of it comes back by a copy from the story.
  const gone = /Dunedin|Lake Toba|Tobasee|Samarkand|Pohnpei|Lighthouse Reef|Salar de Uyuni|Dambulla|Masvingo|Ouadane|Skaill|Orkney|Line Islands|Lord.Howe|Maranhão|Basili[ck]ata|Bering|Copenhagen|Kopenhagen|Malmö|Paro|Breda|Karakum|Santa Marta|Apurímac/;
  for (const place of data.places) for (const locale of ["en", "de"]) {
    const last = place.clues[locale][3];
    assert.doesNotMatch(last, gone, `${place.name.en}: ${last}`);
    for (const name of [place.name.en, place.name.de]) assert.ok(!last.toLowerCase().includes(name.toLowerCase()), `${place.name.en}: the fourth ${locale} clue names it`);
    assert.doesNotMatch(last, /\b\d+ km (north|south|east|west|nördlich|südlich|östlich|westlich) (of|von|der|des) (?!the Australian mainland|australischen Festlands)/, `${place.name.en}: the fourth ${locale} clue gives a distance from a named point`);
  }
});

check("the order of the places cannot be read from their names", () => {
  const names = data.places.map(place => place.name.en);
  assert.notDeepEqual(names, [...names].sort());
  const countries = data.places.map(place => place.countries[0]);
  assert.notDeepEqual(countries, [...countries].sort());
});

check("the server's secret deals the weeks", () => {
  const by = (secret: string) => (index: number) => createHmac("sha256", secret).update(`week-place|${index}`).digest("hex");
  const first = dealWeeks(data.places, by("one made-up secret")), again = dealWeeks(data.places, by("one made-up secret"));
  assert.deepEqual(first, again);
  assert.deepEqual([...first].sort((a, b) => a - b), data.places.map((_, index) => index));
  // The place written for the first week keeps it; the others move with the secret.
  const orders = Array.from({ length: 200 }, (_, n) => dealWeeks(data.places, by(`made-up secret ${n}`)));
  assert.ok(orders.every(order => order[0] === 0));
  assert.ok(new Set(orders.map(order => order[1])).size > 15);
  // One kind twice in a row only when nothing else is left, which is at the end of a block.
  for (const order of orders) for (let at = 1; at < WEEK_BLOCK; at += 1) if (data.places[order[at]].kind === data.places[order[at - 1]].kind)
    assert.ok(order.slice(at, WEEK_BLOCK).every(index => data.places[index].kind === data.places[order[at]].kind), "a kind follows itself although another was left");
  // Another block at the end changes no week before it.
  const longer = dealWeeks([...data.places, ...data.places.slice(0, WEEK_BLOCK)], by("one made-up secret"));
  assert.deepEqual(longer.slice(0, data.places.length), first);
  assert.equal(longer[data.places.length], data.places.length);
});

function sources(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(path.join(root, dir))) {
    const file = path.join(dir, entry);
    if (statSync(path.join(root, file)).isDirectory()) sources(file, found);
    else if (/\.(ts|tsx|mjs|js)$/.test(entry)) found.push(file);
  }
  return found;
}

check("only the server module reads the places, and no client file reaches it", () => {
  const readers = sources("src").filter(file => read(file).includes("weekly-places"));
  assert.deepEqual(readers, ["src/server/weekly.ts"]);
  assert.match(read("src/server/weekly.ts"), /^import "server-only";/);
  for (const file of sources("src/features/weekly").concat(sources("src/lib/weekly"))) {
    const text = read(file);
    if (/^"use client";/.test(text)) assert.doesNotMatch(text, /from "@\/server\//, `${file} is a client file and imports the server`);
  }
  // The round, the map and the note are the client side; the told place only gets what a view carries.
  for (const file of ["week-round.tsx", "week-map.tsx", "week-note.tsx"]) assert.match(read(`src/features/weekly/${file}`), /^"use client";/, file);
  assert.doesNotMatch(read("src/features/weekly/week-told.tsx"), /@\/server\//);
  assert.doesNotMatch(read("src/lib/weekly/types.ts"), /interface WeekClue[^}]*\b(lat|lon|name)\b/);
});

check("the server gives a clue only when open and the place only after a guess or the week", () => {
  const server = read("src/server/weekly.ts");
  assert.match(server, /state === "open" \? \{ text: place\.clues\[locale\]\[index\] \}/);
  assert.match(server, /reveal: guessed \? reveal\(place, locale\) : null/);
  assert.match(server, /board: guessed \? board : null/);
  // Last week's and earlier places are looked up strictly before the running week.
  assert.match(server, /calendar\(\)\.get\(dateOffset\(weekOf\(clock\.dateKey\)\.weekKey, -7\)\)/);
  assert.match(server, /place\.week < before/);
  // The distance is computed on the server from its own place; the action passes no distance through.
  assert.match(server, /p_km: distanceKm\(pin, place\)/);
  assert.doesNotMatch(read("src/app/actions/weekly.ts"), /km|distance/i);
});

check("the migration keeps one guess per device and week behind the service role", () => {
  const sql = read("supabase/migrations/20261224090000_countrivo_place_of_the_week.sql");
  assert.match(sql, /primary key \(week_key, device_id\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.countrivo_week_guesses from public, anon, authenticated/);
  assert.match(sql, /on conflict \(week_key, device_id\) do nothing/);
  assert.match(sql, /raise exception 'week_closed'/);
  // One network cannot fill the week: the guess carries the daily hash of its network and is refused after 120.
  assert.match(sql, /network_hash = p_network\) >= 120 then raise exception 'week_throttled'/);
  assert.match(read("src/server/weekly.ts"), /p_network: await dailyNetworkHash\(\)/);
  // Forgetting a browser and emptying old network hashes live in the last file of the release, and only there.
  assert.doesNotMatch(sql, /create or replace function public\.countrivo_forget_device/);
  const last = read("supabase/migrations/20261224120000_countrivo_forget_and_cleanup.sql");
  assert.match(last, /delete from public\.countrivo_week_guesses where device_id = p_device_id/);
  assert.match(last, /update public\.countrivo_week_guesses set network_hash = null/);
  assert.match(sql, /countrivo_publisher_bans/);
  assert.match(sql, /countrivo_publisher_blocks/);
  assert.equal((sql.match(/security definer set search_path = public/g) ?? []).length, 2);
  assert.doesNotMatch(sql, /grant [^;]* to (anon|authenticated)/);
});

check("both languages say the same things, without exclamation marks or dashes", () => {
  const en = WEEK_TEXT.en, de = WEEK_TEXT.de;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(de).sort());
  const said = (value: unknown): string[] => typeof value === "string" ? [value]
    : typeof value === "function" ? [String((value as (...args: unknown[]) => unknown)(2, "24", false))] : Object.values(value as object).flatMap(said);
  assert.equal(said(en).length, said(de).length);
  for (const text of [...said(en), ...said(de)]) assert.doesNotMatch(text, /[!\u2014\u2013]/, text);
  assert.equal(weekRange("2026-12-28", "en"), "28 December to 3 January");
  assert.equal(weekRange("2026-12-28", "de"), "28. Dezember bis 3. Januar");
  assert.equal(en.shareText(311.6, 25), "I was 312 km off this week’s place on Countrivo. Where would you put your pin?");
  assert.equal(de.shareText(1234.2, 25), "Ich lag 1.234 km neben dem Ort der Woche bei Countrivo. Wo würdest du den Pin setzen?");
  // A share never names the place: the sentence is built from the distance and the radius of the place alone.
  assert.equal(en.shareText.length, 2);
});

console.log(`check-weekly: ${checks} checks passed`);
