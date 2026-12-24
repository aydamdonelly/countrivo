import { ALL_QUIZ_TOPICS, isQuizPublished, quizWords, type QuizKind, type QuizScope } from '@/content/quiz-topics';
import { REGION_WORDS } from '@/content/quiz-regions';
import { localePath, type Locale, type Localized } from '@/i18n/locale';
import { getTodayDateKey } from '@/lib/daily-seed';
import { scopeCountries } from '@/lib/data/quiz';
import { dateModifiedFor } from '@/lib/seo/last-modified';
import { Flag } from '@/ui/flag';
import { Link } from '@/ui/link';
import { PageTitle } from '@/ui/page-title';
import { PageMain } from '@/ui/page-main';
import { SiteFoot } from '@/ui/site-foot';
import { breadcrumbList, graph, jsonLdProps, webPage } from './breadcrumbs';
import { QuizTile } from './quiz-topic';
import './quiz.css';

/** The sets in the order of the page: the world first, then the continents by how many states they hold. */
const SCOPES: readonly QuizScope[] = ['world', 'europe', 'africa', 'asia', 'americas', 'oceania'];
const KINDS: readonly QuizKind[] = ['flags', 'capitals', 'map'];

/** Flags a visitor knows at a glance, to give each set a face. */
const FACES: Readonly<Record<QuizScope, readonly string[]>> = {
  world: ['br', 'jp', 'za', 'ca', 'in', 'fr'],
  europe: ['fr', 'de', 'it', 'se', 'pl', 'gr'],
  africa: ['za', 'ng', 'ke', 'eg', 'gh', 'ma'],
  asia: ['jp', 'in', 'kr', 'th', 'cn', 'sa'],
  americas: ['br', 'ca', 'mx', 'ar', 'us', 'jm'],
  oceania: ['au', 'nz', 'fj', 'pg', 'ws', 'to'],
};

interface Words {
  title: string;
  home: string;
  meta: (count: number) => string;
  lead: string;
  countries: (n: number) => string;
  kind: Readonly<Record<QuizKind, string>>;
  line: Readonly<Record<QuizKind, (world: boolean) => string>>;
  dailies: string;
  dailiesLine: string;
  dailiesLink: string;
}

const TEXT: Localized<Words> = {
  en: {
    title: 'Geography quizzes', home: 'Home', meta: count => `${count} quizzes · Free · No account`,
    lead: 'Pick a part of the world and a way to be asked about it. Every quiz opens ready to play, gives you unlimited rounds and lists every answer below the board.',
    countries: n => `${n} countries in the quiz`,
    kind: { flags: 'Flags', capitals: 'Capitals', map: 'Map' },
    line: { flags: world => (world ? 'Twenty seconds, four names each' : 'Ten flags, four names each'), capitals: () => 'Ten countries, four cities each', map: () => 'Tap ten countries on the map' },
    dailies: 'Nine games a day', dailiesLine: 'The same nine boards for everyone, new every midnight in Berlin.', dailiesLink: 'Play today’s games',
  },
  de: {
    title: 'Geografie-Quiz', home: 'Start', meta: count => `${count} Quiz · Kostenlos · Ohne Konto`,
    lead: 'Wähl einen Teil der Welt und die Art, wie du gefragt wirst. Jedes Quiz ist sofort spielbar, hat beliebig viele Runden und zeigt unter dem Spiel alle Antworten als Liste.',
    countries: n => `${n} Länder im Quiz`,
    kind: { flags: 'Flaggen', capitals: 'Hauptstädte', map: 'Karte' },
    line: { flags: world => (world ? 'Zwanzig Sekunden, je vier Namen' : 'Zehn Flaggen, je vier Namen'), capitals: () => 'Zehn Länder, je vier Städte', map: () => 'Finde zehn Länder auf der Karte' },
    dailies: 'Neun Spiele am Tag', dailiesLine: 'Dieselben neun Spiele für alle, jeden Tag um Mitternacht neu.', dailiesLink: 'Zu den Spielen von heute',
  },
};

/**
 * /quiz: the quizzes by part of the world. Each set is one card with its flags, and in it the ways to be
 * asked: flags, capitals, map, each in the colour of the game it is played in.
 */
export function QuizHub({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const today = getTodayDateKey();
  const live = ALL_QUIZ_TOPICS.filter(topic => isQuizPublished(topic, today));
  const path = localePath(locale, '/quiz');
  const home = localePath(locale, '/');
  return <><PageMain>
    <script {...jsonLdProps(graph([breadcrumbList([{ name: t.home, path: home === '/' ? '' : home }, { name: t.title, path }]), { ...webPage({ path, name: t.title, dateModified: dateModifiedFor('quiz:hub') }), inLanguage: locale }]))} />
    <PageTitle title={t.title} meta={t.meta(live.length)} />
    <p className="t-body quiz-hub-lead">{t.lead}</p>
    <div className="quiz-sets">
      {SCOPES.map(scope => {
        const topics = KINDS.flatMap(kind => live.find(topic => topic.kind === kind && topic.scope === scope) ?? []);
        if (!topics.length) return null;
        return <section key={scope} className="quiz-set" aria-labelledby={`quiz-set-${scope}`}>
          <header>
            <h2 id={`quiz-set-${scope}`} className="t-h2">{REGION_WORDS[locale][scope].name}</h2>
            <p className="t-meta text-mute">{t.countries(scopeCountries(scope).length)}</p>
            <p className="quiz-set-flags" aria-hidden="true">{FACES[scope].map(iso2 => <Flag key={iso2} iso2={iso2} size="s" alt="" />)}</p>
          </header>
          <div className="quiz-tiles">
            {topics.map(topic => <QuizTile key={topic.slug} topic={topic} locale={locale} title={t.kind[topic.kind]} line={t.line[topic.kind](scope === 'world')} name={quizWords(topic, locale).name} />)}
          </div>
        </section>;
      })}
    </div>
    <section className="quiz-dailies" aria-labelledby="quiz-dailies">
      <h2 id="quiz-dailies" className="t-h3">{t.dailies}</h2>
      <p className="t-body">{t.dailiesLine}</p>
      <Link href="/" className="btn btn-secondary t-cta">{t.dailiesLink}</Link>
    </section>
    </PageMain><SiteFoot />
  </>;
}
