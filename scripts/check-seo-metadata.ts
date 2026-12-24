/**
 * Walks every sitemap URL of a LOCAL production server and checks what a search engine or a
 * link preview reads: title, description, canonical, Open Graph, the Twitter card, JSON-LD and
 * the share image itself (200, PNG, 1200x630, answered from the prerender). The social text
 * has to be the page's own: a page that falls back to the site's text fails, and the home
 * page, which shares as the site, fails when it stops doing so. GET only, never a play page.
 *
 * Both languages are walked (24 December 2026). A German page has to say `<html lang="de">`, be its
 * own canonical, name its English twin and itself as alternates with English as the default, and
 * carry the same alternates the sitemap gives it. A page that exists in one language has none.
 *
 * Lengths are held too (24 December 2026): a description has at most 158 characters and a title at most
 * 65, the width a result shows, and the title names the site. Only a country page whose name leaves no
 * room for " | Countrivo" inside the 65 may go without. A German page never shares the English site card.
 *
 *   ./node_modules/.bin/tsx scripts/check-seo-metadata.ts [--base http://localhost:3290] [--concurrency 8] [--report file.tsv]
 *
 * Run it from the checkout whose production build the server is serving (`next build`, then
 * `next start`): step 7 reads ./.next, and the check fails when the pages carry another build
 * id than ./.next/BUILD_ID. `next dev` prerenders nothing and fails the image step.
 *
 * It refuses any host other than localhost or 127.0.0.1: a walk of 300 pages and 300 images is
 * a crawl, and pointing it at production is a separate decision this script does not make.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isPng, readPng } from "./check-seo-png.mjs";
import { hasGerman, localePath, splitLocale } from "../src/i18n/locale";

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] ? args[at + 1] : fallback; };
const BASE = option("--base", "http://localhost:3290").replace(/\/$/, "");
const CONCURRENCY = Math.max(1, Number(option("--concurrency", "8")));
const REPORT = option("--report", "");
const SITE = "https://countrivo.com";
const UA = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const PLAY = /^(?:\/de)?\/games\/[^/]+\/play(?:[/.]|$)/;

if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) {
  console.error(`check-seo-metadata: refusing ${BASE}; only localhost or 127.0.0.1`);
  process.exit(2);
}

/** What a search result shows of a title and of a description before it cuts them off. */
const TITLE_MAX = 65, DESCRIPTION_MAX = 158, BRAND = " | Countrivo";

const failures: string[] = [];
const fail = (path: string, what: string) => failures.push(`FAIL ${path}: ${what}`);

/** The one door every request goes through: GET, no redirect, never a play page. */
async function get(path: string): Promise<Response> {
  const url = new URL(path, BASE);
  if (url.origin !== new URL(BASE).origin) throw new Error(`refusing another origin: ${url.href}`);
  if (PLAY.test(url.pathname)) throw new Error(`refusing a play page: ${url.pathname}`);
  return fetch(url, { redirect: "manual", headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
}

async function pool<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length) { const item = items[next++]; await work(item); }
  }));
}

const decode = (text: string) => text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const trim = (url: string) => url.replace(/\/$/, "");

interface Head {
  titles: string[];
  metas: Map<string, string[]>;
  canonicals: string[];
  /** `<html lang>`. */
  lang: string;
  /** hreflang -> address, as the page's alternates say it. */
  alternates: Map<string, string>;
}

function readHead(html: string): Head {
  const end = html.indexOf("</head>");
  const head = end >= 0 ? html.slice(0, end) : html;
  const metas = new Map<string, string[]>();
  for (const tag of head.match(/<meta [^>]*>/g) ?? []) {
    const key = /(?:property|name)="([^"]+)"/.exec(tag)?.[1];
    const content = /content="([^"]*)"/.exec(tag)?.[1];
    if (key && content !== undefined) metas.set(key, [...(metas.get(key) ?? []), decode(content)]);
  }
  return {
    titles: [...head.matchAll(/<title>([^<]*)<\/title>/g)].map((m) => decode(m[1])),
    metas,
    canonicals: [...head.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => decode(m[1])),
    lang: /<html[^>]*\blang="([^"]+)"/.exec(html)?.[1] ?? "",
    alternates: new Map([...head.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/gi)].map((m) => [m[1], decode(m[2])])),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Every typed node of every JSON-LD block, flattening `@graph`. */
function jsonLdNodes(html: string, path: string): Record<string, unknown>[] {
  const nodes: Record<string, unknown>[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!isRecord(value)) return;
    if ("@type" in value) nodes.push(value);
    if ("@graph" in value) visit(value["@graph"]);
  };
  for (const match of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try { visit(JSON.parse(match[1])); } catch { fail(path, "a JSON-LD block does not parse"); }
  }
  return nodes;
}
const typesOf = (node: Record<string, unknown>): string[] => { const type = node["@type"]; return Array.isArray(type) ? type.filter((t): t is string => typeof t === "string") : typeof type === "string" ? [type] : []; };

function familyTypes(path: string): string[] {
  if (/^\/countries\/[^/]+$/.test(path)) return ["BreadcrumbList", "WebPage"];
  if (/^\/categories\/[^/]+$/.test(path)) return ["BreadcrumbList", "WebPage", "ItemList"];
  if (/^\/lists\/[^/]+$/.test(path)) return ["BreadcrumbList", "WebPage"];
  if (/^\/games\/[^/]+$/.test(path)) return ["BreadcrumbList", "VideoGame", "FAQPage"];
  if (/^\/quiz(\/[^/]+)?$/.test(path) || /^\/practice\/[^/]+$/.test(path)) return ["BreadcrumbList", "WebPage"];
  if (path === "/world-map-quiz") return ["BreadcrumbList", "WebPage", "FAQPage"];
  if (path === "/games-like-worldle") return ["BreadcrumbList", "WebPage", "ItemList", "FAQPage"];
  if (path === "/weekly") return ["BreadcrumbList", "WebPage"];
  return [];
}
const TAILORED = /^\/(countries|categories|lists|quiz)\/[^/]+$|^\/practice\/[^/]+$|^\/world-map-quiz$|^\/games-like-worldle$/;

interface PageRow { path: string; title: string; description: string; ogTitle: string; ogDescription: string; canonical: string; image: string; types: string[]; bytes: number }
const rows: PageRow[] = [];
const images = new Map<string, string[]>(); // image path with query -> pages
/** The social text of each language's layout: what a page shows when it has no Open Graph block of its own. */
const sites = { en: { title: "", description: "" }, de: { title: "", description: "" } };
/** What the sitemaps say about a page's languages: address -> hreflang -> address. */
const sitemapAlternates = new Map<string, Map<string, string>>();
let germanPages = 0;

/** The alternates a page must name: both languages and the default where it has a German twin, none otherwise. */
function expectedAlternates(englishPath: string): Map<string, string> {
  if (!hasGerman(englishPath)) return new Map();
  const en = `${SITE}${englishPath === "/" ? "" : englishPath}`;
  return new Map([["en", en], ["de", `${SITE}${localePath("de", englishPath)}`], ["x-default", en]]);
}
const sameAlternates = (a: Map<string, string>, b: Map<string, string>) => a.size === b.size && [...a].every(([lang, url]) => trim(b.get(lang) ?? "") === trim(url));

async function checkPage(address: string, expectedUrl: string, lastmod: string | null, opts: { noindex?: boolean } = {}): Promise<string> {
  // `path` is the page without its language: the families, the tailored cards and the archive
  // rules are the same on both sides. Failures and the report name the address that was asked for.
  const { locale, path: englishPath } = splitLocale(address);
  const site = sites[locale];
  const response = await get(address);
  const html = await response.text();
  const path = address;
  if (response.status !== 200) { fail(path, `status ${response.status}`); return html; }
  if (!(response.headers.get("content-type") ?? "").startsWith("text/html")) fail(path, `content-type ${response.headers.get("content-type")}`);
  const head = readHead(html);
  const one = (key: string) => head.metas.get(key) ?? [];
  if (locale === "de") germanPages += 1;
  if (head.lang !== locale) fail(path, `<html lang="${head.lang}">, expected ${locale}`);
  if (one("og:locale")[0] !== (locale === "de" ? "de_DE" : "en_US")) fail(path, `og:locale ${one("og:locale")[0]}`);
  const wanted = expectedAlternates(englishPath);
  if (!sameAlternates(head.alternates, wanted)) fail(path, `hreflang ${[...head.alternates].map(([lang, url]) => `${lang}=${url}`).join(" ") || "none"}, expected ${[...wanted].map(([lang, url]) => `${lang}=${url}`).join(" ") || "none"}`);
  const listed = sitemapAlternates.get(trim(expectedUrl));
  if (listed && !sameAlternates(listed, wanted)) fail(path, "the sitemap names other alternates than the page");
  if (head.titles.length !== 1 || !head.titles[0]) fail(path, `${head.titles.length} titles`);
  if (one("description").length !== 1 || !one("description")[0]) fail(path, `${one("description").length} descriptions`);
  // What a result shows: longer, and the sentence stops in the middle of what sells the page.
  const shownTitle = head.titles[0] ?? "", shownDescription = one("description")[0] ?? "";
  if (shownDescription.length > DESCRIPTION_MAX) fail(path, `description has ${shownDescription.length} characters, at most ${DESCRIPTION_MAX}: ${shownDescription}`);
  if (shownTitle.length > TITLE_MAX) fail(path, `title has ${shownTitle.length} characters, at most ${TITLE_MAX}: ${shownTitle}`);
  if (!shownTitle.includes("Countrivo")) {
    if (!/^\/countries\/[^/]+$/.test(englishPath)) fail(path, `title does not name the site: ${shownTitle}`);
    else if (shownTitle.length + BRAND.length <= TITLE_MAX) fail(path, `title has room for "${BRAND}" and leaves it out: ${shownTitle}`);
  }
  if (head.canonicals.length !== 1 || trim(head.canonicals[0]) !== trim(expectedUrl)) fail(path, `canonical ${head.canonicals.join(" ")} != ${expectedUrl}`);
  const ogTitle = one("og:title")[0] ?? "", ogDescription = one("og:description")[0] ?? "";
  if (!ogTitle) fail(path, "no og:title");
  if (!ogDescription) fail(path, "no og:description");
  // The tags existing proves nothing: a page without an Open Graph block of its own inherits
  // the site's. Only the home page shares as the site, and it has to keep doing exactly that.
  if (englishPath === "/") {
    if (ogTitle !== site.title) fail(path, `og:title "${ogTitle}" is not the site's "${site.title}"`);
    if (ogDescription !== site.description) fail(path, `og:description "${ogDescription}" is not the site's`);
  } else {
    if (ogTitle === site.title) fail(path, `og:title is the site's "${site.title}", not the page's own`);
    if (ogDescription === site.description) fail(path, "og:description is the site's, not the page's own");
  }
  if (one("twitter:title")[0] !== ogTitle) fail(path, `twitter:title "${one("twitter:title")[0]}" != og:title "${ogTitle}"`);
  if (one("twitter:description")[0] !== ogDescription) fail(path, "twitter:description != og:description");
  if (one("og:type")[0] !== "website") fail(path, `og:type ${one("og:type")[0]}`);
  if (one("og:site_name")[0] !== "Countrivo") fail(path, `og:site_name ${one("og:site_name")[0]}`);
  if (trim(one("og:url")[0] ?? "") !== trim(expectedUrl)) fail(path, `og:url ${one("og:url")[0]} != ${expectedUrl}`);
  const ogImages = one("og:image");
  let imagePath = "";
  if (ogImages.length !== 1) fail(path, `${ogImages.length} og:image`);
  else {
    const image = new URL(ogImages[0]);
    if (image.origin !== SITE) fail(path, `og:image on ${image.origin}`);
    imagePath = `${image.pathname}${image.search}`;
    images.set(imagePath, [...(images.get(imagePath) ?? []), path]);
    const twitter = one("twitter:image")[0];
    if (!twitter || new URL(twitter).pathname !== image.pathname) fail(path, `twitter:image ${twitter} != og:image`);
  }
  if (one("og:image:width")[0] !== "1200" || one("og:image:height")[0] !== "630") fail(path, "og:image is not 1200x630");
  if (one("og:image:type")[0] !== "image/png") fail(path, `og:image:type ${one("og:image:type")[0]}`);
  if (!one("og:image:alt")[0]) fail(path, "no og:image:alt");
  if (one("twitter:card")[0] !== "summary_large_image") fail(path, `twitter:card ${one("twitter:card")[0]}`);
  const noindex = one("robots").some((value) => value.includes("noindex"));
  if (noindex !== Boolean(opts.noindex)) fail(path, opts.noindex ? "should be noindex" : "is noindex");

  const nodes = jsonLdNodes(html, path);
  const types = new Set(nodes.flatMap(typesOf));
  for (const type of ["WebSite", "Organization", ...familyTypes(englishPath)]) if (!types.has(type)) fail(path, `JSON-LD lacks ${type}`);
  if (/^\/countries\/[^/]+$/.test(englishPath) && Number(types.has("Country")) + Number(types.has("Place")) !== 1) fail(path, "JSON-LD needs exactly one of Country, Place");
  const crumbs = nodes.find((node) => typesOf(node).includes("BreadcrumbList"));
  if (crumbs) {
    const items = Array.isArray(crumbs.itemListElement) ? crumbs.itemListElement.filter(isRecord) : [];
    const last = items.at(-1)?.item;
    if (typeof last !== "string" || trim(last) !== trim(expectedUrl)) fail(path, `last breadcrumb ${String(last)} != ${expectedUrl}`);
  }
  // Structured data speaks the page's language: a node that names one names this one.
  for (const node of nodes) if (typeof node.inLanguage === "string" && node.inLanguage !== locale && !typesOf(node).includes("WebSite")) fail(path, `${typesOf(node).join("/")} says inLanguage ${node.inLanguage}`);
  const webPages = nodes.filter((node) => typesOf(node).includes("WebPage"));
  if (webPages.length > 1) fail(path, `${webPages.length} WebPage nodes`);
  if (webPages[0] && trim(String(webPages[0].url)) !== trim(expectedUrl)) fail(path, `WebPage url ${String(webPages[0].url)} != ${expectedUrl}`);
  if (lastmod) {
    for (const node of nodes.filter((n) => typesOf(n).some((t) => t === "WebPage" || t === "VideoGame"))) {
      if (typeof node.dateModified === "string" && new Date(node.dateModified).getTime() !== new Date(lastmod).getTime()) fail(path, `dateModified ${node.dateModified} != sitemap ${lastmod}`);
    }
  }
  rows.push({ path, title: head.titles[0] ?? "", description: one("description")[0] ?? "", ogTitle, ogDescription, canonical: head.canonicals[0] ?? "", image: imagePath, types: [...types].sort(), bytes: html.length });
  return html;
}

const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

async function main() {
  // 0. The site's own social text, read from an address that does not exist: such a page has
  // nothing but the root layout's block. It also tells which build the server is serving.
  const nowhere = await get("/no-such-page-check-seo-metadata");
  const nowhereHtml = await nowhere.text();
  if (nowhere.status !== 404) fail("/no-such-page-check-seo-metadata", `status ${nowhere.status}, expected 404`);
  const rootHead = readHead(nowhereHtml);
  sites.en.title = rootHead.metas.get("og:title")?.[0] ?? "";
  sites.en.description = rootHead.metas.get("og:description")?.[0] ?? "";
  if (!sites.en.title || !sites.en.description) fail("/no-such-page-check-seo-metadata", "the root layout has no social title and description to compare with");
  if (rootHead.lang !== "en") fail("/no-such-page-check-seo-metadata", `<html lang="${rootHead.lang}">`);
  // The same for German: an unknown address under /de is the German 404 in a German document.
  const germanNowhere = await get("/de/no-such-page-check-seo-metadata");
  const germanNowhereHtml = await germanNowhere.text();
  const germanHead = readHead(germanNowhereHtml);
  if (germanNowhere.status !== 404) fail("/de/no-such-page-check-seo-metadata", `status ${germanNowhere.status}, expected 404`);
  // A 404 raised by notFound() inside a rendered route (the German catch-all, an unknown game)
  // leaves Next's renderer as an error shell that the browser fills in: the status and noindex
  // are in the response, the words arrive in the payload. So the German words and noindex are
  // held here, not `<html lang>`, which that shell does not carry.
  if (!germanNowhereHtml.includes("Hier liegt kein Land.")) fail("/de/no-such-page-check-seo-metadata", "the German 404 does not carry its German words");
  if (nowhereHtml.includes("Hier liegt kein Land.") || !nowhereHtml.includes("No country at this address.")) fail("/no-such-page-check-seo-metadata", "the English 404 does not carry its English words");
  if (!(germanHead.metas.get("robots") ?? []).some((value) => value.includes("noindex"))) fail("/de/no-such-page-check-seo-metadata", "the German 404 is not noindex");
  sites.de.title = germanHead.metas.get("og:title")?.[0] ?? "";
  sites.de.description = germanHead.metas.get("og:description")?.[0] ?? "";
  if (!sites.de.title || !sites.de.description) fail("/de/no-such-page-check-seo-metadata", "the German layout has no social title and description to compare with");
  if (sites.de.title === sites.en.title || sites.de.description === sites.en.description) fail("/de/no-such-page-check-seo-metadata", "the German layout shares with the English text");

  // 1. robots.txt names the five sitemaps; read them from the local base.
  const robots = await (await get("/robots.txt")).text();
  const maps = [...robots.matchAll(/^Sitemap:\s*(\S+)/gim)].map((m) => new URL(m[1]).pathname);
  if (maps.length !== 5) fail("/robots.txt", `${maps.length} sitemaps, expected 5`);
  const urls: { loc: string; lastmod: string | null }[] = [];
  for (const map of maps) {
    const xml = await (await get(map)).text();
    const found = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({ loc: decode(/<loc>([^<]+)<\/loc>/.exec(m[1])?.[1] ?? ""), lastmod: /<lastmod>([^<]+)<\/lastmod>/.exec(m[1])?.[1] ?? null, alternates: new Map([...m[1].matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((link) => [link[1], decode(link[2])])) }));
    if (!found.length) fail(map, "no URLs");
    for (const entry of found) sitemapAlternates.set(trim(entry.loc), entry.alternates);
    urls.push(...found);
  }
  if (urls.length < 300) fail("sitemaps", `${urls.length} URLs, expected at least 300`);
  // Every page with a German twin is listed in both languages with one date, and no German address stands alone.
  const dates = new Map(urls.map((entry) => [trim(entry.loc), entry.lastmod]));
  for (const { loc, lastmod } of urls) {
    const { locale, path } = splitLocale(new URL(loc).pathname);
    const twin = locale === "de" ? `${SITE}${path === "/" ? "" : path}` : hasGerman(path) ? `${SITE}${localePath("de", path)}` : null;
    if (locale === "de" && !hasGerman(path)) fail(new URL(loc).pathname, "a German address for a page that exists in English only");
    if (twin && !dates.has(trim(twin))) fail(new URL(loc).pathname, `its other language ${twin} is not in the sitemaps`);
    else if (twin && dates.get(trim(twin)) !== lastmod) fail(new URL(loc).pathname, "the two languages carry different dates");
  }
  if (!urls.some((entry) => new URL(entry.loc).pathname.startsWith("/de/games/"))) fail("sitemaps", "no German game page is listed");

  // 2. Every sitemap page.
  await pool(urls, async ({ loc, lastmod }) => {
    const path = new URL(loc).pathname;
    try { await checkPage(path, loc, lastmod); } catch (error) { fail(path, String(error)); }
  });
  const sitemapCount = rows.length;
  // A slug in another case is no page either. A case-insensitive disk maps its card onto the
  // real card's file, so a route that drew anything for it would replace that card inside the
  // build. Asked for here, well before step 7 compares the file with the card that was served.
  const japanCard = [...images.keys()].find((image) => (images.get(image) ?? []).includes("/countries/japan"));
  if (!japanCard) fail("/countries/japan", "names no card");
  else await (await get(japanCard.replace("/japan/", "/JAPAN/"))).arrayBuffer();

  // 5. Pages outside the sitemaps.
  const extra = ["/sources", "/imprint", "/privacy", "/terms", "/support", "/de/imprint", "/de/privacy", "/de/terms", "/de/support"].filter((path) => !dates.has(`${SITE}${path}`));
  await pool(extra, async (path) => { await checkPage(path, `${SITE}${path}`, null); });
  await checkPage("/credits", `${SITE}/credits`, null, { noindex: true });
  // The feedback board is a list of anonymous visitor ideas: no page for a search result, in either language.
  for (const path of ["/feedback", "/de/feedback"]) {
    if (dates.has(`${SITE}${path}`)) fail(path, "a noindex page stands in a sitemap");
    await checkPage(path, `${SITE}${path}`, null, { noindex: true });
  }
  // The archive stands in a sitemap since 24 December 2026: then step 2 has checked its head, and only its body is read here.
  const archive = rows.some((row) => row.path === "/archive") ? await (await get("/archive")).text() : await checkPage("/archive", `${SITE}/archive`, null);
  const archives = [...new Set([...archive.matchAll(/href="(\/games\/[^/"]+\/archive)"/g)].map((m) => m[1]))];
  if (archives.length < 7) fail("/archive", `${archives.length} game archive links, expected 7`);
  for (const path of archives) {
    await checkPage(path, `${SITE}${path}`, null);
    const row = rows.find((r) => r.path === path);
    const slug = path.split("/")[2];
    if (!row) continue;
    if (!row.title.startsWith("Past ") || !row.title.endsWith(" boards | Countrivo")) fail(path, `title ${row.title}`);
    // 23 December 2026: the game page lives in another route group than its archive, so the archive hands the
    // game's card on from a file of its own (a re-export of the game's opengraph-image, prerendered like it).
    if (!row.image.startsWith(`/games/${slug}/archive/opengraph-image-`) && !row.image.startsWith(`/games/${slug}/opengraph-image-`)) fail(path, `og:image ${row.image} is not the game's card`);
    const cardSource = readFileSync(join(process.cwd(), "src/app/(en)/(app)/games/[slug]/archive/opengraph-image.tsx"), "utf8");
    if (row.image.startsWith(`/games/${slug}/archive/`) && !/export \{ default, alt, size, contentType, generateStaticParams \} from "@\/app\/\(en\)\/\(play\)\/games\/\[slug\]\/opengraph-image";/.test(cardSource)) fail(path, "the archive's card is not the game's own card handed on");
  }

  // 3. No duplicate titles or descriptions, in the page head and in the share preview.
  for (const field of ["title", "description", "ogTitle", "ogDescription"] as const) {
    const seen = new Map<string, string>();
    for (const row of rows) {
      const other = seen.get(row[field]);
      if (other) fail(row.path, `same ${field} as ${other}`);
      else seen.set(row[field], row.path);
    }
  }

  // 4. Every distinct image: 200, PNG, 1200x630, 10 KB to 1 MB, answered from the prerender;
  // tailored pages never show the site card.
  const hashes = new Map<string, string>();
  await pool([...images.keys()], async (image) => {
    const response = await get(image);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (response.status !== 200) { fail(image, `status ${response.status}`); return; }
    if (response.headers.get("content-type") !== "image/png") fail(image, `content-type ${response.headers.get("content-type")}`);
    // A card that is drawn when it is asked for costs a render per preview fetch and can time a scraper out.
    if (response.headers.get("x-nextjs-cache") !== "HIT") fail(image, `x-nextjs-cache ${response.headers.get("x-nextjs-cache")}: the card is drawn on request, not prerendered`);
    if (!isPng(bytes)) { fail(image, "not a PNG"); return; }
    const png = readPng(bytes);
    if (png.width !== 1200 || png.height !== 630) fail(image, `${png.width}x${png.height}`);
    if (bytes.length < 10_000 || bytes.length > 1_000_000) fail(image, `${bytes.length} bytes`);
    hashes.set(image, sha(bytes));
    const page = (images.get(image) ?? [])[0];
    if (page === "/countries/japan") {
      const red = png.pixel(997, 167), white = png.pixel(920, 110);
      if (!(red[0] > 150 && red[1] < 60 && red[2] < 90)) fail(image, `Japan's flag centre is ${red.join(",")}, not red`);
      if (!white.every((channel) => channel >= 253)) fail(image, `Japan's flag field is ${white.join(",")}, not white`);
    }
    imageBytes.set(image, bytes.length);
  });
  const siteCard = [...images.keys()].find((image) => image.startsWith("/opengraph-image"));
  const siteHash = siteCard ? hashes.get(siteCard) : undefined;
  if (!siteHash) fail("/opengraph-image", "no page names the site card");
  // The German side has a site card of its own, in German words: a link to /de must not unfurl in English.
  const germanCard = [...images.keys()].find((image) => image.startsWith("/de/opengraph-image"));
  const germanHash = germanCard ? hashes.get(germanCard) : undefined;
  if (!germanHash) fail("/de/opengraph-image", "no German page names the German site card");
  else if (germanHash === siteHash) fail("/de/opengraph-image", "the German site card is the English one");
  for (const row of rows) {
    const { locale, path: plain } = splitLocale(row.path);
    if (TAILORED.test(plain) && (hashes.get(row.image) === siteHash || hashes.get(row.image) === germanHash)) fail(row.path, "shows the site card instead of its own");
    if (locale === "de" && !row.image.startsWith("/de/")) fail(row.path, `a German page shares an English card: ${row.image}`);
    if (locale === "en" && row.image.startsWith("/de/")) fail(row.path, `an English page shares a German card: ${row.image}`);
    if (plain === "/" && row.image.split("?")[0] !== (locale === "de" ? "/de/opengraph-image" : "/opengraph-image")) fail(row.path, `the home shares ${row.image}, not the site card of its language`);
  }

  // 4b. A card exists where its page does: an invented slug is a 404, not one more stored copy
  // of the site card.
  for (const family of ["countries", "categories", "lists", "quiz"]) {
    const real = [...images.keys()].find((image) => image.startsWith(`/${family}/`));
    if (!real) { fail(`/${family}`, "no page of this family names a card"); continue; }
    const invented = real.replace(/^\/[^/]+\/[^/]+\//, `/${family}/no-such-page-check-seo-metadata/`);
    const status = (await get(invented)).status;
    if (status !== 404) fail(invented, `status ${status}, expected 404 for a slug without a page`);
  }

  // 6. Archive weight: row art asks for small files, the default sizes string is gone.
  // 23 December 2026: the archive is a calendar now. Its rows are the games of the day it opens on
  // (`.arc-day li`, clay at 36 px) and its hero is the 56 px plate beside the heading.
  const dayList = /<section class="arc-day"[\s\S]*?<\/section>/.exec(archive)?.[0] ?? "";
  const rowMarkup = dayList.match(/<li data-game="[^"]+"[\s\S]*?<\/li>/g) ?? [];
  const archiveRows = rowMarkup.length;
  const small = (dayList.match(/sizes="36px"/g) ?? []).length;
  if (archiveRows < 7) fail("/archive", `${archiveRows} rows`);
  if (small < archiveRows) fail("/archive", `${small} images with sizes="36px" for ${archiveRows} rows`);
  // 24 December 2026: today's next game stands under the calendar with a 56 px object of its own, so the hero is
  // counted where it stands, and the page as a whole may hold that one more and no further.
  const archiveHead = /<header class="arc-head"[\s\S]*?<\/header>/.exec(archive)?.[0] ?? "";
  if ((archiveHead.match(/sizes="56px"/g) ?? []).length !== 1) fail("/archive", 'the hero is not sizes="56px"');
  if ((archive.match(/sizes="56px"/g) ?? []).length > 2) fail("/archive", 'more 56 px pictures than the hero and the next game');
  // The shared footer's clay keeps its own default; only the rows and the hero are this page's.
  if (rowMarkup.some((row) => row.includes("(min-width: 1024px) 200px, 120px"))) fail("/archive", "a row image still asks for the 200 px default");
  const vatican = await (await get("/countries/vatican-city")).text();
  if (!vatican.includes("0.49 square kilometers") || vatican.includes("covers 0 square")) fail("/countries/vatican-city", "the area answer still reads as 0");

  // 6b. Map weight. Both map pages carry the outlines in the first HTML, so a reader, a page
  // without scripts and a crawler get the whole map with the document. Until 23 December 2026
  // that cost 239 KB of path data twice, as markup and in the hydration payload (1,153,102 bytes
  // for /countries). Since then the map there is a client component over a thinned atlas
  // (scripts/build-page-atlas.mjs, 107 KB) that travels once, and the country index writes lean
  // rows: 423,427 bytes. /world-map-quiz became the quiz itself (590,517 bytes): its outlines are
  // the countries a round can ask for, and the links to every country stand in the list below it.
  // The ceilings sit a tenth above that, so a second copy of a map or the old rows do not come
  // back unnoticed.
  const mapCeilings: Record<string, number> = { "/countries": 466_000, "/world-map-quiz": 650_000 };
  const mapBytes: string[] = [];
  for (const [path, ceiling] of Object.entries(mapCeilings)) {
    const html = await (await get(path)).text();
    const bytes = Buffer.byteLength(html);
    mapBytes.push(`${path} ${bytes}`);
    if (bytes > ceiling) fail(path, `${bytes} bytes, over the ceiling of ${ceiling}`);
    const board = path === "/world-map-quiz";
    const map = html.match(board ? /<svg class="mq-map"[\s\S]*?<\/svg>/ : /<svg class="world-map"[\s\S]*?<\/svg>/)?.[0] ?? "";
    if (board) {
      const lands = new Set([...map.matchAll(/<path class="mq-land" data-iso="([A-Z]{3})"[^>]* d="M[^"]+"/g)].map((match) => match[1])).size;
      if (lands < 150) fail(path, `${lands} outlines of the board in the first HTML, expected at least 150`);
      const linked = new Set([...html.matchAll(/<a href="\/countries\/([a-z0-9-]+)"/g)].map((match) => match[1])).size;
      if (linked < 190) fail(path, `${linked} linked countries in the first HTML, expected at least 190`);
    } else {
      const outlines = (map.match(/<a href="\/countries\/[a-z0-9-]+" aria-label="[^"]+"><title>[^<]+<\/title><path d="M[^"]+"/g) ?? []).length;
      if (outlines < 190) fail(path, `${outlines} linked outlines in the first HTML, expected at least 190`);
    }
    if (/<use\b/.test(map)) fail(path, "an outline is a reference to another file instead of a shape in the page");
  }

  // 7. Build output: every card a page names is in the prerender manifest, 243 country cards
  // are on disk, and the flags travel with the country card route and with no other.
  const appDir = join(process.cwd(), ".next", "server", "app");
  const buildIdPath = join(process.cwd(), ".next", "BUILD_ID");
  const buildId = existsSync(buildIdPath) ? readFileSync(buildIdPath, "utf8").trim() : "";
  if (!buildId) fail(".next", "no production build in ./.next: run the check from the checkout the server was built in");
  else if (!nowhereHtml.includes(buildId)) fail(".next", `the server at ${BASE} does not serve the build in ./.next (${buildId}): build, restart, then run the check from that checkout`);
  else {
    const manifest: unknown = JSON.parse(readFileSync(join(process.cwd(), ".next", "prerender-manifest.json"), "utf8"));
    const prerendered = isRecord(manifest) && isRecord(manifest.routes) ? manifest.routes : {};
    for (const image of images.keys()) {
      const route = new URL(image, SITE).pathname;
      if (!(route in prerendered)) fail(image, "is not in the prerender manifest: the card would be drawn on every request");
    }
    const countryDir = join(appDir, "countries");
    const bodies = readdirSync(countryDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).filter((entry) => readdirSync(join(countryDir, entry.name)).some((file) => /^opengraph-image-.*\.body$/.test(file))).length;
    if (bodies !== 243) fail(".next", `${bodies} prerendered country cards, expected 243`);
    const traceDir = join(appDir, "(en)", "(seo)", "countries", "[slug]");
    const route = existsSync(traceDir) ? readdirSync(traceDir).find((entry) => entry.startsWith("opengraph-image-")) : undefined;
    const tracePath = route ? join(traceDir, route, "route.js.nft.json") : "";
    if (!tracePath || !existsSync(tracePath)) fail(".next", "no trace for the country card route");
    else {
      const trace: unknown = JSON.parse(readFileSync(tracePath, "utf8"));
      const files = isRecord(trace) && Array.isArray(trace.files) ? trace.files.filter((f): f is string => typeof f === "string") : [];
      const flags = files.filter((file) => /public\/flags\/[a-z]{2}\.svg$/.test(file)).length;
      if (flags < 243) fail(".next", `the country card trace lists ${flags} flags, not 243: add outputFileTracingIncludes { '/countries/*/opengraph-image-*': ['./public/flags/*.svg'] } to next.config.ts`);
      traceFlags = flags;
    }
    if (japanCard) {
      const stored = join(countryDir, "japan", `${new URL(japanCard, SITE).pathname.split("/").pop()}.body`);
      if (!existsSync(stored) || sha(readFileSync(stored)) !== hashes.get(japanCard)) fail(".next", "Japan's card in the build is not the card that was served: the request for /countries/JAPAN/... replaced it (rebuild before the next run)");
    }
    // Only the country card draws a flag. A card module that reads public/flags by a computed
    // path makes every route importing it carry all 243 files into its function.
    for (const trace of cardTraces(appDir)) {
      if (tracePath && trace === tracePath) continue;
      const parsed: unknown = JSON.parse(readFileSync(trace, "utf8"));
      const files = isRecord(parsed) && Array.isArray(parsed.files) ? parsed.files.filter((f): f is string => typeof f === "string") : [];
      const flags = files.filter((file) => /public\/flags\/[a-z]{2}\.svg$/.test(file)).length;
      if (flags > 0) fail(".next", `${trace.slice(appDir.length + 1)} lists ${flags} flag files although its card draws none`);
      otherTraces += 1;
    }
    if (otherTraces < 7) fail(".next", `${otherTraces} other card routes found, expected at least 7`);
  }

  if (REPORT) writeFileSync(REPORT, ["path\ttitle\ttitle length\tdescription length\tog:title\tcanonical\tog:image\timage bytes\tpage bytes\tjson-ld types", ...rows.sort((a, b) => a.path.localeCompare(b.path)).map((r) => [r.path, r.title, r.title.length, r.description.length, r.ogTitle, r.canonical, r.image, imageBytes.get(r.image) ?? "", r.bytes, r.types.join(",")].join("\t"))].join("\n") + "\n");
  if (germanPages < 16) fail("sitemaps", `${germanPages} German pages answered, expected the eleven games and the static pages at least`);
  for (const line of failures) console.log(line);
  console.log(`check-seo-metadata: ${rows.length} pages (${sitemapCount} from the sitemaps), ${germanPages} of them German, ${images.size} images all prerendered, archive ${archive.length} bytes for ${archiveRows} rows, map pages ${mapBytes.join(" and ")} bytes, ${traceFlags} flags traced by the country card and none by ${otherTraces} other card routes, ${failures.length} failures`);
  process.exit(failures.length ? 1 : 0);
}

/** The file traces of every share-card route under a build's app directory. */
function cardTraces(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory()) return [];
    const trace = join(dir, entry.name, "route.js.nft.json");
    return entry.name.startsWith("opengraph-image") && existsSync(trace) ? [trace] : cardTraces(join(dir, entry.name));
  });
}

const imageBytes = new Map<string, number>();
let traceFlags = 0;
let otherTraces = 0;
main().catch((error) => { console.error(error); process.exit(1); });
