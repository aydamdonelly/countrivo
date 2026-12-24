/**
 * One German word per idea, on the whole site.
 *
 *   ./node_modules/.bin/tsx scripts/check-german-words.ts
 *
 * Static, no server. Holds what the German reader of December 2026 found and what drifts back in most easily:
 *   - a statistic has one German name, whether it stands on a tile of Blind Pick, in a question of Stat Guesser,
 *     on a card of Higher or Lower or on yesterday's answers
 *   - German counts one million in the singular
 *   - the words the site no longer uses in German (Daily, Lauf, a round that "öffnet", two plurals of Quiz,
 *     "(englisch)") are in no source line outside the data
 *   - the good result of a game is said as a result, not as "not another player"
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { statName } from "../src/content/stats";
import { STAT_WORDING, statLabel, statWording } from "../src/lib/game-logic/blind-pick/display";
import { HOL_STATS, statMeta } from "../src/lib/game-logic/higher-or-lower/stats";
import { statName as guessName, valueText } from "../src/games/stat-guesser/words";
import { isGuessStat } from "../src/lib/game-logic/stat-guesser/engine";
import { gameQuestions } from "../src/lib/seo/game-copy";
import { getAllGames } from "../src/lib/data/games";
import { gamePresentation } from "../src/content/table";
import { isDailyGame } from "../src/lib/game-href";
import { LOCALES } from "../src/i18n/locale";

let checks = 0;
const failures: string[] = [];
const ok = (condition: unknown, message: string) => { checks += 1; if (!condition) failures.push(message); };

// 1. One name per statistic.
for (const slug of Object.keys(STAT_WORDING)) {
  const name = statName(slug, "de");
  // The one name that fits no tile: the board says Dichte, with the full name in the help beside it.
  if (slug === "population-density") { ok(statLabel(slug, "de") === "Dichte" && statWording(slug, "de") === name, `Blind Pick names the density "${statLabel(slug, "de")}" and "${statWording(slug, "de")}"`); continue; }
  ok(statLabel(slug, "de") === name, `Blind Pick writes "${statLabel(slug, "de")}" on the tile of ${slug}, the site says "${name}"`);
  ok(statWording(slug, "de") === name, `Blind Pick explains ${slug} as "${statWording(slug, "de")}", the site says "${name}"`);
  ok(name.length <= 16, `"${name}" is longer than the narrowest tile of Blind Pick holds (16 letters)`);
}
for (const stat of HOL_STATS) {
  const name = statName(stat, "de");
  ok(statMeta(stat, "de").label === name, `Higher or Lower calls ${stat} "${statMeta(stat, "de").label}", the site says "${name}"`);
  if (isGuessStat(stat)) ok(guessName(stat, "de") === name, `Stat Guesser calls ${stat} "${guessName(stat, "de")}", the site says "${name}"`);
}

// 2. One million, two millions; the space between is one that holds the line together.
ok(/^1\u00a0Million\b/.test(valueText("population", 1_000_000, "de")), `one million people reads "${valueText("population", 1_000_000, "de")}"`);
ok(/^2\u00a0Millionen\b/.test(valueText("population", 2_000_000, "de")), `two million people read "${valueText("population", 2_000_000, "de")}"`);
ok(/^1\u00a0Milliarde\b/.test(valueText("population", 1_000_000_000, "de")), `one billion people reads "${valueText("population", 1_000_000_000, "de")}"`);

// 3. Words that are gone. Each is unmistakably German, so the English beside it cannot trip the line.
const GONE: readonly (readonly [RegExp, string])[] = [
  [/(Dieses|im|ein|das|dein|nächste[sn]?) Daily\b/, "Tagesspiel, not Daily"],
  [/\b(Lauf|Läufe|Läufen)\b(?! der| des)/, "Runde while it is played, Ergebnis when it is over, not Lauf"],
  [/(?<!ge)öffnet…|Öffnet…|öffnet sich\b|öffnen sich\b/, "a round on its way kommt"],
  [/\bQuizze\b/, "the plural of Quiz is Quiz"],
  [/\(englisch\)/, "(auf Englisch)"],
  [/über Optimum|über der besten Verteilung/, "über dem Optimum"],
  [/Dieses Gerät vergessen|Forget this device/, "the button reads Delete my name and results / Meinen Namen und meine Ergebnisse löschen"],
  [/\b(Wähle|Tippe|Nutze|Schätze|Besetze) /, "the short imperative: Wähl, Nimm, Schätz"],
  [/kein anderer Spieler|not another player|It is not a player/, "a target is a good result, said as one"],
];
/** Titles and descriptions of pages are written for the search result and keep their own wording. */
const SEARCH_LINE = /\b(description|metaTitle|title|alt)\s*[:=]/;
const files: string[] = [];
(function walk(dir: string) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) { if (path !== "src/data" && path !== "src/features/admin") walk(path); }
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path);
  }
})("src");
ok(files.length > 300, `the sources were read (${files.length} files)`);
for (const file of files) {
  for (const [index, line] of readFileSync(file, "utf8").split("\n").entries()) {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
    for (const [word, instead] of GONE) {
      if (SEARCH_LINE.test(line) && !/Daily|Lauf|Quizze/.test(word.source)) continue;
      ok(!word.test(line), `${file}:${index + 1} ${word.exec(line)?.[0]}: ${instead}`);
    }
  }
}

// 4. The good result of every game.
for (const game of getAllGames()) for (const locale of LOCALES) {
  const par = gamePresentation(game.slug, locale)?.par;
  if (!par) continue;
  const answer = gameQuestions(game.slug, locale, isDailyGame(game.slug), par).find(item => /good score|gutes Ergebnis/.test(item.q))?.a;
  if (answer === undefined) continue;
  ok(/(is a good result|(ist|sind) ein gutes Ergebnis|a solid run|eine gute Runde)[.:]/.test(answer), `${game.slug} ${locale}: "${answer}" does not say its good result as a sentence`);
  if (game.slug === "geo-wordle") ok(answer.startsWith(locale === "de" ? "Vier Versuche sind ein gutes Ergebnis." : "Four guesses is a good result."), `GeoWordle ${locale}: "${answer}"`);
}

if (failures.length) { console.error(failures.join("\n")); console.error(`check-german-words: ${failures.length} of ${checks} failed`); process.exit(1); }
console.log(`check-german-words: ${checks} checks passed in ${files.length} files`);
