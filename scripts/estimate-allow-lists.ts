/*
 * The allow-lists of the estimation games' sanitized views (Flag Mixer and Size Up), field by
 * field. Shared by scripts/check-estimate-sessions.ts, which runs them on every response of the
 * real session code, and scripts/check-estimate-html.mjs, which runs them on the view a real
 * page serialises. A key that is not listed fails: that is what makes the HTML check a leak
 * check without knowing the answer, because the session check proves that every field the open
 * phase allows is independent of it.
 *
 * It also holds what both checks search a piece of markup with: `fileReferences`, every file a
 * browser would fetch to draw it. An open Flag Mixer round may name none (a picture of the flag
 * is the answer), an open Size Up round only the flags of the two countries it names.
 *
 * Pure: reads the generated data files and the rules, opens no network, writes nothing.
 * This file is a library of the two checks and no check of its own.
 */
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { mixFlags } from "../src/lib/data/flag-mixer";
import { isHsl, isMixFamily, type Hsl } from "../src/lib/game-logic/flag-mixer/colour";
import { MAX_SCORE, ROUNDS, ROUND_WEIGHTS, START_L, START_S } from "../src/lib/game-logic/flag-mixer/rules";
import type { MixerView } from "../src/lib/game-logic/flag-mixer/view";
import { REFERENCE_ISO3, sizeUpPool } from "../src/lib/game-logic/size-up/engine";
import * as size from "../src/lib/game-logic/size-up/rules";
import { bestRow, type SizeUpView } from "../src/lib/game-logic/size-up/view";
import { factText, placeWords } from "../src/lib/game-logic/size-up/words";
import { differenceParts } from "../src/lib/game-logic/flag-mixer/rules";
import { differenceText, flagOwner, verdictText } from "../src/lib/game-logic/flag-mixer/words";
import { hslToRgb, unpackRgb } from "../src/lib/game-logic/flag-mixer/colour";
import { countryName } from "../src/i18n/countries";
import { LOCALES, type Locale } from "../src/i18n/locale";

/** A round that waits for its lock, a round that shows its answer, a finished board. */
export type Phase = "open" | "reveal" | "results";

const keysOf = (value: object): string[] => Object.keys(value).sort();

// ── the files a piece of markup names ──────────────────────────────────────────────────────

/** Elements that exist to load a file. */
const LOADING_ELEMENTS = new Set(["img", "image", "picture", "source", "video", "audio", "object", "embed", "iframe", "feimage"]);

/**
 * Every reference to a file in a piece of markup, as short descriptions: an element that loads one, an
 * attribute that names one (`src`, `srcset`, `poster`, `data`, `background`, and `href` on anything but a
 * link) and a `url()` that is not a reference to an id of the same document. Fragments (`#id`) are no files.
 * The site's own `Flag` component is three of them: an `img`, its `src` and its `srcset`.
 */
export function fileReferences(markup: string): string[] {
  const text = markup.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
  const found: string[] = [];
  for (const [tag, name] of text.matchAll(/<([A-Za-z][\w:-]*)\b[^>]*>/g)) {
    const element = name.toLowerCase();
    if (LOADING_ELEMENTS.has(element)) found.push(`<${name}>`);
    for (const [, attribute, , value] of tag.matchAll(/\s(src|srcset|poster|data|background|href|xlink:href)\s*=\s*(["'])(.*?)\2/gi)) {
      if (value === "" || value.startsWith("#") || (element === "a" && attribute.toLowerCase() === "href")) continue;
      found.push(`${attribute}="${value}"`);
    }
  }
  for (const [, target] of text.matchAll(/url\(\s*["']?([^"')]*)/gi)) if (!target.trim().startsWith("#")) found.push(`url(${target.trim()})`);
  return found;
}

/** The paths a file reference names: one for a `src`, several for a `srcset`, none for an element that only says that it loads. */
export function referencedPaths(reference: string): string[] {
  const value = /^[\w:]+="([\s\S]*)"$/.exec(reference)?.[1] ?? /^url\(([\s\S]*)\)$/.exec(reference)?.[1];
  if (value === undefined) return [];
  return value.split(",").map((part) => part.trim().split(/\s+/)[0]).filter(Boolean);
}

/** True when a text names a file of `code` (a country code of two letters, any case) under one of the directories that hold flag pictures. */
export function namesFlagFile(text: string, code: string, directories: readonly string[]): boolean {
  return directories.some((directory) => new RegExp(`/${directory}/[^"'\\s)]*\\b${code}\\b`, "i").test(text));
}

/**
 * The directories under public/ that hold one picture per country code: every place a flag file can be named
 * from. Read from the file system, so a new set of flag pictures is searched from the day it is added.
 * (public/quiz-flags holds the same pictures under keyed names; a page of these games names nothing there.)
 */
export function flagDirectories(): string[] {
  const root = path.resolve(__dirname, "..", "public");
  const codes = mixFlags.map((flag) => flag.iso2.toLowerCase());
  return readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).filter((name) => {
    const files = new Set(readdirSync(path.join(root, name)).map((file) => file.split(".")[0].toLowerCase()));
    return codes.filter((code) => files.has(code)).length * 2 > codes.length;
  }).sort();
}

// ── Flag Mixer ───────────────────────────────────────────────────────────────────────────

/**
 * A view is written for one reader. Its names are the language's own, so a name says which language the view is in:
 * the flag set by the name of each language. Where both languages spell a country alike the view reads the same in
 * both as far as the name goes, and the sentences beside it are held to the language the caller states.
 */
const flagByName: Readonly<Record<Locale, Map<string, (typeof mixFlags)[number]>>> = {
  en: new Map(mixFlags.map((flag) => [countryName("en", flag.iso3, flag.name), flag])),
  de: new Map(mixFlags.map((flag) => [countryName("de", flag.iso3, flag.name), flag])),
};
const ROUND_KEYS = ["art", "difference", "doubled", "family", "guess", "index", "iso2", "mixSlot", "name", "owner", "palette", "points", "start", "target", "total", "verdict"];
const ROW_KEYS = ["difference", "family", "guess", "iso2", "name", "owner", "points", "target", "verdict", "weight"];
const OWNER_KEYS = ["lead", "name"];
const HSL_KEYS = ["h", "l", "s"];
const isMix = (value: Hsl): boolean => keysOf(value).join() === HSL_KEYS.join() && isHsl(value);
const packed = (value: unknown): boolean => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffff;

/** Section 6.4 of the design, field by field. `nested` is a view that travels as `nextView`. Throws. */
export function assertMixerView(view: MixerView, phase: Phase, what: string, nested = false, locale: Locale = "en"): void {
  const fail = (why: string): never => assert.fail(`${what}: ${why}`);
  if (!LOCALES.includes(locale)) fail(`no language ${locale}`);
  /** The words after "the flag" are the language's own for the named flag, and nothing else. */
  const owned = (owner: { lead: string; name: string }, flag: (typeof mixFlags)[number], name: string): boolean => {
    const own = flagOwner(locale, flag.iso3, name);
    return keysOf(owner).join() === OWNER_KEYS.join() && owner.lead === own.lead && owner.name === own.name;
  };
  const expected = phase === "open" ? "mixing" : phase;
  if (view.phase !== expected) fail(`phase ${view.phase}, expected ${expected}`);
  const round = view.round;
  const lastRound = round !== null && round.index + 1 >= round.total;
  const top = ["history", "phase", "round", "total", ...(phase === "reveal" && !lastRound && !nested ? ["nextView"] : [])].sort();
  if (keysOf(view).join() !== top.join()) fail(`keys ${keysOf(view).join()}, expected ${top.join()}`);
  if (!Number.isInteger(view.total) || view.total < 0 || view.total > MAX_SCORE) fail(`total ${view.total}`);
  const rows = phase === "results" ? ROUNDS : (round?.index ?? 0) + (phase === "reveal" ? 1 : 0);
  if (view.history.length !== rows) fail(`${view.history.length} history rows, expected ${rows}`);
  view.history.forEach((row, i) => {
    if (keysOf(row).join() !== ROW_KEYS.join()) fail(`history row ${i} has keys ${keysOf(row).join()}`);
    const flag = flagByName[locale].get(row.name);
    if (!flag || row.iso2 !== flag.iso2) return fail(`history row ${i} names ${row.name} with code ${row.iso2}`);
    if (!owned(row.owner, flag, row.name)) fail(`history row ${i}: the words after "the flag" are ${JSON.stringify(row.owner)}`);
    if (!isMixFamily(row.family) || !isMix(row.guess) || !packed(row.target) || !Number.isInteger(row.points) || row.points < 0 || row.points > 100) fail(`history row ${i} is not a locked round`);
    if (row.weight !== (ROUND_WEIGHTS[i] ?? 1) || typeof row.difference !== "string" || !row.difference.endsWith(".")) fail(`history row ${i} has weight ${row.weight} and sentence ${row.difference}`);
    // The two lines on a mix are written from the mix, the shade and the points of the row, in the reader's language: they add nothing to them.
    if (isMixFamily(row.family) && isMix(row.guess) && packed(row.target)) {
      const parts = differenceParts(hslToRgb(row.guess), unpackRgb(row.target), row.family, row.points);
      if (row.difference !== differenceText(parts, locale) || row.verdict !== verdictText(parts, locale)) fail(`history row ${i}: "${row.verdict}" and "${row.difference}" are not the lines of its mix in ${locale}`);
    }
  });
  if (view.total !== view.history.reduce((sum, row) => sum + row.points * row.weight, 0)) fail("the total is not the sum of the locked rounds");
  if (phase === "results") {
    if (round !== null) fail("a finished board still shows a round");
    return;
  }
  if (!round) return fail("no round on the table");
  if (keysOf(round).join() !== ROUND_KEYS.join()) fail(`round keys ${keysOf(round).join()}`);
  const flag = flagByName[locale].get(round.name);
  if (!flag) return fail(`no flag is called ${round.name}`);
  if (!owned(round.owner, flag, round.name)) fail(`the words after "the flag" are ${JSON.stringify(round.owner)}`);
  if (!Number.isInteger(round.index) || round.index < 0 || round.index >= ROUNDS || round.total !== ROUNDS || round.doubled !== ((ROUND_WEIGHTS[round.index] ?? 1) > 1)) fail(`position ${round.index} of ${round.total}, doubled ${round.doubled}`);
  // The template and the colours that stay on screen are the data file's, so they say what the name says and nothing more.
  if (round.art !== flag.art) fail("the template is not the named flag's");
  if (/rgb\(|#[0-9a-f]{3,8}\b|currentColor/i.test(round.art.replace(/#\{p\}[\w.-]+/g, ""))) fail("the template holds a colour");
  if (!Number.isInteger(round.mixSlot) || round.mixSlot < 0 || round.mixSlot >= flag.palette.length || round.palette.length !== flag.palette.length) fail(`mix slot ${round.mixSlot} of ${round.palette.length}`);
  round.palette.forEach((entry, i) => {
    if (i === round.mixSlot ? entry !== -1 : entry !== flag.palette[i]) fail(`palette entry ${i} is ${entry}`);
  });
  const slot = flag.slots.find((candidate) => candidate.i === round.mixSlot);
  if (!slot || slot.family !== round.family) fail(`the ${round.family} is not a colour the flag can ask for at slot ${round.mixSlot}`);
  if (!isMix(round.start) || round.start.s !== START_S || round.start.l !== START_L) fail("the opening colour is not a mid-tone the sliders can hold");
  if (phase === "open") {
    for (const key of ["iso2", "guess", "target", "points", "difference", "verdict"] as const) if (round[key] !== null) fail(`${key} is ${JSON.stringify(round[key])} before the lock`);
    return;
  }
  if (round.iso2 !== flag.iso2) fail(`the reveal's code is ${round.iso2}`);
  if (!round.guess || !isMix(round.guess) || !packed(round.target) || round.points === null || !Number.isInteger(round.points) || round.points < 0 || round.points > 100 || typeof round.difference !== "string" || typeof round.verdict !== "string") fail("the reveal is incomplete");
  const row = view.history[round.index];
  if (!row || row.name !== round.name || row.target !== round.target || row.points !== round.points || row.difference !== round.difference || row.verdict !== round.verdict) fail("the reveal and its history row disagree");
  if (view.nextView) {
    assertMixerView(view.nextView, "open", `${what}, nextView`, true, locale);
    if (view.nextView.round?.index !== round.index + 1 || view.nextView.total !== view.total || view.nextView.history.length !== view.history.length) fail("nextView is not the round that follows");
  }
}

// ── Size Up ──────────────────────────────────────────────────────────────────────────────

const SIZE_ROUND_KEYS = ["doubled", "guess", "index", "points", "reference", "target", "total", "truth"];
const SIZE_ROW_KEYS = ["fact", "guess", "points", "reference", "target", "weight"];
const REFERENCE_KEYS = ["area", "beside", "called", "iso2", "many", "name", "outline"];
const TARGET_KEYS = ["beside", "called", "iso2", "many", "name", "outline"];
const PICTURE_KEYS = ["reference", "row", "target"];
const OUTLINE_KEYS = ["d", "h", "w"];
const TRUTH_KEYS = ["area", "fact", "slug"];
const ROW_REFERENCE_KEYS = ["area", "beside", "called", "iso2", "many", "name"];
const ROW_TARGET_KEYS = ["area", "beside", "called", "iso2", "many", "name", "slug"];
const isStep = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= -size.SLIDER_STEPS && value <= size.SLIDER_STEPS;
const isPoints = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100;

/** The square units an outline covers: the shoelace formula over every ring of its path, or NaN for a path of another kind. */
export function outlineUnits(d: string): number {
  if (!/^[Mlz\d\s-]+$/.test(d)) return Number.NaN;
  let total = 0;
  for (const ring of d.split("z").filter(Boolean)) {
    const parts = /^M(-?\d+) (-?\d+)l(.*)$/.exec(ring);
    if (!parts) return Number.NaN;
    let x = Number(parts[1]);
    let y = Number(parts[2]);
    const startX = x, startY = y;
    let sum = 0;
    const steps = (parts[3].match(/-?\d+/g) ?? []).map(Number);
    for (let i = 0; i + 1 < steps.length; i += 2) {
      const nx = x + steps[i], ny = y + steps[i + 1];
      sum += x * ny - nx * y;
      x = nx;
      y = ny;
    }
    sum += x * startY - startX * y;
    total += sum / 2;
  }
  return Math.abs(total);
}

/** The width and height a path covers, in its own units: the bounding box over every ring, or null for a path of another kind. */
export function outlineBox(d: string): { w: number; h: number } | null {
  if (!/^[Mlz\d\s-]+$/.test(d)) return null;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const ring of d.split("z").filter(Boolean)) {
    const parts = /^M(-?\d+) (-?\d+)l(.*)$/.exec(ring);
    if (!parts) return null;
    let x = Number(parts[1]);
    let y = Number(parts[2]);
    const see = () => { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); };
    see();
    const steps = (parts[3].match(/-?\d+/g) ?? []).map(Number);
    for (let i = 0; i + 1 < steps.length; i += 2) { x += steps[i]; y += steps[i + 1]; see(); }
  }
  return Number.isFinite(left) ? { w: right - left, h: bottom - top } : null;
}

/**
 * How far the stated box of an outline may stand out beyond its path. scripts/build-size-up.mjs states the box of
 * the outline before it is simplified, rounded up, and the simplified path lies inside it: by 3 units at most over
 * the whole pool, and never the other way round.
 */
export const OUTLINE_BOX_SLACK = 3;

/**
 * Is `w` x `h` the box of the path `d`? A box that is the path's own says what the path says, a shape and no
 * size. A box in km (the index entry's, which never leaves the server) is another pair of numbers, and with the
 * unit box beside it would say the size.
 */
export function isBoxOfPath(outline: { d: string; w: number; h: number }): boolean {
  const box = outlineBox(outline.d);
  if (!box || !Number.isInteger(outline.w) || !Number.isInteger(outline.h)) return false;
  return outline.w >= box.w && outline.w - box.w <= OUTLINE_BOX_SLACK && outline.h >= box.h && outline.h - box.h <= OUTLINE_BOX_SLACK;
}

/**
 * The pool by display name. An outline of the pool says a shape and no size: it is a plain
 * relative path that covers OUTLINE_UNITS squared whatever the country (within 1 %, which is
 * the rounding to whole units), in a box that is the path's own. A view may carry such an
 * outline and no other.
 */
const sizeEntries = sizeUpPool().map((country) => ({ country, normalised: Math.abs(outlineUnits(country.outline.d) / size.OUTLINE_UNITS ** 2 - 1) <= 0.01 }));
const sizeByName: Readonly<Record<Locale, Map<string, (typeof sizeEntries)[number]>>> = {
  en: new Map(sizeEntries.map((entry) => [countryName("en", entry.country.iso3, entry.country.name), entry])),
  de: new Map(sizeEntries.map((entry) => [countryName("de", entry.country.iso3, entry.country.name), entry])),
};
type PoolCountry = (typeof sizeEntries)[number]["country"];

/** Section 11.4 of the design, field by field. `nested` is a view that travels as `nextView`. Throws. */
export function assertSizeUpView(view: SizeUpView, phase: Phase, what: string, nested = false, locale: Locale = "en"): void {
  const fail = (why: string): never => assert.fail(`${what}: ${why}`);
  if (!LOCALES.includes(locale)) fail(`no language ${locale}`);
  /** The forms of a name are the language's own for that country: a view carries words, and no code they could be looked up by. */
  const wordsOf = (country: PoolCountry) => placeWords(locale, country.iso3, countryName(locale, country.iso3, country.name));
  const worded = (shown: { name: string; called: string; beside: string; many: boolean }, country: PoolCountry): boolean => {
    const own = wordsOf(country);
    return shown.name === own.name && shown.called === own.called && shown.beside === own.beside && shown.many === own.many;
  };
  const factOf = (reference: PoolCountry, target: PoolCountry): string => factText({ ...wordsOf(reference), area: reference.area }, { ...wordsOf(target), area: target.area }, locale);
  const expected = phase === "open" ? "sizing" : phase;
  if (view.phase !== expected) fail(`phase ${view.phase}, expected ${expected}`);
  const round = view.round;
  const lastRound = round !== null && round.index + 1 >= round.total;
  const top = ["history", "phase", "round", "total", ...(phase === "reveal" && !lastRound && !nested ? ["nextView"] : []), ...(phase === "results" ? ["picture"] : [])].sort();
  if (keysOf(view).join() !== top.join()) fail(`keys ${keysOf(view).join()}, expected ${top.join()}`);
  if (!Number.isInteger(view.total) || view.total < 0 || view.total > size.MAX_SCORE) fail(`total ${view.total}`);
  const rows = phase === "results" ? size.ROUNDS : (round?.index ?? 0) + (phase === "reveal" ? 1 : 0);
  if (view.history.length !== rows) fail(`${view.history.length} history rows, expected ${rows}`);
  view.history.forEach((row, i) => {
    if (keysOf(row).join() !== SIZE_ROW_KEYS.join()) fail(`history row ${i} has keys ${keysOf(row).join()}`);
    if (keysOf(row.reference).join() !== ROW_REFERENCE_KEYS.join() || keysOf(row.target).join() !== ROW_TARGET_KEYS.join()) fail(`history row ${i} has countries with keys ${keysOf(row.reference).join()} and ${keysOf(row.target).join()}`);
    const reference = sizeByName[locale].get(row.reference.name)?.country;
    const target = sizeByName[locale].get(row.target.name)?.country;
    if (!reference || !target || reference === target) return fail(`history row ${i} names ${row.reference.name} and ${row.target.name}`);
    if (!worded(row.reference, reference) || row.reference.iso2 !== reference.iso2 || row.reference.area !== reference.area) fail(`history row ${i}: the first country is not ${reference.name} as the pool has it`);
    if (!worded(row.target, target) || row.target.iso2 !== target.iso2 || row.target.area !== target.area || row.target.slug !== target.slug) fail(`history row ${i}: the second country is not ${target.name} as the pool has it`);
    if (!isStep(row.guess) || !isPoints(row.points) || row.points !== size.pointsFor(size.areaForStep(reference.area, row.guess), target.area)) fail(`history row ${i} is not a locked round scored by the rules`);
    if (row.weight !== (size.ROUND_WEIGHTS[i] ?? 1) || row.fact !== factOf(reference, target)) fail(`history row ${i} has weight ${row.weight} and sentence ${row.fact}`);
  });
  if (view.total !== view.history.reduce((sum, row) => sum + row.points * row.weight, 0)) fail("the total is not the sum of the locked rounds");
  if (phase === "results") {
    if (round !== null) fail("a finished board still shows a round");
    // The picture of the result: the two outlines of the best pair, which the rows above name and whose areas they state. Shapes of the data file, without a size.
    const picture = view.picture;
    if (!picture || keysOf(picture).join() !== PICTURE_KEYS.join() || picture.row !== bestRow(view.history)) return fail(`the picture is ${JSON.stringify(picture ? { ...picture, reference: "…", target: "…" } : picture)}`);
    const drawn = view.history[picture.row];
    for (const [shown, name] of [[picture.reference, drawn.reference.name], [picture.target, drawn.target.name]] as const) {
      const own = sizeByName[locale].get(name);
      if (!own || keysOf(shown).join() !== OUTLINE_KEYS.join() || shown.d !== own.country.outline.d || shown.w !== own.country.outline.w || shown.h !== own.country.outline.h || !own.normalised || !isBoxOfPath(shown)) fail(`the picture does not draw ${name} by its own outline`);
    }
    return;
  }
  if (!round) return fail("no round on the table");
  if (keysOf(round).join() !== SIZE_ROUND_KEYS.join()) fail(`round keys ${keysOf(round).join()}`);
  if (!Number.isInteger(round.index) || round.index < 0 || round.index >= size.ROUNDS || round.total !== size.ROUNDS || round.doubled !== ((size.ROUND_WEIGHTS[round.index] ?? 1) > 1)) fail(`position ${round.index} of ${round.total}, doubled ${round.doubled}`);
  // The first country is public with its area. The second is its name, its flag code and a shape: no area, no page slug, no code of three letters.
  if (keysOf(round.reference).join() !== REFERENCE_KEYS.join()) fail(`the first country has keys ${keysOf(round.reference).join()}`);
  if (keysOf(round.target).join() !== TARGET_KEYS.join()) fail(`the second country has keys ${keysOf(round.target).join()}`);
  if (keysOf(round.reference.outline).join() !== OUTLINE_KEYS.join() || keysOf(round.target.outline).join() !== OUTLINE_KEYS.join()) fail("an outline has other keys than its path and its box");
  const reference = sizeByName[locale].get(round.reference.name);
  const target = sizeByName[locale].get(round.target.name);
  if (!reference || !target || reference === target) return fail(`no pair of the pool is called ${round.reference.name} and ${round.target.name}`);
  if (!REFERENCE_ISO3.includes(reference.country.iso3)) fail(`${round.reference.name} is not a country the game sizes against`);
  if (!worded(round.reference, reference.country) || round.reference.iso2 !== reference.country.iso2 || round.reference.area !== reference.country.area) fail("the first country is not the pool's");
  if (!worded(round.target, target.country) || round.target.iso2 !== target.country.iso2) fail("the second country is not the pool's");
  // The outlines are the data file's, so they say what the names say and nothing more: and what the data file draws has no size.
  for (const [shown, own] of [[round.reference.outline, reference], [round.target.outline, target]] as const) {
    if (shown.d !== own.country.outline.d || shown.w !== own.country.outline.w || shown.h !== own.country.outline.h) fail(`an outline is not the one of ${own.country.name}`);
    if (!own.normalised) fail(`the outline of ${own.country.name} does not cover ${size.OUTLINE_UNITS} squared units: its path would say a size`);
    // The box is measured on the path that travels with it, not taken from the pool: a box in km would pass a comparison with a pool that deals km.
    if (!isBoxOfPath(shown)) fail(`the box of ${own.country.name} is ${shown.w} x ${shown.h}, which is not the box of its path (${JSON.stringify(outlineBox(shown.d))}): it would say a size`);
  }
  if (phase === "open") {
    for (const key of ["guess", "points", "truth"] as const) if (round[key] !== null) fail(`${key} is ${JSON.stringify(round[key])} before the lock`);
    return;
  }
  const truth = round.truth;
  if (!isStep(round.guess) || !isPoints(round.points) || !truth) return fail("the reveal is incomplete");
  if (keysOf(truth).join() !== TRUTH_KEYS.join()) fail(`the reveal's truth has keys ${keysOf(truth).join()}`);
  if (truth.area !== target.country.area || truth.slug !== target.country.slug || truth.fact !== factOf(reference.country, target.country)) fail("the reveal does not state the second country's area, page and sentence");
  if (round.points !== size.pointsFor(size.areaForStep(reference.country.area, round.guess), target.country.area)) fail("the points are not the rules' for the locked size");
  const row = view.history[round.index];
  if (!row || row.reference.name !== round.reference.name || row.target.name !== round.target.name || row.guess !== round.guess || row.points !== round.points || row.fact !== truth.fact) fail("the reveal and its history row disagree");
  if (view.nextView) {
    assertSizeUpView(view.nextView, "open", `${what}, nextView`, true, locale);
    if (view.nextView.round?.index !== round.index + 1 || view.nextView.total !== view.total || view.nextView.history.length !== view.history.length) fail("nextView is not the round that follows");
  }
}
