/*
 * A player who owns an atlas. Plays the nine dailies on their pages, in English and in German, from the public data
 * files of this repo: it reads the flag or the name on the screen, looks the answer up, and sets it with the
 * controls a person uses. scripts/check-perfect-play.mjs measures with it whether right answers earn what they should.
 *
 *   const atlas = readAtlas();
 *   const how = await atlas.play(page, 'pinpoint', { locale: 'de', miss: 0.2, hints });
 *
 * `miss` 0 plays as well as the data allows, 1 plays badly. `stopAt: n` returns when answer n lies on the board and is
 * not confirmed, `revealAt: n` when its verdict has been told. `hints` is what no atlas knows, the hidden half of three
 * games: { target: iso3 } for GeoWordle, { places: { iso3: stat } } for Blind Pick, { seats: [{ country, person, seat }] }
 * for Country Draft. Without it the player guesses there like anybody else.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const letters = text => (text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const RAD = Math.PI / 180;
const distance = (a, b) => {
  const lat = (b[0] - a[0]) * RAD / 2, lng = (b[1] - a[1]) * RAD / 2;
  return 12742 * Math.asin(Math.sqrt(Math.sin(lat) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(lng) ** 2));
};

/** "61.5%", "2.84 million", "$73.6K" or "1,42 Milliarden", "250.000 $" as a number. */
export function figure(text, locale) {
  const raw = text.replace(/[\u00a0\u202f]/g, ' '), found = raw.match(/-?[\d.,]*\d/)?.[0];
  if (!found) return NaN;
  const value = Number(locale === 'de' ? found.replace(/\./g, '').replace(',', '.') : found.replace(/,/g, ''));
  // A German Billion is an English trillion.
  const units = locale === 'de' ? [[/Bio|Billion/, 1e12], [/Mrd|Milliarde/, 1e9], [/Mio|Million/, 1e6], [/Tsd|Tausend/i, 1e3]] : [[/trillion|\dT\b/, 1e12], [/billion|\dB\b/, 1e9], [/million|\dM\b/, 1e6], [/thousand|\dK\b/, 1e3]];
  return value * (units.find(([word]) => word.test(raw))?.[1] ?? 1);
}

/** The statistic a label speaks of, in either language. The order matters: GDP per person before GDP, Stadtleben before Leben. */
const STATS = [
  ['latitude', /north|norden/], ['arable-land-pct', /farmland|ackerland/], ['internet-users-pct', /online|internet/], ['forest-coverage-pct', /forest|wald/], ['urban-population-pct', /urban|cit|stadt|stadte/], ['fertility-rate', /fertil|geburt|children|kinder/], ['life-expectancy', /life|leben/], ['population-density', /density|dichte|crowd/], ['gdp-per-capita', /per person|pro kopf/],
  ['gdp', /gdp|bip|econom|wirtschaft/], ['area-km2', /area|flache|size/], ['population', /population|people|einwohner|bevolkerung/],
];
const statOf = label => STATS.find(([, word]) => word.test(letters(label)))?.[0];

const visible = async (page, selector) => {
  const all = page.locator(selector), out = [];
  for (let i = 0, n = await all.count(); i < n; i += 1) if (await all.nth(i).isVisible().catch(() => false)) out.push(all.nth(i));
  return out;
};
const textOf = async (page, selector) => (await page.locator(selector).first().textContent({ timeout: 3000 }).catch(() => '')) ?? '';
/** What a finger does to a slider, without the finger: React hears the native event. */
const slide = (locator, value) => locator.evaluate((input, next) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(next));
  for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
}, value);
const confirm = async page => {
  const [button] = await visible(page, '.play-dock button.btn:not(:disabled)');
  if (!button) return false;
  await button.click({ timeout: 4000 }).catch(() => undefined);
  return true;
};

export function readAtlas(root = ROOT) {
  const json = name => JSON.parse(readFileSync(path.join(root, 'src/data', `${name}.json`), 'utf8'));
  const countries = json('countries'), german = json('country-names-de'), stats = json('stats'), centroids = json('centroids'), shapes = json('size-up').countries, flags = json('flag-mixer').flags, pool = json('sovereign').filter(iso3 => centroids[iso3]);
  const byIso2 = new Map(countries.map(c => [c.iso2.toLowerCase(), c.iso3])), byIso3 = new Map(countries.map(c => [c.iso3, c])), byName = new Map();
  for (const c of countries) for (const name of [c.name, c.displayName, german[c.iso3]]) if (name) byName.set(letters(name), c.iso3);
  const nameOf = (iso3, locale) => (locale === 'de' ? german[iso3] : byIso3.get(iso3).displayName) ?? byIso3.get(iso3).name;

  // Flag Quiz serves its flags under names that tell nothing: the picture itself says which one it is.
  const folder = path.join(root, 'public/clay-flags'), print = file => createHash('sha1').update(readFileSync(file)).digest('hex');
  const webp = dir => readdirSync(dir).filter(file => file.endsWith('.webp'));
  const known = new Map(webp(folder).map(file => [print(path.join(folder, file)), file.slice(0, -5)]));
  const hidden = new Map(webp(path.join(folder, 'quiz')).map(file => [file, known.get(print(path.join(folder, 'quiz', file)))]));
  const flagOf = src => { const file = src.split('/').pop().split('?')[0]; return byIso2.get(src.includes('/quiz/') ? hidden.get(file) : file.replace('.webp', '')); };

  let seed = 11;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const off = (span, miss) => (random() - 0.5) * 2 * span * miss;

  /** Each step puts one answer on the board. 'sent' when the answer is out with that, true when the dock confirms it, false when the board is not ready. */
  const steps = {
    async 'higher-or-lower'(page, { miss, locale }) {
      const [left, right] = (await page.locator('.hl-card img').evaluateAll(all => all.map(image => image.getAttribute('src')))).slice(0, 2).map(flagOf);
      const card = page.locator('.hl-card').first(), shown = figure(await card.locator('.hl-figure').textContent(), locale), named = statOf(await card.locator('.hl-unit').textContent());
      const near = Object.keys(stats[left] ?? {}).filter(id => typeof stats[right]?.[id] === 'number' && Math.abs(stats[left][id] - shown) <= Math.max(0.06, Math.abs(shown) * 0.012));
      const stat = near.includes(named) ? named : near[0], higher = stat ? stats[right][stat] > stats[left][stat] : random() < 0.5;
      const calls = await visible(page, '.hl-call:not(:disabled)');
      if (calls.length < 2) return false;
      // Lower stands on the left, Higher on the right.
      await calls[higher !== random() < miss ? 1 : 0].click({ timeout: 4000 }).catch(() => undefined);
      return 'sent';
    },

    async 'geo-wordle'(page, { miss, locale, hints, memory }) {
      const input = page.locator('#geo-guess');
      if (!await input.isVisible().catch(() => false)) return 'sent';
      const tried = memory.tried ??= [];
      const told = (await page.locator('.gw-row').allTextContents()).map(row => row.replace(/[\u00a0\u202f]/g, ' ').match(/([\d.,]+) km/)?.[1]).filter(Boolean).map(km => Number(km.replace(/[.,]/g, '')));
      // The board counts from border to border; an atlas knows centres and sizes, which is near enough to sort by.
      const radius = iso3 => Math.sqrt((stats[iso3]?.['area-km2'] ?? 1000) / Math.PI);
      const strain = iso3 => tried.reduce((sum, guess, i) => told[i] === undefined ? sum : sum + Math.abs(Math.max(0, distance(centroids[guess], centroids[iso3]) - 0.9 * (radius(guess) + radius(iso3))) - told[i]), 0);
      const left = pool.filter(iso3 => !tried.includes(iso3)).sort((a, b) => strain(a) - strain(b));
      const opening = ['EGY', 'BRA'], wander = Math.round(miss * 5);
      const next = tried.length < 2 ? opening[tried.length] : tried.length < 2 + wander ? left[6 * (2 + wander - tried.length)] : hints.target ?? left[0];
      tried.push(next);
      await input.fill(nameOf(next, locale));
      await page.waitForTimeout(250);
      if (!await confirm(page)) await page.keyboard.press('Enter');
      return 'sent';
    },

    async 'flag-quiz'(page, { miss, locale }) {
      const [start] = await visible(page, '.fs-start-button');
      if (start) { await start.click(); return 'sent'; }
      const src = await page.locator('.fs-box img').first().getAttribute('src', { timeout: 1500 }).catch(() => null), options = await visible(page, '.fs-opt');
      if (!src || options.length < 4) return false;
      // The board drops an answer in the first 250 ms of a flag: it was meant for the one before.
      await page.waitForTimeout(260);
      const name = letters(nameOf(flagOf(src), locale)), right = (await Promise.all(options.map(option => option.textContent()))).findIndex(text => letters(text).includes(name));
      await options[random() < miss || right < 0 ? Math.floor(random() * 4) : right].click({ timeout: 1500 }).catch(() => undefined);
      return 'sent';
    },

    async pinpoint(page, { miss }) {
      const at = centroids[flagOf(await page.locator('.pp-ask img').getAttribute('src'))];
      if (!at) return false;
      const spot = await page.evaluate(([lat, lng]) => {
        const point = new DOMPoint((lng + 180) * 2, (85 - lat) * 2).matrixTransform(document.querySelector('.pp-map').getScreenCTM());
        return [point.x, point.y];
      }, [at[0] + off(12, miss), at[1] + off(17, miss)]);
      if (page.viewportSize().width < 700) await page.touchscreen.tap(...spot); else await page.mouse.click(...spot);
      return true;
    },

    async 'size-up'(page, { miss }) {
      const [slid, still] = (await page.locator('.su-names .su-name b').allTextContents()).map(name => shapes.find(shape => shape.iso3 === byName.get(letters(name))));
      if (!slid || !still) return false;
      await slide(page.locator('.su-range input'), Math.max(-200, Math.min(200, Math.round(40 * Math.log2(still.area / slid.area) + off(60, miss)))));
      return true;
    },

    async 'stat-guesser'(page, { miss, locale }) {
      const stat = statOf(await textOf(page, '.sg-stat')), truth = stats[flagOf(await page.locator('.sg-stat img').getAttribute('src'))]?.[stat];
      if (typeof truth !== 'number') return false;
      const share = stat.endsWith('pct'), want = share ? truth + off(20, miss) : truth * 10 ** off(0.5, miss);
      const read = async () => figure(await textOf(page, '.sg-number'), locale), gap = value => share ? Math.abs(value - want) : Math.abs(Math.log10(Math.max(value, 1e-9) / want));
      await page.locator('.sg-knob').focus();
      await page.keyboard.press('Home');
      let value = await read();
      const press = async key => { await page.keyboard.press(key); const next = await read(), moved = next !== value; if (moved) value = next; return moved; };
      for (let i = 0; i < 80 && value < want; i += 1) if (!await press('ArrowRight')) break;
      for (let i = 0; i < 60; i += 1) {
        const [there, back] = value > want ? ['Shift+ArrowLeft', 'Shift+ArrowRight'] : ['Shift+ArrowRight', 'Shift+ArrowLeft'], before = gap(value);
        if (!await press(there)) break;
        if (gap(value) >= before) { await press(back); break; }
      }
      return true;
    },

    async 'flag-mixer'(page, { miss, locale }) {
      const title = letters(await textOf(page, '.fm-title')), colours = locale === 'de' ? { rot: 'red', orange: 'orange', gelb: 'yellow', grun: 'green', blau: 'blue' } : { red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', blue: 'blue' };
      const flag = flags.filter(one => ` ${title} `.includes(` ${letters(nameOf(one.iso3, locale)).replace(/^(?:the|die|der) /, '')} `)).sort((a, b) => nameOf(b.iso3, locale).length - nameOf(a.iso3, locale).length)[0];
      const family = Object.entries(colours).find(([word]) => new RegExp(`\\b${word}`).test(title))?.[1], slot = flag?.slots.find(one => one.family === family);
      if (!slot) return false;
      const paint = flag.palette[slot.i], [r, g, b] = [paint >> 16 & 255, paint >> 8 & 255, paint & 255].map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), light = (max + min) / 2, d = max - min;
      const vivid = d ? d / (1 - Math.abs(2 * light - 1)) : 0, hue = d ? 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0;
      const ranges = page.locator('.fm input[type="range"]'), first = ranges.first();
      // The hue slider begins in the middle of a colour, not at 0 degrees: its spoken value says by how much.
      const seam = Number((await first.getAttribute('aria-valuetext')).match(/(\d+)(?!.*\d)/)[1]) - Number(await first.inputValue());
      const within = value => Math.max(0, Math.min(100, Math.round(value)));
      for (const [i, value] of [(Math.round(hue + off(40, miss)) - seam + 720) % 360, within(vivid * 100 + off(45, miss)), within(light * 100 + off(30, miss))].entries()) await slide(ranges.nth(i), value);
      return true;
    },

    async 'blind-pick'(page, { miss, hints }) {
      const iso3 = flagOf(await page.locator('.bp-hero img').first().getAttribute('src')), open = [];
      for (const tile of await visible(page, '.play-stage .bp-tiles > li[data-state="open"] button:not(:disabled)')) open.push([statOf(await tile.locator('.bp-tile-name b').textContent()), tile]);
      if (!open.length) return false;
      const known = open.find(([stat]) => stat === hints.places?.[iso3]);
      await (known && random() >= miss ? known : open[Math.floor(random() * open.length)])[1].click({ timeout: 4000 }).catch(() => undefined);
      return true;
    },

    async 'country-draft'(page, { hints, memory }) {
      const people = await visible(page, '.dr-person'), round = memory.round ?? 0, plan = hints.seats?.[round];
      if (!people.length) {
        const cards = await visible(page, '.dr-country:not(:disabled)');
        if (!cards.length) return false;
        // The first tap takes the country; its people hear no tap while they arrive (ARRIVE_MS in the board).
        await cards[plan?.country ?? 0].click();
        await page.waitForTimeout(650);
        return true;
      }
      const seats = page.locator('.dr-top .dr-seats > li'), free = [];
      for (let i = 0; i < 5; i += 1) if (await seats.nth(i).getAttribute('data-state') !== 'filled') free.push(i);
      const person = people[plan?.person ?? 0], seat = seats.nth(plan?.seat ?? free[0]).locator('button');
      if (await person.getAttribute('aria-pressed') !== 'true') await person.click();
      await page.waitForTimeout(200);
      if (await person.getAttribute('aria-pressed') !== 'true') return false;
      if (await seat.count() && await seat.getAttribute('aria-pressed') !== 'true') await seat.click({ timeout: 2000 }).catch(() => undefined);
      memory.round = round + 1;
      return true;
    },
  };

  const stateOf = page => page.evaluate(() => {
    const stage = document.querySelector('.play-stage'), at = stage?.dataset ?? {};
    return { done: document.querySelector('.play')?.dataset.phase === 'done', reveal: at.state === 'reveal' || at.phase === 'reveal' || at.reveal !== undefined, busy: !!document.querySelector('[aria-busy="true"]') };
  });

  /** Plays `slug` on the open page. Answers 'done', 'set', 'reveal', or 'late' after two and a half minutes. */
  async function play(page, slug, { miss = 0, locale = 'en', stopAt = 0, revealAt = 0, wait = 900, hints = {} } = {}) {
    page.setDefaultTimeout(1200);
    page.setDefaultNavigationTimeout(30000);
    const options = { miss, locale, hints, memory: {} }, began = Date.now();
    for (let answers = 0; Date.now() - began < 150000;) {
      const now = await stateOf(page);
      if (now.done) return 'done';
      if (now.busy) { await page.waitForTimeout(100); continue; }
      if (now.reveal) {
        if (revealAt && answers >= revealAt) { await page.waitForTimeout(2300); return 'reveal'; }
        await page.waitForTimeout(wait);
        await confirm(page);
        await page.waitForTimeout(350);
        continue;
      }
      const put = await steps[slug](page, options).catch(() => false);
      if (!put) { if (!await confirm(page)) await page.waitForTimeout(150); await page.waitForTimeout(250); continue; }
      answers += 1;
      if (put === true) await page.waitForTimeout(250);
      if (stopAt === answers) { await page.waitForTimeout(450); return 'set'; }
      if (put === true) await confirm(page);
      await page.waitForTimeout(slug === 'flag-quiz' ? 260 : 700);
      if (revealAt && answers >= revealAt && !(await stateOf(page)).reveal) { await page.waitForTimeout(2300); return 'reveal'; }
    }
    return 'late';
  }

  return { play, nameOf, stats, pool };
}
