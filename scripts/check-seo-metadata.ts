/**
 * Walks every sitemap URL of a LOCAL production server and checks what a search engine or a
 * link preview reads: title, description, canonical, Open Graph, the Twitter card, JSON-LD and
 * the share image itself (200, PNG, 1200x630, answered from the prerender). The social text
 * has to be the page's own: a page that falls back to the site's text fails, and the home
 * page, which shares as the site, fails when it stops doing so. GET only, never a play page.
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

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] ? args[at + 1] : fallback; };
const BASE = option("--base", "http://localhost:3290").replace(/\/$/, "");
const CONCURRENCY = Math.max(1, Number(option("--concurrency", "8")));
const REPORT = option("--report", "");
const SITE = "https://countrivo.com";
const UA = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const PLAY = /^\/games\/[^/]+\/play(?:[/.]|$)/;

if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) {
  console.error(`check-seo-metadata: refusing ${BASE}; only localhost or 127.0.0.1`);
  process.exit(2);
}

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
  return [];
}
const TAILORED = /^\/(countries|categories|lists|quiz)\/[^/]+$|^\/practice\/[^/]+$|^\/world-map-quiz$|^\/games-like-worldle$/;

interface PageRow { path: string; title: string; description: string; ogTitle: string; ogDescription: string; canonical: string; image: string; types: string[]; bytes: number }
const rows: PageRow[] = [];
const images = new Map<string, string[]>(); // image path with query -> pages
/** The social text of the root layout: what a page shows when it has no Open Graph block of its own. */
const site = { title: "", description: "" };

async function checkPage(path: string, expectedUrl: string, lastmod: string | null, opts: { noindex?: boolean } = {}): Promise<string> {
  const response = await get(path);
  const html = await response.text();
  if (response.status !== 200) { fail(path, `status ${response.status}`); return html; }
  if (!(response.headers.get("content-type") ?? "").startsWith("text/html")) fail(path, `content-type ${response.headers.get("content-type")}`);
  const head = readHead(html);
  const one = (key: string) => head.metas.get(key) ?? [];
  if (head.titles.length !== 1 || !head.titles[0]) fail(path, `${head.titles.length} titles`);
  if (one("description").length !== 1 || !one("description")[0]) fail(path, `${one("description").length} descriptions`);
  if (head.canonicals.length !== 1 || trim(head.canonicals[0]) !== trim(expectedUrl)) fail(path, `canonical ${head.canonicals.join(" ")} != ${expectedUrl}`);
  const ogTitle = one("og:title")[0] ?? "", ogDescription = one("og:description")[0] ?? "";
  if (!ogTitle) fail(path, "no og:title");
  if (!ogDescription) fail(path, "no og:description");
  // The tags existing proves nothing: a page without an Open Graph block of its own inherits
  // the site's. Only the home page shares as the site, and it has to keep doing exactly that.
  if (path === "/") {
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
  for (const type of ["WebSite", "Organization", ...familyTypes(path)]) if (!types.has(type)) fail(path, `JSON-LD lacks ${type}`);
  if (/^\/countries\/[^/]+$/.test(path) && Number(types.has("Country")) + Number(types.has("Place")) !== 1) fail(path, "JSON-LD needs exactly one of Country, Place");
  const crumbs = nodes.find((node) => typesOf(node).includes("BreadcrumbList"));
  if (crumbs) {
    const items = Array.isArray(crumbs.itemListElement) ? crumbs.itemListElement.filter(isRecord) : [];
    const last = items.at(-1)?.item;
    if (typeof last !== "string" || trim(last) !== trim(expectedUrl)) fail(path, `last breadcrumb ${String(last)} != ${expectedUrl}`);
  }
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
  site.title = rootHead.metas.get("og:title")?.[0] ?? "";
  site.description = rootHead.metas.get("og:description")?.[0] ?? "";
  if (!site.title || !site.description) fail("/no-such-page-check-seo-metadata", "the root layout has no social title and description to compare with");

  // 1. robots.txt names the five sitemaps; read them from the local base.
  const robots = await (await get("/robots.txt")).text();
  const maps = [...robots.matchAll(/^Sitemap:\s*(\S+)/gim)].map((m) => new URL(m[1]).pathname);
  if (maps.length !== 5) fail("/robots.txt", `${maps.length} sitemaps, expected 5`);
  const urls: { loc: string; lastmod: string | null }[] = [];
  for (const map of maps) {
    const xml = await (await get(map)).text();
    const found = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({ loc: decode(/<loc>([^<]+)<\/loc>/.exec(m[1])?.[1] ?? ""), lastmod: /<lastmod>([^<]+)<\/lastmod>/.exec(m[1])?.[1] ?? null }));
    if (!found.length) fail(map, "no URLs");
    urls.push(...found);
  }
  if (urls.length < 300) fail("sitemaps", `${urls.length} URLs, expected at least 300`);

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
  const extra = ["/about", "/sources", "/imprint", "/privacy", "/terms", "/support", "/feedback"];
  await pool(extra, async (path) => { await checkPage(path, `${SITE}${path}`, null); });
  await checkPage("/credits", `${SITE}/credits`, null, { noindex: true });
  const archive = await checkPage("/archive", `${SITE}/archive`, null);
  const archives = [...new Set([...archive.matchAll(/href="(\/games\/[^/"]+\/archive)"/g)].map((m) => m[1]))];
  if (archives.length < 7) fail("/archive", `${archives.length} game archive links, expected 7`);
  for (const path of archives) {
    await checkPage(path, `${SITE}${path}`, null);
    const row = rows.find((r) => r.path === path);
    const slug = path.split("/")[2];
    if (!row) continue;
    if (!row.title.startsWith("Past ") || !row.title.endsWith(" boards | Countrivo")) fail(path, `title ${row.title}`);
    if (!row.image.startsWith(`/games/${slug}/opengraph-image-`)) fail(path, `og:image ${row.image} is not the game's card`);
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
  for (const row of rows) if (TAILORED.test(row.path) && hashes.get(row.image) === siteHash) fail(row.path, "shows the site card instead of its own");

  // 4b. A card exists where its page does: an invented slug is a 404, not one more stored copy
  // of the site card.
  for (const family of ["countries", "categories", "lists", "quiz"]) {
    const real = [...images.keys()].find((image) => image.startsWith(`/${family}/`));
    if (!real) { fail(`/${family}`, "no page of this family names a card"); continue; }
    const invented = real.replace(/^\/[^/]+\/[^/]+\//, `/${family}/no-such-page-check-seo-metadata/`);
    const status = (await get(invented)).status;
    if (status !== 404) fail(invented, `status ${status}, expected 404 for a slug without a page`);
  }

  // 6. Archive weight: row art asks for 44 px files, the default sizes string is gone.
  const archiveRows = (archive.match(/class="archive-row"/g) ?? []).length;
  const small = (archive.match(/sizes="44px"/g) ?? []).length;
  if (archiveRows < 7) fail("/archive", `${archiveRows} rows`);
  if (small < archiveRows) fail("/archive", `${small} images with sizes="44px" for ${archiveRows} rows`);
  if ((archive.match(/sizes="88px"/g) ?? []).length !== 1) fail("/archive", 'the hero is not sizes="88px"');
  // The shared footer's clay keeps its own default; only the rows and the hero are this page's.
  const rowMarkup = archive.match(/<a class="archive-row"[\s\S]*?<\/a>/g) ?? [];
  if (rowMarkup.some((row) => row.includes("(min-width: 1024px) 200px, 120px"))) fail("/archive", "a row image still asks for the 200 px default");
  const vatican = await (await get("/countries/vatican-city")).text();
  if (!vatican.includes("0.49 square kilometers") || vatican.includes("covers 0 square")) fail("/countries/vatican-city", "the area answer still reads as 0");

  // 6b. Map weight. Both map pages carry the outlines in the first HTML, so a reader, a page
  // without scripts and a crawler get the whole map with the document. That is the known cost
  // of these two pages: 239 KB of path data that reaches the browser twice, as markup and in
  // the hydration payload (1,153,102 and 629,187 bytes on 21 December 2026). The ceilings sit a
  // tenth above that, so a third copy or a second map does not arrive unnoticed.
  const mapCeilings: Record<string, number> = { "/countries": 1_270_000, "/world-map-quiz": 700_000 };
  const mapBytes: string[] = [];
  for (const [path, ceiling] of Object.entries(mapCeilings)) {
    const html = await (await get(path)).text();
    const bytes = Buffer.byteLength(html);
    mapBytes.push(`${path} ${bytes}`);
    if (bytes > ceiling) fail(path, `${bytes} bytes, over the ceiling of ${ceiling}`);
    const map = html.match(/<svg class="world-map"[\s\S]*?<\/svg>/)?.[0] ?? "";
    const outlines = (map.match(/<a href="\/countries\/[a-z0-9-]+" aria-label="[^"]+"><title>[^<]+<\/title><path d="M[^"]+"/g) ?? []).length;
    if (outlines < 190) fail(path, `${outlines} linked outlines in the first HTML, expected at least 190`);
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
    const traceDir = join(appDir, "(seo)", "countries", "[slug]");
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
  for (const line of failures) console.log(line);
  console.log(`check-seo-metadata: ${rows.length} pages (${sitemapCount} from the sitemaps), ${images.size} images all prerendered, archive ${archive.length} bytes for ${archiveRows} rows, map pages ${mapBytes.join(" and ")} bytes, ${traceFlags} flags traced by the country card and none by ${otherTraces} other card routes, ${failures.length} failures`);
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
