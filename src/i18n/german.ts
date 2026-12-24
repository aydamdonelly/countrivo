/*
 * German sentences need more than a name: "neben den Niederlanden", "die Hauptstadt der Schweiz",
 * "im Iran". Most countries carry no article; the ones that do are listed here by article group.
 */

type GermanCase =
  /** die Schweiz, der Iran, Frankreich */
  | "nom"
  /** in die Schweiz, den Iran, Frankreich */
  | "acc"
  /** neben der Schweiz, dem Iran, Frankreich */
  | "dat"
  /** (die Hauptstadt) der Schweiz, des Iran, von Frankreich */
  | "of"
  /** in der Schweiz, im Iran, in Frankreich */
  | "in";

type Group = "f" | "m" | "n" | "pl";

const FEMININE = ["CHE", "TUR", "UKR", "SVK", "MNG", "CIV", "DOM", "COD", "COG", "CAF", "ESH", "VAT", "IMN"] as const;
const MASCULINE = ["IRN", "IRQ", "YEM", "LBN", "NER", "SEN", "SDN", "SSD", "TCD"] as const;
const NEUTER = ["GBR"] as const;
const PLURAL = ["NLD", "USA", "ARE", "PHL", "MDV", "SYC", "COM", "BHS", "SLB", "MHL", "FRO", "COK", "CYM", "FLK", "TCA", "VGB", "VIR", "MNP", "PCN", "CCK", "ALA", "BES"] as const;

const GROUPS = new Map<string, Group>([
  ...FEMININE.map(code => [code, "f"] as const),
  ...MASCULINE.map(code => [code, "m"] as const),
  ...NEUTER.map(code => [code, "n"] as const),
  ...PLURAL.map(code => [code, "pl"] as const),
]);

const ARTICLES: Readonly<Record<Group, Readonly<Record<GermanCase, string>>>> = {
  f: { nom: "die", acc: "die", dat: "der", of: "der", in: "in der" },
  m: { nom: "der", acc: "den", dat: "dem", of: "des", in: "im" },
  n: { nom: "das", acc: "das", dat: "dem", of: "des", in: "im" },
  pl: { nom: "die", acc: "die", dat: "den", of: "der", in: "in den" },
};

/** Names whose own words change with the case: `die Vereinigten Arabischen Emirate`, `der Niederlande`. */
const IRREGULAR: Readonly<Record<string, Partial<Record<GermanCase, string>>>> = {
  GBR: { nom: "das Vereinigte Königreich", acc: "das Vereinigte Königreich", dat: "dem Vereinigten Königreich", of: "des Vereinigten Königreichs", in: "im Vereinigten Königreich" },
  ARE: { nom: "die Vereinigten Arabischen Emirate", acc: "die Vereinigten Arabischen Emirate", dat: "den Vereinigten Arabischen Emiraten", of: "der Vereinigten Arabischen Emirate", in: "in den Vereinigten Arabischen Emiraten" },
  NLD: { dat: "den Niederlanden", in: "in den Niederlanden" },
  DOM: { dat: "der Dominikanischen Republik", of: "der Dominikanischen Republik", in: "in der Dominikanischen Republik" },
  CAF: { dat: "der Zentralafrikanischen Republik", of: "der Zentralafrikanischen Republik", in: "in der Zentralafrikanischen Republik" },
  VGB: { nom: "die Britischen Jungferninseln", acc: "die Britischen Jungferninseln", dat: "den Britischen Jungferninseln", of: "der Britischen Jungferninseln", in: "auf den Britischen Jungferninseln" },
  VIR: { nom: "die Amerikanischen Jungferninseln", acc: "die Amerikanischen Jungferninseln", dat: "den Amerikanischen Jungferninseln", of: "der Amerikanischen Jungferninseln", in: "auf den Amerikanischen Jungferninseln" },
  MNP: { nom: "die Nördlichen Marianen", acc: "die Nördlichen Marianen", dat: "den Nördlichen Marianen", of: "der Nördlichen Marianen", in: "auf den Nördlichen Marianen" },
  BES: { nom: "die Karibischen Niederlande", acc: "die Karibischen Niederlande", dat: "den Karibischen Niederlanden", of: "der Karibischen Niederlande", in: "in den Karibischen Niederlanden" },
};

/** Island states a German speaker is *on*, not *in*. */
const ON = new Set(["CUB", "MLT", "CYP", "JAM", "MUS", "BRB", "GRD", "DMA", "FJI", "TON", "NRU", "PLW", "CPV", "MDG", "BMU", "GRL", "MTQ", "GLP", "REU", "MYT", "ABW", "CUW", "GUM", "NIU", "JEY", "GGY", "IMN", "MDV", "SYC", "COM", "BHS", "SLB", "MHL", "FRO", "COK", "CYM", "FLK", "TCA", "PCN", "CCK", "ALA", "PHL", "KIR", "TUV", "WSM", "LCA"]);

/** `2,4-mal`: a word joiner after the hyphen, so no line ends with the number and the next begins with "mal". It draws nothing. */
export const MAL = "-\u2060mal";

/** `germanCountry("CHE", "Schweiz", "dat")` is `der Schweiz`; `germanCountry("FRA", "Frankreich", "of")` is `von Frankreich`. */
export function germanCountry(iso3: string, name: string, form: GermanCase): string {
  const own = IRREGULAR[iso3]?.[form];
  if (own) return own;
  const group = GROUPS.get(iso3);
  if (form === "in" && ON.has(iso3)) return group === "pl" ? `auf den ${name}` : group === "f" ? `auf der ${name}` : `auf ${name}`;
  if (!group) return form === "of" ? `von ${name}` : form === "in" ? `in ${name}` : name;
  return `${ARTICLES[group][form]} ${name}`;
}

/** A country whose verb is a plural one: `Das waren die Niederlande`. */
export function isPluralCountry(iso3: string): boolean {
  return GROUPS.get(iso3) === "pl";
}

/** The start of a sentence: `Die Schweiz`, `Frankreich`. */
export function sentenceStart(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
