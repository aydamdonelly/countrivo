/*
 * The first HTML of the estimation games (Flag Mixer and Size Up), practice and, once the
 * registry lists the game as a daily, the daily board.
 *
 * GET only. The check sends no POST, makes no move and reads no file of the server. On a
 * guarded local server the daily GET stores the day's board as a local shadow board.
 *
 * Per page, in English and in German (/de):
 *   1. status 200; the HTML holds the whole table of the frame (the bar with its five marks,
 *      the question, the drawing, the controls, the dock with its hint and no button yet) in
 *      the page's language and nothing that reads as a loading state,
 *   2. a <noscript> block with a form, the game's own control and a submit button,
 *   3. the view the page serialises for its host passes the open-phase allow-list of
 *      scripts/estimate-allow-lists.ts. A key that is not on the list fails, and that is what
 *      makes this a leak check without knowing the answer: check-estimate-sessions.ts proves
 *      that every field the open phase allows is independent of it,
 *   4. the host props carry seed 0 and the payload holds no other seed; the host gets exactly
 *      the props on the list below (a key that is not listed fails, whatever it holds), each
 *      with the value a browser without cookies has; no integer of six digits or more is in
 *      the payload but the two timestamps and the public numbers of the view,
 *   5. the answer of the round on screen, read from the data files by the name the page
 *      shows, is nowhere in the document in any spelling (Flag Mixer: the colour as rgb, hex,
 *      hsl, triple and packed number; Size Up: the area, the unit, the km box, the page slug
 *      and the code of three letters),
 *   6. Flag Mixer: the board and the form name no file at all (a picture of the flag is the
 *      answer), no file of the country on screen is named anywhere under a directory that
 *      holds flag pictures, every colour in the flag markup is one the view's palette shows,
 *      the part to mix is currentColor and wears the opening colour, and the board and the
 *      form without JavaScript share no id. The site's own flag picture is the control: the
 *      same searches find it.
 *   7. Size Up: the payload holds one area (the first country's), no unit, no page slug of the
 *      country to size and no outline file; the board and the form name no file but the flags
 *      of the two countries on screen; the two outlines on the page are the view's, drawn at
 *      one factor (equal area); the slider stands at the opening and the select on no size.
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
const { assertMixerView, assertSizeUpView, fileReferences, flagDirectories, namesFlagFile, referencedPaths } = load('./estimate-allow-lists.ts');
const { cssHex, cssRgb, hslToRgb, hueName, rgbToHsl, unpackRgb } = load('../src/lib/game-logic/flag-mixer/colour.ts');
const { SLIDER_STEPS, START_STEP, formatArea, stageLayout, unitKm } = load('../src/lib/game-logic/size-up/rules.ts');
// The words of both games in both languages: what a page prints is compared with the language's own sentence, and with
// the literal anchors of LIT below, so a page in the wrong language fails twice.
const { SIZE_WORDS, areaText, sizeAnswer, sizeLine, startOf } = load('../src/lib/game-logic/size-up/words.ts');
const { MIX_WORDS, familyNoun, familyWord, hueWord, lightWord, ownerText, vividWord } = load('../src/lib/game-logic/flag-mixer/words.ts');
const { countryName } = load('../src/i18n/countries.ts');
// The answers, for the search only: this check reads them from the data files by the name a page shows.
const { sizeUpPool } = load('../src/lib/game-logic/size-up/engine.ts');
const { sizeUpEntries, sizeUpShape } = load('../src/lib/data/size-up.ts');
// The site's own flag picture, rendered here: the control of the search for pictures.
const { createElement } = load('react');
const { renderToStaticMarkup } = load('react-dom/server');
const { Flag } = load('../src/ui/flag.tsx');

const baseArg = process.argv.indexOf('--base');
const base = new URL(baseArg > 0 ? process.argv[baseArg + 1] : process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3000');
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('This check is local only.');

let checks = 0;
const check = (value, label) => { assert.ok(value, label); checks++; };

const registry = JSON.parse(readFileSync(new URL('../src/data/game-registry.json', import.meta.url), 'utf8'));
const flagData = JSON.parse(readFileSync(new URL('../src/data/flag-mixer.json', import.meta.url), 'utf8'));
const flags = Array.isArray(flagData) ? flagData : flagData.flags;
/** The flags by the name a page of a language prints. */
const flagByName = Object.fromEntries(['en', 'de'].map((locale) => [locale, new Map(flags.map((flag) => [locale === 'en' ? flag.name : countryName(locale, flag.iso3, flag.name), flag]))]));
/** A text without the spaces and joiners that only hold a line together. */
const plain = (text) => text.replace(/\u2060/g, '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
/** The sentence an element holds: its text as it reads, with no space where a tag stood. */
const sentence = (markup) => plain(unescapeHtml(markup.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '')));
/** What a page says, written out here and not read from the words module. */
const LIT = {
  en: {
    mix: /^Mix the (red|orange|yellow|green|blue) in the flag (of|of the) /, labels: ['Hue', 'Vividness', 'Lightness'], mixHint: 'The striped part is yours. Hue first.', lock: 'Lock in', colourFor: /^Your colour for the (red|orange|yellow|green|blue) part$/,
    size: /^How big is .+ next to .+\?$/, smaller: 'Smaller', larger: 'Larger', sizeHint: 'Slide until the size looks right', trueSize: 'true size', yours: 'yours', same: 'about the same size', choose: 'Choose a size',
    drawn: /^.+ is [\d.,]+ (million )?km² and drawn at its true size\. .+ is drawn at the same area\.$/, unit: { 'flag-mixer': 'Flag', 'size-up': 'Pair' }, of: 'of 600', practice: 'Practice',
  },
  de: {
    mix: /^Misch das (Rot|Orange|Gelb|Grün|Blau) in der Flagge \S/, labels: ['Farbton', 'Leuchtkraft', 'Helligkeit'], mixHint: 'Gestreift ist dein Teil. Zuerst der Farbton.', lock: 'Festlegen', colourFor: /^Deine Farbe für (das Rot|das Orange|das Gelb|das Grün|das Blau|den \S+ Teil)/,
    size: /^Wie groß (ist|sind) .+ neben .+\?$/, smaller: 'Kleiner', larger: 'Größer', sizeHint: 'Schieb, bis die Größe stimmt', trueSize: 'wahre Größe', yours: 'deine Größe', same: 'etwa gleich groß', choose: 'Größe wählen',
    drawn: /^.+ (ist|sind) [\d.,]+ (Millionen |Mio\. )?km² groß und in wahrer Größe gezeichnet\. .+ (ist|sind) gleich groß gezeichnet\.$/, unit: { 'flag-mixer': 'Flagge', 'size-up': 'Paar' }, of: 'von 600', practice: 'Übung',
  },
};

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

/** Every row of a payload in order: `id:<tag><json>` lines and the text rows (tag T), each with its body as text. */
function rowsOf(flight) {
  const bytes = Buffer.from(flight, 'utf8');
  const rows = [];
  let at = 0;
  while (at < bytes.length) {
    const colon = bytes.indexOf(0x3a, at);
    if (colon < 0) break;
    const id = bytes.toString('latin1', at, colon);
    if (bytes[colon + 1] === 0x54 && /^[0-9a-f]+$/.test(id)) {
      const comma = bytes.indexOf(0x2c, colon + 2);
      const length = Number.parseInt(bytes.toString('latin1', colon + 2, comma), 16);
      if (comma < 0 || !Number.isInteger(length)) break;
      rows.push({ id, tag: 'T', text: bytes.toString('utf8', comma + 1, comma + 1 + length) });
      at = comma + 1 + length;
    } else {
      const end = bytes.indexOf(0x0a, colon);
      const stop = end < 0 ? bytes.length : end;
      const body = bytes.toString('utf8', colon + 1, stop);
      const tag = /^[A-Za-z]+(?=[[{"])/.exec(body)?.[0] ?? '';
      rows.push({ id, tag, text: body.slice(tag.length) });
      at = stop + 1;
    }
  }
  return rows;
}

/**
 * The rows without a tag, parsed: the tree React renders and every prop it hands to a client component. (A row with
 * a tag is a module reference, a hint or, in development, debug information; none of them reaches a component.)
 */
function treeOf(flight, what) {
  const tree = [];
  for (const row of rowsOf(flight)) {
    if (row.tag) continue;
    let value;
    try { value = JSON.parse(row.text); } catch { assert.fail(`${what}: row ${row.id} of the payload is not JSON, so the search could not read it`); }
    tree.push({ id: row.id, value });
  }
  return tree;
}

/** Every leaf of a value with its path. */
function leavesOf(value, path = '', out = []) {
  if (Array.isArray(value)) value.forEach((item, i) => leavesOf(item, `${path}[${i}]`, out));
  else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) leavesOf(item, path ? `${path}.${key}` : key, out);
  else out.push({ path, value });
  return out;
}

/** Every object of a tree that has `key` as its own key, with the path it stands at. */
function holders(value, key, path = '', out = []) {
  if (Array.isArray(value)) value.forEach((item, i) => holders(item, key, `${path}[${i}]`, out));
  else if (value && typeof value === 'object') {
    if (Object.hasOwn(value, key)) out.push({ path, value });
    for (const [name, item] of Object.entries(value)) holders(item, key, path ? `${path}.${name}` : name, out);
  }
  return out;
}

/**
 * The props an estimate host gets from the play page (src/app/(en)/(play)/games/[slug]/play/page.tsx), with what each
 * holds for a browser without cookies on a fresh board. `undefined` travels as "$undefined". A prop that is not on
 * this list fails, whatever it holds: the seed under another name, a table of every palette or of every area would
 * each be one more key. A new prop is added here together with the reason it says nothing about an answer.
 */
const DAY_KEYS = new Set(['available', 'best', 'board', 'climb', 'dateKey', 'display', 'gain', 'games', 'goals', 'iso2', 'lastAt', 'name', 'of', 'players', 'points', 'rank', 'rows', 'slug', 'sort', 'yesterday', 'you', 'before', 'after', 'gained', 'from', 'passed', 'passedCount', 'boards']);
/** Every key of a tree. */
const keysOf = (value, out = []) => {
  if (Array.isArray(value)) value.forEach((item) => keysOf(item, out));
  else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) { out.push(key); keysOf(item, out); }
  return out;
};
const HOST_PROPS = {
  slug: (value, page) => value === page.slug,
  title: (value, page) => value === page.title,
  displayTitle: (value) => value === '$undefined',
  dateKey: (value) => /^\d{4}-\d{2}-\d{2}$/.test(value),
  // The name of the day's edition: public, the same for every player, and no number of a board.
  edition: (value) => typeof value === 'string' && value.length <= 40 && !/\d{5,}/.test(value),
  mode: (value, page) => value === page.mode,
  seed: (value) => value === 0,
  startedAt: (value) => typeof value === 'string' && Math.abs(Date.parse(value) - Date.now()) < 10 * 60_000,
  activity: (value) => JSON.stringify(value) === '{"days":[],"current":0,"best":0,"played":0}',
  challenge: (value) => value === '$undefined',
  viewer: (value) => JSON.stringify(value) === '{"signedIn":false,"name":null,"crest":null,"streak":null}',
  // The next midnight in Berlin and the server's clock: the two timestamps of the payload.
  resetAt: (value) => Number.isInteger(value) && value > Date.now() && value - Date.now() <= 25 * 3_600_000,
  serverNow: (value) => Number.isInteger(value) && Math.abs(value - Date.now()) < 10 * 60_000,
  streakBefore: (value) => value === 0,
  dailies: (value, page) => JSON.stringify(value) === JSON.stringify(page.dailies),
  shotToday: (value) => Array.isArray(value) && value.length === 0,
  dayScores: (value) => JSON.stringify(value) === '{}',
  friendsToday: (value) => value === null,
  friendCount: (value) => value === 0,
  friendScores: (value) => Array.isArray(value) && value.length === 0,
  shots: (value) => value === null,
  practiceBest: (value) => value === null,
  // The day's table (src/types/day.ts): who finished which daily with how many points. Scores of players, key by key
  // from the list below, and a text under any of them is a name, a flag code, a slug, a date or a printed score.
  day: (value, page) => value && typeof value === 'object' && value.available === true && /^\d{4}-\d{2}-\d{2}$/.test(value.dateKey)
    && keysOf(value).every((key) => DAY_KEYS.has(key) || page.dailies.some((daily) => daily.slug === key))
    && leavesOf(value).every((leaf) => typeof leaf.value !== 'string' || leaf.value.length <= 40) && JSON.stringify(value).length < 40_000,
  embedded: (value) => value === '$undefined',
  intro: (value) => value === '$undefined',
  // What else runs today, under the board of the home: a game's own page hands over nothing.
  aside: (value) => value === '$undefined',
  archived: (value) => value === false,
  note: (value) => value === '$undefined',
  log: (value) => value === '',
  // The sealed ticket: check-estimate-sessions.ts proves that nothing of the board is readable in it.
  sessionToken: (value) => typeof value === 'string' && /^v1\.[\w-]+\.[\w-]+\.[\w-]+$/.test(value) && value.length <= 2000,
  sessionRevision: (value) => value === 0,
  savedRun: (value) => value === '$undefined',
  publishedName: (value) => value === '$undefined' || value === null,
};

/** A number as a whole: not the end of a longer one and not the start of one. */
const wholeNumber = (text, value) => new RegExp(`(?<![\\d.])${String(value).replace('.', '\\.')}(?![\\d.])`).test(text);
/** A text as a whole token: "1 million km²" is no part of "17.1 million km²". */
const wholeToken = (text, token) => new RegExp(`(?<![\\d.,])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\d|[.,]\\d)`).test(text);

/** A colour in every form a page could print it. */
function colourSpellings([r, g, b]) {
  const hex = cssHex([r, g, b]);
  const short = hex[1] === hex[2] && hex[3] === hex[4] && hex[5] === hex[6] ? [`#${hex[1]}${hex[3]}${hex[5]}`] : [];
  const { h, s, l } = rgbToHsl([r, g, b]);
  return [`rgb(${r}, ${g}, ${b})`, `rgb(${r},${g},${b})`, `rgb(${r} ${g} ${b})`, `[${r},${g},${b}]`, `[${r}, ${g}, ${b}]`,
    hex, hex.toUpperCase(), ...short, ...short.map((value) => value.toUpperCase()),
    `hsl(${h}, ${s}%, ${l}%)`, `hsl(${h},${s}%,${l}%)`, `hsl(${h} ${s}% ${l}%)`, `"h":${h},"s":${s},"l":${l}`];
}

const flagDirs = flagDirectories();
/** The site's flag picture of a country, as its own component renders it. */
const flagPicture = (code) => renderToStaticMarkup(createElement(Flag, { iso2: code, alt: '' }));
/** The file references of a piece of markup that are not among the allowed path prefixes. */
function foreignFiles(markup, allowed) {
  return fileReferences(markup).filter((reference) => {
    const paths = referencedPaths(reference);
    // An element that only says that it loads (an <img>) is accounted for by the paths it names, which are references of their own.
    if (paths.length === 0) return allowed.length === 0;
    return !paths.every((named) => allowed.some((prefix) => named.startsWith(prefix)));
  });
}

/**
 * The payload beyond the view: the props of the host, key by key, and the integers of six digits or more anywhere
 * in the tree. Returns the host's props.
 */
function checkPayload({ flight, game, page, what }) {
  const tree = treeOf(flight, what);
  check(tree.length >= 5, `${what}: the payload was read as rows (${tree.length})`);
  const hosts = tree.flatMap((row) => holders(row.value, game.prop).map((found) => ({ row: row.id, ...found })));
  check(hosts.length === 1, `${what}: one component receives the view (${hosts.length})`);
  const props = hosts[0].value;
  const expected = [...Object.keys(HOST_PROPS), game.prop].sort();
  const unlisted = Object.keys(props).filter((key) => !expected.includes(key));
  check(unlisted.length === 0, `${what}: the host gets no prop that is not on the list (${unlisted.join(', ')})`);
  const missing = expected.filter((key) => !Object.hasOwn(props, key));
  check(missing.length === 0, `${what}: the host gets every listed prop, so the list is the page's own (${missing.join(', ')})`);
  for (const [key, holds] of Object.entries(HOST_PROPS)) {
    // The value is not printed: a prop that fails may be the thing that must not be shown.
    check(holds(props[key], page), `${what}: the host prop "${key}" holds what a fresh board of a browser without cookies holds (${typeof props[key]}, ${JSON.stringify(props[key] ?? null).length} characters)`);
  }
  const rest = Object.fromEntries(Object.entries(props).filter(([key]) => key !== game.prop && key !== 'sessionToken' && key !== 'day'));
  check(JSON.stringify(rest).length < 2000, `${what}: the host props beside the view, the ticket and the day's table are small (${JSON.stringify(rest).length} characters)`);

  // Integers of six digits or more, anywhere in the tree: the two timestamps and the public numbers of the view, and nothing else.
  // A seed is such a number (below 100,000 in 1 of 21,000 boards), and so is a packed colour or an area.
  const publicBig = new Set([`${hosts[0].path}.resetAt`, `${hosts[0].path}.serverNow`]);
  const viewPath = `${hosts[0].path}.${game.prop}`;
  for (const row of tree) {
    for (const leaf of leavesOf(row.value)) {
      const big = (typeof leaf.value === 'number' && Number.isInteger(leaf.value) && Math.abs(leaf.value) >= 100_000) || (typeof leaf.value === 'string' && /^\d{6,}$/.test(leaf.value));
      if (!big) continue;
      const inView = row.id === hosts[0].row && leaf.path.startsWith(`${viewPath}.`) && game.publicNumber(leaf.path.slice(viewPath.length + 1));
      const known = row.id === hosts[0].row && publicBig.has(leaf.path);
      check(inView || known, `${what}: an integer of ${String(leaf.value).length} digits stands at ${leaf.path} of row ${row.id}, which is neither a timestamp nor a public number of the view`);
    }
  }
  // And in the texts of the host's props: no run of six digits but in the ticket and the timestamps.
  for (const leaf of leavesOf(rest)) {
    if (typeof leaf.value === 'string' && leaf.path !== 'startedAt') check(!/\d{6,}/.test(leaf.value), `${what}: the host prop ${leaf.path} holds a run of six digits or more`);
  }
  return { props, tree, host: hosts[0] };
}

/** Fails when one of `needles` occurs in one of the texts of a page. `needles` are { text, whole?, why }. */
function searchDocument({ html, flight, markup, what }, needles, publicTexts = []) {
  const texts = [['the document', html], ['the payload', flight], ['the markup', unescapeHtml(markup)]];
  let coincidences = 0;
  for (const needle of needles) {
    // What the page prints for a public value can read like the answer ("1.1 million km²" for both countries): then it is on the page for that reason.
    if (publicTexts.some((text) => (needle.whole ? wholeToken(text, needle.text) : text.includes(needle.text)))) { coincidences++; continue; }
    for (const [where, text] of texts) {
      const found = needle.whole ? wholeToken(text, needle.text) : text.includes(needle.text);
      // The needle is not printed: it is the answer.
      check(!found, `${what}: ${needle.why} is in ${where}`);
    }
  }
  return coincidences;
}

const count = (text, needle) => text.split(needle).length - 1;
const unescapeHtml = (text) => text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The page without scripts and styles: what a browser lays out, the <noscript> block included. */
const markupOf = (html) => html.replace(/<script\b[\s\S]*?<\/script>/g, '').replace(/<style\b[\s\S]*?<\/style>/g, '');
/** What a reader sees: the markup without tags and React's comment markers. */
const textOf = (markup) => unescapeHtml(markup.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');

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
function checkFlagMixer({ html, markup, flight, view, payload, what, locale }) {
  const round = view.round, words = MIX_WORDS[locale], lit = LIT[locale];
  const flag = flagByName[locale].get(round.name);
  check(flag, `${what}: the view names a flag of the data file in its language`);
  // The board is the table of the frame: the bar, the stage with the game in it, and the dock.
  const board = elements(markup, 'section', '<section class="play-table">');
  check(board.length === 1 && new RegExp(`<div class="play" data-game="flag-mixer"[^>]*data-phase="live"`).test(markup), `${what}: one table, and the game is live on it`);
  // What the game itself draws: the stage of the frame. The bar above it holds the game's own clay picture.
  const stage = elements(board[0], 'div', '<div class="play-stage[ "]')[0] ?? '';
  check(stage.length > 500, `${what}: the stage holds the game`);
  const text = textOf(board[0]);
  const title = /<h2 class="fm-title[^"]*">([\s\S]*?)<\/h2>/.exec(board[0]);
  const asked = sentence(title?.[1] ?? '');
  check(title && asked === plain(words.taskLine(round.family, ownerText(round.owner))) && lit.mix.test(asked), `${what}: one sentence asks for the colour in the flag of the view's country ("${asked}")`);
  const bold = [...(title?.[1] ?? '').matchAll(/<b>([^<]*)<\/b>/g)].map((match) => plain(unescapeHtml(match[1])));
  check(bold.length === 2 && bold[0] === familyWord(round.family, locale) && asked.endsWith(bold[1]) && bold[1].endsWith(plain(round.owner.name)), `${what}: the colour and the country stand in bold (${bold.join(' | ')})`);
  const rows = [...board[0].matchAll(/<div class="fm-row (fm-hue|fm-fine)"><div class="fm-cap[^"]*"><label for="([^"]+)">([^<]*)<\/label><span aria-hidden="true">([^<]*)<\/span><\/div>/g)].map(([, kind, id, label, word]) => ({ kind, id, label, word }));
  check(count(board[0], 'type="range"') === 3 && JSON.stringify(rows.map((row) => row.label)) === JSON.stringify(lit.labels) && JSON.stringify(rows.map((row) => row.kind)) === '["fm-hue","fm-fine","fm-fine"]', `${what}: three labelled sliders, the hue first and the two others as refinements`);
  // Words, not numbers: what each slider stands on is said in the language, and no percentage is printed.
  check(JSON.stringify(rows.map((row) => row.word)) === JSON.stringify([hueWord(hueName(round.start.h), locale), vividWord(round.start.s, locale), lightWord(round.start.l, locale)]) && !/\d\s?%/.test(text), `${what}: each slider says in words where it stands (${rows.map((row) => row.word).join(', ')})`);
  check(/<div class="fm-controls" role="group" aria-label="[^"]+" data-quiet="">/.test(board[0]), `${what}: until the hue has moved the two refinements stay quiet`);
  // Nothing has been mixed: the dock offers no button yet and says what to do.
  const dock = elements(board[0], 'div', '<div class="play-dock">');
  check(dock.length === 1 && !/<button\b/.test(dock[0]) && new RegExp(`<p class="play-hint"><span class="key-hint"><span>${escapeRegExp(lit.mixHint)}</span><small aria-hidden="true">[^<]+</small></span></p>`).test(unescapeHtml(dock[0])) && words.hint === lit.mixHint, `${what}: the dock holds no button before a mix and says "${lit.mixHint}"`);
  check(/class="fm-stage" data-hatch="on"/.test(board[0]) && /<svg class="fm-art-box fm-art-hatch"[^>]*\saria-hidden="true"/.test(board[0]), `${what}: the part to mix is striped, and the stripes are hidden from assistive technology`);

  const form = elements(markup, 'noscript', '<noscript>').find((block) => block.includes('no-script-controls'));
  check(form, `${what}: a <noscript> block with the game's controls`);
  check(/<form\b[^>]*>/.test(form) && /<input type="color" name="mix" value="#[0-9a-f]{6}"\/>/.test(form), `${what}: the form without JavaScript holds the colour picker`);
  check(new RegExp(`<button value="lock" name="move">${lit.lock}</button>`).test(form) && !/<button[^>]*type="button"/.test(form), `${what}: and a submit button`);
  const formTitle = sentence(/<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(form)?.[1] ?? '');
  const label = plain(textOf(/<label>([\s\S]*?)<input/.exec(form)?.[1] ?? ''));
  check(formTitle === asked && lit.colourFor.test(label) && label.includes(familyWord(round.family, locale)) && plain(textOf(form)).includes(`${lit.unit['flag-mixer']} 1 ${locale === 'de' ? 'von' : 'of'} 5. 0 ${lit.of}.`), `${what}: the form asks what the board asks and says what the colour is for ("${label}")`);
  check(plain(familyNoun(round.family, locale)).endsWith(familyWord(round.family, locale)), `${what}: the colour word is the language's`);

  // A picture of this flag is the answer. The board and the form are drawn from the view alone and name no file of any
  // kind; and nothing on the page, markup or payload, names a file of this country under a directory of flag pictures.
  for (const [where, piece] of [['the stage', stage], ['the form', form]]) {
    const files = foreignFiles(piece, []);
    check(files.length === 0, `${what}, ${where}: no image, no source set and no url() names a file (${files.slice(0, 3).join(' ')})`);
  }
  check(flagDirs.includes('clay-flags') && flagDirs.includes('flags'), `${what}: the directories of flag pictures were found on disk (${flagDirs.join(', ')})`);
  // The day's board beside the table shows each player with the flag that player chose. Those are the only flag pictures of
  // the page, each is the flag of a player the day's table of the host names, and none is drawn from the round: so the
  // search for the flag on screen covers the page without that board, and the whole payload.
  const aside = elements(html, 'aside', '<aside class="play-board"');
  check(aside.length === 1, `${what}: one day's board beside the table`);
  const beside = html.replace(aside[0], '');
  const playerFlags = new Set(leavesOf(payload.props.day).filter((leaf) => /(^|\.)iso2$/.test(leaf.path) && typeof leaf.value === 'string').map((leaf) => leaf.value.toLowerCase()));
  const boardFlags = [...new Set([...aside[0].matchAll(/\/(?:clay-flags|flags)\/([a-z]{2})\./g)].map((match) => match[1]))];
  check(boardFlags.every((code) => playerFlags.has(code)), `${what}: every flag on the day's board is the flag of a player of the day's table (${boardFlags.filter((code) => !playerFlags.has(code)).join(' ')})`);
  check(!namesFlagFile(beside, flag.iso2, flagDirs) && !namesFlagFile(flight, flag.iso2, flagDirs), `${what}: no flag file of the country on screen is named anywhere but, by chance, as a player's flag on the day's board`);
  check(!/\/quiz-flags\//.test(html) && !/\/quiz-flags\//.test(flight), `${what}: and no file of the keyed flag pictures, which cannot be told apart by name`);
  // The control: the site's own picture of this flag, as its component renders it, fails each of these searches.
  const picture = flagPicture(flag.iso2);
  check(foreignFiles(stage + picture, []).length >= 2 && namesFlagFile(beside + picture, flag.iso2, flagDirs) && !namesFlagFile(picture, flag.iso2 === 'de' ? 'fr' : 'de', flagDirs),
    `${what}: the control: with the site's flag picture of this country set beside the board, both searches find it`);

  // The answer itself, read from the data file by the name on screen: in no spelling anywhere in the document.
  const target = flag.palette[round.mixSlot];
  check(Number.isInteger(target) && target >= 0 && !round.palette.includes(target), `${what}: the data file has the colour to mix, and it is none the view shows`);
  const spellings = colourSpellings(unpackRgb(target)).map((text) => ({ text, why: 'the colour to mix, in one of its spellings,' }));
  const packed = target >= 100_000 ? [{ text: String(target), whole: true, why: 'the colour to mix, as its packed number,' }] : [];
  searchDocument({ html, flight, markup, what }, [...spellings, ...packed]);
  // The control: the same search finds the colours the view does show.
  const visible = round.palette.find((entry) => entry >= 0);
  check(visible === undefined || colourSpellings(unpackRgb(visible)).some((text) => unescapeHtml(markup).includes(text)), `${what}: the control: a colour the flag does show is found by the same spellings`);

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

function checkSizeUp({ html, markup, flight, view, payload, what, locale }) {
  const round = view.round, words = SIZE_WORDS[locale], lit = LIT[locale];
  const { reference, target } = round;
  const board = elements(markup, 'section', '<section class="play-table">');
  check(board.length === 1 && new RegExp(`<div class="play" data-game="size-up"[^>]*data-phase="live"`).test(markup), `${what}: one table, and the game is live on it`);
  const own = unescapeHtml(board[0]).replace(/<!-- -->/g, '');
  // What the game itself draws: the stage of the frame. The bar above it holds the game's own clay picture.
  const stage = elements(board[0], 'div', '<div class="play-stage[ "]')[0] ?? '';
  check(stage.length > 500, `${what}: the stage holds the game`);
  const text = plain(textOf(board[0]));
  const title = /<h2 class="su-title[^"]*">([\s\S]*?)<\/h2>/.exec(own);
  const asked = sentence(title?.[1] ?? '');
  check(title && asked === plain(words.question(target, reference)) && lit.size.test(asked), `${what}: the question names both countries in the language's own forms ("${asked}")`);
  const bold = [...(title?.[1] ?? '').matchAll(/<b(?: class="su-whole")?>([^<]*)<\/b>/g)].map((match) => plain(match[1]));
  check(bold.length === 2 && bold[0].endsWith(plain(target.called)) && bold[1] === plain(reference.beside), `${what}: both countries stand in bold (${bold.join(' | ')})`);
  // A line of the question never ends with "next" or with an article: no-break spaces hold them.
  check(locale !== 'en' || / next\u00a0to /.test(title[1]), `${what}: "next to" is held together`);
  const names = [...own.matchAll(/<p class="su-name[^"]*"><span class="su-name-line">[\s\S]*?<b>([^<]*)<\/b><\/span><span class="su-tag[^"]*">([^<]*)<\/span><\/p>/g)].map(([, name, tag]) => [name, plain(tag)]);
  check(JSON.stringify(names) === JSON.stringify([[reference.name, lit.trueSize], [target.name, lit.yours]]), `${what}: under the drawing the first country stands at its true size and the second is the player's (${JSON.stringify(names)})`);
  // Every round opens at equal area, and says so in one short line. No area in km² is printed on the board before the reveal.
  const live = /<p class="su-live"[^>]*>([^<]*)<\/p>/.exec(own)?.[1];
  check(live !== undefined && plain(live) === lit.same && plain(sizeAnswer(START_STEP, locale)) === lit.same, `${what}: the live line opens on "${lit.same}"`);
  check(!/km²/.test(text), `${what}: no area is printed on the board before the reveal`);
  const sliders = [...own.matchAll(/<input\b[^>]*\btype="range"[^>]*>/g)].map((match) => match[0]);
  check(sliders.length === 1 && sliders[0].includes(` min="${-SLIDER_STEPS}"`) && sliders[0].includes(` max="${SLIDER_STEPS}"`) && new RegExp(`\\svalue="${START_STEP}"`).test(sliders[0]) && !/\sdisabled(=""|\s|\/?>)/.test(sliders[0]), `${what}: one slider from ${-SLIDER_STEPS} to ${SLIDER_STEPS}, at the opening, enabled`);
  check(plain(/aria-valuetext="([^"]*)"/.exec(sliders[0])?.[1] ?? '') === plain(sizeLine(reference, START_STEP, locale)) && plain(/aria-label="([^"]*)"/.exec(sliders[0])?.[1] ?? '') === plain(words.sliderLabel(target, reference)), `${what}: the slider says its size with the country, for a screen reader`);
  check(new RegExp(`<button\\b[^>]*\\bsu-step\\b[^>]*>${lit.smaller}</button>`).test(own) && new RegExp(`<button\\b[^>]*\\bsu-step\\b[^>]*>${lit.larger}</button>`).test(own), `${what}: a button for a small step either way`);
  // Nothing has been set: the dock offers no button yet and says what to do.
  const dock = elements(own, 'div', '<div class="play-dock">');
  check(dock.length === 1 && !/<button\b/.test(dock[0]) && new RegExp(`<p class="play-hint"><span class="key-hint"><span>${escapeRegExp(lit.sizeHint)}</span><small aria-hidden="true">[^<]+</small></span></p>`).test(unescapeHtml(dock[0])) && words.hint === lit.sizeHint, `${what}: the dock holds no button before a size is set and says "${lit.sizeHint}"`);

  const form = elements(markup, 'noscript', '<noscript>').find((block) => block.includes('no-script-controls'));
  check(form, `${what}: a <noscript> block with the game's controls`);
  const select = elements(form, 'select', '<select\\b[^>]*\\bname="step"');
  check(/<form\b[^>]*>/.test(form) && select.length === 1, `${what}: the form without JavaScript holds the size select`);
  const [none, ...options] = [...select[0].matchAll(/<option\b[^>]*>/g)].map((match) => match[0]);
  const values = options.map((option) => Number(/\svalue="(-?\d+)"/.exec(option)?.[1]));
  const sizes = (2 * SLIDER_STEPS) / 10 + 1;
  check(sizes === 41 && options.length === sizes && values.every((value, i) => value === i * 10 - SLIDER_STEPS), `${what}: with ${sizes} sizes, ten steps apart (${values.join(' ')})`);
  // Each size reads as the slider would say it there, in the language, and no two read the same.
  const optionTexts = [...select[0].matchAll(/<option\b[^>]*\svalue="(-?\d+)"[^>]*>([^<]*)<\/option>/g)].map(([, value, label]) => [Number(value), plain(unescapeHtml(label))]);
  check(optionTexts.length === sizes && optionTexts.every(([value, label]) => label === plain(sizeLine(reference, value, locale))) && new Set(optionTexts.map(([, label]) => label)).size === sizes, `${what}: every size is said in words, as the slider says it, and no two alike`);
  // The board waits for a size to be set, and so does the form: it opens on none and is sent with one only.
  const chosen = [none, ...options].filter((option) => /\sselected(=""|[\s>])/.test(option));
  check(chosen.length === 1 && chosen[0] === none && /\svalue=""/.test(none) && /<select\b[^>]*\srequired(=""|[\s>])/.test(select[0]) && select[0].includes(`>${lit.choose}</option>`), `${what}: standing on none of them, and asking for one`);
  check(new RegExp(`<button value="lock" name="move">${lit.lock}</button>`).test(form) && !/<button[^>]*type="button"/.test(form), `${what}: and a submit button`);
  const formTitle = sentence(/<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(form)?.[1] ?? '');
  const given = [...form.matchAll(/<p class="t-body">([\s\S]*?)<\/p>/g)].map((match) => plain(textOf(match[1])));
  check(formTitle === asked && given.some((line) => lit.drawn.test(line) && line.startsWith(`${plain(startOf(reference.called))} `) && line.includes(plain(areaText(reference.area, locale)))) && given.includes(`${lit.unit['size-up']} 1 ${locale === 'de' ? 'von' : 'of'} 5. 0 ${lit.of}.`), `${what}: the form says what is asked and what is given (${given.join(' / ')})`);

  // The drawing: two stages (the board's and the form's), each with the two outlines of the view at one factor, and nothing of a reveal.
  const equal = `scale(${Number((stageLayout(reference.area, reference.outline, target.outline, START_STEP).scale * unitKm(reference.area)).toFixed(5))})`;
  for (const [where, piece] of [['the stage', stage], ['the form', form]]) {
    const stages = elements(piece, 'svg', '<svg\\b[^>]*class="su-stage"');
    check(stages.length === 1, `${what}, ${where}: one stage`);
    const paths = [...stages[0].matchAll(/<path\b[^>]*\sd="([^"]*)"/g)].map((match) => match[1]);
    check(paths.length === 2 && paths[0] === reference.outline.d && paths[1] === target.outline.d, `${what}, ${where}: the two outlines are the view's, the first country's first`);
    const scales = [...stages[0].matchAll(/scale\([^)]*\)/g)].map((match) => match[0]);
    check(scales.length === 2 && scales.every((scale) => scale === equal), `${what}, ${where}: both are drawn at the factor of the first country (${scales.join(' ')} against ${equal})`);
    check(!/su-ghost|su-truth|data-guess/.test(piece), `${what}, ${where}: nothing of a reveal is drawn`);
  }

  // The flags of the two countries on screen say what their names say. No other file is named by the board or the form.
  const ownFlags = [reference.iso2, target.iso2].map((code) => `/clay-flags/${code.toLowerCase()}.`);
  for (const [where, piece] of [['the stage', stage], ['the form', form]]) {
    const files = foreignFiles(piece, ownFlags);
    check(files.length === 0, `${what}, ${where}: no file is named but the flags of the two countries on screen (${files.slice(0, 3).join(' ')})`);
  }
  const third = ['de', 'fr', 'jp'].find((code) => !ownFlags.includes(`/clay-flags/${code}.`));
  check(foreignFiles(stage + flagPicture(third), ownFlags).length >= 1 && foreignFiles(stage + flagPicture(reference.iso2), ownFlags).length === 0, `${what}: the control: the flag picture of a third country is found, the first country's own is not`);

  // The answer itself, read from the data files by the name on screen: the area in every spelling, what would turn the
  // outline back into km (its unit and its box), the page slug and the code of three letters. Nowhere in the document.
  const answer = pool[locale].get(target.name);
  check(answer && answer.entry && answer.shape && answer.country.area !== reference.area, `${what}: the data files have the country to size, and its area is not the first country's`);
  const { country, entry, shape } = answer;
  if (locale !== 'en') {
    // A page in another language carries that language's country names for every page of the site, by code: every
    // country of the world once, in the order of the alphabet, so the code of the one to size is there with all the
    // others and says nothing. It stands there exactly once, as a key before its name, and nowhere else.
    const codes = [...flight.matchAll(/"([A-Z]{3})":"/g)].map((match) => match[1]);
    const own = count(flight, `"${country.iso3}"`);
    check(new Set(codes).size >= 190 && codes.filter((code) => code === country.iso3).length === 1 && own === 1 && count(html, `&quot;${country.iso3}&quot;`) === 0 && [reference.name, target.name].every((name) => flight.includes(`":"${name}"`)),
      `${what}: the code of the country to size stands once, in the names of all ${new Set(codes).size} countries, and nowhere else (${own})`);
    check(JSON.stringify(codes) === JSON.stringify([...codes].sort()), `${what}: and those names stand in the order of their codes, not of a board`);
  }
  const grouped = (separator) => String(country.area).replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  const areaTexts = [...new Set([String(country.area), grouped(','), grouped('.'), grouped(' '), grouped('\u00a0'), grouped('\u202f'), ...['en', 'de'].flatMap((language) => [formatArea(country.area), areaText(country.area, language)]).flatMap((written) => [written, written.replace(/[\u00a0\u202f]/g, ' ')])])];
  const publicTexts = [formatArea(reference.area), areaText(reference.area, locale)].flatMap((written) => [written, written.replace(/[\u00a0\u202f]/g, ' ')]);
  const coincidences = searchDocument({ html, flight, markup, what }, [
    ...areaTexts.map((text) => ({ text, whole: true, why: 'the area of the country to size, in one of its spellings,' })),
    { text: `/countries/${country.slug}`, why: 'the page of the country to size' },
    ...(locale === 'en' ? [{ text: `"${country.iso3}"`, why: 'the three-letter code of the country to size' }] : []),
    { text: `"slug":"${country.slug}"`, why: 'the page slug of the country to size' },
  ], publicTexts);
  // Numbers that only count where they stand as numbers: the unit of the outline, and the km box as a pair.
  const outside = (tree, host, test) => tree.flatMap((row) => leavesOf(row.value).filter((leaf) => !(row.id === host.row && leaf.path.startsWith(`${host.path}.sizeUpView.`)) && test(leaf)).map((leaf) => `${row.id}:${leaf.path}`));
  const units = outside(payload.tree, payload.host, (leaf) => leaf.value === shape.u);
  check(units.length === 0, `${what}: the unit of the outline to size is nowhere in the payload (${units.join(', ')})`);
  // The view is left out here: its own boxes are measured against their paths by the allow-list, and for a country
  // whose unit is close to 1 km the box of the path and the km box are the same pair of numbers.
  const inView = (row, path) => row.id === payload.host.row && path.startsWith(`${payload.host.path}.sizeUpView`);
  const boxAt = payload.tree.flatMap((row) => holders(row.value, 'w').filter((found) => !inView(row, found.path) && found.value.w === entry.w && found.value.h === entry.h).map((found) => `${row.id}:${found.path}`));
  const beyondView = payload.tree.map((row) => JSON.stringify(row.value, (key, value) => (row.id === payload.host.row && key === 'sizeUpView' ? null : value))).join('\n');
  check(boxAt.length === 0 && !new RegExp(`(?<![\\d.])${entry.w}\\D{1,8}${entry.h}(?![\\d.])`).test(beyondView), `${what}: the km box of the outline to size is nowhere in the payload beyond the view (${boxAt.join(', ')})`);
  check(coincidences <= 2, `${what}: at most the printed area of the first country reads like the answer (${coincidences})`);
  // The control: the same search finds the first country's area, which the page does print.
  check(wholeToken(unescapeHtml(markup), areaText(reference.area, locale)) && wholeNumber(flight, reference.area), `${what}: the control: the area the page does state is found by the same search`);

  // The payload: one area, which is the first country's; no unit of an outline; nothing that names an outline file.
  const areas = [...flight.matchAll(/"area":(-?[\d.eE+]+)/g)].map((match) => Number(match[1]));
  check(areas.length === 1 && areas[0] === reference.area, `${what}: the payload holds one area, the first country's (${areas.join(', ')})`);
  check(!/"u":/.test(flight), `${what}: the payload holds no unit of an outline`);
  check(!/"slug":/.test(JSON.stringify(round)) && !('slug' in target) && !('area' in target), `${what}: the round holds no page slug and the country to size no area`);
  check(!/\/size-up\/[A-Za-z]{3}\.json/.test(html) && !/["'(=]\/size-up\//.test(html), `${what}: no outline file is named`);
  const everyId = [...markup.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  check(new Set(everyId).size === everyId.length, `${what}: no id occurs twice in the document`);
}

/** The pool of Size Up by display name, with the index entry (the km box) and the shape (the unit) of each country. */
const pool = Object.fromEntries(['en', 'de'].map((locale) => [locale, new Map(sizeUpPool().map((country) => [locale === 'en' ? country.name : countryName(locale, country.iso3, country.name), { country, entry: sizeUpEntries.find((entry) => entry.iso3 === country.iso3), shape: sizeUpShape(country.iso3) }]))]));

/** Picker pictures already fetched: one GET for each file, however many pages name it. */
const pictures = new Map();
const GAMES = [
  // `publicNumber`: where a view holds an integer of six digits or more by its own rules (a colour the flag shows; the first country's area).
  { slug: 'flag-mixer', title: 'Flag Mixer', unit: 'Flag', par: '400 / 600', prop: 'flagMixerView', assertView: assertMixerView, page: checkFlagMixer, publicNumber: (path) => /^round\.palette\[\d+\]$/.test(path) },
  { slug: 'size-up', title: 'Size Up', unit: 'Pair', par: '420 / 600', prop: 'sizeUpView', assertView: assertSizeUpView, page: checkSizeUp, publicNumber: (path) => path === 'round.reference.area' },
];
/** The dailies as every host is told them: the main games of the registry that have a daily board, in its order. */
const dailyList = registry.filter((item) => item.tier === 'main' && item.availableModes?.includes('daily')).map((item) => ({ slug: item.slug, title: item.title }));
/** Games that still play in the browser from a seed: none. An entry is { slug, prop }. */
const PENDING = [];

const lines = [];
for (const game of GAMES) {
  const entry = registry.find((item) => item.slug === game.slug);
  check(entry, `${game.slug} is in the registry`);
  const daily = entry.availableModes.includes('daily');
  // Both languages: the German page is the same board in German words, and it is held to the same lists.
  const pages = ['en', 'de'].flatMap((locale) => { const prefix = locale === 'de' ? '/de' : ''; return [{ locale, mode: 'practice', path: `${prefix}/games/${game.slug}/play?mode=practice` }, ...(daily ? [{ locale, mode: 'daily', path: `${prefix}/games/${game.slug}` }] : [])]; });
  for (const page of pages) {
    const what = `${game.slug} ${page.mode} ${page.locale}`, lit = LIT[page.locale];
    const { status, html } = await get(page.path);
    check(status === 200, `${what}: status ${status}`);
    const markup = markupOf(html);
    noLoadingState(markup, what);
    const marks = /<span class="round-marks" role="img" aria-label="([^"]*)">((?:<i[^>]*><\/i>)*)<\/span><p class="play-score num"><b>0<\/b><small>(?:of|von) 600<\/small><\/p>/.exec(markup);
    check(marks && marks[1] === `${lit.unit[game.slug]} 1 ${page.locale === 'de' ? 'von' : 'of'} 5` && count(marks[2], '<i') === 5 && count(marks[2], 'data-state="now"') === 1 && /<i data-doubled="true"><\/i>$/.test(marks[2]), `${what}: the bar holds five marks, the first one current and the last one double, and 0 of 600`);
    // One heading of the first level whichever way the page is read. With scripts the document holds the frame, and its
    // bar names the game; the block for a browser without scripts is then text, not elements. Without scripts that block
    // hides the frame (`.cv-js-game{display:none}`) and brings the one heading itself: the game's name.
    const script = /<noscript>([\s\S]*?)<\/noscript>/.exec(html)?.[1] ?? '';
    const frame = markupOf(html.replace(/<noscript>[\s\S]*?<\/noscript>/g, ''));
    const headings = (part) => [...part.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((match) => textOf(match[1]).trim());
    const firsts = headings(frame), plain = headings(markupOf(script));
    // 24 December 2026: in practice a comma only a screen reader gets stands between the name and "Practice" (it read
    // "Flag MixerPractice" as one word), and a German page marks the English name as English.
    const spoken = firsts.map((heading) => heading.replace(/\s+/g, ' ').replace(/ ,/g, ','));
    check(firsts.length === 1 && spoken[0] === (page.mode === 'practice' ? `${game.title}, ${lit.practice}` : game.title), `${what}: with scripts one first-level heading, the game's name in the bar (${JSON.stringify(firsts)})`);
    const bar = /<h1 class="play-title">([\s\S]*?)<\/h1>/.exec(frame)?.[1] ?? '';
    check(page.locale === 'de' ? bar.startsWith(`<span lang="en">${game.title}</span>`) : bar.startsWith(game.title), `${what}: the name in the bar is marked as English on a German page only (${bar.slice(0, 80)})`);
    if (page.mode === 'practice') check(bar.includes('<span class="sr-only">, </span><small>'), `${what}: a spoken comma parts the name from "${lit.practice}"`);
    check(plain.length === 1 && plain[0] === game.title, `${what}: without scripts one first-level heading, the game's name (${JSON.stringify(plain)})`);
    check(/\.cv-js-game\{display:none !important\}/.test(script) && /<div class="cv-js-game">[\s\S]*<h1 class="play-title"/.test(frame.split('<h1 class="play-title"')[0] + '<h1 class="play-title"'), `${what}: without scripts the frame, its heading included, is hidden`);
    const fallback = elements(markup, 'noscript', '<noscript>').find((block) => block.includes('no-script-controls')) ?? '';
    check(count(fallback, '<h1') === 1 && count(fallback, '<h2') === 1 && fallback.indexOf('<h1') < fallback.indexOf('<h2'), `${what}: the form without JavaScript names the game once and asks in one second-level heading under it (${count(fallback, '<h1')} first-level, ${count(fallback, '<h2')} second-level)`);

    const flight = flightOf(html);
    check(flight.length > 1000, `${what}: the page carries its payload`);
    check(count(flight, `"${game.prop}":`) === 1, `${what}: the view is serialised once`);
    const sent = objectAfter(flight, game.prop);
    check(sent && typeof sent === 'object', `${what}: the serialised view is an object`);
    const view = resolved(sent, textRows(flight));
    game.assertView(view, 'open', `${what}, the serialised view`, false, page.locale);
    checks++;
    check(view.round.index === 0 && view.total === 0 && view.history.length === 0, `${what}: a fresh board starts at its first round`);

    const seeds = [...flight.matchAll(/"seed"\s*:\s*([^,}\]]+)/g)].map((match) => match[1].trim());
    check(seeds.length >= 1 && seeds.every((value) => value === '0'), `${what}: the host props carry seed 0 and no other seed is in the payload (${seeds.join(', ')})`);
    check(!/"log"\s*:\s*"[^"]/.test(flight.slice(Math.max(0, flight.indexOf('"seed":0') - 400), flight.indexOf('"seed":0') + 400)), `${what}: the host props carry no move log`);
    // The mode the page renders is the mode that was asked for.
    check(new RegExp(`"slug":"${game.slug}"[^{}]*"mode":"${page.mode}"`).test(flight), `${what}: the host is in ${page.mode} mode`);

    const payload = checkPayload({ flight, game, page: { slug: game.slug, title: game.title, mode: page.mode, dailies: dailyList }, what });
    game.page({ html, markup, flight, view, payload, what, locale: page.locale });
    lines.push(what);
  }
  // The leaderboard page belongs to a daily. Until the registry lists the game as one, there is none.
  const board = await get(`/games/${game.slug}/leaderboard`);
  if (daily) {
    check(board.status === 200, `${game.slug}: the leaderboard page answers 200 (${board.status})`);
    // The status alone proves little: an error page can arrive with 200 once a shell was streamed. The target
    // line is printed from a table keyed by slug, and it is the line a daily without its entry would lose.
    // 23 December 2026: the rebuilt page calls the line "Daily target"; the value and its source are the same.
    const target = /Daily target\s*(?:<!-- -->)?\s*<b[^>]*>([^<]*)<\/b>/.exec(board.html)?.[1];
    check(target === game.par, `${game.slug}: the leaderboard page prints "Daily target ${game.par}" (${target ?? 'no target line'})`);
    check(new RegExp(`<h1[^>]*>[^<]*${game.title}`).test(board.html) && !/Application error|could not be loaded|This page could not be found/i.test(board.html), `${game.slug}: the leaderboard page is the game's own page, not an error page`);
    // The game picker: one tile per daily and "All games", each with a picture the server really has.
    // On the rebuilt page the picker is `nav.lbp-picker`: "All nine" wears the number nine, every game its clay.
    // A disc is 40 px wide, so the picture it loads is the 128 px candidate of the clay's srcset: that one is held.
    const picker = /<nav class="lbp-picker"[^>]*>(.*?)<\/nav>/s.exec(board.html)?.[1] ?? '';
    // A game tile keeps the day that is on screen (`?date=<day>`), so the board's own path is compared.
    const tiles = [...picker.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gs)].map(([, href, inner]) => ({ href, path: href.replace(/\?.*$/, ''), query: href.includes('?') ? href.slice(href.indexOf('?')) : '', src: /<img [^>]*srcset="(?:[^"]*,\s*)?([^",\s]+) 128w/i.exec(inner)?.[1] ?? /<img [^>]*src="([^"]+)"/.exec(inner)?.[1] ?? '', label: (/<span class="lbp-pick-name"><b>(.*?)<\/b>/s.exec(inner)?.[1] ?? '').replace(/<[^>]*>/g, '') }));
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
