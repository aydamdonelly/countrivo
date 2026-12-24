import { Link } from "@/ui/link";
import { getAllGames, getDailyGames } from "@/lib/data/games";
import { getCountryByIso3 } from "@/lib/data/countries";
import { getTodayDateKey } from "@/lib/daily-seed";
import { archivedBoardIfReadable } from "@/server/board-snapshots";
import { personName } from "@/lib/game-logic/country-draft/german";
import { cssHex, cssRgb, unpackRgb } from "@/lib/game-logic/flag-mixer/colour";
import { isHoLStat, lineValue, statMeta } from "@/lib/game-logic/higher-or-lower/stats";
import { formatArea } from "@/lib/game-logic/size-up/rules";
import { Flag } from "@/ui/flag";
import { boardDate } from "@/ui/result-format";
import { countryName } from "@/i18n/countries";
import { keepUnits } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import { statName } from "@/content/stats";
import "./home.css";
import { GameName } from "@/ui/game-name";

function record(value:unknown):value is Record<string,unknown> {
  return !!value&&typeof value==='object'&&!Array.isArray(value);
}
function rows(value:unknown):Record<string,unknown>[] {return Array.isArray(value)?value.filter(record):[];}
/** A country as a row of a solution carries it, in the reader's language where the row knows its code. */
function named(row:Record<string,unknown>,locale:Locale,key='name'):string {
  const name=typeof row[key]==='string'?row[key]:'';
  return name&&typeof row.iso3==='string'?countryName(locale,row.iso3,name):name;
}
function names(value:unknown,locale:Locale):string[] {return rows(value).map(r=>named(r,locale)).filter(Boolean);}

/** One shade of Flag Mixer: the flag, the colour that was asked for, and the shade itself as a chip and in writing. */
export interface AnswerShade {
  name: string;
  family: string;
  /** `rgb(206, 17, 38)`, for the chip. */
  colour: string;
  /** `#ce1126`, the same shade as text: it reads without the chip and can be looked up. */
  hex: string;
}

export interface Answer {
  /** A single answer country, shown with its flag (GeoWordle). */
  country?: { iso2: string; name: string };
  /** What the list is: `Population`, `Best cabinet`. */
  label?: string;
  items: string[];
  /** Flag Mixer: the shade of every flag. */
  shades?: AnswerShade[];
}

interface Words {
  section: string;
  note: (date: string) => string;
  none: string;
  explore: string;
  exploreLabel: (title: string) => string;
  open: string;
  answer: string;
  places: string;
  firstFlags: string;
  flags: string;
  cabinet: string;
  sizes: string;
  shades: string;
  family: Readonly<Record<string, string>>;
}

const TEXT: Localized<Words> = {
  en: {
    section: "Yesterday’s answers", note: date => `${date}. The games have closed, so the answers are open.`,
    none: "Answers appear here the day after a game. Come back tomorrow for today’s.",
    explore: "Explore", exploreLabel: title => `Explore yesterday’s ${title}`, open: "Open the board to see every answer.",
    answer: "The answer was", places: "Five places", firstFlags: "The first flags", flags: "The flags", cabinet: "Best cabinet", sizes: "True sizes", shades: "True shades",
    family: { red: "red", orange: "orange", yellow: "yellow", green: "green", blue: "blue" },
  },
  de: {
    section: "Die Antworten von gestern", note: date => `${date}. Die Spiele sind vorbei, die Antworten sind offen.`,
    none: "Die Antworten stehen hier am Tag nach dem Spiel. Die von heute kommen morgen.",
    explore: "Ansehen", exploreLabel: title => `${title} von gestern ansehen`, open: "Öffne das Spiel und sieh dir alle Antworten an.",
    answer: "Gesucht war", places: "Fünf Orte", firstFlags: "Die ersten Flaggen", flags: "Die Flaggen", cabinet: "Bestes Kabinett", sizes: "Wahre Größen", shades: "Die echten Töne",
    family: { red: "Rot", orange: "Orange", yellow: "Gelb", green: "Grün", blue: "Blau" },
  },
};

/** A figure as the engines write it (`5.52 million`, `357,114 km²`, `81.2%`), in German: `5,52 Mio.`, `357.114 km²`, `81,2 %`. */
export function germanFigure(text: string): string {
  return text
    .replace(/(\d)[.,](?=\d)/g, (mark) => mark.endsWith(",") ? `${mark[0]}.` : `${mark[0]},`)
    .replace(/\btrillion\b/, "Bio.").replace(/\bbillion\b/, "Mrd.").replace(/\bmillion\b/, "Mio.").replace(/\bthousand\b/, "Tsd.")
    .replace(/\byears\b/, "Jahre").replace(/\bbirths per woman\b/, "Geburten pro Frau").replace(/(\d)%/, "$1 %")
    .replace(/^\$(.*)$/, "$1 $");
}
const figure = (text: string, locale: Locale): string => locale === "de" ? germanFigure(text) : text;

function statLine(stat: unknown, value: unknown, locale: Locale): string | null {
  if (typeof stat !== 'string' || !isHoLStat(stat) || typeof value !== 'number') return null;
  return lineValue(stat, value, locale);
}
function statLabel(stat: unknown, locale: Locale): string | undefined {
  return typeof stat === 'string' && isHoLStat(stat) ? statName(stat, locale, statMeta(stat).label) : undefined;
}

/** What a closed board answers, from its frozen solution, in the reader's language. Exported for scripts/check-estimate-sessions.ts. */
export function answerSummary(slug:string,solution:unknown,locale:Locale='en'):Answer {
  const t=TEXT[locale];
  const explore:Answer={items:[],label:t.open};
  if(!record(solution))return explore;
  if(slug==='geo-wordle'&&typeof solution.answerIso3==='string'){
    const country=getCountryByIso3(solution.answerIso3);
    return country?{label:t.answer,country:{iso2:country.iso2,name:countryName(locale,country.iso3,country.displayName)},items:[]}:{label:t.answer,items:[solution.answerIso3]};
  }
  if(slug==='pinpoint')return {label:t.places,items:names(solution.countries,locale)};
  if(slug==='stat-guesser')return {items:rows(solution.rounds).flatMap(round=>{
    const country=record(round.country)?named(round.country,locale):'';
    const value=statLine(round.stat,round.actualValue,locale);
    const label=statLabel(round.stat,locale);
    return country&&value?[`${country}: ${label ? `${label} ` : ''}${value}`]:[];
  })};
  const flagName=(iso3:string)=>{const country=getCountryByIso3(iso3);return country?countryName(locale,iso3,country.displayName):iso3;};
  if(slug==='flag-quiz'&&solution.kind==='sprint')return {label:t.firstFlags,items:rows(solution.flags).slice(0,10).flatMap(flag=>typeof flag.iso3==='string'?[flagName(flag.iso3)]:[])};
  if(record(solution.g)) {
    if(slug==='flag-quiz')return {label:t.flags,items:rows(solution.g.questions).flatMap(q=>record(q.country)&&typeof q.country.displayName==='string'?[named(q.country,locale,'displayName')]:[])};
    if(slug==='higher-or-lower'){
      const stat=solution.g.stat;
      return {label:statLabel(stat,locale),items:rows(solution.g.chain).flatMap(c=>{const value=statLine(stat,c.value,locale);const name=named(c,locale);return name&&value?[`${name}: ${value}`]:[];})};
    }
  }
  if(slug==='country-draft'&&record(solution.board)) {
    const rounds=rows(solution.board.rounds);
    const cabinet=rows(solution.board.best).flatMap(pick=>{
      if(typeof pick.round!=='number'||typeof pick.countryIdx!=='number'||typeof pick.poolIdx!=='number')return[];
      const country=rows(rounds[pick.round]?.countries)[pick.countryIdx];
      const person=rows(country?.pool)[pick.poolIdx];
      return typeof person?.name==='string'?[typeof person.slug==='string'?personName({slug:person.slug,name:person.name},locale):person.name]:[];
    });
    if(cabinet.length)return {label:t.cabinet,items:cabinet};
  }
  // The two estimation games (22 December 2026): the frozen solution is the whole state, so the truth of each round is in it.
  if(slug==='size-up'){
    const sizes=rows(solution.rounds).flatMap(round=>record(round.target)&&typeof round.target.name==='string'&&typeof round.target.area==='number'?[`${named(round.target,locale)}: ${figure(formatArea(round.target.area),locale)}`]:[]);
    if(sizes.length)return {label:t.sizes,items:sizes};
  }
  // The answer of a Flag Mixer round is a shade, not the colour word the board asked with: the slot of the palette the round names.
  if(slug==='flag-mixer'){
    const shades=rows(solution.rounds).flatMap((round):AnswerShade[]=>{
      const packed=Array.isArray(round.palette)&&typeof round.slot==='number'?round.palette[round.slot]:undefined;
      if(typeof round.name!=='string'||typeof round.family!=='string'||typeof packed!=='number'||!Number.isInteger(packed)||packed<0||packed>0xffffff)return[];
      const rgb=unpackRgb(packed);
      return[{name:named(round,locale),family:t.family[round.family]??round.family,colour:cssRgb(rgb),hex:cssHex(rgb)}];
    });
    if(shades.length)return {label:t.shades,items:[],shades};
  }
  return explore;
}

/**
 * Yesterday's closed boards, one entry per game: readable values, the GeoWordle answer with its flag, and a
 * way to look at the board. The heading above it belongs to the page.
 */
export async function YesterdayAnswers({dateKey=getTodayDateKey(),slug,locale='en'}:{dateKey?:string;slug?:string;locale?:Locale}) {
  const t=TEXT[locale];
  const yesterday=new Date(`${dateKey}T12:00:00Z`);yesterday.setUTCDate(yesterday.getUTCDate()-1);
  const day=yesterday.toISOString().slice(0,10);
  const games=(slug?getAllGames():getDailyGames()).filter(g=>g.availableModes.includes('daily')&&(!slug||g.slug===slug));
  // A board that cannot be read is left out of the list for this request; the page does not fail for it.
  const boards=await Promise.all(games.map(async game=>({game,board:await archivedBoardIfReadable(game.slug,day)})));
  const available=boards.filter(({board})=>board!==null);
  return <section className="home-yesterday" aria-label={t.section}>
    {available.length?<><p className="yesterday-note">{t.note(boardDate(day,locale))}</p><ul className="yesterday-list">{available.map(({game,board})=>{const answer=answerSummary(game.slug,board?.solution,locale);return <li className="yesterday-answer" key={game.slug} data-game={game.slug}>
      <div className="yesterday-head"><span className="yesterday-dot" aria-hidden="true" /><h3><GameName>{game.title}</GameName></h3><Link href={`/games/${game.slug}/play?mode=practice&date=${day}`} prefetch={false} aria-label={t.exploreLabel(game.title)}>{t.explore}</Link></div>
      {answer.label?<p className="yesterday-label">{answer.label}</p>:null}
      {answer.country?<p className="yesterday-country"><Flag iso2={answer.country.iso2} size="m" alt="" /><b>{answer.country.name}</b></p>:null}
      {answer.items.length?<p className="yesterday-items">{keepUnits(answer.items.join(' · '))}</p>:null}
      {answer.shades?.length?<ul className="yesterday-shades">{answer.shades.map(shade=><li key={shade.name}><span>{shade.name}: {shade.family}</span><i className="yesterday-shade" style={{backgroundColor:shade.colour}} aria-hidden="true" /><span className="yesterday-hex num">{shade.hex}</span></li>)}</ul>:null}
    </li>;})}</ul></>:<p className="yesterday-note">{t.none}</p>}
  </section>;
}
