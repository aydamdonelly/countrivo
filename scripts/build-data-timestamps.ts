/**
 * Builds src/data/data-timestamps.json: a per-page content fingerprint and the
 * date that content last actually changed.
 *
 * Google only honours <lastmod> when it is "consistently and verifiably
 * accurate". Stamping new Date() on every URL at build time is the exact
 * pattern that makes Google discard it, so instead we hash the data behind
 * each page and only move the date when the hash moves.
 *
 * Re-run after data, game copy or metadata changes. Look first, then say what the change was:
 *   ./node_modules/.bin/tsx scripts/build-data-timestamps.ts --dry-run
 *   ./node_modules/.bin/tsx scripts/build-data-timestamps.ts --date <prefix>=keep|now|<git revision>
 *
 * A moved fingerprint is never dated by guessing. A fingerprint moves when a page changed for
 * its readers, and also when only the fingerprint did (its own code, a regenerated data file,
 * a rounding change); the script cannot tell the two apart, so every moved key needs a rule,
 * `--date <prefix>=keep|now|<git revision>`, repeatable; the longest prefix wins:
 * - `now`: the page changes with this release. `--date =now` says so for every moved key.
 * - `keep`: the page did not change for a reader, only the fingerprint is corrected.
 *   `--rebaseline` is shorthand for `--date =keep`. Example: the rebuild's emoji strip
 *   moved 281 of 297 fingerprints without changing a page; stamping them would have put
 *   the same day on all 281 URLs, the unverifiable lastmod this file exists to prevent.
 * - a git revision: the page changed with that commit and its date was never moved.
 *   The commit date moves a claim forward only, and never past the present.
 * A run that leaves one moved key without a rule writes nothing and exits 1. A key seen for
 * the first time needs no rule (see `seedDateFor`), nor does a dropped one.
 *
 * Every run prints its decisions. A run with nothing to decide writes nothing, so the file's
 * `generatedAt` is the last run that changed it. `--dry-run` writes nothing. `--check` writes
 * nothing and exits 1 while any key would move, appear or be dropped. `--file <path>` reads
 * and writes another file; scripts/check-data-timestamps.ts tries these rules on a copy.
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { join, resolve } from "path";
import { LISTS } from "../src/content/lists";
import { ENTITY_COPY } from "../src/content/entity";
import { getGameContent } from "../src/content/games";
import { GAME_COPY } from "../src/lib/seo/game-copy";
import { gameSeoTexts } from "../src/lib/seo/game-metadata";
import { countryStories } from "../src/lib/data/country-stories";
import { PRACTICE_PAGES } from '../src/lib/seo/practice-pages';
import { SITE_PAGES, SITE_PAGE_SLUGS } from '../src/lib/seo/site-pages';
import { TOPIC_PAGES } from '../src/lib/seo/topic-pages';
import { TABLE_GAMES } from '../src/content/table';
import { worldStandings } from '../src/lib/data/world';
import { ALL_QUIZ_TOPICS, quizStamp } from '../src/content/quiz-topics';
import { quizFacts } from '../src/lib/data/quiz';
import { getAllCategories, getCategoryBySlug } from "../src/lib/data/categories";
import { getCountryByIso3 } from "../src/lib/data/countries";
import { listedIso3 } from "../src/lib/data/loader";
import { getStatValue } from "../src/lib/data/ranks";
import { surprisingPositions } from "../src/lib/data/surprising";
import { isGuessStat } from "../src/lib/game-logic/stat-guesser/engine";
import { isHoLStat } from "../src/lib/game-logic/higher-or-lower/stats";
import { sovereignRanking } from "../src/features/seo/ranking-data";
import { continentListData, statListData } from "../src/features/seo/list-data";

const args = process.argv.slice(2);
/** Print every decision and write nothing. */
const DRY_RUN = args.includes("--dry-run");
/** Exit 1 when the file is not up to date; write nothing. */
const CHECK = args.includes("--check");

/** Another file to read and write instead of the real one. */
const FILE = args.includes("--file") ? args[args.indexOf("--file") + 1] : undefined;
if (args.includes("--file") && !FILE) throw new Error("--file takes a path");

const REPO_ROOT = join(__dirname, "..");
const DATA_DIR = join(__dirname, "../src/data");
const OUTPUT_PATH = FILE ? resolve(FILE) : join(DATA_DIR, "data-timestamps.json");

interface CountryRecord {
  iso3: string;
  slug: string;
  [key: string]: unknown;
}

interface CategoryRecord {
  slug: string;
  [key: string]: unknown;
}

interface GameRecord {
  slug: string;
  [key: string]: unknown;
}

interface TimestampEntry {
  hash: string;
  lastModified: string;
}

interface TimestampFile {
  generatedAt: string;
  entries: Record<string, TimestampEntry>;
}

type StatTable = Record<string, Record<string, number | null>>;

// --------------- load ---------------

const countries: CountryRecord[] = JSON.parse(
  readFileSync(join(DATA_DIR, "countries.json"), "utf-8")
);

const categories: CategoryRecord[] = JSON.parse(
  readFileSync(join(DATA_DIR, "categories.json"), "utf-8")
);

const games: GameRecord[] = JSON.parse(
  readFileSync(join(DATA_DIR, "game-registry.json"), "utf-8")
);

const stats: StatTable = JSON.parse(readFileSync(join(DATA_DIR, "stats.json"), "utf-8"));

// --------------- hashing ---------------

/** JSON.stringify with object keys sorted at every depth, so key order in the
 *  source JSON can never move a hash. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
}

function hash(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex").slice(0, 16);
}

// --------------- build fingerprints ---------------

const hashes: Record<string, string> = {};
const COUNTRY_VIEW = readFileSync(join(REPO_ROOT, 'src/features/seo/country-page.tsx'), 'utf8');

for (const country of countries) {
  hashes[`country:${country.slug}`] = hash({
    country,
    stats: stats[country.iso3] ?? null,
    // The page prints its sovereign-state standings (src/lib/data/world.ts), not the
    // all-places ranks.json, so the fingerprint follows what is shown.
    standings: worldStandings(country.iso3).map(({ category, rank, count, sovereign }) => [category.slug, rank, count, sovereign]),
    // The story the page tells and the view that lays out its lead, size answer and quiz links.
    story: countryStories[country.iso3]?.story.en ?? null,
    view: COUNTRY_VIEW,
  });
}

for (const category of getAllCategories()) {
  const others = getAllCategories().filter((other) => other.slug !== category.slug).slice(0, 12);
  hashes[`category:${category.slug}`] = hash({
    category,
    // What the page prints (src/features/seo/category-page.tsx), not the raw table: the ranked
    // listed countries, how many are listed, the surprising positions, the practice block and
    // the twelve other rankings it links to.
    listed: listedIso3.length,
    rows: sovereignRanking(category.slug).map(({ iso3, rank }) => {
      const country = getCountryByIso3(iso3);
      return [rank, iso3, country?.displayName, country?.slug, country?.iso2, getStatValue(iso3, category.slug)];
    }),
    surprising: surprisingPositions(category.slug),
    practice: [isGuessStat(category.slug), isHoLStat(category.slug)],
    others: others.map((other) => [other.slug, other.label, other.source, other.sourceYear]),
  });
}

for (const list of LISTS) {
  const source = list.source;
  if (source.kind === "stat") {
    const category = getCategoryBySlug(source.category);
    const { covered, ranked } = statListData(source.category);
    hashes[`list:${list.slug}`] = hash({
      content: list,
      category: category ? [category.label, category.unit, category.source, category.sourceYear] : null,
      // The page states how many listed countries have a value and prints the top 50 of them.
      covered: covered.length,
      rows: ranked.map(({ iso3, rank, value }) => {
        const country = getCountryByIso3(iso3);
        return [rank, iso3, country?.displayName, country?.slug, country?.iso2, value];
      }),
    });
  } else if (source.kind === "continent") {
    const { countries: listed, others } = continentListData(source.continent);
    const population = getCategoryBySlug("population");
    const area = getCategoryBySlug("area-km2");
    hashes[`list:${list.slug}`] = hash({
      content: list,
      listed: listedIso3.length,
      sources: [population?.unit, population?.source, population?.sourceYear, area?.unit, area?.source, area?.sourceYear],
      rows: listed.map(({ country, pop, area: size }) => [country.iso3, country.displayName, country.slug, country.iso2, country.capital, pop, size]),
      others: others.map((country) => [country.iso3, country.displayName, country.slug, country.iso2, country.capital]),
    });
  } else {
    // The editorial pages print their own copy over the border graph and the primary-source examples.
    hashes[`list:${list.slug}`] = hash({content:list,borders:JSON.parse(readFileSync(join(DATA_DIR,"borders.json"),"utf8")),primaryCopy:readFileSync(join(REPO_ROOT,"src/content/discovery.ts"),"utf8")});
  }
}

for (const game of games) {
  hashes[`game:${game.slug}`] = hash({
    game,
    content: getGameContent(game.slug),
    // Both languages: /games/{slug} and /de/games/{slug} share this key.
    copy: GAME_COPY[game.slug] ?? null,
    metadata: gameSeoTexts(game.slug),
    article: readFileSync(join(REPO_ROOT, "src/features/seo/game-article.tsx"), "utf8"),
    entity: ENTITY_COPY[game.slug] ?? null,
  });
}

// The two topic pages that are no quiz by region: their copy lives in their own view.
const QUIZ_STAMPS = new Set(ALL_QUIZ_TOPICS.map(quizStamp));
for (const slug of PRACTICE_PAGES) {
  if (QUIZ_STAMPS.has(`practice:${slug}`)) continue;
  hashes[`practice:${slug}`] = hash({
    page: readFileSync(join(REPO_ROOT, `src/app/(en)/(seo)/practice/${slug}/page.tsx`), 'utf8'),
    view: readFileSync(join(REPO_ROOT, `src/features/seo/${slug}.tsx`), 'utf8'),
    styles: readFileSync(join(REPO_ROOT, `src/features/seo/${slug}.css`), 'utf8'),
    countries: countries.filter(country => ['JPN', 'BRA', 'NGA', 'IND'].includes(country.iso3)),
    ...(slug === 'urban-geography' ? { values: Object.fromEntries(Object.entries(stats).map(([iso3, values]) => [iso3, { urban: values['urban-population-pct'], population: values.population }])), categories: categories.filter(category => ['urban-population-pct', 'population'].includes(category.slug)) } : {}),
  });
}
for (const slug of TOPIC_PAGES) {
  if (QUIZ_STAMPS.has(`topic:${slug}`)) continue;
  hashes[`topic:${slug}`] = hash({
    page: readFileSync(join(REPO_ROOT, `src/app/(en)/(seo)/${slug}/page.tsx`), 'utf8'),
    view: readFileSync(join(REPO_ROOT, `src/features/seo/${slug}.tsx`), 'utf8'),
    styles: readFileSync(join(REPO_ROOT, `src/features/seo/${slug}.css`), 'utf8'),
  });
}
// The quizzes by region, /quiz/{slug} and the two that keep an address of their own (/practice/europe-flags,
// /world-map-quiz): the topic copy in both languages, the shared view and every answer, count and family the
// page prints. A map quiz also changes with the rules of its board.
for (const topic of ALL_QUIZ_TOPICS) {
  const facts = quizFacts(topic);
  hashes[quizStamp(topic)] = hash({
    topic,
    view: readFileSync(join(REPO_ROOT, 'src/features/seo/quiz-topic.tsx'), 'utf8'),
    styles: readFileSync(join(REPO_ROOT, 'src/features/seo/quiz.css'), 'utf8'),
    pool: facts.pool.map(country => [country.iso3, country.displayName, country.slug, country.subregion]),
    families: facts.families.map(family => [family.id, family.line, family.members.map(country => country.iso3)]),
    capitals: facts.capitals.map(row => [row.country.iso3, row.capitals, row.asked, row.note]),
    ...(topic.kind === 'map' ? { rules: readFileSync(join(REPO_ROOT, 'src/lib/game-logic/map-quiz/engine.ts'), 'utf8') } : {}),
  });
}
hashes['quiz:hub'] = hash({
  page: readFileSync(join(REPO_ROOT, 'src/app/(en)/(seo)/quiz/page.tsx'), 'utf8'),
  view: readFileSync(join(REPO_ROOT, 'src/features/seo/quiz-hub.tsx'), 'utf8'),
  topics: ALL_QUIZ_TOPICS.map(topic => [topic.slug, topic.name, topic.de.name, topic.publishAfter]),
});
// /about and /de/about share one key, like every page told in two languages.
for (const slug of SITE_PAGE_SLUGS) {
  const [first, ...more] = SITE_PAGES[slug].map(file => readFileSync(join(REPO_ROOT, file), 'utf8'));
  hashes[`page:${slug}`] = hash({ view: first, ...(more.length ? { more } : {}) });
}
hashes['practice:hub'] = hash({
  page: readFileSync(join(REPO_ROOT, 'src/app/(en)/(seo)/practice/page.tsx'), 'utf8'),
  games: TABLE_GAMES,
  topics: PRACTICE_PAGES,
});

// --------------- merge with previous run ---------------

let previous: Record<string, TimestampEntry> = {};
if (existsSync(OUTPUT_PATH)) {
  const parsed: TimestampFile = JSON.parse(readFileSync(OUTPUT_PATH, "utf-8"));
  previous = parsed.entries ?? {};
}

const now = new Date().toISOString();

/**
 * Seed date for a key seen for the FIRST time.
 *
 * A first run has no previous hash to compare against, so every key looks
 * "changed" and would be stamped `now`, which republishes the very bug this
 * script exists to kill: 301 URLs all claiming they changed today. The honest
 * answer for data that has not been touched since it was committed is the
 * commit date of the file it comes from. Only a hash that moves on a LATER run
 * is a real edit and earns `now`.
 */
const gitDateCache = new Map<string, string>();
function sourceCommitDate(relPath: string): string {
  const cached = gitDateCache.get(relPath);
  if (cached) return cached;
  let iso = now;
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cI", "--", relPath], {
      cwd: REPO_ROOT,
      encoding: "utf-8",
    }).trim();
    if (out) iso = new Date(out).toISOString();
  } catch {
    // Not a git checkout (or the file is untracked): fall back to now.
  }
  gitDateCache.set(relPath, iso);
  return iso;
}

/** Which source file each key namespace derives from. */
function seedDateFor(key: string): string {
  // These pages are introduced or materially revised with this namespace.
  if (key.startsWith('practice:') || key.startsWith('topic:') || key.startsWith('quiz:') || key.startsWith('page:')) return now;
  if (key.startsWith("game:")) return sourceCommitDate("src/data/game-registry.json");
  if (key.startsWith("category:")) return sourceCommitDate("src/data/categories.json");
  // country: and list: are both driven by the stats/ranks pipeline; take the
  // newest of the three inputs so the claim is never older than the data.
  const candidates = [
    sourceCommitDate("src/data/countries.json"),
    sourceCommitDate("src/data/stats.json"),
    sourceCommitDate("src/data/ranks.json"),
  ];
  return candidates.reduce((a, b) => (a > b ? a : b));
}

type DatePolicy = { kind: "keep" } | { kind: "now" } | { kind: "rev"; rev: string; iso: string };

function commitDate(rev: string): string {
  // Throws, and so ends the run, when the revision does not exist.
  const out = execFileSync("git", ["show", "-s", "--format=%cI", `${rev}^{commit}`], { cwd: REPO_ROOT, encoding: "utf-8" }).trim();
  return new Date(out).toISOString();
}

/** The `--date` rules (see the header), longest prefix first. */
function datePolicies(): { prefix: string; policy: DatePolicy }[] {
  const rules: { prefix: string; policy: DatePolicy }[] = args.includes("--rebaseline") ? [{ prefix: "", policy: { kind: "keep" } }] : [];
  args.forEach((arg, index) => {
    if (arg !== "--date") return;
    const rule = args[index + 1] ?? "";
    const at = rule.lastIndexOf("=");
    if (at < 0) throw new Error(`--date takes <prefix>=keep|now|<git revision>, got "${rule}"`);
    const value = rule.slice(at + 1);
    rules.push({ prefix: rule.slice(0, at), policy: value === "keep" || value === "now" ? { kind: value } : { kind: "rev", rev: value, iso: commitDate(value) } });
  });
  return rules.sort((a, b) => b.prefix.length - a.prefix.length);
}
const POLICIES = datePolicies();

/**
 * The date of a key whose fingerprint moved (`previous` set) or that is new (`previous`
 * undefined). `null` for a moved key no rule covers: the run then writes nothing.
 */
function dateFor(key: string, previous: string | undefined): { iso: string; why: string } | null {
  const policy = POLICIES.find((rule) => key.startsWith(rule.prefix))?.policy;
  if (!policy) return previous === undefined ? { iso: seedDateFor(key), why: "seed" } : null;
  if (policy.kind === "keep") return previous === undefined ? { iso: seedDateFor(key), why: "seed" } : { iso: previous, why: "keep" };
  if (policy.kind === "now") return { iso: now, why: "now" };
  // A commit date can move a claim forward only, and never past the present.
  const iso = previous !== undefined && previous > policy.iso ? previous : policy.iso;
  return { iso: iso < now ? iso : now, why: policy.rev };
}

const entries: Record<string, TimestampEntry> = {};
const decisions: string[] = [];
/** Moved keys no `--date` rule covers. */
const undated: string[] = [];

let unchanged = 0;
let changed = 0;
let added = 0;

for (const key of Object.keys(hashes).sort()) {
  const prev = previous[key];
  if (prev && prev.hash === hashes[key]) {
    entries[key] = { hash: prev.hash, lastModified: prev.lastModified };
    unchanged++;
  } else if (prev) {
    const date = dateFor(key, prev.lastModified);
    if (date) {
      entries[key] = { hash: hashes[key], lastModified: date.iso };
      decisions.push(`moved ${key} ${prev.lastModified} -> ${date.iso} (${date.why})`);
    } else {
      undated.push(key);
      decisions.push(`moved ${key} ${prev.lastModified} -> no date rule`);
    }
    changed++;
  } else {
    // dateFor returns null for a moved key only.
    const date = dateFor(key, undefined) ?? { iso: now, why: "now" };
    entries[key] = { hash: hashes[key], lastModified: date.iso };
    decisions.push(`new ${key} ${date.iso} (${date.why})`);
    added++;
  }
}

const removed = Object.keys(previous).filter((key) => !(key in hashes));
const pending = added + changed + removed.length;
const writes = !DRY_RUN && !CHECK && pending > 0 && undated.length === 0;

const output: TimestampFile = { generatedAt: now, entries };
if (writes) writeFileSync(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`);

for (const line of decisions) console.log(line);
for (const key of removed) console.log(`dropped ${key}`);
console.log(
  `data-timestamps.json${writes ? "" : pending ? " (not written)" : " (up to date, not written)"}: ${Object.keys(hashes).length} keys ` +
    `(${added} new, ${changed} moved, ${unchanged} unchanged, ${removed.length} dropped)`
);
if (undated.length > 0) {
  const prefixes = [...new Set(undated.map((key) => key.slice(0, key.indexOf(":") + 1)))].join(" ");
  console.log(
    `${undated.length} moved ${undated.length === 1 ? "key has" : "keys have"} no date rule (${prefixes}). Nothing is dated by guessing: say what the change was with ` +
      "--date <prefix>=now (the page changes with this release), =keep (only the fingerprint moved) or =<git revision> (it changed with that commit); --date =now covers every moved key."
  );
}
if (CHECK && pending > 0) {
  console.log("data-timestamps.json is out of date: run the script with --dry-run, read the decisions, then run it with the right --date rules.");
  process.exit(1);
}
if (!DRY_RUN && undated.length > 0) process.exit(1);
