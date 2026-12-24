// Makes the step pictures of "How to play" by itself (24 December 2026).
//
//   PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/build-howto-images.mjs --base http://localhost:3600
//     [--only size-up,pinpoint]   only these games
//     [--locale en,de]            only these languages
//     [--debug <dir>]             also keep the whole phone screen of every picture, with the crop drawn on it
//     [--tries 40]                how many fresh boards a game may ask for until its pictures are good
//
// It opens every game in practice on a local server (any other host is refused, and nothing but that server is
// ever requested), plays to the moment a step describes and cuts the picture around the elements that step is
// about: the boxes of selectors with a margin, widened to 4:3, never a fixed pixel row. A phone of 390 x 664 at
// 3x, reduced motion, so every capture is a settled screen: no half-finished motion, no caret, no keyboard.
//
// Practice boards are random. A picture says what it needs (how wide its elements may be, which answer it wants);
// a board that cannot give it is thrown away and a fresh one is dealt. Practice counts for nobody.
//
// Output: public/howto/<slug>-<n>.webp (English, and pictures without words that both languages share) and
// public/howto/de/<slug>-<n>.webp, each 600 x 450. Which pictures are shared is SHARED below and
// SHARED_STEP_PICTURES in src/content/table.ts; scripts/check-howto.mjs holds the two together.
//
// The browser needs requests that are not GETs (a move is a server action), so use the plain playwright-core
// here, not a wrapper that answers them itself. PLAYWRIGHT_REAL_MODULE wins over PLAYWRIGHT_MODULE for that reason.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
if (!args.base) throw new Error('Pass --base http://localhost:<port> (a local server).');
const base = new URL(args.base);
if (!['localhost', '127.0.0.1'].includes(base.hostname) || base.protocol !== 'http:') throw new Error(`${args.base} is not a local server. The pictures are made on localhost only.`);
const origin = base.origin;
const modulePath = process.env.PLAYWRIGHT_REAL_MODULE ?? process.env.PLAYWRIGHT_MODULE;
if (!modulePath) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(modulePath).href);

const WIDTH = 600, HEIGHT = 450;
/** A picture lands between 10 and 25 KB; scripts/check-howto.mjs refuses 32 KB. */
const WEIGHT = 25 * 1024;
const PHONE = { width: 390, height: 664 };
const TRIES = Number(args.tries ?? 40);
const LOCALES = (args.locale ?? 'en,de').split(',');
const debugDir = args.debug ? path.resolve(args.debug) : null;
if (debugDir) mkdirSync(debugDir, { recursive: true });

/** Pictures without a word in them: one file serves both languages. Keep in step with SHARED_STEP_PICTURES in src/content/table.ts. */
const SHARED = new Set(['geo-wordle-3']);

/** Topics that are not a game of their own: the ten-flag quiz of a continent runs under Flag Quiz. */
const PLACES = { 'flag-ten': 'flag-quiz:&region=europe' };

/** This board cannot give a good picture: deal a fresh one. */
class Retry extends Error {}

const sleep = ms => new Promise(done => setTimeout(done, ms));

/** One game in one language: the page, and what the steps do with it. */
class Shoot {
  constructor(context, topic, locale) {
    // A topic is a game, or a board of its own under a game's address (`<game>:<query>` in PLACES).
    const [slug, query = ''] = (PLACES[topic] ?? topic).split(':');
    this.context = context; this.topic = topic; this.slug = slug; this.query = query; this.locale = locale; this.page = null; this.made = new Map(); this.height = PHONE.height; this.pressedAt = 0;
  }

  /**
   * Another height of the phone (an iPhone SE shows about 553 px of a page, an older one less). The sprints give their
   * flag all the height that is left, so on a tall screen the flag and its names are too far apart for one picture.
   */
  async shorter(height) {
    this.height = height;
    await this.page.setViewportSize({ width: PHONE.width, height });
    await this.quiet({ clock: true });
  }

  /** A fresh practice board. `query` is for the games that can be asked for a country or a statistic. */
  async open(query = '') {
    if (this.page) await this.page.close();
    this.made.clear();
    this.height = PHONE.height;
    this.page = await this.context.newPage();
    const url = `${origin}${this.locale === 'de' ? '/de' : ''}/games/${this.slug}/play?mode=practice${this.query}${query}`;
    const response = await this.page.goto(url, { waitUntil: 'load' });
    if (!response || response.status() !== 200) throw new Error(`${url} answered ${response?.status()}`);
    // No caret, no development badge, no focus ring of a script's own press.
    await this.page.addStyleTag({ content: 'nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important; } * { caret-color: transparent !important; } :focus-visible { outline: none !important; }' });
    await this.page.waitForLoadState('networkidle').catch(() => undefined);
    await this.page.locator('.play[data-phase="live"]').waitFor({ timeout: 20000 });
    await this.quiet();
  }

  /** Waits until the screen stands: no move out, no reveal running, no animation, every picture loaded. A sprint's clock never rests: `clock` skips the animations. */
  async quiet({ clock = false } = {}) {
    await this.page.evaluate(async skipMotion => {
      await document.fonts.ready;
      const until = performance.now() + 6000;
      const moving = () => !!document.querySelector('.play [aria-busy="true"], .play[data-telling="run"]')
        || [...document.querySelectorAll('.play img')].some(image => !image.complete && image.getBoundingClientRect().width > 0)
        || !skipMotion && document.getAnimations().some(animation => animation.playState === 'running' && animation.effect?.getComputedTiming().iterations !== Infinity);
      let still = 0;
      while (performance.now() < until && still < 3) { still = moving() ? 0 : still + 1; await new Promise(done => setTimeout(done, 60)); }
    }, clock);
    // A press may have scrolled the page or left a focus ring behind.
    await this.page.evaluate(() => { if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur(); window.scrollTo(0, 0); });
  }

  count(selector) { return this.page.locator(selector).count(); }
  text(selector) { return this.page.locator(selector).first().innerText(); }

  async press(selector, { nth = 0, wait = true } = {}) {
    const target = this.page.locator(selector).nth(nth);
    await target.waitFor({ state: 'visible', timeout: 8000 });
    // Two presses on one spot within half a second are a double click, and the boards drop the second one.
    const rest = 600 - (Date.now() - this.pressedAt);
    if (rest > 0) await sleep(rest);
    await target.click({ timeout: 8000 });
    this.pressedAt = Date.now();
    if (wait) await this.quiet();
  }

  /** The first whole number in the words of an element: the points of a round. */
  async number(selector) {
    const found = /\d[\d.,]*/.exec(await this.text(selector));
    return found ? Number(found[0].replace(/[.,]/g, '')) : NaN;
  }

  /**
   * Flag Quiz serves its flags under names made with the server's secret. A server with a made-up secret (a worktree
   * without the real environment) has no file under such a name and the flag stays empty. Only then the picture
   * takes the clay flag of one of the four names on the buttons (of the name that is told, once it is told): the
   * same material, and the screen a player sees.
   */
  async standInFlag(named = '.fs-opt-name') {
    const image = this.page.locator('.fs-box img');
    await image.evaluate(node => node.complete || new Promise(done => { node.addEventListener('load', done, { once: true }); node.addEventListener('error', done, { once: true }); setTimeout(done, 3000); }));
    if (await image.evaluate(node => node.naturalWidth > 0 && !node.dataset.standIn)) return;
    const names = await this.page.locator(named).allInnerTexts();
    const iso2 = names.map(name => FLAG_OF[this.locale].get(name.trim())).find(Boolean);
    if (!iso2) throw new Retry('no flag file for these names');
    if (!standIns.has(this.topic)) { standIns.add(this.topic); console.log(`  ${this.topic}: this server has no files for its flag names; the pictures use the clay flag of a name on the buttons`); }
    await image.evaluate((node, src) => new Promise(done => { node.addEventListener('load', done, { once: true }); node.addEventListener('error', done, { once: true }); node.removeAttribute('srcset'); node.dataset.standIn = '1'; node.src = src; }), `/clay-flags/${iso2}.webp`);
  }

  /** Sets a range input to a share of its span, the way a finger would end. */
  async slide(selector, share, nth = 0) {
    await this.page.locator(selector).nth(nth).evaluate((input, at) => {
      const min = Number(input.min || 0), max = Number(input.max || 100), step = Number(input.step || 1) || 1;
      const value = Math.round((min + (max - min) * at) / step) * step;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(value));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, share);
    await this.quiet();
  }

  /**
   * The picture of step `n`.
   *   around   selectors whose boxes the picture must hold; `text:<selector>` takes only the words inside, not the box
   *   margin   air around them in CSS px
   *   min, max the narrowest picture (so nothing is blown up) and the widest (wider means: this board is no good)
   *   anchor   where the elements stand when the picture has to grow to 4:3: `center`, or `top` / `bottom` to keep that edge and show more of the screen on the other side
   *   hide     selectors that are taken out of the picture
   *   clock    the screen has a running clock: do not wait for it
   */
  async shot(n, { around, margin = 14, min = 216, max = 420, anchor = 'center', hide = [], clock = false }) {
    await this.quiet({ clock });
    const found = await this.page.evaluate(({ around, hide }) => {
      for (const selector of hide) for (const node of document.querySelectorAll(selector)) node.style.setProperty('opacity', '0', 'important');
      const boxes = [], missing = [];
      for (const entry of around) {
        const words = entry.startsWith('text:'), selector = words ? entry.slice(5) : entry;
        const nodes = [...document.querySelectorAll(selector)].filter(node => { const box = node.getBoundingClientRect(); return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden'; });
        if (!nodes.length) { missing.push(selector); continue; }
        for (const node of nodes) {
          if (words) { const range = document.createRange(); range.selectNodeContents(node); for (const box of range.getClientRects()) if (box.width > 0 && box.height > 0) boxes.push([box.left, box.top, box.right, box.bottom]); }
          else { const box = node.getBoundingClientRect(); boxes.push([box.left, box.top, box.right, box.bottom]); }
        }
      }
      // A name that does not fit its line is cut with an ellipsis: such a board gives no good picture.
      const cut = [...document.querySelectorAll('.play-stage *, .play-dock *')].some(node => node.children.length === 0 && node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).textOverflow === 'ellipsis');
      const flags = [...document.querySelectorAll('.play-stage img')].map(image => /\/([a-z]{2})\.(?:svg|webp|png)/.exec(image.currentSrc || image.src)?.[1]).filter(Boolean);
      return { boxes, missing, cut, flags };
    }, { around, hide });
    if (found.missing.length) throw new Error(`${this.topic}-${n} (${this.locale}): nothing matches ${found.missing.join(', ')}`);
    if (found.cut) throw new Retry('a name is cut');
    if (found.flags.some(flag => NOT_IN_HELP.has(flag))) throw new Retry('a country at war or in dispute');
    const left = Math.min(...found.boxes.map(box => box[0])) - margin, top = Math.min(...found.boxes.map(box => box[1])) - margin;
    const right = Math.max(...found.boxes.map(box => box[2])) + margin, bottom = Math.max(...found.boxes.map(box => box[3])) + margin;
    const width = Math.max(right - left, (bottom - top) * WIDTH / HEIGHT, min), height = width * HEIGHT / WIDTH;
    // Centred on its elements, moved back onto the screen where it would leave it.
    const shift = (start, size, room) => size >= room ? (room - size) / 2 : Math.min(Math.max(start, 0), room - size);
    const x = shift((left + right - width) / 2, width, PHONE.width);
    const y = shift(anchor === 'top' ? top : anchor === 'bottom' ? bottom - height : (top + bottom - height) / 2, height, this.height);
    const clip = { x: Math.max(0, x), y: Math.max(0, y), width: Math.min(width, PHONE.width - Math.max(0, x)), height: Math.min(height, this.height - Math.max(0, y)) };
    if (debugDir) {
      await this.page.evaluate(box => { const mark = document.createElement('div'); mark.id = 'howto-mark'; mark.style.cssText = `position:fixed;z-index:99999;left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px;outline:2px solid red;pointer-events:none`; document.body.append(mark); }, clip);
      await this.page.screenshot({ path: path.join(debugDir, `${this.locale}-${this.topic}-${n}.png`) });
      await this.page.evaluate(() => document.getElementById('howto-mark')?.remove());
    }
    if (width > max + 0.5 && !args.loose) throw new Retry(`step ${n} needs ${Math.round(width)} px, at most ${max}`);
    const png = await this.page.screenshot({ clip, animations: 'disabled', caret: 'hide' });
    await this.page.evaluate(selectors => { for (const selector of selectors) for (const node of document.querySelectorAll(selector)) node.style.removeProperty('opacity'); }, hide);
    this.made.set(n, { png, place: { x: (clip.x - x) / width, y: (clip.y - y) / height, w: clip.width / width, h: clip.height / height } });
  }
}

/** Scales a capture onto 600 x 450 and encodes it; where the picture is wider than the phone, the edge of the screen runs on. */
async function encode(canvasPage, { png, place }) {
  return canvasPage.evaluate(async ({ data, place, W, H, weight }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const pen = canvas.getContext('2d');
    pen.imageSmoothingEnabled = true; pen.imageSmoothingQuality = 'high';
    const x = Math.round(place.x * W), y = Math.round(place.y * H), w = Math.round(place.w * W), h = Math.round(place.h * H);
    if (x > 0) pen.drawImage(image, 0, 0, 1, image.height, 0, y, x, h);
    if (x + w < W) pen.drawImage(image, image.width - 1, 0, 1, image.height, x + w, y, W - x - w, h);
    pen.drawImage(image, x, y, w, h);
    if (y > 0) pen.drawImage(canvas, 0, y, W, 1, 0, 0, W, y);
    if (y + h < H) pen.drawImage(canvas, 0, y + h - 1, W, 1, 0, y + h, W, H - y - h);
    let out = '';
    for (let quality = 0.9; quality >= 0.4; quality -= 0.05) {
      out = canvas.toDataURL('image/webp', quality).split(',')[1];
      if (out.length * 0.75 <= weight) break;
    }
    return out;
  }, { data: png.toString('base64'), place, W: WIDTH, H: HEIGHT, weight: WEIGHT });
}

/** The heights of the shorter phones: one that brings Pinpoint's pin and Capital Quiz's cities near enough, one for the flag of a sprint. */
/** These pictures stand for months and should say how a game works and nothing else: no country at war, no disputed border. */
const NOT_IN_HELP = new Set(['ps', 'il', 'ru', 'ua', 'tw', 'cn', 'xk', 'rs', 'kp', 'sy', 'sd', 'ss', 'mm', 'af', 'by', 'in', 'pk', 'ma', 'cy', 'ge', 'am', 'az']);

const SHORT = 560, SPRINT = 480, TINY = 420;
const GUESSES = { en: ['France', 'Brazil', 'Japan'], de: ['Frankreich', 'Brasilien', 'Japan'] };

/** Country names to flag files (for `standInFlag`) and the centres of the countries (for Pinpoint's pin). */
const countries = JSON.parse(readFileSync('src/data/countries.json', 'utf8'));
const german = JSON.parse(readFileSync('src/data/country-names-de.json', 'utf8'));
const FLAG_OF = {
  en: new Map(countries.map(country => [country.displayName, country.iso2.toLowerCase()])),
  de: new Map(countries.map(country => [german[country.iso3] ?? country.displayName, country.iso2.toLowerCase()])),
};
const standIns = new Set();
const CENTRES = JSON.parse(readFileSync('src/data/centroids.json', 'utf8'));

/**
 * What each game does to reach its three pictures. Selectors are the boards' own (src/games/<slug>/board.tsx).
 * A redesign that renames them fails here by name ("nothing matches .hl-card"), not with an empty picture.
 */
const GAMES = {
  // 1 the pair with its open number, 2 the same pair after a right call, the number out and the winner framed, 3 the practice streak in the band.
  'higher-or-lower': async g => {
    await g.open();
    const card = side => [`.hl-card[data-side="${side}"] .hl-flag`, `text:.hl-card[data-side="${side}"] .hl-name`, `text:.hl-card[data-side="${side}"] .hl-value`, `text:.hl-card[data-side="${side}"] .hl-unit`];
    await g.shot(1, { around: [...card('known'), ...card('asked')], margin: 20, max: 380 });
    const call = async () => {
      await g.press('.hl-call', { nth: Math.random() < 0.5 ? 0 : 1, wait: false });
      await g.page.locator('.hl[data-state="right"], .hl[data-state="wrong"]').waitFor({ timeout: 10000 });
      if (await g.count('.hl[data-state="wrong"]')) throw new Retry('a wrong call ends a practice run');
    };
    await call();
    await g.shot(2, { around: [...card('known'), ...card('asked')], margin: 20, max: 380 });
    // The next pair comes by itself (not with reduced motion, which this browser asks for): whichever it is, wait for the open pair.
    if (await g.count('.hl-next')) await g.press('.hl-next', { wait: false });
    await g.page.locator('.hl[data-state="open"]').waitFor({ timeout: 10000 });
    await call();
    await g.shot(3, { around: ['.play-bar-clay', 'text:.play-title', 'text:.play-score', 'text:.hl-verdict'], hide: ['.hl-pair'], margin: 12, max: 372, anchor: 'top' });
  },

  // 1 the map that takes a tap, 2 three guesses with distance and direction, 3 the same guesses coloured on the map (no words: shared).
  'geo-wordle': async g => {
    await g.open();
    await g.shot(1, { around: ['.gw-tip'], hide: ['.map-buttons'], margin: 8, min: 300, anchor: 'top' });
    for (const [index, name] of GUESSES[g.locale].entries()) {
      const field = g.page.locator('#geo-guess');
      await field.fill(name);
      await field.press('Enter');
      await sleep(250);
      if (await g.count('.gw-entry .btn')) await g.press('.gw-entry .btn', { wait: false });
      await g.page.locator('.gw-row[data-state="told"]').nth(index).waitFor({ timeout: 10000 });
      await g.quiet();
      if (await g.count('.play[data-phase="done"]') || await g.count('.gw-found')) throw new Retry('found by accident');
    }
    await g.shot(2, { around: ['.gw-cols:not([data-second])', '.gw-row[data-state="told"]'], margin: 6, max: 390, anchor: 'top' });
    await g.shot(3, { around: ['.gw-mapbox'], hide: ['.map-buttons'], margin: -40, max: 390 });
  },

  // 1 the twenty seconds before Start, 2 a flag over its four names, 3 the clock after a wrong name.
  'flag-quiz': async g => {
    await g.open();
    await g.shot(1, { around: ['.fs-clay', 'text:.fs-seconds', 'text:.fs-rule'], margin: 12 });
    await g.press('.fs-start-button', { wait: false });
    await g.page.locator('.fs-opt').first().waitFor({ timeout: 10000 });
    await g.shorter(SPRINT);
    await g.standInFlag();
    await g.shot(2, { around: ['.fs-box img', '.fs-opts'], margin: 12, max: 480, clock: true });
    // Three in four names are wrong: press until one was.
    for (let i = 0; i < 10 && !(await g.count('.fs-told:not([data-ok])')); i += 1) {
      const round = await g.page.locator('.fs-opt-name').allInnerTexts();
      await g.press('.fs-opt', { nth: 3, wait: false });
      await g.page.waitForFunction(before => document.querySelector('.fs-told') && [...document.querySelectorAll('.fs-opt-name')].map(node => node.innerText).join('|') !== before, round.join('|'), { timeout: 8000 });
    }
    if (!(await g.count('.fs-told:not([data-ok])'))) throw new Retry('no wrong answer in time');
    await g.shorter(PHONE.height);
    await g.standInFlag();
    await g.shot(3, { around: ['.fs-head', 'text:.fs-told'], margin: 12, min: 380, max: 390, anchor: 'top', clock: true });
  },

  // 1 the name over the blank map, 2 a pin and the button that drops it, 3 the answer: the country, the distance, the points.
  pinpoint: async g => {
    await g.open();
    if ((await g.page.locator('.pp-ask-name').boundingBox()).height > 40) throw new Retry('a name on two lines');
    // The world stands in the middle of a tall map: on a window this short it comes right under the question.
    await g.shorter(TINY);
    await g.shot(1, { around: ['.pp-ask', '.pp-mapbox'], margin: 0, min: 390, max: 440, anchor: 'top' });
    // The pin stands in the middle of the map: on a shorter phone it is near enough to the button for one picture.
    await g.shorter(SHORT);
    // The pin goes where the country is (its centre from src/data/centroids.json through the map's own projection,
    // src/lib/game-logic/map-projection.ts): a pin anywhere else scores nothing, and the third picture shows points.
    const iso2 = /([a-z]{2})\.(?:svg|webp)/.exec(await g.page.locator('.pp-ask .flag img').getAttribute('src') ?? '')?.[1];
    const centre = CENTRES[countries.find(country => country.iso2.toLowerCase() === iso2)?.iso3];
    if (!centre) throw new Retry('a country without a centre');
    // A pin at the edge of a continent shows a map full of water: the picture wants land on every side.
    if (!(centre[0] > -12 && centre[0] < 56 && centre[1] > -8 && centre[1] < 48)) throw new Retry('a country among the oceans');
    const at = await g.page.locator('.pp-map').evaluate((map, [lat, lng]) => {
      const point = new DOMPoint((lng + 180) * 2, (85 - lat) * 2).matrixTransform(map.getScreenCTM());
      return { x: point.x, y: point.y };
    }, centre);
    await g.page.mouse.click(at.x, at.y);
    await g.page.locator('.play-dock .btn').waitFor({ timeout: 8000 });
    await g.shot(2, { around: ['.pp-pin-live', 'text:.play-dock .btn'], margin: 16, max: 420 });
    await g.press('.play-dock .btn', { wait: false });
    await g.page.locator('.pp-verdict').waitFor({ timeout: 10000 });
    await g.quiet();
    if (!(await g.number('.pp-points') > 0)) throw new Retry(`a pin without points (${(await g.text('.pp-said')).replace(/\s+/g, ' ').slice(0, 80)})`);
    // A country that fills the map (the pin was set inside Russia) shows no country.
    const [land, box] = [await g.page.locator('.pp-answer').first().boundingBox(), await g.page.locator('.pp-mapbox').boundingBox()];
    if (!land || land.width > box.width * 0.6 || land.height > box.height * 0.6) throw new Retry('a country larger than the map');
    await g.shot(3, { around: ['.pp-said'], margin: 0, min: 390, max: 390, anchor: 'bottom' });
  },

  // 1 both shapes on their line, 2 the slider with the button that locks, 3 the true outline and the points.
  'size-up': async g => {
    await g.open();
    if (await g.page.locator('.su-name-line').evaluateAll(lines => lines.some(line => line.getBoundingClientRect().height > 30))) throw new Retry('a name on two lines');
    // The drawing fills the free height of the screen; the picture is about the two outlines on their line.
    await g.shot(1, { around: ['.su-ref', '.su-guess', '.su-names'], margin: 6, max: 430 });
    await g.slide('.su input[type="range"]', 0.6);
    await g.shot(2, { around: ['.su-controls', 'text:.play-dock .btn'], margin: 14, max: 390, anchor: 'bottom' });
    await g.press('.play-dock .btn', { wait: false });
    await g.page.locator('.su-verdict').waitFor({ timeout: 10000 });
    await g.quiet();
    if (!(await g.number('.su-points') >= 40)) throw new Retry('a guess far off');
    await g.shot(3, { around: ['.su-names', '.su-out'], margin: 10, min: 390, max: 390, anchor: 'bottom' });
  },

  // 1 the question and the empty guess, 2 the pin on the ruler between the two countries, 3 the answer with the gap and the points.
  'stat-guesser': async g => {
    await g.open();
    await g.shot(1, { around: ['text:.sg-question', '.sg-stat', 'text:.sg-cap', '.sg-number'], margin: 12, max: 372 });
    // A guess in the upper middle of the ruler: most boards answer it with points, the others are dealt again.
    await g.page.locator('.sg-knob').focus();
    for (let i = 0; i < 12; i += 1) await g.page.keyboard.press('ArrowRight');
    await g.shot(2, { around: ['text:.sg-cap', '.sg-number', 'text:.sg-relation', '.sg-ruler'], margin: 6, max: 490, anchor: 'bottom' });
    await g.press('.sg-cta', { wait: false });
    await g.page.locator('.sg-points').waitFor({ timeout: 10000 });
    await g.quiet();
    if (!(await g.number('.sg-points') >= 30)) throw new Retry('a guess far off');
    await g.shot(3, { around: ['.sg-you', '.sg-answer', '.sg-outcome', '.sg-box'], margin: 6, max: 500, anchor: 'top' });
  },

  // 1 the flag with its striped part, 2 the three sliders, 3 the mix beside the real flag.
  'flag-mixer': async g => {
    await g.open();
    await g.shot(1, { around: ['text:.fm-title', '.fm-stage'], margin: 8, max: 480 });
    // The title names the colour, and the hue slider says in the same words where it stands: slide until the two agree.
    const colour = (await g.text('.fm-title b')).trim().toLowerCase();
    const hue = g.page.locator('.fm-range').first();
    let agreed = false;
    for (let at = 0; at <= 359 && !agreed; at += 6) {
      await g.slide('.fm-range', at / 359, 0);
      agreed = (await hue.getAttribute('aria-valuetext') ?? '').toLowerCase().includes(colour);
    }
    if (!agreed) throw new Retry(`no hue called ${colour}`);
    await g.slide('.fm-range', 0.82, 1);
    await g.slide('.fm-range', 0.5, 2);
    await g.shot(2, { around: ['.fm-controls', 'text:.play-dock .btn'], margin: 10, max: 420, anchor: 'bottom' });
    await g.press('.play-dock .btn', { wait: false });
    await g.page.locator('.fm-verdict').waitFor({ timeout: 10000 });
    await g.quiet();
    if (!(await g.number('.fm-points') >= 40)) throw new Retry('a mix far off');
    await g.shot(3, { around: ['.fm-out'], margin: 0, min: 390, max: 410, anchor: 'bottom' });
  },

  // 1 the country over the rankings, 2 a chosen ranking and the one button, 3 two ranks and their sum.
  'blind-pick': async g => {
    await g.open();
    await g.shot(1, { around: ['.bp-hero-flag', 'text:.bp-hero-text h2', 'text:.bp-ask', '.bp-tiles li:nth-child(-n+4)'], margin: 8, max: 390, anchor: 'top' });
    await g.press('.bp-tiles li:nth-child(7) .bp-tile');
    await g.shot(2, { around: ['.bp-tiles li:nth-child(n+7)', 'text:.play-dock .btn'], margin: 12, max: 420 });
    await g.press('.play-dock .btn', { wait: false });
    await g.page.locator('.bp-tiles li[data-state="placed"]').waitFor({ timeout: 10000 });
    await g.quiet();
    await g.press('.bp-tiles li:nth-child(8) .bp-tile');
    await g.press('.play-dock .btn', { wait: false });
    await g.page.locator('.bp-tiles li[data-state="placed"]').nth(1).waitFor({ timeout: 10000 });
    await g.shot(3, { around: ['.bp-tiles li:nth-child(n+7)', 'text:.bp-sum', '.bp-undo'], margin: 12, max: 390, anchor: 'top' });
  },

  // 1 the three countries, 2 a person held over the five jobs, 3 the person seated with fit and points.
  'country-draft': async g => {
    await g.open();
    await g.shot(1, { around: ['.dr-ask', '.dr-countries'], margin: 8, max: 390 });
    // the first tap takes the country; its people take a tap once they have come in
    await g.press('.dr-country', { wait: false });
    await g.page.locator('.dr-people[data-arrived]').waitFor({ timeout: 10000 });
    await g.press('.dr-person');
    await g.press('.dr-seats button.dr-seat');
    await g.shot(2, { around: ['.dr-seats', '.dr-ask', '.dr-person[aria-pressed="true"]'], margin: 8, max: 390, anchor: 'top' });
    await g.press('.play-dock .btn', { wait: false });
    await g.page.locator('.dr-reveal').waitFor({ timeout: 10000 });
    await g.shot(3, { around: ['.dr-reveal .dr-head', 'text:.dr-reveal h2', '.dr-outcome'], margin: 10, max: 400 });
  },

  // 1 a flag over its two names, 2 the clock after a wrong name, 3 the thirty seconds before Start.
  'speed-flags': async g => {
    await g.open();
    await g.shot(3, { around: ['.sf-hourglass', 'text:.sf-big', 'text:.sf-rule'], margin: 12 });
    await g.press('.sf-start', { wait: false });
    await g.page.locator('.sf-opt').first().waitFor({ timeout: 10000 });
    await g.shorter(SPRINT);
    await g.shot(1, { around: ['.sf-opts'], margin: 12, min: 380, max: 390, anchor: 'bottom', clock: true });
    for (let i = 0; i < 10 && !(await g.count('.sf-clock em[data-on]')); i += 1) { await g.press('.sf-opt', { nth: 1, wait: false }); await sleep(120); }
    if (!(await g.count('.sf-clock em[data-on]'))) throw new Retry('no wrong answer in time');
    await g.shot(2, { around: ['.sf-clock'], margin: 12, min: 380, max: 390, anchor: 'top', clock: true });
  },

  // The ten-flag quiz of a continent: 1 a flag over its four names, 2 the right name told, 3 the ten marks of the band, the last three taller.
  'flag-ten': async g => {
    await g.open();
    await g.standInFlag();
    await g.shot(3, { around: ['.play-bar-clay', 'text:.play-title', '.round-marks', 'text:.play-score'], margin: 14, min: 390, max: 390, anchor: 'top' });
    await g.shorter(430);
    await g.shot(1, { around: ['.fs-box img', '.fs-opts'], margin: 10, max: 480 });
    await g.shorter(PHONE.height);
    await g.standInFlag();
    await g.press('.fs-opt', { nth: 1, wait: false });
    await g.page.locator('.fs-told').waitFor({ timeout: 10000 });
    await g.standInFlag('.fs-told b');
    await g.shot(2, { around: ['.fs-told', 'text:.play-dock .btn'], margin: 14, min: 390, max: 390, anchor: 'bottom' });
  },

  // 1 the country over four cities, 2 the answer told, 3 the continents.
  'capital-quiz': async g => {
    await g.open();
    await g.shot(3, { around: ['.cq-regions'], margin: 14, anchor: 'top' });
    await g.shorter(SHORT);
    await g.shot(1, { around: ['text:.cq-lead', '.cq-country', '.cq-opts'], margin: 8, max: 440, anchor: 'top' });
    await g.press('.cq-opt', { nth: 1 });
    await g.shot(2, { around: ['text:.cq-told', '.cq-opts'], margin: 4, max: 450, anchor: 'top' });
  },
};

const only = args.only ? new Set(args.only.split(',')) : null;
for (const slug of only ?? []) if (!GAMES[slug]) throw new Error(`No game ${slug}.`);

const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : { channel: 'chrome' });
let written = 0;
try {
  for (const locale of LOCALES) {
    if (locale !== 'en' && locale !== 'de') throw new Error(`No language ${locale}.`);
    const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block', locale: locale === 'de' ? 'de-DE' : 'en-US', timezoneId: 'Europe/Berlin' });
    // Nothing but the local server is ever asked for anything.
    await context.route('**/*', route => { const url = route.request().url(); return url.startsWith(`${origin}/`) || url.startsWith('data:') || url.startsWith('blob:') ? route.continue() : route.abort(); });
    const canvasPage = await context.newPage();
    const outDir = locale === 'en' ? 'public/howto' : `public/howto/${locale}`;
    mkdirSync(outDir, { recursive: true });
    for (const [slug, play] of Object.entries(GAMES)) {
      if (only && !only.has(slug)) continue;
      const game = new Shoot(context, slug, locale);
      // A fresh board helps against bad luck, not against a picture that can never fit: the same complaint six times in a row ends it.
      let reason = '', same = 0;
      for (let attempt = 1; ; attempt += 1) {
        try { await play(game); break; }
        catch (error) {
          const line = String(error.message).split('\n')[0];
          same = line === reason ? same + 1 : 1;
          reason = line;
          const again = (error instanceof Retry || error?.name === 'TimeoutError') && attempt < TRIES && !(same >= 6 && /needs \d+ px|Timeout/.test(line));
          if (!again) throw new Error(`${slug} (${locale}) after ${attempt} boards: ${error.message}`, { cause: error });
          if (args.verbose) console.log(`  ${slug} (${locale}) board ${attempt}: ${reason}`);
        }
      }
      const sizes = [];
      for (const n of [1, 2, 3]) {
        const shot = game.made.get(n);
        if (!shot) throw new Error(`${slug} (${locale}): no picture for step ${n}`);
        const file = path.join(outDir, `${slug}-${n}.webp`);
        if (SHARED.has(`${slug}-${n}`) && locale !== 'en') { rmSync(file, { force: true }); sizes.push('shared'); continue; }
        const bytes = Buffer.from(await encode(canvasPage, shot), 'base64');
        writeFileSync(file, bytes);
        sizes.push(`${(bytes.length / 1024).toFixed(1)} KB`);
        written += 1;
      }
      console.log(`${slug} (${locale}): ${sizes.join(', ')}`);
      await game.page?.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(`${written} step pictures written under public/howto`);
