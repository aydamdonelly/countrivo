// Every share picture address the site ever handed out still answers with a picture.
//
//   node --import tsx scripts/check-share-image-redirects.mjs
//
// Next serves the picture of a route that lies inside a route group as `opengraph-image-<suffix>`; the
// suffix is a hash of the folder of the route file (next/dist/lib/metadata/get-metadata-route.js). Move
// the file and the address changes, and every preview a chat, a directory or a search engine has stored
// shows nothing. This happened on 23 December 2026, when the routes moved under `(en)`.
//
// The check computes the suffix of every `opengraph-image.tsx` under src/app with Next's own hash and holds:
//  1. every picture redirect of next.config.ts ends on a picture address that exists today;
//  2. every address of the build before the rebuild (the folders are listed below, their suffixes are
//     computed, not copied) has a redirect, in one hop;
//  3. no redirect starts at an address that is a live picture (it would shadow it);
//  4. where a production build lies in .next, its route list names every destination too.
// Reads files only. A route file that moves again fails 1 and 4 until its line in next.config.ts follows,
// and its old folder belongs into BEFORE below.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import configModule from "../next.config.ts";

const require = createRequire(import.meta.url);
const { djb2Hash } = require("next/dist/shared/lib/hash");

// tsx hands a TypeScript default export over as the module or as its `default`, depending on how the file is loaded.
const nextConfig = typeof configModule.redirects === "function" ? configModule : configModule.default;

const APP = join(process.cwd(), "src/app");
const failures = [];
let checks = 0;
const ok = (condition, message) => { checks += 1; if (!condition) failures.push(message); };

/** `/(en)/(play)/games/[slug]` -> the address of its picture, `/games/:slug/opengraph-image-454gy4`. */
function pictureOf(folder) {
  const segments = folder.split("/").filter(Boolean);
  const grouped = segments.some((segment) => /^\(.*\)$/.test(segment) || segment.startsWith("@"));
  const suffix = grouped ? `-${djb2Hash(folder || "/").toString(36).slice(0, 6)}` : "";
  const path = segments.filter((segment) => !/^\(.*\)$/.test(segment) && !segment.startsWith("@")).map((segment) => segment.replace(/^\[(.+)\]$/, ":$1")).join("/");
  return `${path ? `/${path}` : ""}/opengraph-image${suffix}`;
}

function folders(dir, at = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? folders(join(dir, entry.name), `${at}/${entry.name}`) : entry.name === "opengraph-image.tsx" ? [at] : []);
}

/** The folders that held a picture route in the build that was live until 24 December 2026 (git: main at 1c3b67a). */
const BEFORE = [
  "/(seo)/games/[slug]", "/(app)/games/[slug]/run/[runId]", "/(app)/challenge/[token]", "/(seo)/quiz/[slug]", "/(seo)/countries/[slug]",
  "/(seo)/lists/[slug]", "/(seo)/categories/[slug]", "/(seo)/practice/europe-flags", "/(seo)/practice/urban-geography", "/(seo)/world-map-quiz", "/(seo)/games-like-worldle",
];

const live = new Set(folders(APP).map(pictureOf));
ok(live.size >= 16, `${live.size} picture routes under src/app, at least 16`);
ok(live.has("/opengraph-image") && live.has("/de/opengraph-image"), "the site has a picture in each language");

const redirects = (await nextConfig.redirects()).filter((rule) => /opengraph-image/.test(rule.source) || /opengraph-image/.test(rule.destination));
const pictures = redirects.filter((rule) => /opengraph-image/.test(rule.destination));
ok(pictures.length >= BEFORE.length, `${pictures.length} picture redirects, at least ${BEFORE.length}`);

// 1. A destination is a live picture. A destination with a fixed slug (`/games/geo-wordle/opengraph-image-…`) is matched by its pattern.
const patterns = [...live].map((address) => ({ address, test: new RegExp(`^${address.replace(/:[A-Za-z]+/g, "[^/]+")}$`) }));
for (const rule of pictures) {
  ok(patterns.some(({ address, test }) => address === rule.destination || test.test(rule.destination)), `${rule.source} leads to ${rule.destination}, which no route file serves today: its suffix in next.config.ts is out of date`);
  ok(rule.permanent === true || rule.statusCode === 301 || rule.statusCode === 308, `${rule.source} is not a permanent redirect`);
}

// 2. Every old address has its redirect, and it leads to the picture of the same page.
for (const folder of BEFORE) {
  const old = pictureOf(folder);
  const rule = redirects.find((candidate) => candidate.source === old);
  ok(rule, `${old} (the picture of ${folder} before the rebuild) has no redirect in next.config.ts`);
  if (!rule) continue;
  const page = (address) => address.replace(/\/opengraph-image.*$/, "");
  ok(page(rule.destination) === page(old), `${old} leads to the picture of another page: ${rule.destination}`);
  ok(live.has(rule.destination), `${old} leads to ${rule.destination}, which is not a picture of today`);
}

// 3. No redirect shadows a live picture.
for (const rule of redirects) ok(!live.has(rule.source), `${rule.source} is a live picture and a redirect at once`);

// 4. The build says the same, where there is one.
const manifest = join(process.cwd(), ".next/app-path-routes-manifest.json");
let built = "no production build to compare with";
if (existsSync(manifest)) {
  const routes = new Set(Object.values(JSON.parse(readFileSync(manifest, "utf8"))).filter((route) => route.includes("opengraph-image")).map((route) => route.replace(/\[([^\]]+)\]/g, ":$1")));
  for (const address of live) ok(routes.has(address), `the build serves no ${address}: the build is older than the route files, or Next names picture routes differently than this check computes`);
  for (const route of routes) ok(live.has(route), `the build serves ${route}, which this check did not compute`);
  built = `${routes.size} picture routes of the build agree`;
}

if (failures.length) { console.error(failures.map((failure) => `FAIL ${failure}`).join("\n")); console.error(`check-share-image-redirects: ${failures.length} of ${checks} checks failed`); process.exit(1); }
console.log(`check-share-image-redirects: ${checks} checks passed; ${live.size} picture routes, ${pictures.length} redirects, ${BEFORE.length} old addresses covered; ${built}`);
