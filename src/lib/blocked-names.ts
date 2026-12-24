/*
 * The words no name on a leaderboard or in a party room may hold: slurs, the names of Nazi leaders, and the insults
 * people type into an empty field in English, German and a few neighbouring languages. It is a doorstep, not a
 * judge: the report button and the ban behind it take what gets past.
 *
 * Real names come first. Ishita, Harshit, Nazir, Dildora, Siriporn, Slutsky, Salopek, Dick, Jude, Schwarzenegger,
 * Niger and Montenegro must pass, so a word stands in ANYWHERE only when no innocent name contains it, and everything
 * else in WHOLE. scripts/check-player-name.ts holds both sides.
 */
const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");

/** `shit` as a pattern that also takes `shiiit`. A double letter must stay double, or `nigger` would find Niger. */
const stretched = (word: string): string => [...plain(word).matchAll(/(.)\1*/gu)].map(([run, letter]) => `${letter}{${[...run].length},}`).join("");

/** Blocked wherever they stand, also inside a longer word. */
const ANYWHERE = [
  "admin", "moderator", "countrivo",
  // English
  "fuck", "bullshit", "shithead", "shitface", "holyshit", "dipshit", "nigger", "nigga", "faggot", "cunt", "bitch", "asshole", "arsehole", "motherf", "cocksuck", "dickhead", "blowjob", "handjob", "pussy", "penis", "vagina", "wanker", "bastard", "whitepower", "pedophil", "paedophil", "childporn",
  // German
  "hurensohn", "hurentochter", "hurenkind", "arschloch", "arschgesicht", "arschgeige", "wichser", "wixer", "wixxer", "ficken", "ficker", "fickdich", "gefickt", "fotze", "schlampe", "missgeburt", "schwuchtel", "kanake", "kanacke", "zigeuner", "untermensch", "judensau", "judenschwein", "scheisse", "drecksau", "titten",
  // The Nazis and what they stand for
  "hitler", "himmler", "goebbels", "hermanngoering", "hermanngöring", "adolfeichmann", "siegheil", "auschwitz", "holocaust", "gaskammer", "binladen",
  // Neighbours
  "mierda", "pendejo", "hijodeputa", "encule", "stronzo", "vaffanculo", "kurwa", "blyat", "pizda", "caralho", "orospu", "siktir", "гитлер", "пизд", "блять",
].map(word => new RegExp(stretched(word), "u"));

/** Blocked only as a word of their own. */
const WHOLE = [
  "shit", "shitty", "ass", "arse", "tits", "cum", "anal", "sex", "sexy", "porn", "porno", "dildo", "slut", "sluts", "whore", "whores", "rape", "rapist", "retard", "fag", "fags", "homo", "coon", "chink", "gook", "spic", "paki", "kkk", "neger", "nazi", "nazis", "neonazi",
  "hure", "huren", "nutte", "arsch", "spast", "spasti", "mongo", "schwanz", "vergast",
  "puta", "puto", "maricon", "cabron", "putain", "merde", "connard", "salope", "cazzo", "хуй", "сука",
].map(word => new RegExp(`^${stretched(word)}$`, "u"));

/** As a whole name these would lie: they are what the pages call somebody without a name, the reader, and the house. */
const RESERVED = /^(?:guest|gast)\d{0,3}$|^(?:you|du|mod|support|system|official|anonymous|anonym|negro)$/;
/** An address is an advertisement. */
const ADDRESS = /^(?:https?|www)\b|[\p{L}\p{N}]\.(?:com|net|org|info|io|ru|xyz|app|gg|shop|link|site|online)\b/iu;
/** Innocent words that hold a blocked one by chance. They are taken out before the search. */
const INNOCENT = /scunthorpe|penistone|badminton/g;

const LETTER_OF: Readonly<Record<string, string>> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g" };

/** True when the name may not be shown to others. Expects a cleaned name (cleanPlayerName). */
export function isBlockedName(name: string): boolean {
  // "BigAss" is two words to whoever reads it.
  const words = name.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(plain);
  const joined = plain(name).replace(/[^\p{L}\p{N}]/gu, "");
  if (RESERVED.test(joined) || ADDRESS.test(name) || joined.includes("1488")) return true;
  // Figures that stand for letters: H1tler, 5hit.
  const spoken = joined.replace(/[01345789]/g, figure => LETTER_OF[figure] ?? figure);
  return [joined, spoken, ...words].some(word => WHOLE.some(spot => spot.test(word)))
    || [joined, spoken].some(text => { const rest = text.replace(INNOCENT, " "); return ANYWHERE.some(spot => spot.test(rest)); });
}
