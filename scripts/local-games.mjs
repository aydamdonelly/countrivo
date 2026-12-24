/*
 * Real games in a real browser against the made-up database of a local server, for the checks that must store moves.
 *
 *   const { player, sql, readsLocalDatabase, clear, close } = await localGames(base, dbPort);
 *
 * A move is sent on by this script itself, so a Playwright module that lets no POST out of the browser does not stop
 * it, and nothing but this machine is spoken to. No move is made before `player.gate.open` is set, and nobody should
 * set it before `readsLocalDatabase()` has answered true: the first pair of Higher or Lower and the first country of
 * Pinpoint on the pages must be the ones the test database holds.
 */
import { pathToFileURL } from 'node:url';

export async function localGames(base, dbPort) {
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base) || !Number.isInteger(dbPort)) throw new Error('needs http://localhost:<port> and the port of the local test database');
  if (!process.env.PLAYWRIGHT_MODULE) throw new Error('set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs');
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  async function sql(text) {
    const answer = await fetch(`http://127.0.0.1:${dbPort}/__sql`, { method: 'POST', body: text }).then(response => response.json());
    if (answer.error) throw new Error(answer.error.message ?? JSON.stringify(answer.error));
    return answer.rows ?? [];
  }

  /** A new player in a window of this size. Until `gate.open` is set no move leaves the browser. */
  async function player(size, { phone = false, locale = 'en' } = {}) {
    const [width, height] = size.split('x').map(Number);
    const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce', locale: locale === 'de' ? 'de-DE' : 'en-GB', timezoneId: 'Europe/Berlin' });
    const page = await context.newPage();
    /** `open` lets moves out; `delay` holds each answer back for that many milliseconds. */
    const gate = { open: false, delay: 0 };
    await page.route('**/*', async route => {
      const request = route.request();
      if (request.method() === 'GET' || request.method() === 'HEAD') return route.fallback();
      if (!gate.open || !request.url().startsWith(`${base}/`)) return route.abort();
      // The move goes from here to the local server and its answer back into the page.
      const headers = { ...(await request.allHeaders()) };
      for (const name of Object.keys(headers)) if (name.startsWith(':') || name === 'host' || name === 'content-length') delete headers[name];
      try {
        const answer = await fetch(request.url(), { method: request.method(), headers, body: request.postDataBuffer() ?? undefined, redirect: 'manual' });
        const out = {};
        answer.headers.forEach((value, name) => { if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie'].includes(name)) out[name] = value; });
        if (gate.delay) await new Promise(resolve => setTimeout(resolve, gate.delay));
        const cookies = answer.headers.getSetCookie();
        if (cookies.length) out['set-cookie'] = cookies.join('\n');
        await route.fulfill({ status: answer.status, headers: out, body: Buffer.from(await answer.arrayBuffer()) });
      } catch { await route.abort().catch(() => undefined); }
    });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error).slice(0, 200)));
    return { context, page, gate, errors, size };
  }

  /** Does this server read the test database? Asked with two pages and one query, before any move. */
  async function readsLocalDatabase() {
    const probe = await player('1440x900');
    await probe.page.goto(`${base}/games/higher-or-lower`, { waitUntil: 'load' });
    const pair = await probe.page.evaluate(() => [...document.querySelectorAll('.hl-card .hl-flag img')].map(image => /\/([a-z]{2})\.webp$/.exec(image.getAttribute('src') ?? '')?.[1]).join(','));
    await probe.page.goto(`${base}/games/pinpoint`, { waitUntil: 'load' });
    const asked = await probe.page.evaluate(() => /\/([a-z]{2})\.webp$/.exec(document.querySelector('.pp-ask img')?.getAttribute('src') ?? '')?.[1] ?? '');
    await probe.context.close();
    const held = await sql("select game_slug, lower(coalesce(public_board->'left'->>'iso2', '') || ',' || coalesce(public_board->'right'->>'iso2', '')) as pair, lower(coalesce(public_board->'country'->>'iso2', '')) as asked from countrivo_boards where game_slug in ('higher-or-lower', 'pinpoint') order by date_key desc limit 8");
    const same = /^[a-z]{2},[a-z]{2}$/.test(pair) && /^[a-z]{2}$/.test(asked) && held.some(row => row.game_slug === 'higher-or-lower' && row.pair === pair) && held.some(row => row.game_slug === 'pinpoint' && row.asked === asked);
    if (!same) console.error(`Refused. ${base} does not show the boards of the local database on port ${dbPort} (pair ${pair || 'none'}, country ${asked || 'none'}). No move was made.`);
    return same;
  }

  /** The made-up runs of this player leave the made-up database again. */
  async function clear(who) {
    const device = (await who.context.cookies()).find(cookie => cookie.name === 'cv_device')?.value.split('.')[0];
    if (device && /^[0-9a-f-]{36}$/.test(device)) await sql(`delete from countrivo_runs where device_id = '${device}'`).catch(() => undefined);
    await who.context.close();
  }

  return { player, sql, readsLocalDatabase, clear, close: () => browser.close() };
}
