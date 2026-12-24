// How many clicks from the home page is every page a search engine is told about?
//
//   node scripts/check-click-depth.mjs [--base http://localhost:3290] [--max 3] [--report file.tsv]
//
// Reads the sitemaps robots.txt names, then walks the site breadth first from the home page of
// each language, following the plain links in the HTML a crawler gets (no script runs). Prints
// the depth of every sitemap address and fails when one cannot be reached or lies deeper than
// --max. A German page is measured from the German home. GET only, never a play page, and only
// against localhost: a walk of every page is a crawl.
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const option = (name, fallback) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] ? args[at + 1] : fallback; };
const BASE = option("--base", "http://localhost:3290").replace(/\/$/, "");
const MAX = Number(option("--max", "3"));
const REPORT = option("--report", "");
const SITE = "https://countrivo.com";
const SKIP = /^(?:\/de)?\/games\/[^/]+\/(?:play|run)(?:[/?]|$)|^\/(?:admin|api|_next)\b|\.(?:png|webp|svg|xml|txt|ico|json|webmanifest)$/;

if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) {
  console.error(`check-click-depth: refusing ${BASE}; only localhost or 127.0.0.1`);
  process.exit(2);
}

async function get(path) {
  const response = await fetch(new URL(path, BASE), { redirect: "manual", headers: { "user-agent": "countrivo-click-depth" }, signal: AbortSignal.timeout(60_000) });
  return { status: response.status, text: await response.text() };
}

const clean = path => (path.length > 1 ? path.replace(/\/$/, "") : path);

function links(html) {
  const found = new Set();
  // Links inside a <noscript> or a <template> are still links a crawler reads; script text is not markup.
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, "");
  for (const match of markup.matchAll(/<a\b[^>]*\bhref="([^"#?]+)[^"]*"/g)) {
    const href = match[1].replace(/&amp;/g, "&");
    const path = href.startsWith(SITE) ? href.slice(SITE.length) || "/" : href;
    if (path.startsWith("/") && !path.startsWith("//") && !SKIP.test(path)) found.add(clean(path));
  }
  return found;
}

const robots = (await get("/robots.txt")).text;
const maps = [...robots.matchAll(/^Sitemap:\s*(\S+)/gim)].map(m => new URL(m[1]).pathname);
const listed = new Set();
for (const map of maps) for (const m of (await get(map)).text.matchAll(/<loc>([^<]+)<\/loc>/g)) listed.add(clean(new URL(m[1]).pathname || "/"));

/** Breadth first from one home page; returns path -> { depth, from }. */
async function walk(home, belongs) {
  const seen = new Map([[home, { depth: 0, from: "" }]]);
  let frontier = [home];
  for (let depth = 0; frontier.length && depth < MAX + 2; depth += 1) {
    const next = [];
    let at = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (at < frontier.length) {
        const path = frontier[at++];
        let page;
        try { page = await get(path); } catch { continue; }
        if (page.status !== 200) { seen.get(path).status = page.status; continue; }
        for (const link of links(page.text)) {
          if (seen.has(link) || !belongs(link)) continue;
          seen.set(link, { depth: depth + 1, from: path });
          next.push(link);
        }
      }
    }));
    frontier = next;
  }
  return seen;
}

const isGerman = path => path === "/de" || path.startsWith("/de/");
const english = await walk("/", path => !isGerman(path));
const german = await walk("/de", isGerman);

const rows = [...listed].sort().map(path => {
  const hit = (isGerman(path) ? german : english).get(path);
  return { path, depth: hit ? hit.depth : null, from: hit?.from ?? "", status: hit?.status };
});
const histogram = new Map();
for (const row of rows) histogram.set(row.depth ?? "unreachable", (histogram.get(row.depth ?? "unreachable") ?? 0) + 1);
const failures = rows.filter(row => row.depth === null || row.depth > MAX || row.status);

if (REPORT) writeFileSync(REPORT, ["path\tdepth\treached from", ...rows.map(row => `${row.path}\t${row.depth ?? "unreachable"}\t${row.from}`)].join("\n") + "\n");
for (const row of failures) console.log(`FAIL ${row.path}: ${row.status ? `status ${row.status}` : row.depth === null ? "no chain of links from the home page" : `${row.depth} clicks, via ${row.from}`}`);
const also = [...english, ...german].filter(([path, hit]) => !listed.has(path) && hit.status && hit.status !== 200).map(([path, hit]) => `${path} (${hit.status}, linked from ${hit.from})`);
if (also.length) console.log(`Linked but not answering: ${also.slice(0, 20).join(", ")}${also.length > 20 ? ` and ${also.length - 20} more` : ""}`);
console.log(`check-click-depth: ${rows.length} sitemap addresses; ${[...histogram].sort().map(([depth, count]) => `${count} at ${depth === "unreachable" ? depth : `${depth} click${depth === 1 ? "" : "s"}`}`).join(", ")}; ${failures.length} failures (limit ${MAX})`);
process.exit(failures.length ? 1 : 0);
