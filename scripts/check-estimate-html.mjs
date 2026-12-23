/*
 * The first HTML of the estimation games (Flag Mixer and Size Up), practice and, once the
 * registry lists the game as a daily, the daily board.
 *
 * GET only. The check sends no POST, makes no move and reads no file of the server. On a
 * guarded local server the daily GET stores the day's board as a local shadow board.
 *
 * Per page:
 *   1. status 200; the HTML holds the whole board (the question, the flag, the controls, the
 *      action button, the progress row) and nothing that reads as a loading state,
 *   2. a <noscript> block with a form, the game's own control and a submit button,
 *   3. the view the page serialises for its host passes the open-phase allow-list of
 *      scripts/estimate-allow-lists.ts. A key that is not on the list fails, and that is what
 *      makes this a leak check without knowing the answer: check-estimate-sessions.ts proves
 *      that every field the open phase allows is independent of it,
 *   4. the host props carry seed 0 and the payload holds no other seed,
 *   5. Flag Mixer: no flag file of the country on screen is named anywhere, every colour in
 *      the flag markup is one the view's palette shows, the part to mix is currentColor and
 *      wears the opening colour, and the board and the form without JavaScript share no id.
 *   6. Size Up: the payload holds one area (the first country's), no unit, no page slug of the
 *      country to size and no outline file; the two outlines on the page are the view's, drawn
 *      at one factor (equal area); the slider and the select stand at the opening.
 *
 * Per daily game, its leaderboard page (it exists only once the registry lists the game as a
 * daily): status 200, its own heading, "Daily target (Par)" with the game's par, and a game
 * picker whose pictures for both games are files the server answers with 200.
 *
 * A game would be listed in PENDING while it still played in the browser from a seed. For such
 * a game the check asserts exactly that, so the entry cannot be forgotten. The list is empty.
 *
 * Run: node --import tsx scripts/check-estimate-html.mjs --base http://localhost:3000
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// TypeScript sources are CommonJS to Node here: required, not imported, so their named exports arrive.
const load = createRequire(import.meta.url);
const { assertMixerView, assertSizeUpView } = load('./estimate-allow-lists.ts');
const { cssRgb, hslToRgb, unpackRgb } = load('../src/lib/game-logic/flag-mixer/colour.ts');
const { START_STEP, areaForStep, formatArea, guessLine, heldName, sentenceStart, stageLayout, unitKm } = load('../src/lib/game-logic/size-up/rules.ts');

const baseArg = process.argv.indexOf('--base');
const base = new URL(baseArg > 0 ? process.argv[baseArg + 1] : process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3000');
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('This check is local only.');

let checks = 0;
const check = (value, label) => { assert.ok(value, label); checks++; };

const registry = JSON.parse(readFileSync(new URL('../src/data/game-registry.json', import.meta.url), 'utf8'));
const flagData = JSON.parse(readFileSync(new URL('../src/data/flag-mixer.json', import.meta.url), 'utf8'));
const flags = Array.isArray(flagData) ? flagData : flagData.flags;
const flagByName = new Map(flags.map((flag) => [flag.name, flag]));

// ── reading a page ───────────────────────────────────────────────────────────────────────
async function get(path) {
  const response = await fetch(new URL(path, base), { method: 'GET', redirect: 'manual', headers: { accept: 'text/html' } });
  return { status: response.status, html: await response.text() };
}

/** The flight payload: the string chunks the page pushes for React, joined. */
function flightOf(html) {
  const chunks = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((match) => JSON.parse(match[1]));
  return chunks.join('');
}

/**
 * The text rows of a payload. React sends a string of 1,024 characters or more (a flag template,
 * an outline) as a row of its own, `id:T<length in bytes, hex>,<text>`, and names it "$id" where
 * the value belongs. Rows are read in order because a text row ends by its length, not by a newline.
 */
function textRows(flight) {
  const bytes = Buffer.from(flight, 'utf8');
  const rows = new Map();
  let at = 0;
  while (at < bytes.length) {
    const colon = bytes.indexOf(0x3a, at);
    if (colon < 0) break;
    const id = bytes.toString('latin1', at, colon);
    if (bytes[colon + 1] === 0x54 && /^[0-9a-f]+$/.test(id)) {
      const comma = bytes.indexOf(0x2c, colon + 2);
      const length = Number.parseInt(bytes.toString('latin1', colon + 2, comma), 16);
      if (comma < 0 || !Number.isInteger(length)) break;
      rows.set(id, bytes.toString('utf8', comma + 1, comma + 1 + length));
      at = comma + 1 + length;
    } else {
      const end = bytes.indexOf(0x0a, colon);
      if (end < 0) break;
      at = end + 1;
    }
  }
  return rows;
}

/** A value of the payload as the page's own code receives it: "$id" is the text row, "$$…" a string that starts with a dollar. */
function resolved(value, rows) {
  if (typeof value === 'string') {
    if (value.startsWith('$$')) return value.slice(1);
    const row = /^\$([0-9a-f]+)$/.exec(value);
    return row && rows.has(row[1]) ? rows.get(row[1]) : value;
  }
  if (Array.isArray(value)) return value.map((item) => resolved(item, rows));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolved(item, rows)]));
  return value;
}

/** The JSON object that follows `"key":` in a text, by matching braces outside strings. */
function objectAfter(text, key) {
  const marker = `"${key}":`;
  const at = text.indexOf(marker);
  if (at < 0) return undefined;
  const start = at + marker.length;
  if (text[start] !== '{') return null;
  let depth = 0, inString = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) { if (char === '\\') i++; else if (char === '"') inString = false; continue; }
    if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  return null;
}

const count = (text, needle) => text.split(needle).length - 1;
const unescapeHtml = (text) => text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The page without scripts and styles: what a browser lays out, the <noscript> block included. */
const markupOf = (html) => html.replace(/<script\b[\s\S]*?<\/script>/g, '').replace(/<style\b[\s\S]*?<\/style>/g, '');
/** What a reader sees: the markup without tags and React's comment markers. */
const textOf = (markup) => unescapeHtml(markup.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
/** A text the page should hold, spaced as `textOf` spaces what it reads: a no-break space is one space. */
const spaced = (text) => text.replace(/\s+/g, ' ');

/** Every element that opens with `open` (a regular expression source for its start tag), with nested elements of the same tag balanced. */
function elements(markup, tag, open) {
  const found = [];
  const starts = new RegExp(open, 'g');
  for (let match = starts.exec(markup); match; match = starts.exec(markup)) {
    const step = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
    step.lastIndex = match.index;
    let depth = 0;
    for (let part = step.exec(markup); part; part = step.exec(markup)) {
      depth += part[0].startsWith('</') ? -1 : 1;
      if (depth === 0) { found.push(markup.slice(match.index, step.lastIndex)); break; }
    }
  }
  return found;
}

function noLoadingState(markup, what) {
  const classes = [...markup.matchAll(/\bclass="([^"]*)"/g)].flatMap((match) => match[1].split(/\s+/));
  const waiting = classes.filter((name) => /skeleton|spinner|shimmer|placeholder|loading|animate-(pulse|spin)/i.test(name));
  check(waiting.length === 0, `${what}: no element is styled as a loading state (${waiting.join(', ')})`);
  check(!/aria-busy="true"/.test(markup), `${what}: nothing is marked busy`);
  check(!/\bLoading\b|\bPlease wait\b|\bOne moment\b/i.test(textOf(markup)), `${what}: no text asks the reader to wait`);
}

// ── Flag Mixer ───────────────────────────────────────────────────────────────────────────
function checkFlagMixer({ html, markup, view, what }) {
  const round = view.round;
  const flag = flagByName.get(round.name);
  check(flag, `${what}: the view names a flag of the data file`);
  const board = elements(markup, 'div', '<div class="fm" data-phase="mixing">');
  check(board.length === 1, `${what}: one board in its mixing phase`);
  const text = textOf(board[0]);
  check(new RegExp(`<p class="fm-lead[^"]*">Mix the <b>${round.family}</b> in the flag of</p>`).test(board[0]), `${what}: the prompt holds the colour word in bold`);
  check(new RegExp(`<h2 class="fm-country[^"]*">${round.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</h2>`).test(unescapeHtml(board[0])), `${what}: the board names the country of the view`);
  check(count(board[0], 'type="range"') === 3 && ['Hue', 'Vividness', 'Lightness'].every((label) => text.includes(label)), `${what}: three labelled sliders`);
  const button = board[0].match(/<button\b[^>]*\bfm-cta\b[^>]*>([^<]*)<\/button>/);
  check(button && button[1] === 'Mix the colour first' && /aria-disabled="true"/.test(button[0]) && !/\sdisabled(=""|\s|>)/.test(button[0]), `${what}: the action button reads "Mix the colour first" and can be pressed`);
  check(/class="fm-stage" data-hatch="on"/.test(board[0]) && /<svg class="fm-art-box fm-art-hatch"[^>]*\saria-hidden="true"/.test(board[0]), `${what}: the part to mix is striped, and the stripes are hidden from assistive technology`);
  check(text.includes('The striped part is yours.'), `${what}: the stripes are explained`);

  const form = elements(markup, 'noscript', '<noscript>').find((block) => block.includes('no-script-controls'));
  check(form, `${what}: a <noscript> block with the game's controls`);
  check(/<form\b[^>]*>/.test(form) && /<input type="color" name="mix" value="#[0-9a-f]{6}"\/>/.test(form), `${what}: the form without JavaScript holds the colour picker`);
  check(/<button value="lock" name="move">Lock in<\/button>/.test(form) && !/<button[^>]*type="button"/.test(form), `${what}: and a submit button`);
  check(textOf(form).includes(`Mix the ${round.family} in the flag of ${round.name}`) && textOf(form).includes(`Your colour for the ${round.family} part`), `${what}: the form says what the colour is for`);

  // Nothing on the page names a picture of this flag: neither the markup nor the payload.
  const flagFile = new RegExp(`/flags/[^"'\\s)]*\\b${flag.iso2}\\b`, 'i');
  check(!flagFile.test(html), `${what}: no flag file of the country on screen is named`);
  check(!/\/flags\//.test(board[0]) && !/\/flags\//.test(form), `${what}: the board and the form point at no flag file at all`);

  const shown = new Set(round.palette.filter((entry) => entry >= 0).map((entry) => cssRgb(unpackRgb(entry)).replace(/\s+/g, '')));
  const opening = cssRgb(hslToRgb(round.start)).replace(/\s+/g, '');
  // The outer element of a flag is class "fm-art" (the form's adds its size class); the layers inside are "fm-art-box".
  const outer = '<svg\\b[^>]*class="fm-art(?:"| )';
  const arts = [...elements(board[0], 'svg', outer), ...elements(form, 'svg', outer)];
  check(arts.length === 2, `${what}: one flag on the board and one in the form (${arts.length})`);
  const slotUses = count(round.art, `{c${round.mixSlot}}`);
  check(slotUses >= 1, `${what}: the template has a part for the colour to mix`);
  for (const [index, art] of arts.entries()) {
    const where = `${what}, ${index === 0 ? 'the board flag' : 'the form flag'}`;
    const own = art.match(/^<svg\b[^>]*>/)[0];
    check(own.replace(/\s+/g, '').includes(`style="color:${opening}"`), `${where}: the part to mix wears the opening colour of the view`);
    const inner = art.slice(own.length);
    const colours = [...inner.matchAll(/rgb\([^)]*\)/g)].map((match) => match[0].replace(/\s+/g, ''));
    const foreign = colours.filter((value) => !shown.has(value));
    check(foreign.length === 0, `${where}: every colour is one of the view's palette (${foreign.join(' ')})`);
    check(!/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?![\w-])/i.test(inner.replace(/(?:url\(|href=")#[\w.:-]+/g, '')), `${where}: no hex colour`);
    check(count(inner, 'currentColor') >= slotUses, `${where}: the part to mix is painted currentColor`);
    check(!/\{c\d+\}|\{p\}/.test(inner), `${where}: no placeholder of the template is left`);
  }
  // Without script the hidden board is still in the document: its flag and the form's must not share an id.
  const ids = (art) => [...art.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const boardIds = new Set(ids(arts[0]));
  check(ids(arts[1]).every((id) => !boardIds.has(id)), `${what}: the two flags share no element id`);
  const everyId = [...markup.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  check(new Set(everyId).size === everyId.length, `${what}: no id occurs twice in the document`);
}

// ── Size Up ──────────────────────────────────────────────────────────────────────────────
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function checkSizeUp({ html, markup, flight, view, what }) {
  const round = view.round;
  const { reference, target } = round;
  const board = elements(markup, 'div', '<div class="su" data-phase="sizing">');
  check(board.length === 1, `${what}: one board in its sizing phase`);
  const own = unescapeHtml(board[0]).replace(/<!-- -->/g, '');
  const text = textOf(board[0]);
  // "next to" and each article with the word after it are held by no-break spaces: no line of the question ends with "next" or "the".
  check(new RegExp(`<h2 class="su-title[^"]*">How big is <b>${escapeRegExp(heldName(target.called))}</b> next\u00a0to <b>${escapeRegExp(heldName(reference.called))}</b>\\?`).test(own), `${what}: the prompt holds both countries in bold`);
  check(own.includes(`<b>${reference.name}</b>`) && own.includes(`<b>${target.name}</b>`) && text.includes(spaced(`${formatArea(reference.area)} true size`)), `${what}: both countries are named above the stage, the first with its area`);
  // The size the board states for the second country is the first country's: every round opens at equal area.
  check(text.includes(spaced(`about ${formatArea(areaForStep(reference.area, START_STEP))}`)) && text.includes(guessLine(reference.called, START_STEP)), `${what}: the second country is stated at the first country's size`);
  const sliders = [...own.matchAll(/<input\b[^>]*\btype="range"[^>]*>/g)].map((match) => match[0]);
  check(sliders.length === 1 && /\smin="-100"/.test(sliders[0]) && /\smax="100"/.test(sliders[0]) && new RegExp(`\\svalue="${START_STEP}"`).test(sliders[0]) && !/\sdisabled(=""|\s|\/?>)/.test(sliders[0]), `${what}: one slider from -100 to 100, at the opening, enabled`);
  check(/<button\b[^>]*\bsu-step\b[^>]*>Smaller<\/button>/.test(own) && /<button\b[^>]*\bsu-step\b[^>]*>Larger<\/button>/.test(own), `${what}: a button for one step either way`);
  const button = own.match(/<button\b[^>]*\bsu-cta\b[^>]*>([^<]*)<\/button>/);
  check(button && button[1] === 'Resize it first' && /aria-disabled="true"/.test(button[0]) && !/\sdisabled(=""|\s|>)/.test(button[0]), `${what}: the action button reads "Resize it first" and can be pressed`);

  const form = elements(markup, 'noscript', '<noscript>').find((block) => block.includes('no-script-controls'));
  check(form, `${what}: a <noscript> block with the game's controls`);
  const select = elements(form, 'select', '<select\\b[^>]*\\bname="step"');
  check(/<form\b[^>]*>/.test(form) && select.length === 1, `${what}: the form without JavaScript holds the size select`);
  const options = [...select[0].matchAll(/<option\b[^>]*>/g)].map((match) => match[0]);
  const values = options.map((option) => Number(/\svalue="(-?\d+)"/.exec(option)?.[1]));
  check(options.length === 21 && values.every((value, i) => value === (i - 10) * 10), `${what}: with 21 sizes, ten steps apart (${values.join(' ')})`);
  const chosen = options.filter((option) => /\sselected(=""|[\s>])/.test(option));
  check(chosen.length === 1 && chosen[0].includes(`value="${START_STEP}"`), `${what}: standing at the opening`);
  check(/<button value="lock" name="move">Lock in<\/button>/.test(form) && !/<button[^>]*type="button"/.test(form), `${what}: and a submit button`);
  check(textOf(form).includes(`How big is ${target.called} next to ${reference.called}?`) && textOf(form).includes(spaced(`${sentenceStart(reference.called)} is ${formatArea(reference.area)} and drawn at its true size. ${sentenceStart(target.called)} is drawn at the same area.`)), `${what}: the form says what is asked and what is given`);

  // The drawing: two stages (the board's and the form's), each with the two outlines of the view at one factor, and nothing of a reveal.
  const equal = `scale(${Number((stageLayout(reference.area, reference.outline, target.outline, START_STEP).scale * unitKm(reference.area)).toFixed(5))})`;
  for (const [where, piece] of [['the board', board[0]], ['the form', form]]) {
    const stages = elements(piece, 'svg', '<svg\\b[^>]*class="su-stage"');
    check(stages.length === 1, `${what}, ${where}: one stage`);
    const paths = [...stages[0].matchAll(/<path\b[^>]*\sd="([^"]*)"/g)].map((match) => match[1]);
    check(paths.length === 2 && paths[0] === reference.outline.d && paths[1] === target.outline.d, `${what}, ${where}: the two outlines are the view's, the first country's first`);
    const scales = [...stages[0].matchAll(/scale\([^)]*\)/g)].map((match) => match[0]);
    check(scales.length === 2 && scales.every((scale) => scale === equal), `${what}, ${where}: both are drawn at the factor of the first country (${scales.join(' ')} against ${equal})`);
    check(!/su-ghost|su-truth|data-guess/.test(piece), `${what}, ${where}: nothing of a reveal is drawn`);
  }

  // The payload: one area, which is the first country's; no unit of an outline; nothing that names an outline file.
  const areas = [...flight.matchAll(/"area":(-?[\d.eE+]+)/g)].map((match) => Number(match[1]));
  check(areas.length === 1 && areas[0] === reference.area, `${what}: the payload holds one area, the first country's (${areas.join(', ')})`);
  check(!/"u":/.test(flight), `${what}: the payload holds no unit of an outline`);
  check(!/"slug":/.test(JSON.stringify(round)) && !('slug' in target) && !('area' in target), `${what}: the round holds no page slug and the country to size no area`);
  check(!/\/size-up\/[A-Za-z]{3}\.json/.test(html) && !/["'(=]\/size-up\//.test(html), `${what}: no outline file is named`);
  const everyId = [...markup.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  check(new Set(everyId).size === everyId.length, `${what}: no id occurs twice in the document`);
}

/** Picker pictures already fetched: one GET for each file, however many pages name it. */
const pictures = new Map();
const GAMES = [
  { slug: 'flag-mixer', title: 'Flag Mixer', par: '400 / 600', prop: 'flagMixerView', assertView: assertMixerView, page: checkFlagMixer },
  { slug: 'size-up', title: 'Size Up', par: '420 / 600', prop: 'sizeUpView', assertView: assertSizeUpView, page: checkSizeUp },
];
/** Games that still play in the browser from a seed: none. An entry is { slug, prop }. */
const PENDING = [];

const lines = [];
for (const game of GAMES) {
  const entry = registry.find((item) => item.slug === game.slug);
  check(entry, `${game.slug} is in the registry`);
  const daily = entry.availableModes.includes('daily');
  const pages = [{ mode: 'practice', path: `/games/${game.slug}/play?mode=practice` }, ...(daily ? [{ mode: 'daily', path: `/games/${game.slug}/play` }] : [])];
  for (const page of pages) {
    const what = `${game.slug} ${page.mode}`;
    const { status, html } = await get(page.path);
    check(status === 200, `${what}: status ${status}`);
    const markup = markupOf(html);
    noLoadingState(markup, what);
    check(/<div class="prog[^"]*"><div class="pips" role="img" aria-label="0 of 5">/.test(markup) && />of 600</.test(markup), `${what}: the progress row with five pips and the maximum`);

    const flight = flightOf(html);
    check(flight.length > 1000, `${what}: the page carries its payload`);
    check(count(flight, `"${game.prop}":`) === 1, `${what}: the view is serialised once`);
    const sent = objectAfter(flight, game.prop);
    check(sent && typeof sent === 'object', `${what}: the serialised view is an object`);
    const view = resolved(sent, textRows(flight));
    game.assertView(view, 'open', `${what}, the serialised view`);
    checks++;
    check(view.round.index === 0 && view.total === 0 && view.history.length === 0, `${what}: a fresh board starts at its first round`);

    const seeds = [...flight.matchAll(/"seed"\s*:\s*([^,}\]]+)/g)].map((match) => match[1].trim());
    check(seeds.length >= 1 && seeds.every((value) => value === '0'), `${what}: the host props carry seed 0 and no other seed is in the payload (${seeds.join(', ')})`);
    check(!/"log"\s*:\s*"[^"]/.test(flight.slice(Math.max(0, flight.indexOf('"seed":0') - 400), flight.indexOf('"seed":0') + 400)), `${what}: the host props carry no move log`);
    // The mode the page renders is the mode that was asked for.
    check(new RegExp(`"slug":"${game.slug}"[^{}]*"mode":"${page.mode}"`).test(flight), `${what}: the host is in ${page.mode} mode`);

    game.page({ html, markup, flight, view, what });
    lines.push(what);
  }
  // The leaderboard page belongs to a daily. Until the registry lists the game as one, there is none.
  const board = await get(`/games/${game.slug}/leaderboard`);
  if (daily) {
    check(board.status === 200, `${game.slug}: the leaderboard page answers 200 (${board.status})`);
    // The status alone proves little: an error page can arrive with 200 once a shell was streamed. The target
    // line is printed from a table keyed by slug, and it is the line a daily without its entry would lose.
    const target = /Daily target \(Par\)\s*(?:<!-- -->)?\s*<b[^>]*>([^<]*)<\/b>/.exec(board.html)?.[1];
    check(target === game.par, `${game.slug}: the leaderboard page prints "Daily target (Par) ${game.par}" (${target ?? 'no target line'})`);
    check(new RegExp(`<h1[^>]*>[^<]*${game.title}`).test(board.html) && !/Application error|could not be loaded|This page could not be found/i.test(board.html), `${game.slug}: the leaderboard page is the game's own page, not an error page`);
    // The game picker: one tile per daily and "All games", each with a picture the server really has.
    const picker = /<nav class="lb-games"[^>]*>(.*?)<\/nav>/s.exec(board.html)?.[1] ?? '';
    // A game tile keeps the day that is on screen (`?date=<day>`), so the board's own path is compared.
    const tiles = [...picker.matchAll(/<a [^>]*href="([^"]+)"[^>]*>\s*<img [^>]*src="([^"]+)"[^>]*>\s*<span>([^<]*)<\/span>/g)].map(([, href, src, label]) => ({ href, path: href.replace(/\?.*$/, ''), query: href.includes('?') ? href.slice(href.indexOf('?')) : '', src, label }));
    const dailies = registry.filter((entry) => entry.tier === 'main' && entry.availableModes?.includes('daily'));
    check(tiles.length === dailies.length + 1 && tiles[0].href === '/leaderboard', `${game.slug}: the picker holds "All games" and one tile per daily (${tiles.length} tiles)`);
    check(JSON.stringify(tiles.slice(1).map((tile) => tile.path)) === JSON.stringify(dailies.map((entry) => `/games/${entry.slug}/leaderboard`)), `${game.slug}: the picker's tiles follow the table order (${tiles.slice(1).map((tile) => tile.path.split('/')[2]).join(', ')})`);
    check(tiles.slice(1).every((tile) => /^(\?date=\d{4}-\d{2}-\d{2})?$/.test(tile.query)) && JSON.stringify(tiles.slice(1).map((tile) => tile.label)) === JSON.stringify(dailies.map((entry) => entry.title)), `${game.slug}: every tile names its game and carries at most the day`);
    for (const slug of GAMES.map((entry) => entry.slug)) {
      const tile = tiles.find((item) => item.path === `/games/${slug}/leaderboard`);
      check(tile && /^\/clay\/[a-z0-9-]+\/[a-z0-9-]+\.128\.webp$/.test(tile.src), `${game.slug}: the picker shows a clay frame for ${slug} (${tile?.src ?? 'no tile'})`);
      if (!tile) continue;
      if (!pictures.has(tile.src)) {
        const picture = await fetch(new URL(tile.src, base), { method: 'GET' });
        pictures.set(tile.src, { status: picture.status, type: picture.headers.get('content-type') ?? '', bytes: (await picture.arrayBuffer()).byteLength });
      }
      const picture = pictures.get(tile.src);
      check(picture.status === 200 && /^image\/webp/.test(picture.type) && picture.bytes > 500, `${game.slug}: ${tile.src} answers 200 with an image (${picture.status}, ${picture.type}, ${picture.bytes} bytes)`);
    }
    lines.push(`${game.slug} leaderboard 200 with target ${target}, ${tiles.length} picker tiles`);
  } else {
    check(board.status === 404, `${game.slug}: practice only in the registry, so its leaderboard page answers 404 (${board.status})`);
    lines.push(`${game.slug} leaderboard 404 (practice only in the registry)`);
  }
}

for (const game of PENDING) {
  const { status, html } = await get(`/games/${game.slug}/play?mode=practice`);
  check(status === 200, `${game.slug} practice: status ${status}`);
  check(!flightOf(html).includes(`"${game.prop}":`), `${game.slug} is listed as PENDING but its page serialises a ${game.prop}: add its entry to GAMES and take it off the list`);
  lines.push(`${game.slug} still plays in the browser and is not checked yet`);
}

console.log(`check-estimate-html: ${checks} assertions, GET only; ${lines.join('; ')}`);
