/*
 * Right answers earn what they should: the nine dailies played through on their pages by a player who looks every
 * answer up in the public data files (scripts/atlas-player.mjs), in English on a phone and in German on a computer.
 *
 *   PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/check-perfect-play.mjs http://localhost:3600 4600
 *
 * PERFECT_GAMES=a,b plays only those games, PERFECT_SHOTS=<folder> keeps a picture of every result.
 *
 * It fails when a flag, a name, a number, a unit or a map stands for something else on the page than in the data, in
 * either language, and when the best play a board knows cannot be reached with its controls. The hidden half of
 * GeoWordle, Blind Pick and Country Draft (the country, the best placement, the best cabinet) is read from the local
 * test database, which is also where the scores are read. No other database is ever spoken to (local-games.mjs).
 */
import { readAtlas } from './atlas-player.mjs';
import { localGames } from './local-games.mjs';
import { strayNames } from './stray-names.mjs';

const base = (process.argv[2] ?? process.env.COUNTRIVO_QA_BASE ?? '').replace(/\/$/, '');
const dbPort = Number(process.argv[3] ?? process.env.COUNTRIVO_QA_DB);
if (!base || !Number.isInteger(dbPort)) {
  console.error('usage: node scripts/check-perfect-play.mjs <http://localhost:port> <port of the local test database>');
  process.exit(2);
}
const only = process.env.PERFECT_GAMES ? new Set(process.env.PERFECT_GAMES.split(',')) : null;
const { player, sql, readsLocalDatabase, clear, close } = await localGames(base, dbPort);
const atlas = readAtlas();

let checks = 0;
const faults = [];
const check = (ok, text) => { checks += 1; if (!ok) faults.push(text); };
const solution = async (slug, path) => (await sql(`select solution${path} as part from countrivo_boards where game_slug = '${slug}' order by date_key desc limit 1`))[0]?.part;

/** What the player is told of the three games that hide more than an atlas knows. */
const hints = {
  'geo-wordle': async () => ({ target: await solution('geo-wordle', "->>'answerIso3'") }),
  'blind-pick': async () => {
    const { countries, categories, optimalAssignment } = await solution('blind-pick', "->'g'->'config'");
    return { places: Object.fromEntries(countries.map((country, i) => [country.iso3, categories[optimalAssignment[i]].slug])) };
  },
  'country-draft': async () => ({ seats: (await solution('country-draft', "->'board'->'best'")).map(one => ({ country: one.countryIdx, person: one.poolIdx, seat: one.seat })) }),
};
/** The stored score of a run played like this. An answer is set in steps of a slider or a pixel, so some games keep a hair of room. */
const worth = {
  'higher-or-lower': run => run.score === 13,
  // Two countries that only tell where the third lies.
  'geo-wordle': run => run.shown.startsWith('3/6'),
  // The clock of the server runs for twenty seconds: more than a dozen flags, and not one of them wrong.
  'flag-quiz': run => run.score >= 12,
  // The middle of an island state lies in the sea between its islands.
  pinpoint: run => run.score >= 1050,
  'size-up': run => run.score >= 592,
  'stat-guesser': run => run.score >= 570,
  'flag-mixer': run => run.score >= 592,
  'blind-pick': run => run.score === 0,
  'country-draft': (run, best) => run.score === best,
};

const FULL = { pinpoint: 1200, 'size-up': 600, 'flag-mixer': 600, 'stat-guesser': 600 };
/** Nothing left to gain: the stored score of a perfect game, where a game has one a player can know. */
const TOP = { ...FULL, 'higher-or-lower': 13, 'blind-pick': 0 };

try {
  if (!await readsLocalDatabase()) process.exitCode = 2;
  else for (const [size, phone, locale] of [['390x844', true, 'en'], ['1440x900', false, 'de']]) {
    const p = await player(size, { phone, locale });
    p.gate.open = true;
    for (const slug of Object.keys(worth)) {
      if (only && !only.has(slug)) continue;
      const where = `${size} ${locale} ${slug}`, began = Date.now();
      await p.page.goto(`${base}${locale === 'de' ? '/de' : ''}/games/${slug}`, { waitUntil: 'load' });
      await p.page.waitForTimeout(600);
      const how = await atlas.play(p.page, slug, { locale, wait: 450, hints: await hints[slug]?.() ?? {} });
      check(how === 'done', `${where}: the game did not reach its result (${how})`);
      const device = (await p.context.cookies()).find(cookie => cookie.name === 'cv_device')?.value.split('.')[0];
      const [row] = await sql(`select status, score_raw, score_display from countrivo_runs where device_id = '${device}' and game_slug = '${slug}' and mode = 'daily'`);
      const run = { score: Number(row?.score_raw), shown: row?.score_display ?? '' };
      const best = slug === 'country-draft' ? await solution(slug, "->'board'->'ceiling'") : undefined;
      check(row?.status === 'complete' && worth[slug](run, best), `${where}: right answers earned ${run.shown || 'nothing'} (${run.score})${best === undefined ? '' : `, the best cabinet is worth ${best}`}`);
      const headline = (await p.page.locator('.result-headline').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
      // Every point there was is the news, not the best of five equal rounds.
      if (FULL[slug] === run.score) check(/^(All five|Alle fünf|Fünf Volltreffer)/.test(headline), `${where}: a full score is told as "${headline}"`);
      // Paper falls behind a perfect game and behind the game that completes the day, and behind no other.
      const scraps = await p.page.locator('.result-hero[data-paper] .result-scraps i').count(), last = !only && slug === Object.keys(worth).at(-1);
      if (TOP[slug] === run.score || last) check(scraps === 18, `${where}: ${scraps} scraps of paper fall for ${last ? 'the ninth game' : 'a perfect one'}`);
      else if (slug !== 'country-draft') check(scraps === 0, `${where}: paper falls for ${run.shown}`);
      if (scraps) {
        const shown = async motion => { await p.page.emulateMedia({ reducedMotion: motion }); return p.page.locator('.result-scraps').evaluate(node => getComputedStyle(node).display); };
        check(await shown('no-preference') === 'block' && await shown('reduce') === 'none', `${where}: the paper does not follow the wish for less motion`);
      }
      const stray = await p.page.evaluate(strayNames);
      check(!stray.length, `${where}: ${stray.slice(0, 3).join('; ')}`);
      if (process.env.PERFECT_SHOTS) await p.page.screenshot({ path: `${process.env.PERFECT_SHOTS}/${slug}-${locale}.png` });
      console.log(`${where}: ${run.shown} in ${Math.round((Date.now() - began) / 1000)} s, "${headline}"`);
    }
    check(!p.errors.length, `${size}: page errors: ${p.errors.join(' | ')}`);
    await clear(p);
  }
} finally { await close(); }

if (process.exitCode === 2) process.exit(2);
if (faults.length) { console.error(faults.join('\n')); console.error(`Perfect play: ${faults.length} of ${checks} checks failed`); process.exit(1); }
console.log(`Perfect play: ${checks} checks passed`);
