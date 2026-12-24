/*
 * The widest texts a day can bring stand where they belong. Higher or Lower prints `517 Milliarden $` where another day
 * prints `84,5`, and a board on screen shows only one of them: on 24 December 2026 a German laptop window had 135 px
 * for a figure that is 190 wide, and it ran over the edge of its card into the next one. On a phone on its side
 * GeoWordle tore "Frankreich" in two.
 *
 * Every value of every statistic of the game is written the way the card writes it. The widest ones are put into the
 * real board of Higher or Lower, with the longest names, the longest line under a figure and the badge of a double pair;
 * the name of every country is put into a real answer of GeoWordle. In every kind of window and in both languages.
 *
 *   PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node --import tsx scripts/check-wide-figures.ts http://localhost:3600 4600
 *
 * The answer of GeoWordle comes from one guess in a practice game for each window. That is why this check, like the two
 * that play whole games, takes the port of the local test database and makes no move before the server is seen to read it.
 *
 * WIDE_SIZES=1366x650,… looks at those windows only, WIDE_SHOTS=<folder> keeps a picture of each.
 */
import statsData from "../src/data/stats.json";
import { countryName } from "../src/i18n/countries";
import type { Locale } from "../src/i18n/locale";
import { countries, sovereignIso3 } from "../src/lib/data/loader";
import { cardParts, gapText, HOL_STATS } from "../src/lib/game-logic/higher-or-lower/stats";
import { localGames } from "./local-games.mjs";

const base = (process.argv[2] ?? process.env.COUNTRIVO_QA_BASE ?? "").replace(/\/$/, ""), dbPort = Number(process.argv[3] ?? process.env.COUNTRIVO_QA_DB);

const PHONES = ["320x568", "360x640", "375x553", "390x664", "412x915"], SIDEWAYS = ["568x320", "640x360", "667x375", "844x390", "932x430"];
const WIDE = ["744x1038", "768x954", "820x1180", "1024x768", "1024x1366", "1180x745", "1200x640", "1280x577", "1280x720", "1366x650", "1440x789", "1440x900", "1536x730", "1920x950"];
const sizes = process.env.WIDE_SIZES?.split(",") ?? [...PHONES, ...SIDEWAYS, ...WIDE];
const stats: Record<string, Record<string, number | null>> = statsData;
const played = countries.filter(country => sovereignIso3.includes(country.iso3));

/** Everything the board can print in one language, the longest first. */
function longest(locale: Locale) {
  const values = new Map<string, [figure: string, word: string]>(), gaps = new Set<string>();
  for (const stat of HOL_STATS) {
    const all = played.flatMap(country => { const value = stats[country.iso3]?.[stat]; return typeof value === "number" && value > 0 ? [value] : []; }).sort((a, b) => a - b);
    for (const value of all) { const { figure, word } = cardParts(stat, value, locale); values.set(`${figure} ${word ?? ""}`, [figure, word ?? ""]); }
    all.forEach((value, index) => { for (const step of [1, 7, 40, 120]) if (all[index + step]) gaps.add(gapText(stat, value, all[index + step], locale)); });
  }
  const byLength = (list: Iterable<string>, count: number) => [...list].sort((a, b) => b.length - a.length).slice(0, count);
  return {
    // the word is set at about half the size of the figure
    values: [...values.values()].sort((a, b) => b[0].length * 2 + b[1].length - a[0].length * 2 - a[1].length).slice(0, 60),
    names: byLength(played.map(country => countryName(locale, country.iso3, country.name)), 24),
    gaps: byLength(gaps, 8),
    every: played.map(country => countryName(locale, country.iso3, country.name)),
  };
}

async function main() {
  let checks = 0;
  const faults: string[] = [];
  const { player, readsLocalDatabase, clear, close } = await localGames(base, dbPort);
  try {
    if (!await readsLocalDatabase()) process.exit(2);
    for (const locale of ["en", "de"] as const) {
      const texts = longest(locale);
      for (const size of sizes) {
        const who = await player(size, { phone: Number(size.split("x")[0]) < 700 || SIDEWAYS.includes(size), locale }), page = who.page;
        // tsx names the functions it hands to the page with a helper the page does not have
        await page.addInitScript("globalThis.__name = value => value");
        await page.goto(`${base}${locale === "de" ? "/de" : ""}/games/higher-or-lower`, { waitUntil: "load" });
        await page.locator(".hl-value").first().waitFor();
        if (process.env.WIDE_CSS) await page.addStyleTag({ content: process.env.WIDE_CSS });
        const found: { seen: number; faults: string[] } = await page.evaluate(({ values, names, gaps }: ReturnType<typeof longest>) => {
          const out: string[] = [], cards = [...document.querySelectorAll<HTMLElement>(".hl-card")];
          let seen = 0;
          const part = (card: HTMLElement, name: string) => card.querySelector<HTMLElement>(name);
          const write = (figure: string, word: string) => { for (const card of cards) { const value = part(card, ".hl-value"); if (value) value.innerHTML = `<span class="hl-figure">${figure}</span>${word ? ` <span class="hl-word">${word}</span>` : ""}`; } };
          const stands = (what: string) => {
            for (const card of cards) {
              const edge = card.getBoundingClientRect();
              for (const node of card.querySelectorAll<HTMLElement>(".hl-name, .hl-value, .hl-unit, .hl-double, .hl-flag")) {
                const range = document.createRange();
                range.selectNodeContents(node);
                const box = node.matches(".hl-flag, .hl-double") ? node.getBoundingClientRect() : range.getBoundingClientRect();
                seen += 1;
                // the badge of stacked cards stands on the edge between them by design
                if (node.matches(".hl-double") && getComputedStyle(node).position === "absolute") continue;
                if (box.left < edge.left + 4 || box.right > edge.right - 4 || box.top < edge.top + 2 || box.bottom > edge.bottom - 2) { out.push(`${what}: ${node.className.split(" ")[0]} leaves its card (${Math.round(Math.max(edge.left - box.left, box.right - edge.right, edge.top - box.top, box.bottom - edge.bottom))} px)`); return; }
              }
            }
          };
          // side by side, two figures that are compared stand level, whatever is written above and below them
        const level = (what: string) => {
          const tops = cards.map(card => part(card, ".hl-value")?.getBoundingClientRect().top ?? 0), lefts = cards.map(card => card.getBoundingClientRect().left);
          if (lefts[0] === lefts[1]) return;
          seen += 1;
          if (Math.abs(tops[0] - tops[1]) > 1) out.push(`${what}: the two figures stand ${Math.round(Math.abs(tops[0] - tops[1]))} px apart in height`);
        };
        // a word of a name is broken at a hyphen or not at all
        const torn = (node: HTMLElement) => {
          const letters = node.firstChild, style = getComputedStyle(node);
          if (!letters || style.hyphens === "auto") return "";
          for (const match of (letters.textContent ?? "").matchAll(/[^\s-]+/g)) {
            const range = document.createRange();
            range.setStart(letters, match.index);
            range.setEnd(letters, match.index + match[0].length);
            if (new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1) return match[0];
          }
          return "";
        };
        const frame = (what: string) => {
            const stage = document.querySelector(".play-stage")?.getBoundingClientRect(), dock = document.querySelector(".play-dock")?.getBoundingClientRect();
            seen += 1;
            if (stage && dock && dock.left < stage.right - 2 && (stage.bottom > dock.top + 1 || dock.bottom > innerHeight + 1)) out.push(`${what}: the answers leave the window or lie on the board (${Math.round(Math.max(stage.bottom - dock.top, dock.bottom - innerHeight))} px)`);
          };
          for (const [figure, word] of values) { write(figure, word); stands(`${figure} ${word}`.trim()); }
          // A window of 320 px has never held a question of three lines and everything under it: there the foot slides under the bar.
        if (innerWidth >= 360) frame("the widest figures");
          write(...values[0]);
          for (const gap of gaps) { for (const card of cards) { const unit = part(card, ".hl-unit"); if (unit) unit.innerHTML = `<span class="hl-gap">${gap}</span>`; } stands(gap); }
          // the longest names under the badge of a double pair
          document.querySelector(".hl-pair")?.setAttribute("data-doubled", "true");
          const asked = cards.find(card => card.dataset.side === "asked"), text = asked && part(asked, ".hl-text");
          if (text && !part(text, ".hl-double")) { const badge = document.createElement("span"); badge.className = "hl-double"; badge.textContent = document.documentElement.lang === "de" ? "Zählt doppelt" : "Counts double"; text.prepend(badge); }
          const called = cards.map(card => part(card, ".hl-name")), short = document.documentElement.lang === "de" ? "Kuba" : "Cuba";
        for (const name of names) for (const side of [0, 1]) {
          called.forEach((node, index) => {
            if (!node) return;
            node.textContent = index === side ? name : short;
            if (index === side && name.length > 18) node.dataset.long = name.length > 24 ? "2" : "1"; else delete node.dataset.long;
          });
          stands(name);
          level(name);
          const node = called[side], broken = node ? torn(node) : "";
          seen += 1;
          if (broken) out.push(`${name}: the word ${broken} is torn`);
          if (innerWidth >= 360) frame(name);
        }
        // the longest line under one figure, the shortest under the other
        cards.forEach((card, index) => { const unit = part(card, ".hl-unit"); if (unit) unit.innerHTML = index ? "%" : `<span class="hl-gap">${gaps[0]}</span>`; });
        level(gaps[0]);
        for (const button of document.querySelectorAll<HTMLElement>(".hl-call")) {
          const range = document.createRange(), edge = button.getBoundingClientRect();
          range.selectNodeContents(button);
          const box = range.getBoundingClientRect();
          seen += 1;
          if (box.left < edge.left + 6 || box.right > edge.right - 6) out.push(`${button.textContent}: runs out of its button (${Math.round(Math.max(edge.left - box.left, box.right - edge.right))} px)`);
        }
        return { seen, faults: out };
        }, texts);
        checks += found.seen;
        faults.push(...found.faults.map(text => `${size} ${locale} ${text}`));
        if (process.env.WIDE_SHOTS) await page.screenshot({ path: `${process.env.WIDE_SHOTS}/wide-${locale}-${size}.png` });
        // GeoWordle: a guess in a practice game, then every name in the row of that guess
        await page.goto(`${base}${locale === "de" ? "/de" : ""}/games/geo-wordle/play?mode=practice`, { waitUntil: "load" });
        who.gate.open = true;
        await page.locator("#geo-guess").fill(texts.names[0]);
        await page.locator(".play-dock .btn").first().click();
        await page.locator('.gw-row[data-state="told"]').first().waitFor();
        const rows: { seen: number; faults: string[] } = await page.evaluate((every: string[]) => {
          const out: string[] = [], names = [...document.querySelectorAll<HTMLElement>('.gw-row[data-state="told"] .gw-name')].filter(node => node.checkVisibility());
          let seen = 0;
          // the farthest a guess can be: the distance takes its room from the name
          for (const node of document.querySelectorAll('.gw-row[data-state="told"] .gw-km')) node.textContent = document.documentElement.lang === "de" ? "19.888 km" : "19,888 km";
          for (const node of names) {
            // a word may break at a hyphen; one that is still wider than its room would be torn
            node.style.overflowWrap = "normal";
            for (const name of every) {
              node.textContent = name;
              if (name.split(/[\s-]+/).some(word => word.length > 11)) node.dataset.long = ""; else delete node.dataset.long;
              seen += 1;
              if (node.scrollWidth > node.clientWidth + 1) out.push(`GeoWordle: ${name} is ${node.scrollWidth - node.clientWidth} px wider than its room of ${node.clientWidth}`);
              else if (node.scrollHeight > node.clientHeight + 1) out.push(`GeoWordle: ${name} is cut`);
            }
            node.textContent = every.reduce((long, name) => name.length > long.length ? name : long);
          }
          return { seen, faults: out };
        }, texts.every);
        checks += rows.seen;
        if (!rows.seen) faults.push(`${size} ${locale} GeoWordle: no answer to look at`);
        faults.push(...rows.faults.map(text => `${size} ${locale} ${text}`));
        if (process.env.WIDE_SHOTS) await page.screenshot({ path: `${process.env.WIDE_SHOTS}/names-${locale}-${size}.png` });
        await clear(who);
      }
    }
  } finally { await close(); }
  if (faults.length) { console.error((process.env.WIDE_ALL ? faults : faults.slice(0, 40)).join("\n")); console.error(`check-wide-figures: ${faults.length} of ${checks} looks failed`); process.exit(1); }
  console.log(`check-wide-figures: ${checks} looks passed at ${sizes.length} sizes in two languages`);
}

main().catch(error => { console.error(error); process.exit(1); });
