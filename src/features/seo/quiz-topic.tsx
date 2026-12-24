import type { ReactNode } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { isQuizPublished, quizPath, quizStamp, quizWords, type QuizKind, type QuizScope, type QuizTopic } from '@/content/quiz-topics';
import { REGION_WORDS } from '@/content/quiz-regions';
import { CAPITAL_OVERRIDES } from '@/content/capitals';
import { gamePresentation } from '@/content/table';
import { openGameBoard } from '@/features/play/game-board';
import { openMapQuiz } from '@/features/quiz/map-board';
import { mapPool } from '@/features/quiz/map-geometry';
import { PlaySite } from '@/features/shell/site-frame';
import { capitalName } from '@/i18n/capitals';
import { countryName } from '@/i18n/countries';
import { joinAnd } from '@/i18n/format';
import { localePath, type Locale, type Localized } from '@/i18n/locale';
import { regionName } from '@/i18n/regions';
import { getTodayDateKey } from '@/lib/daily-seed';
import { quizFacts, relatedTopics, type CapitalRow, type QuizFacts } from '@/lib/data/quiz';
import { ROUNDS as CAPITAL_ROUNDS, OPTION_COUNT as CAPITAL_OPTIONS } from '@/lib/game-logic/capital-quiz/engine';
import { DOUBLE_FROM, FLAG_COUNT, MAX_POINTS, OPTION_COUNT as FLAG_OPTIONS } from '@/lib/game-logic/flag-quiz/engine';
import { PENALTY_SECONDS, SPRINT_OPTIONS, SPRINT_SECONDS } from '@/lib/game-logic/flag-quiz/sprint';
import { MAP_ROUNDS } from '@/lib/game-logic/map-quiz/engine';
import { dateModifiedFor } from '@/lib/seo/last-modified';
import type { Country } from '@/types/country';
import { Clay, gameClayFrame } from '@/ui/clay';
import { Flag } from '@/ui/flag';
import { ChevronRightIcon } from '@/ui/icons/chevron-right';
import { Link } from '@/ui/link';
import { PageMain } from '@/ui/page-main';
import { SiteFoot } from '@/ui/site-foot';
import { QaList } from '@/ui/qa-list';
import { breadcrumbList, faqPage, graph, jsonLdProps, webPage } from './breadcrumbs';
import './game-article.css';
import './quiz.css';

/** The game whose colour and clay object a kind of quiz wears. */
const KIND_GAME: Readonly<Record<QuizKind, string>> = { flags: 'flag-quiz', capitals: 'capital-quiz', map: 'pinpoint' };

/** The continent lists that exist, by scope. The world has none. */
const SCOPE_LIST: Readonly<Partial<Record<QuizScope, string>>> = {
  africa: 'countries-in-africa', americas: 'countries-in-americas', asia: 'countries-in-asia', europe: 'countries-in-europe', oceania: 'countries-in-oceania',
};

interface Words {
  questions: string;
  home: string;
  quizzes: string;
  closed: string;
  again: string;
  how: string;
  separate: string;
  lookalikes: string;
  factbook: string;
  allFlags: (n: number) => string;
  allCapitals: (n: number) => string;
  allCountries: (n: number) => string;
  flagKey: (world: boolean) => string;
  capitalKey: (world: boolean) => string;
  mapKey: (world: boolean) => string;
  country: string;
  capital: string;
  note: string;
  disputed: string;
  neverAsked: string;
  giveaway: string;
  caption: (group: string) => string;
  sources: string;
  same: (place: string) => string;
  other: Readonly<Record<QuizKind, string>>;
  kind: Readonly<Record<QuizKind, string>>;
  kindLine: Readonly<Record<QuizKind, string>>;
  list: (place: string) => string;
  listLine: string;
  all: string;
  allLine: string;
  dailies: string;
  dailiesLine: string;
  dailiesLink: string;
  stamp: (date: string) => string;
}

const TEXT: Localized<Words> = {
  en: {
    questions: 'Questions', home: 'Home', quizzes: 'Quizzes', closed: 'The quiz could not be opened just now.', again: 'Try again',
    how: 'How a round works', separate: 'Rounds here are practice. They never change a daily leaderboard.',
    lookalikes: 'Look-alike flags to tell apart', factbook: 'Family lines restate the flag notes of the CIA World Factbook.',
    allFlags: n => `The ${n} flags of this quiz`, allCapitals: n => `The ${n} countries of this quiz and their capitals`, allCountries: n => `The ${n} countries on this map`,
    flagKey: world => `The flags of the set, grouped by ${world ? 'continent' : 'subregion'}. Each name opens its country page with capital, neighbours and rankings.`,
    capitalKey: world => `Each country of the set with its capital, grouped by ${world ? 'continent' : 'subregion'}. A note marks the rows the quiz treats differently.`,
    mapKey: world => `Each country of the set with its capital, grouped by ${world ? 'continent' : 'subregion'}. Each name opens its country page with a map, neighbours and rankings.`,
    country: 'Country', capital: 'Capital', note: 'Note', disputed: 'Disputed', neverAsked: 'Never asked', giveaway: 'Not asked: the name gives it away',
    caption: group => `Countries and capitals in ${group}`, sources: 'Where the data comes from',
    same: place => `More of ${place}`, other: { flags: 'More flag quizzes', capitals: 'More capital quizzes', map: 'More map quizzes' },
    kind: { flags: 'Flags', capitals: 'Capitals', map: 'Map' },
    kindLine: { flags: 'Name the flag', capitals: 'Pick the capital', map: 'Find it on the map' },
    list: place => `Countries in ${place}`, listLine: 'The full list with population and area',
    all: 'All geography quizzes', allLine: 'Flags, capitals and maps by continent',
    dailies: 'Nine games a day', dailiesLine: 'The same nine boards for everyone, new every midnight in Berlin. No account.', dailiesLink: 'Play today’s games',
    stamp: date => `Data updated ${date}`,
  },
  de: {
    questions: 'Fragen', home: 'Start', quizzes: 'Quiz', closed: 'Das Quiz ließ sich gerade nicht öffnen.', again: 'Noch einmal versuchen',
    how: 'So läuft eine Runde', separate: 'Runden hier sind Übung. An der Bestenliste des Tages ändern sie nichts.',
    lookalikes: 'Flaggen, die sich ähnlich sehen', factbook: 'Die Merksätze geben die Flaggenbeschreibungen des CIA World Factbook wieder.',
    allFlags: n => `Die ${n} Flaggen dieses Quiz`, allCapitals: n => `Die ${n} Länder dieses Quiz und ihre Hauptstädte`, allCountries: n => `Die ${n} Länder auf dieser Karte`,
    flagKey: world => `Die Flaggen der Auswahl, geordnet nach ${world ? 'Kontinent' : 'Region'}. Jeder Name öffnet die Länderseite (auf Englisch) mit Hauptstadt, Nachbarn und Ranglisten.`,
    capitalKey: world => `Die Länder der Auswahl mit ihrer Hauptstadt, geordnet nach ${world ? 'Kontinent' : 'Region'}. Eine Anmerkung zeigt, welche Zeilen das Quiz anders behandelt.`,
    mapKey: world => `Die Länder der Auswahl mit ihrer Hauptstadt, geordnet nach ${world ? 'Kontinent' : 'Region'}. Jeder Name öffnet die Länderseite (auf Englisch) mit Karte, Nachbarn und Ranglisten.`,
    country: 'Land', capital: 'Hauptstadt', note: 'Anmerkung', disputed: 'Umstritten', neverAsked: 'Wird nie gefragt', giveaway: 'Wird nicht gefragt: Der Name verrät sie',
    caption: group => `Länder und Hauptstädte: ${group}`, sources: 'Woher die Daten kommen (auf Englisch)',
    same: place => `Mehr zu ${place}`, other: { flags: 'Weitere Flaggen-Quiz', capitals: 'Weitere Hauptstädte-Quiz', map: 'Weitere Karten-Quiz' },
    kind: { flags: 'Flaggen', capitals: 'Hauptstädte', map: 'Karte' },
    kindLine: { flags: 'Erkenne die Flagge', capitals: 'Wähl die Hauptstadt', map: 'Finde das Land auf der Karte' },
    list: place => `Länder ${place}`, listLine: 'Die ganze Liste mit Einwohnern und Fläche (auf Englisch)',
    all: 'Alle Geografie-Quiz', allLine: 'Flaggen, Hauptstädte und Karten nach Kontinent',
    dailies: 'Neun Spiele am Tag', dailiesLine: 'Dieselben neun Spiele für alle, jeden Tag um Mitternacht neu. Ohne Konto.', dailiesLink: 'Zu den Spielen von heute',
    stamp: date => `Daten zuletzt geändert am ${date}`,
  },
};

/** The questions under the world's map quiz, the page people land on with them. Numbers come from the board's own data. */
function worldMapFaq(locale: Locale, asked: number): { q: string; a: string }[] {
  if (locale === 'de') return [
    { q: 'Ist das Weltkarten-Quiz kostenlos?', a: 'Ja. Es läuft kostenlos im Browser auf Handy, Tablet und Computer, ohne Konto und ohne Download. Eine neue Runde mit zehn Ländern kannst du so oft starten, wie du magst.' },
    { q: 'Wie wird gezählt?', a: `Eine Runde hat ${MAP_ROUNDS} Länder. Jedes Land, das du beim ersten Versuch auf der Karte triffst, zählt einen Punkt. Verpasste Länder werden am Ende noch einmal gefragt, das zählt aber nicht mehr.` },
    { q: 'Welche Länder können vorkommen?', a: `${asked} Länder: alle, die auf der Weltkarte groß genug für einen Finger sind. Die kleinen Staaten kommen in den Länder-Quiz der Kontinente vor, dort tragen sie einen Ring.` },
    { q: 'Kann ich nur einen Kontinent üben?', a: 'Ja. Für Europa, Afrika, Asien, Amerika und Ozeanien gibt es je ein eigenes Länder-Quiz auf der Karte des Kontinents. Die Links stehen weiter unten auf dieser Seite.' },
    { q: 'Gibt es ein tägliches Kartenspiel?', a: 'Ja. Pinpoint ist das tägliche Kartenspiel von Countrivo: jeden Tag dieselben fünf Länder für alle, mit Bestenliste und neuem Spiel um Mitternacht. Die Runden hier sind Übung und ändern daran nichts.' },
  ];
  return [
    { q: 'Is the World Map Quiz free?', a: 'Yes. It is free in your browser on a phone, tablet or computer, with no account and no download. Start a new round of ten countries as often as you like.' },
    { q: 'How is the World Map Quiz scored?', a: `A round is ${MAP_ROUNDS} countries. Every country you tap on the map at the first try scores one point. The ones you miss are asked once more at the end, which no longer scores.` },
    { q: 'Which countries can come up?', a: `${asked} countries: the ones that are large enough on the world map for a finger. The small states come up in the map quizzes by continent, where they carry a ring.` },
    { q: 'Can I quiz one continent at a time?', a: 'Yes. Europe, Africa, Asia, the Americas and Oceania each have a map quiz of their own on the map of the continent. The links are further down this page.' },
    { q: 'Is there a daily world map game?', a: 'Yes. Pinpoint is the daily map game of Countrivo: the same five countries for everyone each day, with a leaderboard and a new board at midnight Berlin time. The rounds here are practice and never change it.' },
  ];
}

/** `Europe` and `the Americas` in a sentence; `Europa` in a German one. */
function place(scope: QuizScope, locale: Locale): string {
  if (locale === 'de') return REGION_WORDS.de[scope].name;
  return scope === 'world' ? 'the world' : scope === 'americas' ? 'the Americas' : REGION_WORDS.en[scope].name;
}

const nameOf = (country: Country, locale: Locale) => countryName(locale, country.iso3, country.displayName);

/** German sorts its own names: `Ägypten` under A, `Zypern` at the end. The English lists come in order from the data. */
const GERMAN_ORDER = new Intl.Collator('de', { sensitivity: 'base' });
function inOrder<T>(items: readonly T[], country: (item: T) => Country, locale: Locale): readonly T[] {
  return locale === 'de' ? [...items].sort((a, b) => GERMAN_ORDER.compare(nameOf(country(a), 'de'), nameOf(country(b), 'de'))) : items;
}

function groupName(name: string, locale: Locale): string {
  return locale === 'de' ? regionName(name === 'The Americas' ? 'Americas' : name, 'de') : name;
}

/**
 * The intro: what the set is, in numbers taken from the data the board deals from. It says how many the quiz
 * asks, never how many there are: the lists and country pages are the place for totals (24 December 2026).
 */
function intro(topic: QuizTopic, facts: QuizFacts, asked: number, locale: Locale): string {
  const n = facts.pool.length, where = place(topic.scope, locale), world = topic.scope === 'world';
  const largest = groupName(facts.largestGroup.name, locale), largestCount = facts.largestGroup.countries.length;
  if (locale === 'de') {
    const of = REGION_WORDS.de[topic.scope].of;
    if (topic.kind === 'flags') {
      const set = world ? `Dieses Quiz kennt ${n} Flaggen, und jede von ihnen kann vorkommen. Die größte Gruppe ist ${largest} mit ${largestCount}.`
        : `Dieses Quiz kennt ${n} Länder ${of} in ${facts.groups.length} Regionen. Die größte ist ${largest} mit ${largestCount}, und jede Flagge und jeder Name einer Runde stammt aus diesen ${n}.`;
      return `${set} Abhängige Gebiete bleiben draußen, ebenso die Flaggen des heutigen Flag Quiz, damit die Übung nichts vom Tag verrät.`;
    }
    if (topic.kind === 'capitals') {
      const set = world ? `Dieses Quiz kennt ${n} Länder, und eine Runde kann nach ${facts.asked} von ihnen fragen.`
        : `Dieses Quiz kennt ${n} Länder ${of} in ${facts.groups.length} Regionen, und eine Runde kann nach ${facts.asked} von ihnen fragen.`;
      const giveaways = facts.giveaways.length ? ` ${facts.giveaways.length === 1 ? 'Ein Land wird' : `${facts.giveaways.length} Länder werden`} nie gefragt, weil der Name die Hauptstadt verrät (${joinAnd(facts.giveaways.map(c => nameOf(c, 'de')), 'de')}).` : '';
      const split = facts.split.length ? ` Bei ${joinAnd(facts.split.map(row => nameOf(row.country, 'de')), 'de')} zählt mehr als eine Stadt.` : '';
      const disputed = facts.disputed.length ? ` Der Status der Hauptstadt von ${joinAnd(facts.disputed.map(c => nameOf(c, 'de')), 'de')} ist umstritten, deshalb fragt das Quiz nie danach.` : '';
      return `${set}${giveaways}${split}${disputed}`;
    }
    return world
      ? `Auf der Weltkarte fragt eine Runde nach ${asked} Ländern: nach denen, die ein Finger dort treffen kann. Die kleinen Staaten kommen im Quiz ihres Kontinents vor, wo die Karte größer ist.`
      : `Dieses Quiz fragt nach ${n} Ländern ${of} in ${facts.groups.length} Regionen. Die größte Region ist ${largest} mit ${largestCount}. Kleine Staaten tragen auf der Karte ${of} einen Ring, den ein Finger trifft.`;
  }
  if (topic.kind === 'flags') {
    const set = world
      ? `This quiz holds ${n} flags, and any of them can come up. ${facts.largestGroup.name} is the largest group with ${largestCount}.`
      : `This quiz holds ${n} countries of ${where}, in ${facts.groups.length} subregions. ${facts.largestGroup.name} is the largest group with ${largestCount}, and every flag and every answer option in a round comes from these ${n}.`;
    const families = facts.families.length
      ? ` The set holds ${facts.families.length} look-alike ${facts.families.length === 1 ? 'family' : 'families'}, flags people genuinely mix up; the tips below tell them apart.`
      : '';
    return `${set}${families} Territories are left out, and so are today’s daily Flag Quiz answers, so practice never spoils the daily board.`;
  }
  if (topic.kind === 'capitals') {
    const set = world
      ? `This quiz holds ${n} countries, and a round can ask about ${facts.asked} of them.`
      : `This quiz holds ${n} countries of ${where}, in ${facts.groups.length} subregions, and a round can ask about ${facts.asked} of them.`;
    const giveaways = facts.giveaways.length
      ? ` ${facts.giveaways.length === 1 ? 'One country is' : `${facts.giveaways.length} countries are`} never asked because the name gives the capital away (${joinAnd(facts.giveaways.map(c => c.displayName), 'en')}), though ${facts.giveaways.length === 1 ? 'its capital still appears' : 'their capitals still appear'} as wrong options.`
      : '';
    const split = facts.split.length ? ` In ${joinAnd(facts.split.map(row => row.country.displayName), 'en')} more than one city counts.` : '';
    const disputed = facts.disputed.length ? ` The capital status of ${joinAnd(facts.disputed.map(c => c.displayName), 'en')} is disputed, so the quiz never asks about ${facts.disputed.length === 1 ? 'it' : 'them'}.` : '';
    return `${set}${giveaways}${split}${disputed}`;
  }
  return world
    ? `On the world map a round asks for ${asked} countries: the ones a finger can find there. The small states come up in the quiz of their continent, where the map is larger.`
    : `This quiz asks for ${n} countries of ${where}, in ${facts.groups.length} subregions. ${facts.largestGroup.name} is the largest group with ${largestCount}. Small states carry a ring on the map that a finger can hit.`;
}

function rules(topic: QuizTopic, locale: Locale): string {
  const where = place(topic.scope, locale);
  if (locale === 'de') {
    if (topic.kind === 'flags' && topic.region === null) return `Du hast ${SPRINT_SECONDS} Sekunden und siehst eine Flagge nach der anderen mit ${SPRINT_OPTIONS} Ländernamen. Erkenne so viele wie möglich, eine falsche Antwort kostet ${PENALTY_SECONDS} Sekunden. Die ersten Flaggen sind bekannt, danach kommt die ganze Welt dran, und die falschen Namen sind Länder mit ähnlicher Flagge und Nachbarn.`;
    if (topic.kind === 'flags') return `Eine Runde hat ${FLAG_COUNT} Flaggen mit je ${FLAG_OPTIONS} Namen, alle aus ${where}. Die Flaggen 1 bis ${DOUBLE_FROM} zählen einen Punkt. Die letzten ${FLAG_COUNT - DOUBLE_FROM} sind die schwersten und zählen zwei, eine perfekte Runde hat also ${MAX_POINTS} Punkte. Die falschen Namen kommen zuerst aus derselben Region, sie sind mit Absicht schwer.`;
    if (topic.kind === 'capitals') return `Eine Runde hat ${CAPITAL_ROUNDS} Länder${topic.region === 'world' ? '' : ` aus ${where}`}. Zu jedem stehen ${CAPITAL_OPTIONS} Städte zur Wahl, zuerst die Hauptstädte der Nachbarn, damit auch die falschen Antworten glaubhaft sind. Nach jeder Wahl siehst du die richtige Stadt, jede zählt einen Punkt.`;
    return `Eine Runde hat ${MAP_ROUNDS} Länder. Der Name steht über der Karte, du tippst das Land an und siehst sofort, ob es stimmt. Liegst du daneben, wird das richtige Land dunkel. Am Ende kommen die verpassten Länder noch einmal dran. Es zählt, was du beim ersten Versuch gefunden hast. Mit Plus und Minus vergrößerst du die Karte, vergrößert lässt sie sich verschieben.`;
  }
  if (topic.kind === 'flags' && topic.region === null) return `You get ${SPRINT_SECONDS} seconds and one flag at a time with ${SPRINT_OPTIONS} country names. Name as many as you can; a wrong answer takes ${PENALTY_SECONDS} seconds off the clock. The first flags are well known, the rest come from all over the world, and the wrong names are its look-alikes and neighbours.`;
  if (topic.kind === 'flags') return `A round is ${FLAG_COUNT} flags with ${FLAG_OPTIONS} names each, all from ${where}. Flags 1 to ${DOUBLE_FROM} score one point. The last ${FLAG_COUNT - DOUBLE_FROM} are the hardest, look-alike flags wherever the set has them, and score two, so a perfect round is ${MAX_POINTS}. The wrong names come from the same subregion first, so they are hard on purpose.`;
  if (topic.kind === 'capitals') return `A round is ${CAPITAL_ROUNDS} countries${topic.region === 'world' ? '' : ` from ${where}`}. Each shows ${CAPITAL_OPTIONS} cities: the capitals of nearby countries first, so the wrong answers are plausible. The right one shows after every pick, one point each.`;
  return `A round is ${MAP_ROUNDS} countries. The name stands above the map, you tap the country and see at once whether it is right. When you miss, the right country turns dark. At the end the ones you missed are asked once more. Your score is what you found at the first try. Plus and minus zoom the map, and a zoomed map can be moved.`;
}

/** The note of a capital row in the page's language. */
function rowNote(row: CapitalRow, t: Words, locale: Locale): string | null {
  if (!row.note) return null;
  if (row.capitals.length === 0 || row.note === 'Never asked') return t.neverAsked;
  if (row.note.startsWith('Not asked')) return t.giveaway;
  return CAPITAL_OVERRIDES[row.country.iso3]?.words[locale].explanation ?? row.note;
}

/** A board that cannot be opened leaves the page standing with everything else it holds. */
async function board(topic: QuizTopic, locale: Locale): Promise<ReactNode> {
  const words = quizWords(topic, locale);
  const introLine = { title: words.name, line: words.lead };
  try {
    if (topic.kind === 'map') return await openMapQuiz({ region: topic.scope, locale, path: quizPath(topic), intro: introLine, title: REGION_WORDS[locale][topic.scope].name });
    if (topic.kind === 'flags') return await openGameBoard({ slug: 'flag-quiz', locale, query: { mode: 'practice', region: topic.region ?? undefined }, embedded: true, intro: introLine });
    return await openGameBoard({ slug: 'capital-quiz', locale, query: { mode: 'practice', region: topic.region }, embedded: true, intro: introLine });
  } catch (error) {
    unstable_rethrow(error);
    console.error(`[quiz] the board of ${topic.slug} could not be opened`, error);
    const t = TEXT[locale];
    return <div className="play play-closed" data-game={KIND_GAME[topic.kind]}>
      <h1 className="t-h3">{words.name}</h1>
      <p className="t-body" role="status">{t.closed} <a href={localePath(locale, quizPath(topic))}>{t.again}</a></p>
    </div>;
  }
}

/**
 * One way on: a tile in the colour of the kind of quiz it opens. Where the visible title is only the kind
 * ("Capitals" under the heading of a continent), `name` is the name of the quiz for a reader of the link
 * alone, a screen reader or a search engine: six links that all read "Capitals" say nothing about where they lead.
 */
export function QuizTile({ topic, locale, title, line, name }: { topic: QuizTopic; locale: Locale; title: string; line: string; name?: string }) {
  const game = gamePresentation(KIND_GAME[topic.kind], locale);
  const frame = game ? gameClayFrame(game.clay, game.done) : null;
  return <Link href={quizPath(topic)} className="quiz-tile" data-game={KIND_GAME[topic.kind]}>
    {game && frame ? <span className="quiz-tile-clay"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="40px" /></span> : null}
    <span className="quiz-tile-name">{name ? <span className="sr-only">{name}: </span> : null}{title}<small>{line}</small></span>
    <ChevronRightIcon size={16} />
  </Link>;
}

/**
 * A quiz page is the quiz: the board stands first, ready to play, with the topic as the page's headline.
 * Below it the set as a list worth reading, the other quizzes of the continent and of the kind, and the
 * way to the nine daily games.
 */
export async function QuizTopicPage({ topic, locale }: { topic: QuizTopic; locale: Locale }) {
  const t = TEXT[locale];
  const today = getTodayDateKey();
  const words = quizWords(topic, locale);
  const facts = quizFacts(topic);
  const path = quizPath(topic);
  const world = topic.scope === 'world';
  const related = relatedTopics(topic);
  const live = (other: QuizTopic) => isQuizPublished(other, today);
  const list = SCOPE_LIST[topic.scope];
  const modified = dateModifiedFor(quizStamp(topic));
  const asked = topic.kind === 'map' ? mapPool(topic.scope, facts.pool.map(country => country.iso3)).length : facts.asked;
  const page = { ...webPage({ path: localePath(locale, path), name: words.name, dateModified: modified }), inLanguage: locale };
  const crumbs = [{ name: t.home, path: localePath(locale, '/') === '/' ? '' : localePath(locale, '/') }, { name: t.quizzes, path: localePath(locale, '/quiz') }, { name: words.name, path: localePath(locale, path) }];
  const faq = topic.kind === 'map' && world ? worldMapFaq(locale, asked) : null;
  const heading = topic.kind === 'flags' ? t.allFlags(facts.pool.length) : topic.kind === 'capitals' ? t.allCapitals(facts.pool.length) : t.allCountries(facts.pool.length);
  return <PlaySite locale={locale}><PageMain>
    <script {...jsonLdProps(graph([breadcrumbList(crumbs), page, ...(faq ? [faqPage(faq)] : [])]))} />
    <div className="quiz-play" data-kind={topic.kind}>{await board(topic, locale)}</div>
    <article className="game-article quiz-article" data-game={KIND_GAME[topic.kind]}>
      <p className="landing-lead t-body">{intro(topic, facts, asked, locale)}</p>

      <section className="quiz-section" aria-labelledby="quiz-how">
        <h2 id="quiz-how" className="t-h2">{t.how}</h2>
        <p className="t-body quiz-note">{rules(topic, locale)}</p>
        <p className="t-meta text-mute quiz-note">{t.separate}</p>
      </section>

      {facts.families.length && locale === 'en' ? <section className="quiz-section" aria-labelledby="quiz-lookalikes">
        <h2 id="quiz-lookalikes" className="t-h2">{t.lookalikes}</h2>
        <ul className="quiz-families">{facts.families.map(family => <li key={family.id}><span className="quiz-family-flags">{family.members.map(c => <Flag key={c.iso3} iso2={c.iso2} size="s" alt={c.displayName} />)}</span><span className="t-body">{family.line}</span></li>)}</ul>
        <p className="t-meta text-mute quiz-note">{t.factbook}</p>
      </section> : null}

      <section className="quiz-section" aria-labelledby="quiz-key">
        <h2 id="quiz-key" className="t-h2">{heading}</h2>
        <p className="t-body quiz-note">{topic.kind === 'flags' ? t.flagKey(world) : topic.kind === 'capitals' ? t.capitalKey(world) : t.mapKey(world)}</p>
        {facts.groups.map(group => <div key={group.name} className="quiz-group">
          <h3 className="t-h3">{groupName(group.name, locale)}<span className="t-meta text-mute"> · {group.countries.length}</span></h3>
          {topic.kind === 'flags'
            ? <ul className="quiz-flags">{inOrder(group.countries, c => c, locale).map(c => <li key={c.iso3}><Flag iso2={c.iso2} size="m" alt="" /><Link href={`/countries/${c.slug}`}>{nameOf(c, locale)}</Link></li>)}</ul>
            : <table className="quiz-table">
              <caption className="sr-only">{t.caption(groupName(group.name, locale))}</caption>
              <thead><tr><th scope="col">{t.country}</th><th scope="col">{t.capital}</th></tr></thead>
              <tbody>{inOrder(facts.capitals.filter(row => group.countries.includes(row.country)), row => row.country, locale).map(row => {
                const note = topic.kind === 'capitals' ? rowNote(row, t, locale) : null;
                return <tr key={row.country.iso3}>
                  <th scope="row"><span className="quiz-country"><Flag iso2={row.country.iso2} size="xs" alt="" /><Link href={`/countries/${row.country.slug}`}>{nameOf(row.country, locale)}</Link></span></th>
                  <td>{row.capitals.length ? row.capitals.map(city => capitalName(locale, city)).join(', ') : t.disputed}{note ? <small>{note}</small> : null}</td>
                </tr>;
              })}</tbody>
            </table>}
        </div>)}
        <p className="t-meta text-mute quiz-note"><Link href="/sources#countries">{t.sources}</Link></p>
      </section>

      {faq ? <section className="quiz-section" aria-labelledby="quiz-faq">
        <h2 id="quiz-faq" className="t-h2">{t.questions}</h2>
        <QaList open="details" items={faq} />
      </section> : null}

      {related.sameScope.some(live) ? <section className="quiz-section" aria-labelledby="quiz-same">
        <h2 id="quiz-same" className="t-h2">{t.same(locale === 'de' ? REGION_WORDS.de[topic.scope].where.replace(/^(in|auf) /, '') : place(topic.scope, locale))}</h2>
        <div className="quiz-tiles">
          {related.sameScope.filter(live).map(other => <QuizTile key={other.slug} topic={other} locale={locale} title={quizWords(other, locale).name} line={t.kindLine[other.kind]} />)}
          {list ? <Link href={`/lists/${list}`} className="quiz-tile"><span className="quiz-tile-name">{t.list(locale === 'de' ? REGION_WORDS.de[topic.scope].of : `${place(topic.scope, locale)}`)}<small>{t.listLine}</small></span><ChevronRightIcon size={16} /></Link> : null}
        </div>
      </section> : null}

      <section className="quiz-section" aria-labelledby="quiz-other">
        <h2 id="quiz-other" className="t-h2">{t.other[topic.kind]}</h2>
        <nav className="quiz-links" aria-labelledby="quiz-other">
          {related.sameKind.filter(live).map(other => <Link key={other.slug} href={quizPath(other)}>{quizWords(other, locale).name}</Link>)}
          <Link href="/quiz">{t.all}</Link>
        </nav>
      </section>

      <section className="quiz-dailies" aria-labelledby="quiz-dailies">
        <h2 id="quiz-dailies" className="t-h3">{t.dailies}</h2>
        <p className="t-body">{t.dailiesLine}</p>
        <Link href="/" className="btn btn-secondary t-cta">{t.dailiesLink}</Link>
      </section>
      <p className="t-meta text-mute quiz-stamp">{t.stamp(modified.slice(0, 10))}</p>
    </article>
    </PageMain><SiteFoot />
  </PlaySite>;
}
