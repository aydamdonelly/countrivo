/*
 * Every daily game played from its first round to its last with the keyboard alone, in a real browser.
 *
 *   PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/check-keyboard-play.mjs http://localhost:3600 4600
 *
 * After every key it asks two things: the focus is on the control that comes next, and the page did not scroll.
 * It also holds what a mouse and a keyboard are told: the line of keys under the hint of a dock shows where a
 * keyboard is likely and never on a phone, no hint of a dock says "tap", Space and Page Down leave the page of a
 * running Flag Quiz where it is, and the map of GeoWordle names the country under a mouse. And an Enter in the very
 * moment a button wakes up from waiting for the server counts.
 *
 * The games are really played, so their moves are really stored. That is why this check takes the port of a local
 * test database (the made-up one of the harness, POST /__sql) and makes no move before it has seen that the server
 * reads exactly that database: the first pair of Higher or Lower and the first country of Pinpoint on the pages must
 * be the ones that database holds. Only this machine is spoken to. A move is sent on by this script itself, so a
 * Playwright module that lets no POST out of the browser does not stop it, and nothing else gets through.
 */
import { localGames } from './local-games.mjs';

const base = (process.argv[2] ?? process.env.COUNTRIVO_QA_BASE ?? '').replace(/\/$/, '');
const dbPort = Number(process.argv[3] ?? process.env.COUNTRIVO_QA_DB);
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base) || !Number.isInteger(dbPort)) {
  console.error('usage: node scripts/check-keyboard-play.mjs <http://localhost:port> <port of the local test database>');
  process.exit(2);
}
const only = process.env.KEYBOARD_GAMES ? new Set(process.env.KEYBOARD_GAMES.split(',')) : null;
const SIZES = (process.env.KEYBOARD_SIZES ?? '1440x900,1366x650').split(',');
const { player, readsLocalDatabase, clear, close } = await localGames(base, dbPort);

let checks = 0;
const faults = [];
const check = (ok, text) => { checks += 1; if (!ok) faults.push(text); return ok; };

/** What stands in the focus, as a short word for a message. */
const focusWord = page => page.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? 'the page body' : `${a.tagName.toLowerCase()}${a.id ? `#${a.id}` : ''}.${String(a.className?.baseVal ?? a.className).split(' ').filter(Boolean).slice(0, 2).join('.')} "${(a.getAttribute('aria-label') ?? a.textContent ?? '').trim().slice(0, 30)}"`; });

/** The two questions after every key: where the focus is, and whether the page moved. */
async function stands(p, where, selector) {
  const seen = await p.page.evaluate(wanted => ({ on: !!document.activeElement && document.activeElement !== document.body && document.activeElement.matches(wanted), y: Math.round(scrollY) }), selector);
  if (!check(seen.on, `${p.size} ${where}: the focus is on ${await focusWord(p.page)}, not on ${selector}`)) p.lost = true;
  check(seen.y === 0, `${p.size} ${where}: the page scrolled by ${seen.y} px`);
}
const key = async (p, name) => { await p.page.keyboard.press(name); };
const until = (p, test, arg, ms = 8000) => p.page.waitForFunction(test, arg, { timeout: ms }).then(() => true, () => false);
/** The verdict of a round is out and the way on is open: a press within 350 ms of a verdict only ends its telling. */
const told = async p => { await until(p, () => document.querySelector('.play')?.getAttribute('data-telling') !== 'run'); await p.page.waitForTimeout(420); };
const done = p => until(p, () => !!document.querySelector('.play[data-phase="done"]'), undefined, 12000);
async function finished(p, slug) {
  const over = await done(p);
  check(over, `${p.size} ${slug}: the game did not reach its result`);
  if (!over) return;
  await p.page.waitForTimeout(150);
  const on = await p.page.evaluate(() => !!document.activeElement?.matches('.result-hero'));
  check(on, `${p.size} ${slug}: on the result the focus is on ${await focusWord(p.page)}, not on the result`);
}

const GAMES = {
  async 'higher-or-lower'(p) {
    for (let round = 0; round < 10; round += 1) {
      const at = `higher-or-lower call ${round + 1}`;
      if (!await until(p, n => document.querySelector('.hl')?.getAttribute('data-round') === String(n) && !!document.querySelector('.hl-call:enabled'), round)) { check(false, `${p.size} ${at}: the pair did not open`); return; }
      if (round > 0) await stands(p, `${at}, new pair`, '.hl-call');
      await key(p, round % 2 ? 'ArrowDown' : 'ArrowUp');
      if (!await until(p, () => !!document.querySelector('.hl-next:enabled') && document.querySelector('.play')?.getAttribute('data-telling') !== 'run')) { check(false, `${p.size} ${at}: no verdict after an arrow key`); return; }
      await stands(p, `${at}, verdict`, '.hl-next');
      // Side by side the two cards stand level, also where one of them says that the pair counts double.
      const pair = await p.page.evaluate(() => [...document.querySelectorAll('.hl-card')].map(card => ({ name: card.querySelector('.hl-name').getBoundingClientRect().height, value: card.querySelector('.hl-value').getBoundingClientRect().top, left: card.getBoundingClientRect().left })));
      if (pair[0].left !== pair[1].left && pair[0].name === pair[1].name) check(Math.abs(pair[0].value - pair[1].value) <= 1, `${p.size} ${at}: the two figures stand ${Math.round(Math.abs(pair[0].value - pair[1].value))} px apart in height`);
      // The next call pressed too early, and the arrow held: neither is a call, and neither scrolls the page away.
      if (round === 2) {
        const y = await p.page.evaluate(() => scrollY);
        for (let press = 0; press < 3; press += 1) await p.page.keyboard.down('ArrowDown');
        await p.page.keyboard.up('ArrowDown');
        await p.page.waitForTimeout(200);
        const now = await p.page.evaluate(() => scrollY);
        check(now === y, `${p.size} ${at}: an arrow pressed during the verdict moves the page by ${now - y} px`);
      }
      await p.page.waitForTimeout(420);
      // The board may go on by itself; Enter is pressed only while the verdict still stands.
      if (await p.page.evaluate(n => document.querySelector('.hl')?.getAttribute('data-round') === String(n) && !!document.querySelector('.hl-next'), round)) await key(p, 'Enter');
    }
    await finished(p, 'higher-or-lower');
  },

  async 'geo-wordle'(p) {
    const starts = ['fran', 'braz', 'japa', 'keny', 'cana', 'mong', 'chil', 'indi'];
    check(await p.page.evaluate(() => document.activeElement === document.body), `${p.size} geo-wordle: something is focused when the page opens (${await focusWord(p.page)})`);
    for (let turn = 0; turn < 6; turn += 1) {
      const at = `geo-wordle guess ${turn + 1}`;
      if (await p.page.locator('.play[data-phase="done"]').count()) break;
      // The first letters are typed with the focus on nothing: they must land in the field.
      if (turn === 0) await p.page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
      await p.page.keyboard.type(starts[turn], { delay: 30 });
      await stands(p, `${at}, typed`, '#geo-guess');
      const typed = await p.page.locator('#geo-guess').inputValue();
      check(typed.toLowerCase() === starts[turn], `${p.size} ${at}: "${starts[turn]}" typed on the page reads "${typed}" in the field`);
      await key(p, 'Enter');
      await stands(p, `${at}, name taken`, '#geo-guess');
      const rows = await p.page.locator('.gw-rows:not(.gw-rows-keys) .gw-row[data-state="told"]').count();
      await key(p, 'Enter');
      const answered = await until(p, n => !!document.querySelector('.play[data-phase="done"]') || document.querySelectorAll('.gw-rows:not(.gw-rows-keys) .gw-row[data-state="told"]').length > n && !document.querySelector('#geo-guess')?.hasAttribute('readonly'), rows);
      if (!check(answered, `${p.size} ${at}: Enter did not guess "${await p.page.locator('#geo-guess').inputValue().catch(() => '')}"`)) return;
      if (await p.page.locator('.play[data-phase="done"]').count()) break;
      await told(p);
      await stands(p, `${at}, answered`, '#geo-guess');
    }
    await finished(p, 'geo-wordle');
  },

  async 'flag-quiz'(p) {
    const at = 'flag-quiz';
    await key(p, 'Enter');
    if (!check(await until(p, () => !!document.querySelector('.fs[data-stage="running"] ~ .play-dock .fs-opt:enabled') || !!document.querySelector('.fs[data-stage="running"]') && !!document.querySelector('.fs-opt:enabled')), `${p.size} ${at}: Enter did not start the clock`)) return;
    await stands(p, `${at}, clock started`, '.fs-opts');
    // The keys that scroll a page: none of them may, while the clock runs.
    for (const name of ['Space', 'PageDown', 'ArrowDown', 'End']) { await key(p, name); await p.page.waitForTimeout(120); await stands(p, `${at}, after ${name}`, '.fs-opts'); }
    let answers = 0;
    const began = Date.now();
    while (Date.now() - began < 40000 && !await p.page.locator('.play[data-phase="done"]').count()) {
      if (!await p.page.locator('.fs-opt:enabled').count()) { await p.page.waitForTimeout(60); continue; }
      const flag = await p.page.locator('.fs-box img').getAttribute('src').catch(() => null);
      // An answer in the first 250 ms of a flag was meant for the one before and is dropped.
      await p.page.waitForTimeout(260);
      await key(p, String(1 + answers % 4));
      const next = await until(p, old => !!document.querySelector('.play[data-phase="done"]') || !document.querySelector('.fs[data-stage="running"]') || document.querySelector('.fs-box img')?.getAttribute('src') !== old && !!document.querySelector('.fs-opt:enabled'), flag, 5000);
      if (!next) { check(false, `${p.size} ${at}: answer ${answers + 1} brought no next flag`); break; }
      answers += 1;
      if (await p.page.locator('.fs[data-stage="running"] ~ .play-dock .fs-opt:enabled, .fs-opt:enabled').count() && !await p.page.locator('.play[data-phase="done"]').count()) await stands(p, `${at}, after answer ${answers}`, '.fs-opts, .fs-opt');
    }
    check(answers >= 3, `${p.size} ${at}: only ${answers} flags could be answered with 1 to 4`);
    await finished(p, at);
  },

  async pinpoint(p) {
    for (let round = 0; round < 5; round += 1) {
      const at = `pinpoint pin ${round + 1}`;
      if (!await until(p, () => !!document.querySelector('.pp:not([data-reveal]) .pp-map[data-live]'))) { check(false, `${p.size} ${at}: the map did not open`); return; }
      if (round > 0) await stands(p, `${at}, new country`, '.pp-map');
      for (let i = 0; i <= round; i += 1) await key(p, round % 2 ? 'ArrowLeft' : 'ArrowRight');
      await stands(p, `${at}, arrows`, '.pp-map');
      await key(p, 'Enter');
      if (!check(await until(p, () => !!document.querySelector('.pp-pin-live')), `${p.size} ${at}: Enter set no pin`)) return;
      await stands(p, `${at}, pin set`, '.pp-map');
      await until(p, () => !!document.querySelector('.play-dock button:enabled'));
      await key(p, 'Enter');
      if (!check(await until(p, () => !!document.querySelector('.pp[data-reveal]') && !!document.querySelector('.play-dock button:enabled')), `${p.size} ${at}: Enter did not drop the pin`)) return;
      await told(p);
      await stands(p, `${at}, measured`, '.play-dock button');
      check(await p.page.locator('.pp-nearer text').count() === 0, `${p.size} ${at}: a bare number stands on the map`);
      await key(p, 'Enter');
    }
    await finished(p, 'pinpoint');
  },

  async 'size-up'(p) { await slider(p, 'size-up', '.su', '.su input[type="range"]', 'data-phase', 'sizing', ['ArrowRight', 'ArrowRight', 'Shift+ArrowRight', 'ArrowLeft']); },
  async 'flag-mixer'(p) {
    // Left and right mix the hue, down goes to the next slider, and the arrows mix that one.
    await slider(p, 'flag-mixer', '.fm', '.fm-hue input', 'data-phase', 'mixing', ['ArrowRight', 'ArrowRight'], async at => {
      await key(p, 'ArrowDown');
      await stands(p, `${at}, down`, '.fm-fine input');
      const before = await p.page.evaluate(() => document.activeElement instanceof HTMLInputElement ? document.activeElement.value : '');
      await key(p, 'ArrowLeft');
      await stands(p, `${at}, second slider`, '.fm-fine input');
      const after = await p.page.evaluate(() => document.activeElement instanceof HTMLInputElement ? document.activeElement.value : '');
      check(Number(after) === Number(before) - 1, `${p.size} ${at}: ArrowLeft moved the second slider from ${before} to ${after}`);
      await key(p, 'ArrowUp');
      await stands(p, `${at}, up`, '.fm-hue input');
    });
  },
  async 'stat-guesser'(p) { await slider(p, 'stat-guesser', '.sg', '.sg-knob', 'data-state', 'rest', ['ArrowRight', 'ArrowRight', 'ArrowRight', 'Shift+ArrowLeft']); },

  async 'blind-pick'(p) {
    const total = await p.page.locator('.bp-tiles > li').count();
    for (let placed = 0; placed < total; placed += 1) {
      const at = `blind-pick country ${placed + 1}`;
      if (!await until(p, n => document.querySelectorAll('.bp-tiles > li[data-state="placed"]').length === n && !!document.querySelector('button.bp-tile:enabled'), placed)) { check(false, `${p.size} ${at}: the board did not open`); return; }
      if (placed > 0) await stands(p, `${at}, new country`, 'button.bp-tile');
      const slot = await p.page.evaluate(() => Number([...document.querySelectorAll('.bp-tiles > li[data-state="open"]')].at(-1)?.getAttribute('data-slot')));
      await key(p, String(slot + 1));
      await stands(p, `${at}, ${slot + 1} pressed`, `[data-slot="${slot}"] button.bp-tile[aria-pressed="true"]`);
      await key(p, 'Enter');
      if (!check(await until(p, n => document.querySelectorAll('.bp-tiles > li[data-state="placed"]').length === n + 1, placed), `${p.size} ${at}: Enter on the chosen ranking did not place the country`)) return;
    }
    if (!await until(p, () => !!document.querySelector('.bp[data-phase="complete"] ~ .play-dock button:enabled'))) { check(false, `${p.size} blind-pick: no button after the last country`); return; }
    await told(p);
    await stands(p, 'blind-pick, all placed', '.play-dock button');
    await key(p, 'Enter');
    await finished(p, 'blind-pick');
  },

  async 'country-draft'(p) {
    for (let round = 0; round < 5; round += 1) {
      const at = `country-draft round ${round + 1}`;
      if (!await until(p, () => !!document.querySelector('.dr[data-phase="country"] .dr-country:enabled'))) { check(false, `${p.size} ${at}: the three countries did not open`); return; }
      if (round > 0) await stands(p, `${at}, three countries`, '.dr-country');
      await key(p, '1');
      // A country is taken by its key, or chosen by it and taken by Enter.
      if (!await until(p, () => !!document.querySelector('.dr[data-phase="people"]'), undefined, 700)) {
        await stands(p, `${at}, 1 pressed`, '.dr-country[aria-pressed="true"]');
        await key(p, 'Enter');
      }
      if (!check(await until(p, () => !!document.querySelector('.dr[data-phase="people"] .dr-person:enabled')), `${p.size} ${at}: the country was not taken`)) return;
      await stands(p, `${at}, three people`, '.dr-person');
      // People take a choice 400 ms after they have come in, so that a double tap on a country seats nobody.
      await until(p, () => !!document.querySelector('.dr-people[data-arrived]'));
      await key(p, String(1 + round % 3));
      if (!check(await until(p, () => !!document.querySelector('button.dr-seat')), `${p.size} ${at}: no seat can be chosen after a person was picked`)) return;
      await stands(p, `${at}, person picked`, 'button.dr-seat');
      const spoken = await p.page.locator('.dr > p.sr-only[role="status"]').textContent();
      check(round === 4 || /job|Amt/.test(spoken ?? ''), `${p.size} ${at}: the hint for the seat is not spoken ("${spoken}")`);
      if (!await p.page.evaluate(() => document.activeElement?.getAttribute('aria-pressed') === 'true')) { await key(p, 'Enter'); await stands(p, `${at}, seat chosen`, 'button.dr-seat[aria-pressed="true"]'); }
      await key(p, 'Enter');
      if (!check(await until(p, () => !!document.querySelector('.dr[data-phase="seated"] ~ .play-dock button:enabled')), `${p.size} ${at}: Enter on the chosen seat did not seat the person`)) return;
      await told(p);
      await stands(p, `${at}, seated`, '.play-dock button');
      await key(p, 'Enter');
    }
    await finished(p, 'country-draft');
  },
};

const SLIDERS = { 'flag-mixer': ['.fm', '.fm-hue input', 'data-phase', 'mixing'], 'size-up': ['.su', '.su input[type="range"]', 'data-phase', 'sizing'], 'stat-guesser': ['.sg', '.sg-knob', 'data-state', 'rest'] };

/**
 * A button that waits for the server wakes up in one moment, and an Enter in that very moment locks the round. The
 * probe hangs on the button itself and presses before the browser has painted anything or run an effect after it.
 */
async function waking(p, slug) {
  const [stage, control, attribute, open] = SLIDERS[slug], where = `${p.size} ${slug}: Enter in the moment the button wakes up`;
  const locked = ms => until(p, ([s, a, v]) => { const now = document.querySelector(s)?.getAttribute(a); return !!now && now !== v && now !== 'set'; }, [stage, attribute, open], ms);
  await p.page.goto(`${base}/games/${slug}`, { waitUntil: 'load' });
  await p.page.waitForTimeout(600);
  await key(p, 'ArrowRight'); await key(p, 'ArrowRight');
  await until(p, () => !!document.querySelector('.play-dock button:enabled'));
  await p.page.waitForTimeout(150);
  await key(p, 'Enter');
  if (!check(await locked(8000), `${where}: the first round did not lock`)) return;
  await until(p, () => !!document.querySelector('.play-dock button:enabled'));
  await told(p);
  // The step to the second round is answered late, so its slider has moved before the button wakes up.
  p.gate.delay = 900;
  await p.page.evaluate(() => {
    let asleep = null;
    new MutationObserver(() => {
      const button = document.querySelector('.play-dock button'), now = button ? button.disabled : null;
      if (window.__armed && asleep === true && now === false) {
        window.__armed = false;
        (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      }
      asleep = now;
    }).observe(document.querySelector('.play-table'), { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled'] });
  });
  await key(p, 'Enter');
  await until(p, ([s, a, v, c]) => document.querySelector(s)?.getAttribute(a) === v && !!document.querySelector(c), [stage, attribute, open, control]);
  await p.page.evaluate(() => { window.__armed = true; });
  await key(p, 'ArrowRight'); await key(p, 'ArrowRight');
  check(await until(p, () => window.__armed === false), `${where}: the button never slept, so nothing was asked`);
  check(await locked(4000), `${where} is lost`);
  p.gate.delay = 0;
}

/** The three games with a slider: arrows from anywhere, Enter locks, Enter goes on. */
async function slider(p, slug, stage, control, attribute, open, keys, more) {
  for (let round = 0; round < 5; round += 1) {
    const at = `${slug} round ${round + 1}`;
    if (!await until(p, ([s, a, v, c]) => document.querySelector(s)?.getAttribute(a) === v && !!document.querySelector(c), [stage, attribute, open, control])) { check(false, `${p.size} ${at}: the round did not open`); return; }
    if (round > 0) await stands(p, `${at}, new round`, control);
    else check(await p.page.evaluate(() => document.activeElement === document.body), `${p.size} ${at}: something is focused when the page opens`);
    const value = () => p.page.evaluate(c => { const node = document.querySelector(c); return node?.getAttribute('aria-valuenow') ?? (node instanceof HTMLInputElement ? node.value : ''); }, control);
    const before = await value();
    for (const name of keys) { await key(p, name); await stands(p, `${at}, ${name}`, control); }
    check(await value() !== before, `${p.size} ${at}: the arrows did not move the slider (it stands at ${before})`);
    if (more) await more(at);
    // The step before may still be on its way to the server: the button waits for it, and so does Enter.
    await until(p, () => !!document.querySelector('.play-dock button:enabled'));
    await key(p, 'Enter');
    if (!check(await until(p, ([s, a, v]) => { const now = document.querySelector(s)?.getAttribute(a); return !!now && now !== v && now !== 'set' && !!document.querySelector('.play-dock button:enabled'); }, [stage, attribute, open], 15000),
      `${p.size} ${at}: Enter did not lock (the dock reads "${(await p.page.locator('.play-dock').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 80)}", the focus is on ${await focusWord(p.page)})`)) return;
    await told(p);
    await stands(p, `${at}, locked`, '.play-dock button');
    await key(p, 'Enter');
  }
  await finished(p, slug);
}

try {
  if (!await readsLocalDatabase()) process.exitCode = 2;
  else {
    // What a dock says before the first move, in both languages, on a computer and on a phone. No move is made.
    for (const locale of ['en', 'de']) for (const [size, phone] of [['1440x900', false], ['390x664', true]]) {
      const p = await player(size, { phone, locale });
      for (const slug of Object.keys(GAMES)) {
        if (only && !only.has(slug)) continue;
        await p.page.goto(`${base}${locale === 'de' ? '/de' : ''}/games/${slug}`, { waitUntil: 'load' });
        const dock = await p.page.evaluate(() => {
          const hint = document.querySelector('.play-dock .play-hint'), keys = document.querySelector('.play-dock .key-hint small');
          return { hint: hint?.textContent ?? '', keys: keys ? getComputedStyle(keys).display !== 'none' && keys.getBoundingClientRect().width > 0 : null, wide: document.documentElement.scrollWidth - innerWidth,
            cut: keys && hint ? keys.getBoundingClientRect().right > hint.closest('.play-dock').getBoundingClientRect().right || keys.getBoundingClientRect().left < hint.closest('.play-dock').getBoundingClientRect().left : false };
        });
        const where = `${size} ${locale} ${slug}`;
        check(!/\b(tap|tipp|tippe)\b/i.test(dock.hint), `${where}: the hint of the dock says "${dock.hint}"`);
        if (['size-up', 'flag-mixer', 'stat-guesser', 'pinpoint'].includes(slug)) {
          check(dock.keys === !phone, `${where}: the line of keys is ${dock.keys ? 'shown' : 'not shown'}`);
          check(!dock.cut && dock.wide <= 0, `${where}: the line of keys does not fit the dock`);
        } else check(!dock.keys || !phone, `${where}: a line of keys shows on a phone`);
      }
      await p.context.close();
    }

    for (const slug of Object.keys(SLIDERS)) {
      if (only && !only.has(slug)) continue;
      const p = await player(SIZES[0]);
      p.gate.open = true;
      await waking(p, slug);
      check(!p.errors.length, `${slug}: page errors: ${p.errors.join(' | ')}`);
      await clear(p);
    }

    for (const size of SIZES) {
      const p = await player(size);
      p.gate.open = true;
      for (const [slug, play] of Object.entries(GAMES)) {
        if (only && !only.has(slug)) continue;
        await p.page.goto(`${base}/games/${slug}`, { waitUntil: 'load' });
        await p.page.locator('.play-dock').waitFor();
        // Hydrated: the board listens.
        await p.page.waitForTimeout(600);
        if (slug === 'geo-wordle') {
          // Under a mouse the map names the country a click would choose. The pointer leaves before the keys begin.
          const box = await p.page.locator('.gw-map').boundingBox();
          if (box) {
            await p.page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.62);
            await p.page.mouse.move(box.x + box.width * 0.31, box.y + box.height * 0.63);
            const named = await until(p, () => (document.querySelector('.gw-over-name')?.textContent ?? '').length > 2 && !!document.querySelector('.gw-over'), undefined, 4000);
            check(named, `${size} geo-wordle: the map names no country under the mouse`);
            check(await p.page.evaluate(() => document.activeElement === document.body), `${size} geo-wordle: moving the mouse moved the focus`);
            await p.page.mouse.move(2, 2);
            // The mouse was the last hand on the page; from here on it is the keyboard.
          }
        }
        const before = checks, wrong = faults.length;
        await play(p);
        console.log(`${size} ${slug}: ${checks - before} checks, ${faults.length - wrong} failed`);
      }
      check(!p.errors.length, `${size}: page errors: ${p.errors.join(' | ')}`);
      await clear(p);
    }
  }
} finally { await close(); }

if (process.exitCode === 2) process.exit(2);
if (faults.length) { console.error(faults.join('\n')); console.error(`Keyboard play: ${faults.length} of ${checks} checks failed`); process.exit(1); }
console.log(`Keyboard play: ${checks} checks passed`);
