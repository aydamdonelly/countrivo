/**
 * The words under every game and in every game's search result, in both languages.
 *
 *   ./node_modules/.bin/tsx scripts/check-game-copy.ts
 *
 * Holds what a reader of the code cannot see at a glance: every game has its article in English and
 * German with the same shape, titles and descriptions fit what a search result shows, the German
 * side is not the English one left over, the house rules for copy hold (no exclamation mark, no em
 * dash, no account talk that is no longer true), and the figures the article states are the
 * figures of the table.
 */
import assert from "node:assert/strict";
import { getAllGames } from "../src/lib/data/games";
import { GAME_COPY, gameQuestions, getGameCopy } from "../src/lib/seo/game-copy";
import { gameSeoTexts, buildGameJsonLd } from "../src/lib/seo/game-metadata";
import { gamePresentation } from "../src/content/table";
import { isDailyGame } from "../src/lib/game-href";
import { LOCALES } from "../src/i18n/locale";

let checks = 0;
const failures: string[] = [];
const ok = (condition: unknown, message: string) => { checks += 1; if (!condition) failures.push(message); };

const TITLE_MAX = 65;
const DESCRIPTION_MIN = 110;
const DESCRIPTION_MAX = 158;
const BANNED = /!|\u2014|\u2013|\bsign in\b|\blog in to\b|\bPar\b/;
/** Words that only an English sentence has; a German text with several of them was not translated. */
const ENGLISH = /\b(the|and|with|your|every|guess|countries)\b/gi;

const games = getAllGames();
ok(games.length === 11, `${games.length} games in the registry`);
const titles = new Map<string, string>();

for (const game of games) {
  const slug = game.slug;
  const seo = gameSeoTexts(slug);
  const copy = GAME_COPY[slug];
  ok(seo && copy, `${slug}: has titles and an article`);
  if (!seo || !copy) continue;
  for (const locale of LOCALES) {
    const where = `${slug} (${locale})`;
    const text = seo[locale];
    ok(text.title.endsWith(" | Countrivo"), `${where}: the title ends with the brand`);
    ok(text.title.startsWith(game.title), `${where}: the title starts with the game's name, "${text.title}"`);
    ok(text.title.length <= TITLE_MAX, `${where}: title has ${text.title.length} characters, at most ${TITLE_MAX}`);
    ok(text.description.length >= DESCRIPTION_MIN && text.description.length <= DESCRIPTION_MAX, `${where}: description has ${text.description.length} characters`);
    ok(!titles.has(text.title), `${where}: the title is also that of ${titles.get(text.title)}`);
    titles.set(text.title, where);

    const article = getGameCopy(slug, locale);
    ok(article, `${where}: the article is there`);
    if (!article) continue;
    const presentation = gamePresentation(slug, locale);
    ok(presentation && presentation.steps.length === 3, `${where}: three steps`);
    ok(article.heading.length >= 20 && article.heading.length <= 80, `${where}: heading "${article.heading}"`);
    ok(article.lead.length >= 120 && article.lead.length <= 420, `${where}: the lead has ${article.lead.length} characters`);
    ok(article.scoring.length >= 2 && article.scoring.length <= 5, `${where}: ${article.scoring.length} scoring lines`);
    ok(article.about.length >= 1 && article.about.length <= 3, `${where}: ${article.about.length} about paragraphs`);
    ok(article.faq.length >= 3 && article.faq.length <= 6, `${where}: ${article.faq.length} questions`);
    const asked = gameQuestions(slug, locale, isDailyGame(slug), presentation?.par ?? "");
    const shared = asked.slice(article.faq.length);
    const questions = asked.map(item => item.q);
    ok(new Set(questions).size === questions.length, `${where}: a question is asked twice`);
    ok(questions.filter(q => /good score|gutes Ergebnis/.test(q)).length === 1, `${where}: the good score is asked once`);
    ok(questions.some(q => /account|Konto/.test(q)), `${where}: the account question is there`);
    ok(asked.length >= 4 && asked.length <= 9, `${where}: ${asked.length} questions on the page`);
    const all = [text.title, text.description, article.heading, article.lead, ...article.scoring, ...article.about, ...article.faq.flatMap(item => [item.q, item.a]), ...shared.flatMap(item => [item.q, item.a])];
    for (const line of all) {
      ok(!BANNED.test(line), `${where}: "${line}" breaks a copy rule`);
      ok(line.trim() === line && !/ {2}/.test(line), `${where}: stray space in "${line}"`);
    }
    for (const item of article.faq) ok(/\?$/.test(item.q) && item.a.length >= 40, `${where}: question "${item.q}"`);
    // The target the article names is the target of the table.
    if (presentation && isDailyGame(slug)) ok(all.some(line => line.includes(presentation.par.split(" ")[0])), `${where}: the target ${presentation.par} is not named`);
    const jsonLd = buildGameJsonLd(slug, locale);
    ok(jsonLd.description === text.description && jsonLd.path === `/games/${slug}`, `${where}: structured data carries the same description`);
  }
  // The two languages have the same shape and are not the same text.
  ok(copy.en.faq.length === copy.de.faq.length, `${slug}: ${copy.en.faq.length} English and ${copy.de.faq.length} German questions`);
  ok(copy.en.scoring.length === copy.de.scoring.length, `${slug}: scoring lines differ in number`);
  ok(copy.en.about.length === copy.de.about.length, `${slug}: about paragraphs differ in number`);
  ok(seo.en.title !== seo.de.title && seo.en.description !== seo.de.description && copy.en.lead !== copy.de.lead, `${slug}: German is the English text`);
  const german = [copy.de.lead, ...copy.de.scoring, ...copy.de.about, ...copy.de.faq.map(item => item.a)].join(" ");
  const english = (german.match(ENGLISH) ?? []).length;
  ok(english <= 3, `${slug}: ${english} English words in the German article`);
  ok(/\b(du|dein|deine|dir|dich)\b/i.test(german), `${slug}: the German article does not say du`);
  // Inside a sentence a capital Sie is the formal address; at its start it is "they".
  ok(!/[a-zäöüß,] (Sie|Ihnen|Ihre[rnms]?)\b/.test(german), `${slug}: the German article says Sie`);
}

// The searches the pages have to answer, in the place a search engine reads first.
const need = (slug: string, locale: "en" | "de", pattern: RegExp, what: string) => {
  const seo = gameSeoTexts(slug)?.[locale], copy = getGameCopy(slug, locale);
  ok(seo && copy && pattern.test(`${seo.title} ${seo.description} ${copy.heading} ${copy.lead}`), `${slug} (${locale}): ${what}`);
};
need("geo-wordle", "en", /Geo Wordle/, "answers the search geo wordle");
need("geo-wordle", "en", /Wordle Geo|geography Wordle/i, "answers the search wordle geo");
need("geo-wordle", "de", /Geo Wordle/, "answers the search geo wordle in German");
need("geo-wordle", "de", /auf Deutsch/, "says it is in German");
need("country-draft", "en", /195-0/, "answers the search 195-0");
need("country-draft", "de", /195-0/, "answers the search 195-0 in German");
need("stat-guesser", "en", /guess the stat/i, "answers the search guess the stat");
need("size-up", "en", /how big|size comparison/i, "answers size searches");
need("flag-quiz", "de", /Flaggen-Quiz|Flaggenquiz/, "uses the German word for a flag quiz");
need("capital-quiz", "de", /Hauptst[aä]dte/, "uses the German word for capitals");

for (const line of failures) console.error(`FAIL ${line}`);
assert.equal(failures.length, 0, `${failures.length} of ${checks} checks failed`);
console.log(`check-game-copy: ${checks} checks passed for ${games.length} games in ${LOCALES.length} languages`);
