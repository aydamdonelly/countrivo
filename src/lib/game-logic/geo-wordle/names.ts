// Pure country-name matching shared by GeoWordle guesses and the leaderboard flag picker.
// No data imports: callers bring their own pool, so a client sheet stays small.

const COUNTRY_ALIASES: Readonly<Record<string, readonly string[]>> = {
  ARE: ["UAE", "U A E", "Emirates", "VAE", "Emirate"],
  ATG: ["Antigua"],
  BHS: ["The Bahamas"],
  BIH: ["Bosnia Herzegovina", "Bosnia", "Bosnien"],
  BLR: ["Weißrussland", "Byelorussia"],
  BRN: ["Brunei Darussalam"],
  CIV: ["Côte d'Ivoire", "Cote d Ivoire"],
  COD: ["Democratic Republic of the Congo", "Democratic Republic of Congo", "DRC", "Congo Kinshasa", "Demokratische Republik Kongo", "Kongo Kinshasa", "Zaire"],
  COG: ["Republic of Congo", "Congo Brazzaville", "Kongo Brazzaville"],
  CPV: ["Cabo Verde", "Kapverden"],
  CZE: ["Czech Republic", "Tschechische Republik"],
  FSM: ["Federated States of Micronesia"],
  GBR: ["UK", "U K", "Great Britain", "Britain", "Großbritannien"],
  GMB: ["The Gambia"],
  KGZ: ["Kirgistan", "Kirghizia"],
  KOR: ["Republic of Korea"],
  LAO: ["Lao PDR", "Lao People's Democratic Republic"],
  MAC: ["Macao"],
  MDA: ["Republic of Moldova", "Moldawien"],
  MKD: ["Macedonia", "Mazedonien"],
  MMR: ["Burma", "Birma"],
  NLD: ["Holland", "The Netherlands"],
  PRK: ["DPRK", "Democratic People's Republic of Korea"],
  RUS: ["Russian Federation"],
  SWZ: ["Swaziland", "Swasiland"],
  TLS: ["East Timor", "Timor Leste"],
  TTO: ["Trinidad"],
  TUR: ["Türkiye"],
  TZA: ["United Republic of Tanzania"],
  USA: ["United States of America", "U S", "U S A", "Vereinigte Staaten", "Vereinigte Staaten von Amerika"],
  VAT: ["Vatican", "Holy See", "Vatikan"],
  VNM: ["Viet Nam"],
};

/** Share the same spelling rules between exact submission and suggestions. */
export function normalizeCountryInput(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

interface CountryNameSource {
  iso2: string;
  iso3: string;
  name: string;
  displayName?: string;
}

interface CountryMatchEntry<T> {
  item: T;
  keys: string[];
  words: string[];
}

/** `Österreich` typed without its dots: `Oesterreich`. */
function spelledOut(name: string): string {
  return name.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss");
}

/** Every spelling a country answers to: names, aliases, "St" for "Saint", "oe" for "ö", ISO codes, extras (its name in another language). */
export function countryMatchEntry<T extends CountryNameSource>(item: T, extra: readonly string[] = []): CountryMatchEntry<T> {
  const names = [item.name, item.displayName ?? item.name, ...(COUNTRY_ALIASES[item.iso3] ?? []), ...extra];
  const keys = [...new Set([
    ...names,
    ...names.filter((name) => name.startsWith("Saint ")).map((name) => name.replace(/^Saint /, "St ")),
    ...names.filter((name) => /[äöüÄÖÜß]/.test(name)).map(spelledOut),
    item.iso2,
    item.iso3,
  ].map(normalizeCountryInput).filter(Boolean))];
  return { item, keys, words: [...new Set(keys.flatMap((key) => key.split(" ")))] };
}

interface RankOptions<T> {
  excluded?: (item: T) => boolean;
  max?: number;
  /** "fallback" (GeoWordle): substring hits only when nothing starts with the text. "always": after them. */
  inside?: "fallback" | "always";
  /** The order within one rank (by name in the reader's language); without it the pool's own order stands. */
  order?: (a: T, b: T) => number;
}

/** Exact, then name prefix, then word prefix, then substring. */
export function rankCountryMatches<T>(input: string, pool: readonly CountryMatchEntry<T>[], { excluded, max = Infinity, inside = "fallback", order }: RankOptions<T> = {}): T[] {
  const needle = normalizeCountryInput(input);
  if (!needle) return [];
  const exact: T[] = [];
  const lead: T[] = [];
  const word: T[] = [];
  const within: T[] = [];
  for (const { item, keys, words } of pool) {
    if (excluded?.(item)) continue;
    if (keys.includes(needle)) exact.push(item);
    else if (keys.some((key) => key.startsWith(needle))) lead.push(item);
    else if (words.some((part) => part.startsWith(needle))) word.push(item);
    else if (keys.some((key) => key.includes(needle))) within.push(item);
  }
  if (order) for (const rank of [exact, lead, word, within]) rank.sort(order);
  const front = [...exact, ...lead, ...word];
  const ranked = inside === "always" ? [...front, ...within] : front.length > 0 ? front : within;
  return ranked.slice(0, max);
}
