/**
 * Static SEO check: no server, no network.
 *   ./node_modules/.bin/tsx scripts/check-seo-source.ts
 *
 * Every (seo) page goes through one metadata builder, its share-image declaration matches the
 * image files beside it, every share card is prerendered, builds and fits (measured with the
 * card font's own advance widths, the way the renderer lays text out), the world map writes
 * its outlines into the page, the sitemaps ask only for dated keys, the game archives' titles
 * match their headings, and no place reads as 0 km².
 * Companions: `./node_modules/.bin/tsx scripts/build-data-timestamps.ts --check` (calls git)
 * and scripts/check-data-timestamps.ts (the date rules of that script).
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import countries from "../src/data/countries.json";
import games from "../src/data/game-registry.json";
import timestamps from "../src/data/data-timestamps.json";
import { LIST_SLUGS, LISTS } from "../src/content/lists";
import { ALL_QUIZ_TOPICS, QUIZ_TOPICS } from "../src/content/quiz-topics";
import { COUNTRIES_HUB } from "../src/content/hubs";
import { gamePresentation } from "../src/content/table";
import { getAllCategories } from "../src/lib/data/categories";
import { getAllCountries } from "../src/lib/data/countries";
import { listedIso3 } from "../src/lib/data/loader";
import { quizCount, quizSeoText } from "../src/lib/data/quiz";
import { getDailyGames } from "../src/lib/data/registry";
import { isSovereign, worldStandings } from "../src/lib/data/world";
import { countryDescription, DESCRIPTION_BUDGET } from "../src/lib/seo/country-metadata";
import { buildIndexNowStamps } from "../src/lib/seo/indexnow";
import { erodeFontData } from "../src/lib/seo/erode-font";
import { FACT_CELL, FACT_CELL_WITH_UNIT, factValueSize, fitCard, FOOTER_WIDTH, LEAD_EM, LEAD_SIZE, LEAD_WIDTH, META_SIZE, TEXT_WIDTH, TITLE_LINE, TITLE_SIZES, wrappedLines, type FactOgProps } from "../src/lib/seo/og-fit";
import { buildPageMetadata } from "../src/lib/seo/page-metadata";
import { PRACTICE_PAGES } from "../src/lib/seo/practice-pages";
import { SITE_PAGE_SLUGS } from "../src/lib/seo/site-pages";
import { TOPIC_PAGES } from "../src/lib/seo/topic-pages";
import { buildCapsules } from "../src/features/seo/capsules";
import { categoryCard, europeFlagsCard, gamesLikeWorldleCard, listCard, quizCard, urbanGeographyCard, worldMapQuizCard } from "../src/features/seo/og-cards";
import { countryCard } from "../src/features/seo/og-country-card";
import { readFont } from "./check-seo-font";
import rootSitemap, { BASE_URL } from "../src/app/sitemap";
import gameSitemap from "../src/app/(en)/(seo)/games/sitemap";
import countrySitemap from "../src/app/(en)/(seo)/countries/sitemap";
import listSitemap from "../src/app/(en)/(seo)/lists/sitemap";
import quizSitemap from "../src/app/(en)/(seo)/quiz/sitemap";

const ROOT = join(__dirname, "..");
const APP = join(ROOT, "src", "app");
const SEO = join(APP, "(en)", "(seo)");
let checks = 0;
const ok = (value: unknown, message: string) => { checks += 1; assert.ok(value, message); };

function walk(dir: string, name: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return walk(path, name);
    return entry === name ? [path] : [];
  });
}
const rel = (path: string) => relative(ROOT, path).split(sep).join("/");

// 1 and 2. Every (seo) page goes through a builder, and says where its image comes from.
// 24 December 2026: all games and the two archives know the device (its results, its streak in the header), so they
// stand in the group whose frame is made per request. They are pages for a search result all the same, and are held here.
const DEVICE_SEO = [["archive"], ["games"], ["games", "[slug]", "archive"]].map(parts => join(APP, "(en)", "(app)", ...parts, "page.tsx"));
for (const page of DEVICE_SEO) ok(existsSync(page), `${rel(page)} exists`);
const pages = [...walk(SEO, "page.tsx"), ...DEVICE_SEO];
ok(pages.length >= 20, `found ${pages.length} (seo) pages`);
for (const page of pages) {
  const own = readFileSync(page, "utf8");
  const name = rel(page);
  // 23 December 2026: a page that exists in two languages is a thin file that passes its language on, and its
  // metadata comes from a function of the feature file (`export const metadata = gamesHubMetadata("en")`).
  // The rules then hold for the page and for that file together.
  const maker = own.match(/export const metadata(?:\s*:\s*Metadata)?\s*=\s*(\w+Metadata)\(/)?.[1];
  const direct = /buildPageMetadata\(|buildTopicMetadata\(|buildGameMetadata\(/.test(own);
  const from = maker && !direct ? own.match(new RegExp(`import \\{[^}]*\\b${maker}\\b[^}]*\\} from "@/([^"]+)"`))?.[1] : undefined;
  const feature = from ? [".tsx", ".ts"].map(ext => join(ROOT, "src", `${from}${ext}`)).find(file => existsSync(file)) : undefined;
  if (maker && !direct) ok(feature, `${name}: ${maker} comes from a file under src that can be read`);
  const source = feature ? `${own}\n${readFileSync(feature, "utf8")}` : own;
  ok(/buildPageMetadata\(|buildTopicMetadata\(|buildGameMetadata\(/.test(source), `${name}: metadata goes through a builder`);
  ok(!/\bopenGraph\s*:/.test(source), `${name}: no hand-written openGraph`);
  ok(!/\btwitter\s*:/.test(source), `${name}: no hand-written twitter`);
  const ownImage = existsSync(join(dirname(page), "opengraph-image.tsx"));
  const saysOwn = /image:\s*['"]own['"]/.test(source);
  if (saysOwn) ok(ownImage, `${name}: says image 'own' but has no opengraph-image.tsx beside it`);
  if (ownImage && !source.includes("buildGameMetadata(")) ok(saysOwn, `${name}: has an opengraph-image.tsx but does not say image 'own'`);
  if (/\binherited\b/.test(source)) {
    let dir = dirname(dirname(page));
    let found = false;
    while (dir.startsWith(APP)) { if (existsSync(join(dir, "opengraph-image.tsx"))) { found = true; break; } dir = dirname(dir); }
    ok(found, `${name}: inherits an image but no ancestor has an opengraph-image.tsx`);
  }
}

// 3. The builder's shape.
const site = buildPageMetadata({ path: "/x", title: "T", description: "D", image: "site" });
const siteImages = site.openGraph?.images;
const first = Array.isArray(siteImages) ? siteImages[0] : siteImages;
ok(first && typeof first === "object" && "url" in first && first.url === "/opengraph-image" && first.width === 1200 && first.height === 630 && Boolean(first.alt), "site image names the root card at 1200x630 with alt");
// A German page without a card of its own shares the German site card, which has a route file of its own.
const germanSite = buildPageMetadata({ path: "/x", locale: "de", title: "T", description: "D", image: "site" }).openGraph?.images;
const germanFirst = Array.isArray(germanSite) ? germanSite[0] : germanSite;
ok(germanFirst && typeof germanFirst === "object" && "url" in germanFirst && germanFirst.url === "/de/opengraph-image" && germanFirst.width === 1200 && germanFirst.height === 630 && Boolean(germanFirst.alt) && germanFirst.alt !== (first && typeof first === "object" && "alt" in first ? first.alt : ""), "the German site image names the German card at 1200x630 with a German alt");
ok(existsSync(join(APP, "de", "opengraph-image.tsx")) && /renderSiteOgImage\('de'\)/.test(readFileSync(join(APP, "de", "opengraph-image.tsx"), "utf8")), "src/app/de/opengraph-image.tsx draws the German site card");
ok(site.alternates?.canonical === "/x", "canonical is the path");
ok(site.twitter && "card" in site.twitter && site.twitter.card === "summary_large_image", "twitter card is summary_large_image");
const own = buildPageMetadata({ path: "/x", title: "T", description: "D", image: "own" });
ok(own.openGraph && !Object.hasOwn(own.openGraph, "images"), "image 'own' leaves no images key, so Next adds the sibling file");
const hidden = buildPageMetadata({ path: "/x", title: "T", description: "D", image: "site", noindex: true });
ok(hidden.robots && typeof hidden.robots === "object" && hidden.robots.index === false, "noindex sets robots.index false");

// 3b. What a result shows, held without a build (24 December 2026): no description over 158 characters,
// no title over 65. scripts/check-seo-metadata.ts holds the same for every page of a production build.
ok(DESCRIPTION_BUDGET === 158, "a country description is fitted into 158 characters");
for (const country of getAllCountries()) {
  const text = countryDescription(country, worldStandings(country.iso3), isSovereign(country.iso3));
  ok(text.length <= 158, `${country.slug}: description has ${text.length} characters, at most 158`);
  ok(/[.]$/.test(text), `${country.slug}: description ends with a whole sentence`);
}
for (const topic of ALL_QUIZ_TOPICS) for (const locale of ["en", "de"] as const) {
  const { title, description } = quizSeoText(topic, locale);
  ok(title.length <= 65 && title.endsWith(" | Countrivo"), `${locale} ${topic.slug}: title has ${title.length} characters, at most 65 with the site's name`);
  ok(description.length <= 158, `${locale} ${topic.slug}: description has ${description.length} characters, at most 158`);
  ok(!/\{n\}/.test(`${title}${description}`), `${locale} ${topic.slug}: every count is filled in`);
  // 3c. A quiz says how many it asks, never that these are all there are: the lists count one country more or fewer.
  ok(!new RegExp(`\\b(?:all|every|alle[nr]?|sämtliche)\\b[^.]{0,24}\\b${quizCount(topic)}\\b`, "i").test(`${title}. ${description}`), `${locale} ${topic.slug}: "${title}" or its description calls its ${quizCount(topic)} all there are`);
}

// 3d. One total per thing: the country index is titled with the two counts its page prints, and llms.txt says the same.
const listed = listedIso3.length, others = getAllCountries().length - listed;
const hubTitle = COUNTRIES_HUB.title(listed, others);
ok(hubTitle.startsWith(`${listed} Countries and ${others} Territories`) && `${hubTitle} | Countrivo`.length <= 65, `/countries is titled with ${listed} countries and ${others} territories inside 65 characters (${hubTitle})`);
ok(COUNTRIES_HUB.description(listed, others).length <= 158, "/countries: description fits 158 characters");
const llms = readFileSync(join(ROOT, "public", "llms.txt"), "utf8");
ok(llms.includes(`each of ${listed} countries and ${others} territories`) && llms.includes(`among the ${listed} countries`), `llms.txt counts ${listed} countries and ${others} territories`);
ok(!/\b(?:19[0-9]|2[0-4][0-9]) (?:sovereign states|countries and territories)\b/.test(llms), "llms.txt names no other total of countries");
for (const address of ["https://countrivo.com/de)", "https://countrivo.com/quiz)", "https://countrivo.com/party)", "https://countrivo.com/weekly)"]) ok(llms.includes(address), `llms.txt names ${address.slice(0, -1)}`);

// 4. Image files export alt, size and contentType, and every (seo) card says how it is
// prerendered: a card under [param] lists its params, a card on a fixed path is force-static.
// Without that line Next prerenders a fixed-path card only when its route name happens to end
// in a six-character hash, and draws any other one again on every request.
for (const file of walk(APP, "opengraph-image.tsx")) {
  const source = readFileSync(file, "utf8");
  const name = rel(file);
  // A card shared by two pages is one file and a line that passes everything on: the file it names is read here too.
  const shared = source.match(/^export \{([^}]*)\} from "@\/([^"]+)";$/m);
  if (shared) {
    const passed = shared[1].split(",").map(part => part.trim());
    ok(existsSync(join(ROOT, "src", `${shared[2]}.tsx`)), `${name}: the card it shares exists`);
    for (const wanted of ["default", "alt", "size", "contentType", ...(/\[[^\]]+\]/.test(relative(SEO, file)) ? ["generateStaticParams"] : ["dynamic"])]) ok(passed.includes(wanted), `${name}: passes ${wanted} on`);
    continue;
  }
  for (const name2 of ["alt", "size", "contentType"]) ok(new RegExp(`export const ${name2}\\b`).test(source), `${name}: exports ${name2}`);
  if (!file.startsWith(SEO)) continue;
  if (/\[[^\]]+\]/.test(relative(SEO, file))) ok(/export function generateStaticParams/.test(source), `${name}: prerenders with generateStaticParams`);
  else ok(/export const dynamic\s*=\s*["']force-static["']/.test(source), `${name}: a card on a fixed path must export dynamic = "force-static" to be prerendered`);
}

// 5. Every card builds and fits. Text is measured with the advance widths of the font the cards
// embed, which is how the renderer lays it out (see check-seo-font.ts), so a title that would
// be cut, a value wider than its cell or a character the font lacks fails here, not on a card.
const font = readFont(erodeFontData());
const px = (value: number) => `${Math.round(value)} px`;
const cards: [string, FactOgProps][] = [
  ...getAllCountries().map((country): [string, FactOgProps] => [`country:${country.slug}`, countryCard(country)]),
  ...getAllCategories().map((category): [string, FactOgProps] => [`category:${category.slug}`, categoryCard(category)]),
  ...LISTS.map((list): [string, FactOgProps] => [`list:${list.slug}`, listCard(list)]),
  ...QUIZ_TOPICS.map((topic): [string, FactOgProps] => [`quiz:${topic.slug}`, quizCard(topic)]),
  // The German twins have cards of their own, with longer words: they are measured like the English ones.
  ...QUIZ_TOPICS.map((topic): [string, FactOgProps] => [`quiz-de:${topic.slug}`, quizCard(topic, "de")]),
  ["world-map-quiz-de", worldMapQuizCard("de")], ["europe-flags-de", europeFlagsCard("de")],
  ["world-map-quiz", worldMapQuizCard()], ["games-like-worldle", gamesLikeWorldleCard()], ["europe-flags", europeFlagsCard()], ["urban-geography", urbanGeographyCard()],
];
ok(cards.length >= 290, `${cards.length} cards, at least 290`);
// The ellipsis is what a clamped title ends in; it has to come from the same font.
ok(font.missing("\u2026").length === 0, "the card font has an ellipsis");
const sizes = new Map<number, number>();
let tightest = { spare: Infinity, text: "" };
for (const [key, card] of cards) {
  const fit = fitCard(card);
  ok((TITLE_SIZES as readonly number[]).includes(fit.size), `${key}: title size ${fit.size}`);
  ok(fit.lines * fit.size * TITLE_LINE <= fit.room, `${key}: ${fit.lines} title lines at ${fit.size} px need more than the ${px(fit.room)} the card has`);
  ok(fit.whole, `${key}: the title "${card.title}" is too long for the card even at ${fit.size} px and would be cut after ${fit.lines} lines`);
  ok(fit.lead === Boolean(card.lead), `${key}: the lead fits beside the title`);
  const titleLines = font.lines(card.title, fit.size, TEXT_WIDTH);
  ok(titleLines <= fit.lines, `${key}: the title "${card.title}" wraps to ${titleLines} lines at ${fit.size} px but the card allows ${fit.lines}, so it would be cut`);
  if (card.lead && fit.lead) {
    const allowed = wrappedLines(card.lead, LEAD_SIZE, LEAD_WIDTH, LEAD_EM);
    const leadLines = font.lines(card.lead, LEAD_SIZE, LEAD_WIDTH);
    ok(leadLines <= allowed, `${key}: the lead wraps to ${leadLines} lines but the card allows ${allowed}, so it would be cut`);
  }
  sizes.set(fit.size, (sizes.get(fit.size) ?? 0) + 1);
  ok((card.facts ?? []).length <= 3 && (card.chips ?? []).length <= 2, `${key}: at most three facts and two chips`);
  ok(card.kicker && card.title && card.footer, `${key}: kicker, title and footer`);
  // One-line texts: each stays inside its own box. A kicker wider than the title column would run under the art.
  const oneLine = (text: string, size: number, room: number, what: string) => {
    const width = font.width(text, size);
    ok(width <= room, `${key}: the ${what} "${text}" is ${px(width)} wide at ${size} px, its box holds ${room} px`);
    return room - width;
  };
  oneLine(card.kicker, META_SIZE, TEXT_WIDTH, "kicker");
  oneLine(card.footer, META_SIZE, FOOTER_WIDTH, "footer");
  for (const fact of card.facts ?? []) {
    oneLine(fact.label, META_SIZE, FACT_CELL, "label");
    if (fact.note) oneLine(fact.note, META_SIZE, FACT_CELL, "note");
    const spare = oneLine(fact.value, factValueSize(fact.value), fact.unit ? FACT_CELL_WITH_UNIT : FACT_CELL, "value");
    if (spare < tightest.spare) tightest = { spare, text: fact.value };
  }
  const texts = [card.kicker, card.title, card.lead ?? "", card.footer, card.cta ?? "", ...(card.chips ?? []), ...(card.facts ?? []).flatMap((fact) => [fact.label, fact.value, fact.unit ?? "", fact.note ?? ""])];
  for (const text of texts) {
    ok(!/\{n\}|undefined|NaN|\u2014|!/.test(text), `${key}: "${text}" is clean copy`);
    // A character the embedded font lacks would make the renderer ask an outside font service.
    ok(font.missing(text).length === 0, `${key}: the card font has no glyph for ${font.missing(text).join(" ")} in "${text}"`);
  }
  if (key.startsWith("country:")) {
    ok(card.art.kind === "flag", `${key}: the flag file was read`);
    ok((card.facts ?? []).length >= 2, `${key}: at least two facts`);
  }
}

// 6. The world map writes its outlines into the page. An external sprite referenced by id was
// built and measured on a production build: Chromium fetches such a file at low priority, so
// with a cold cache the page painted with an empty map and the outlines followed 0.5 s later on
// Fast 4G and 2.1 s later on Slow 4G, where inline they are in the first paint. Whoever moves
// them out again has to bring those first frames along; scripts/check-seo-render.mjs holds the
// same line in a browser.
const mapSource = readFileSync(join(ROOT, "src", "features", "seo", "world-map.tsx"), "utf8");
ok(/<path [^>]*\bd=\{path\}/.test(mapSource) && !/<use\b/.test(mapSource) && !/\.svg\b/.test(mapSource), "world-map.tsx writes every outline inline and references no external file");

// 7. Dates: every sitemap entry is dated from data-timestamps.json, never later than its run.
const entries: Record<string, { lastModified: string }> = timestamps.entries;
const sitemaps = [...rootSitemap(), ...gameSitemap(), ...countrySitemap(), ...listSitemap(), ...quizSitemap()];
ok(sitemaps.length >= 300, `${sitemaps.length} sitemap URLs`);
for (const page of sitemaps) {
  ok(page.lastModified, `${page.url}: has a date`);
  ok(new Date(page.lastModified ?? 0).getTime() <= new Date(timestamps.generatedAt).getTime(), `${page.url}: date not after generatedAt`);
}
const keys = [
  ...countries.map((country) => `country:${country.slug}`),
  ...getAllCategories().map((category) => `category:${category.slug}`),
  ...LIST_SLUGS.map((slug) => `list:${slug}`),
  ...games.map((game) => `game:${game.slug}`),
  "quiz:hub", ...QUIZ_TOPICS.map((topic) => `quiz:${topic.slug}`),
  "practice:hub", ...PRACTICE_PAGES.map((slug) => `practice:${slug}`),
  ...TOPIC_PAGES.map((slug) => `topic:${slug}`),
  ...SITE_PAGE_SLUGS.map((slug) => `page:${slug}`),
];
for (const key of keys) ok(entries[key], `${key} is in data-timestamps.json, so its URL never gets the fallback date`);
const stamps = buildIndexNowStamps(timestamps, { countries, categories: getAllCategories(), games, listSlugs: LIST_SLUGS }, BASE_URL);
const sitemapStamps = Object.fromEntries(sitemaps.map((page) => [page.url, new Date(page.lastModified ?? 0).toISOString()]));
checks += 1;
assert.deepEqual(stamps, sitemapStamps, "IndexNow stamps equal the sitemap dates");

// 8. A game archive's <title> and its h1 name the game the same way.
for (const game of getDailyGames()) ok(gamePresentation(game.slug)?.title === game.title, `${game.slug}: archive title and heading agree`);

// 9. No place reads as zero.
for (const country of getAllCountries()) {
  const standings = worldStandings(country.iso3);
  const texts = [countryDescription(country, standings, isSovereign(country.iso3)), ...buildCapsules(country, standings, []).map((capsule) => capsule.answer)];
  for (const text of texts) ok(!/covers 0 (km²|square)/.test(text) && !/\(0 (sq mi|square miles)\)/.test(text), `${country.slug}: no area reads as 0`);
}

const histogram = [...sizes.entries()].sort((a, b) => b[0] - a[0]).map(([size, count]) => `${size}px x${count}`).join(", ");
console.log(`check-seo-source: ${checks} checks passed; ${pages.length} pages, ${cards.length} cards (${histogram}; tightest value "${tightest.text}" with ${px(tightest.spare)} to spare), ${sitemaps.length} sitemap URLs`);
