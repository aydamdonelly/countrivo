import { SCOPE_PLACE, type QuizTopic } from '@/content/quiz-topics';
import { scopeCountries } from '@/lib/data/quiz';
import { dateModifiedFor } from '@/lib/seo/last-modified';
import { Flag } from '@/ui/flag';
import { GameRow } from '@/ui/game-row';
import { GlobeIcon } from '@/ui/icons/globe';
import { PinIcon } from '@/ui/icons/pin';
import { PageTitle } from '@/ui/page-title';
import { SiteFoot } from '@/ui/site-foot';
import { breadcrumbList, graph, jsonLdProps, webPage } from './breadcrumbs';
import './quiz.css';

/** The continent lists, each of which opens with a type-them-all map quiz. */
const CONTINENT_LISTS = [
  { slug: 'countries-in-europe', scope: 'europe' },
  { slug: 'countries-in-africa', scope: 'africa' },
  { slug: 'countries-in-asia', scope: 'asia' },
  { slug: 'countries-in-americas', scope: 'americas' },
] as const;

/** Flags of Europe and the World Map Quiz, listed here but living at their own URLs. */
const EXTRA_QUIZZES = 2 + CONTINENT_LISTS.length;

/** A row's meta: how many countries the set holds, from the same data the page prints. */
function rowMeta(topic: QuizTopic): string {
  const n = scopeCountries(topic.scope).length;
  return topic.kind === 'flags' ? `${n} flags · ${topic.region ? 'Ten a round' : 'Twenty-second sprint'}` : `${n} countries · Ten a round`;
}

/**
 * /quiz: every published topic quiz, flags first, then capitals. Each row opens a page
 * with the playable board, the rules and the full answer key.
 */
export function QuizHub({ topics }: { topics: readonly QuizTopic[] }) {
  const flags = topics.filter(topic => topic.kind === 'flags');
  const capitals = topics.filter(topic => topic.kind === 'capitals');
  return <>
    <script {...jsonLdProps(graph([breadcrumbList([{ name: 'Home', path: '' }, { name: 'Quizzes', path: '/quiz' }]), webPage({ path: '/quiz', name: 'Geography quizzes', dateModified: dateModifiedFor('quiz:hub') })]))} />
    <PageTitle title="Geography quizzes" meta={`${topics.length + EXTRA_QUIZZES} quizzes · Free · No account`} />
    <p className="t-body quiz-hub-lead">Pick a set of countries and play it straight away. Every quiz runs on a Countrivo practice game, gives you unlimited rounds and ends with the full answer key, so you can learn what you missed.</p>
    <section className="hub-section ls" aria-labelledby="quiz-hub-flags">
      <h2 id="quiz-hub-flags" className="t-h2">Flag quizzes</h2>
      {flags.map(topic => <GameRow key={topic.slug} href={`/quiz/${topic.slug}`} title={topic.name} meta={rowMeta(topic)} lead={topic.scope === 'world' ? <GlobeIcon size={24} /> : <Flag iso2={scopeCountries(topic.scope)[0]?.iso2 ?? null} size="xs" alt="" />} />)}
      <GameRow href="/practice/europe-flags" title="Flags of Europe Quiz" meta={`${scopeCountries('europe').length} flags · Ten a round`} lead={<Flag iso2="fr" size="xs" alt="" />} />
    </section>
    <section className="hub-section ls" aria-labelledby="quiz-hub-capitals">
      <h2 id="quiz-hub-capitals" className="t-h2">Capital quizzes</h2>
      {capitals.map(topic => <GameRow key={topic.slug} href={`/quiz/${topic.slug}`} title={topic.name} meta={rowMeta(topic)} lead={<GlobeIcon size={24} />} />)}
    </section>
    <section className="hub-section ls" aria-labelledby="quiz-hub-maps">
      <h2 id="quiz-hub-maps" className="t-h2">Map quizzes</h2>
      <GameRow href="/world-map-quiz" title="World Map Quiz" meta="Five countries a round · Blank world map" lead={<PinIcon size={24} />} />
      {CONTINENT_LISTS.map(list => <GameRow key={list.slug} href={`/lists/${list.slug}`} title={`Name every country in ${SCOPE_PLACE[list.scope]}`} meta={`${scopeCountries(list.scope).length} countries · Type them onto the map`} lead={<GlobeIcon size={24} />} />)}
    </section>
    <SiteFoot />
  </>;
}
