/**
 * The date rules of scripts/build-data-timestamps.ts, tried on a temp copy of the real file.
 * A sitemap date is a claim to search engines, so: a file that is up to date is left alone,
 * a moved fingerprint is never dated without a rule saying what the change was, a run that
 * cannot date every moved key writes nothing at all, and each rule gives the date it promises.
 * Offline and read-only towards the repository; the script asks git for commit dates.
 * Run: ./node_modules/.bin/tsx scripts/check-data-timestamps.ts
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

interface Entry { hash: string; lastModified: string }
interface File { generatedAt: string; entries: Record<string, Entry> }

const repo = resolve(__dirname, "..");
const real = resolve(repo, "src/data/data-timestamps.json");
const fixture = mkdtempSync(resolve(tmpdir(), "countrivo-timestamps-"));
const copy = resolve(fixture, "data-timestamps.json");
let checks = 0;
const ok = (condition: unknown, message: string) => { assert.ok(condition, message); checks += 1; };
const equal = (actual: unknown, expected: unknown, message: string) => { assert.equal(actual, expected, message); checks += 1; };

const run = (...args: string[]) => {
  const result = spawnSync(process.execPath, [
    "--import", pathToFileURL(resolve(repo, "node_modules/tsx/dist/loader.mjs")).href,
    resolve(repo, "scripts/build-data-timestamps.ts"), "--file", copy, ...args,
  ], { cwd: repo, encoding: "utf8", timeout: 60_000 });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
};
const read = (): File => JSON.parse(readFileSync(copy, "utf8"));
const bytes = () => readFileSync(copy, "utf8");
/** Rewrites the copy as if these keys' fingerprints had moved since a known date. */
const OLD = "2026-01-02T03:04:05.000Z";
const move = (keys: string[], lastModified = OLD) => {
  const file = read();
  for (const key of keys) {
    ok(file.entries[key], `${key} is a key of the file`);
    file.entries[key] = { hash: "0000000000000000", lastModified };
  }
  writeFileSync(copy, `${JSON.stringify(file, null, 2)}\n`);
  return bytes();
};
const COUNTRY = "country:japan", LIST = "list:largest-countries";

try {
  const realBefore = readFileSync(real, "utf8");
  copyFileSync(real, copy);
  // The copy first becomes a file that is up to date for this tree, whatever state the real one is in.
  equal(run("--rebaseline").status, 0, "a rebaseline run succeeds");

  // 1. Nothing to decide: nothing is written, so `generatedAt` does not creep forward.
  const settled = bytes();
  const idle = run();
  equal(idle.status, 0, `a plain run on an up-to-date file succeeds: ${idle.out}`);
  equal(bytes(), settled, "a plain run on an up-to-date file writes nothing, generatedAt included");
  ok(/0 new, 0 moved, \d+ unchanged, 0 dropped/.test(idle.out), `it reports nothing to do: ${idle.out}`);
  equal(run("--check").status, 0, "--check passes on an up-to-date file");

  // 2. Two fingerprints moved and nobody says why: nothing is dated, nothing is written.
  const moved = move([COUNTRY, LIST]);
  const plain = run();
  equal(plain.status, 1, `a plain run with moved keys fails: ${plain.out}`);
  equal(bytes(), moved, "a plain run with moved keys writes nothing");
  ok(plain.out.includes(`moved ${COUNTRY} ${OLD} -> no date rule`) && plain.out.includes(`moved ${LIST} ${OLD} -> no date rule`), `it names every moved key: ${plain.out}`);
  ok(plain.out.includes("--date <prefix>=now") && plain.out.includes("=keep"), "it says how to date them");
  const dry = run("--dry-run");
  equal(dry.status, 0, "--dry-run only reports");
  equal(bytes(), moved, "--dry-run writes nothing");
  ok(dry.out.includes(`moved ${COUNTRY}`) && dry.out.includes(`moved ${LIST}`), "--dry-run prints the decisions");
  const check = run("--check");
  equal(check.status, 1, "--check fails while keys would move");
  equal(bytes(), moved, "--check writes nothing");
  // A rule for some of the moved keys is not enough: no half-written file.
  const partial = run("--date", "country:=keep");
  equal(partial.status, 1, `rules that leave a moved key undated fail: ${partial.out}`);
  equal(bytes(), moved, "and write nothing");
  ok(partial.out.includes(`moved ${LIST} ${OLD} -> no date rule`) && partial.out.includes(`moved ${COUNTRY} ${OLD} -> ${OLD} (keep)`), `the report tells the dated key from the undated one: ${partial.out}`);

  // 3. Each rule gives the date it promises, and only the moved keys change.
  const before = read();
  const ruled = run("--date", "country:=keep", "--date", "list:=now");
  equal(ruled.status, 0, `a run with a rule for every moved key succeeds: ${ruled.out}`);
  const after = read();
  equal(after.entries[COUNTRY].lastModified, OLD, "keep: the date stays");
  ok(after.entries[COUNTRY].hash !== "0000000000000000", "keep: the fingerprint is corrected");
  equal(after.entries[LIST].lastModified, after.generatedAt, "now: the date is this run");
  ok(after.generatedAt > before.generatedAt, "a run that writes moves generatedAt");
  for (const [key, entry] of Object.entries(before.entries)) {
    if (key !== COUNTRY && key !== LIST) assert.deepEqual(after.entries[key], entry, `${key} is untouched`);
  }
  checks += 1;
  equal(Object.keys(after.entries).length, Object.keys(before.entries).length, "no key appears or disappears");
  const quiet = bytes();
  equal(run().status, 0, "the file is up to date again");
  equal(bytes(), quiet, "and the next plain run writes nothing");

  // The longest prefix wins, `--date =now` covers everything, `--rebaseline` keeps everything.
  move([COUNTRY, LIST]);
  equal(run("--date", "=now", "--date", `${COUNTRY}=keep`).status, 0, "an empty prefix covers every key");
  equal(read().entries[COUNTRY].lastModified, OLD, "the longer prefix wins over the empty one");
  equal(read().entries[LIST].lastModified, read().generatedAt, "--date =now dates the rest today");
  move([COUNTRY, LIST]);
  equal(run("--rebaseline").status, 0, "--rebaseline covers every key");
  equal(read().entries[LIST].lastModified, OLD, "--rebaseline keeps every date");

  // A git revision: its commit date, forward only. Skipped outside a git checkout.
  const head = spawnSync("git", ["show", "-s", "--format=%cI", "HEAD^{commit}"], { cwd: repo, encoding: "utf8" });
  if (head.status === 0 && head.stdout.trim()) {
    const committed = new Date(head.stdout.trim()).toISOString();
    move([COUNTRY]);
    equal(run("--date", "country:=HEAD").status, 0, "a revision rule succeeds");
    equal(read().entries[COUNTRY].lastModified, committed, "a revision: the page is dated with that commit");
    const later = new Date(new Date(committed).getTime() + 1).toISOString();
    move([COUNTRY], later);
    equal(run("--date", "country:=HEAD").status, 0, "a revision rule on a newer date succeeds");
    equal(read().entries[COUNTRY].lastModified, later, "a revision never moves a date backwards");
    const unknown = run("--date", "country:=no-such-revision-here");
    ok(unknown.status !== 0, "an unknown revision ends the run");
  } else {
    console.log("check-data-timestamps: not a git checkout, the revision rule was not tried");
  }

  // 4. A key seen for the first time needs no rule; a key without a page is dropped.
  const whole = read();
  const { [COUNTRY]: gone, ...rest } = whole.entries;
  ok(gone, "the country key was there");
  writeFileSync(copy, `${JSON.stringify({ generatedAt: whole.generatedAt, entries: { ...rest, "country:atlantis-of-the-check": { hash: "0000000000000000", lastModified: OLD } } }, null, 2)}\n`);
  const fresh = run();
  equal(fresh.status, 0, `new and dropped keys need no rule: ${fresh.out}`);
  ok(fresh.out.includes(`new ${COUNTRY}`) && fresh.out.includes("dropped country:atlantis-of-the-check"), `both are reported: ${fresh.out}`);
  const seeded = read();
  ok(seeded.entries[COUNTRY] && seeded.entries[COUNTRY].lastModified <= seeded.generatedAt, "the new key is dated, not after the run");
  ok(!("country:atlantis-of-the-check" in seeded.entries), "the key without a page is gone");

  equal(readFileSync(real, "utf8"), realBefore, "the real data-timestamps.json was never touched");
} finally {
  rmSync(fixture, { recursive: true, force: true });
}

console.log(`check-data-timestamps: ${checks} checks passed`);
