import { Link } from "@/ui/link";
import { Flag } from "@/ui/flag";
import { getAllCountries, getCountryByIso3 } from "@/lib/data/countries";
import { getTodayDateKey } from "@/lib/daily-seed";
import { archivedBoardIfReadable } from "@/server/board-snapshots";
import { personName } from "@/lib/game-logic/country-draft/german";
import { cssHex, cssRgb, unpackRgb } from "@/lib/game-logic/flag-mixer/colour";
import { isHoLStat, lineValue } from "@/lib/game-logic/higher-or-lower/stats";
import { formatArea } from "@/lib/game-logic/size-up/rules";
import { statName } from "@/content/stats";
import { countryName } from "@/i18n/countries";
import { keepUnits } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import { boardDate } from "@/ui/result-format";

/**
 * Yesterday's answers of one game, below its board. The board of a day closes at midnight in Berlin,
 * so its frozen solution is public from then on. Read from the snapshot, never from a seed; a
 * snapshot that cannot be read leaves the block out for this request. Names and figures are put
 * into the reader's language here: a snapshot keeps English, because one board serves both.
 */

interface Row {
  /** A flag to draw before the name. */
  iso2?: string;
  name: string;
  /** The value beside the name: an area, a figure, a shade in writing. */
  value?: string;
  /** Flag Mixer: the shade itself, `rgb(206, 17, 38)`. */
  shade?: string;
}

interface Answers {
  /** What the rows are: `Population`, `Best cabinet`. */
  label?: string;
  rows: Row[];
}

const TEXT: Localized<{
  title: string; note: (date: string) => string; none: string; open: string; openLabel: (game: string) => string;
  answer: string; places: string; flags: string; cabinet: string; sizes: string; shades: string; whole: string;
}> = {
  en: {
    title: "Yesterday’s answers", note: date => `${date}. That day is closed, so its answers are open.`,
    none: "No closed day yet. Come back tomorrow for today’s answers.", open: "See the whole day", openLabel: game => `Open yesterday’s ${game}`,
    answer: "The country was", places: "The five countries", flags: "The first flags", cabinet: "The best cabinet", sizes: "True sizes", shades: "True shades", whole: "Open the day to see every answer.",
  },
  de: {
    title: "Die Lösung von gestern", note: date => `${date}. Der Tag ist vorbei, die Lösung ist offen.`,
    none: "Noch kein abgeschlossener Tag. Morgen steht hier die Lösung von heute.", open: "Den ganzen Tag ansehen", openLabel: game => `${game} von gestern öffnen`,
    answer: "Gesucht war", places: "Die fünf Länder", flags: "Die ersten Flaggen", cabinet: "Das beste Kabinett", sizes: "Wahre Größen", shades: "Die echten Töne", whole: "Öffne den Tag, um jede Lösung zu sehen.",
  },
};

const COLOURS_DE: Readonly<Record<string, string>> = { red: "Rot", orange: "Orange", yellow: "Gelb", green: "Grün", blue: "Blau" };

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(record) : []);
const text = (value: unknown): string | undefined => (typeof value === "string" && value ? value : undefined);

/** An area as Size Up writes it in English (`357,114 km²`, `1.24 million km²`), in German. Statistics come in German from `lineValue`. */
function germanFigure(figure: string): string {
  return figure
    .replace(/(\d),(?=\d{3}\b)/g, "$1\u2009")
    .replace(/(\d)\.(?=\d)/g, "$1,")
    .replace(/\u2009/g, ".")
    .replace(/^\$(.+)$/, "$1\u00a0$")
    .replace(/\btrillion\b/, "Bio.")
    .replace(/\bbillion\b/, "Mrd.")
    .replace(/\bmillion\b/, "Mio.")
    .replace(/\byears\b/, "Jahre")
    .replace(/\bbirths per woman\b/, "Geburten pro Frau");
}

/** A country as a row: by code where the snapshot has one, by its English name otherwise. */
function countryRow(locale: Locale, source: { iso3?: string; name?: string }): Row | null {
  const country = source.iso3 ? getCountryByIso3(source.iso3) : getAllCountries().find(item => item.displayName === source.name || item.name === source.name);
  if (!country) return source.name ? { name: source.name } : null;
  return { iso2: country.iso2, name: countryName(locale, country.iso3, country.displayName) };
}

/** What a closed board answers, from its frozen solution, in one language. */
function gameAnswers(slug: string, solution: unknown, locale: Locale): Answers {
  const t = TEXT[locale];
  const figure = (value: string) => (locale === "de" ? germanFigure(value) : value);
  const whole: Answers = { label: t.whole, rows: [] };
  if (!record(solution)) return whole;
  const countries = (items: { iso3?: string; name?: string }[]): Row[] => items.flatMap(item => countryRow(locale, item) ?? []);

  if (slug === "geo-wordle") return { label: t.answer, rows: countries([{ iso3: text(solution.answerIso3) }]) };
  if (slug === "pinpoint") return { label: t.places, rows: countries(list(solution.countries).map(item => ({ iso3: text(item.iso3), name: text(item.name) }))) };
  if (slug === "flag-quiz" && solution.kind === "sprint") return { label: t.flags, rows: countries(list(solution.flags).slice(0, 10).map(item => ({ iso3: text(item.iso3) }))) };
  if (slug === "stat-guesser") {
    const rows = list(solution.rounds).flatMap((round): Row[] => {
      const country = record(round.country) ? countryRow(locale, { iso3: text(round.country.iso3), name: text(round.country.name) }) : null;
      const stat = text(round.stat);
      if (!country || !stat || !isHoLStat(stat) || typeof round.actualValue !== "number") return [];
      return [{ ...country, value: `${statName(stat, locale)} ${lineValue(stat, round.actualValue, locale)}` }];
    });
    return rows.length ? { rows } : whole;
  }
  if (record(solution.g)) {
    const game = solution.g;
    if (slug === "flag-quiz") return { label: t.flags, rows: countries(list(game.questions).map(item => (record(item.country) ? { iso3: text(item.country.iso3), name: text(item.country.displayName) } : {}))) };
    const stat = text(game.stat);
    if (slug === "higher-or-lower" && stat && isHoLStat(stat)) {
      const rows = list(game.chain).flatMap((item): Row[] => {
        const country = countryRow(locale, { iso3: text(item.iso3), name: text(item.name) });
        return country && typeof item.value === "number" ? [{ ...country, value: lineValue(stat, item.value, locale) }] : [];
      });
      if (rows.length) return { label: statName(stat, locale), rows };
    }
  }
  if (slug === "country-draft" && record(solution.board)) {
    const rounds = list(solution.board.rounds);
    const rows = list(solution.board.best).flatMap((pick): Row[] => {
      if (typeof pick.round !== "number" || typeof pick.countryIdx !== "number" || typeof pick.poolIdx !== "number") return [];
      const country = list(rounds[pick.round]?.countries)[pick.countryIdx];
      const dealt = list(country?.pool)[pick.poolIdx], name = text(dealt?.name), personSlug = text(dealt?.slug);
      // `Jeanne d’Arc` on the German page, as the game itself says it.
      const person = name && personSlug ? personName({ slug: personSlug, name }, locale) : name;
      const from = country ? countryRow(locale, { iso3: text(country.iso3), name: text(country.name) }) : null;
      return person ? [{ iso2: from?.iso2, name: person, value: from?.name }] : [];
    });
    if (rows.length) return { label: t.cabinet, rows };
  }
  if (slug === "size-up") {
    const rows = list(solution.rounds).flatMap((round): Row[] => {
      const target = record(round.target) ? round.target : null;
      const country = target ? countryRow(locale, { iso3: text(target.iso3), name: text(target.name) }) : null;
      return country && typeof target?.area === "number" ? [{ ...country, value: figure(formatArea(target.area)) }] : [];
    });
    if (rows.length) return { label: t.sizes, rows };
  }
  if (slug === "flag-mixer") {
    const rows = list(solution.rounds).flatMap((round): Row[] => {
      const packed = Array.isArray(round.palette) && typeof round.slot === "number" ? round.palette[round.slot] : undefined;
      const family = text(round.family);
      const country = countryRow(locale, { iso3: text(round.iso3), name: text(round.name) });
      if (!country || !family || typeof packed !== "number" || !Number.isInteger(packed) || packed < 0 || packed > 0xffffff) return [];
      const rgb = unpackRgb(packed);
      return [{ ...country, value: `${locale === "de" ? COLOURS_DE[family] ?? family : family} ${cssHex(rgb)}`, shade: cssRgb(rgb) }];
    });
    if (rows.length) return { label: t.shades, rows };
  }
  return whole;
}

export async function GameYesterday({ slug, title, locale }: { slug: string; title: string; locale: Locale }) {
  const t = TEXT[locale];
  const yesterday = new Date(`${getTodayDateKey()}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const day = yesterday.toISOString().slice(0, 10);
  const board = await archivedBoardIfReadable(slug, day);
  const answers = board ? gameAnswers(slug, board.solution, locale) : null;
  return <section className="ga-card ga-yesterday" aria-labelledby="ga-yesterday">
    <h3 id="ga-yesterday" className="t-h3">{t.title}</h3>
    {answers ? <>
      <p className="ga-note">{t.note(boardDate(day, locale))}</p>
      {answers.label ? <p className="ga-label">{answers.label}</p> : null}
      {answers.rows.length ? <ul className={answers.rows.length === 1 ? "ga-answers ga-answer-one" : "ga-answers"}>{answers.rows.map((row, index) => <li key={`${row.name}-${index}`}>
        {row.iso2 ? <Flag iso2={row.iso2} size={answers.rows.length === 1 ? "m" : "xs"} alt="" /> : null}
        <b>{row.name}</b>
        {row.value ? <span className="num">{row.shade ? <i className="ga-shade" style={{ backgroundColor: row.shade }} aria-hidden="true" /> : null}{keepUnits(row.value)}</span> : null}
      </li>)}</ul> : null}
      <Link className="ga-link" href={`/games/${slug}/play?mode=practice&date=${day}`} prefetch={false} aria-label={t.openLabel(title)}>{t.open}</Link>
    </> : <p className="ga-note">{t.none}</p>}
  </section>;
}
