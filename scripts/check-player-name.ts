/*
 * The rule for a name other people see (src/lib/player-name.ts, src/lib/blocked-names.ts), from both sides: what must
 * not stand on a leaderboard or in a party room, and real names that hold a blocked word by chance and must pass.
 * Pure. Run: node --import tsx scripts/check-player-name.ts
 */
import assert from "node:assert/strict";
import { countries } from "@/lib/data/public";
import { countryName } from "@/i18n/countries";
import { cleanPlayerName, playerNameProblem } from "@/lib/player-name";

let checks = 0;
const problem = (name: string) => playerNameProblem(cleanPlayerName(name));

/** Names of people, places and clubs. Each of them once tripped a filter somewhere. */
const REAL = [
  "Ishita", "Harshit", "Akshita", "Rakshit", "Nazir", "Nazim", "Nazia", "Nazira", "Dildora", "Siriporn", "Pornchai", "Slutsky", "Salopek", "Shittu", "Dick", "Dickson", "Jude", "Kike", "Titus", "Cassandra", "Assad",
  "Hancock", "Hitchcock", "Schwarzenegger", "Analena", "Annalena", "Sexton", "Thure", "Marsch", "Barsch", "Warschau", "Arsenal FC", "Essex", "Sussex", "Scunthorpe", "Penistone", "Badminton", "Niger", "Niger Fan", "Nigeria",
  "Montenegro", "Rio Negro", "Pakistan", "Mongolia", "Therapist", "Shiitake", "Youssef", "Dua", "Duc", "Du Pont", "Duygu", "Guestavo", "Gaston", "Gastón", "Gasthof", "Modest", "Modou", "Coonan",
  "José", "Zoë", "Müller", "Anne-Marie", "O'Neill", "D’Angelo", "Łukasz", "Søren", "Иван", "Наташа", "محمد", "李雷", "さくら", "Ada L.", "St. Moritz", "mapnerd_88", "Tom 1987", "KiwiGeo", "Player 7", "Mara", "Al",
];
/** What a filter is for, also doubled, written apart, with figures for letters, accents or capitals. */
const REFUSED = [
  "Hitler", "hitler88", "H1tler", "H i t l e r", "Heil Hitler", "Adolf_Hitler", "HITLER", "Hítler", "Nazi", "N4zi", "Neonazi", "Himmler", "Goebbels", "Sieg Heil", "1488", "Max 1488",
  "Hurensohn", "Hur3nsohn", "hurensöhn", "Hure", "Arschloch", "Arsch", "Wichser", "Wixxer", "Fotze", "Schlampe", "Scheiße", "Scheisse", "Missgeburt", "Spast", "Kanake", "Neger", "Ficken", "Ficker",
  "fuck", "Fuuuck", "F.u.c.k", "FuckYou", "shit", "5h1t", "shiiit", "bullshit", "cunt", "bitch", "Nigger", "n1gger", "nigga", "faggot", "Asshole", "BigAss", "pussy", "Porn", "rape", "retard", "whore",
  "Puta", "hijo de puta", "mierda", "vaffanculo", "kurwa", "Гитлер", "хуй",
  "Guest", "guest", "Gast", "GAST", "Guest 2", "You", "you", "Du", "Admin", "4dmin", "Moderator", "Countrivo", "Countrivo Team", "Support", "Anonymous", "spam.com", "www.spam.org", "win.xyz",
];
for (const name of REAL) { assert.equal(problem(name), null, `${name} is a name and passes`); checks += 1; }
for (const name of REFUSED) { assert.equal(problem(name), "other", `${name} is refused`); checks += 1; }
// On a geography site people take countries for names.
for (const country of countries) for (const name of [country.name, country.displayName, countryName("de", country.iso3, country.name)]) {
  if (!name || playerNameProblem(cleanPlayerName(name)) === "letters") continue;
  assert.equal(problem(name), null, `${name} is a country and passes`); checks += 1;
}
// A browser that leaves the field empty publishes under its own guest name; the database draws eight hex figures.
for (const name of ["guest-1a2b3c4d", "guest-12345678", "guest-deadbeef", "guest-a55a55a5", "guest-00000000"]) { assert.equal(problem(name), null, `${name} stays possible`); checks += 1; }
for (const name of ["", "a", "x".repeat(21), "a<b>", "a/b", "me@home", "😀😀", "a\u202eb"]) { assert.equal(problem(name), "letters", `${JSON.stringify(name)} is no name`); checks += 1; }
assert.equal(cleanPlayerName("  Ada \u00a0 Lovelace "), "Ada Lovelace"); checks += 1;
console.log(`player names: ${checks} checks passed (${REAL.length} real names, ${REFUSED.length} refused, every country in two languages).`);
