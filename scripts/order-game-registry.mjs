/*
 * The order of the games: on the table, in the chain of the day and for "next".
 * Run: node scripts/order-game-registry.mjs [--check]
 *
 * 24 December 2026, the owner's order, the one the site had before the rebuild: Country Draft opens the day,
 * GeoWordle follows, then Size Up and Flag Mixer, then the quick games. Do not reorder without asking.
 */
import { readFileSync, writeFileSync } from "node:fs";

const FILE = new URL("../src/data/game-registry.json", import.meta.url);
const ORDER = ["country-draft", "geo-wordle", "size-up", "flag-mixer", "higher-or-lower", "pinpoint", "stat-guesser", "blind-pick", "flag-quiz", "speed-flags", "capital-quiz"];

const text = readFileSync(FILE, "utf8");
const games = JSON.parse(text);
const missing = games.filter(game => !ORDER.includes(game.slug)).map(game => game.slug);
if (missing.length || games.length !== ORDER.length) {
  console.error(`order-game-registry: the order and the registry differ (${missing.join(", ") || `${games.length} games, ${ORDER.length} in the order`})`);
  process.exit(1);
}
const ordered = `${JSON.stringify(ORDER.map(slug => games.find(game => game.slug === slug)), null, 2)}\n`;
if (process.argv.includes("--check")) {
  const same = ordered.trimEnd() === text.trimEnd();
  console.log(same ? "order-game-registry: in order" : "order-game-registry: OUT OF ORDER, run the script");
  process.exit(same ? 0 : 1);
}
writeFileSync(FILE, ordered);
console.log(`order-game-registry: ${ORDER.join(" > ")}`);
