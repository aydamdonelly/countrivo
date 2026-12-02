import Link from 'next/link';
import { SCOPE_PLACE, type QuizTopic } from '@/content/quiz-topics';
import { gamePresentation } from '@/content/table';
import { quizFacts, relatedTopics, type QuizFacts } from '@/lib/data/quiz';
import { ROUNDS as CAPITAL_ROUNDS, OPTION_COUNT as CAPITAL_OPTIONS } from '@/lib/game-logic/capital-quiz/engine';
import { DOUBLE_FROM, FLAG_COUNT, MAX_POINTS, OPTION_COUNT as FLAG_OPTIONS } from '@/lib/game-logic/flag-quiz/engine';
import { PENALTY_SECONDS, SPRINT_OPTIONS, SPRINT_SECONDS } from '@/lib/game-logic/flag-quiz/sprint';
import { dateModifiedFor } from '@/lib/seo/last-modified';
import { Clay, gameClayFrame } from '@/ui/clay';
import { Flag } from '@/ui/flag';
import { GamePlayLink } from '@/ui/game-play-link';
import { GameRow } from '@/ui/game-row';
import { GlobeIcon } from '@/ui/icons/globe';
import { SiteFoot } from '@/ui/site-foot';
import { Table } from '@/ui/table';
import { breadcrumbList, graph, jsonLdProps, webPage } from './breadcrumbs';
import './game-landing.css';
import './quiz.css';

/** The continent lists that exist, by scope. Oceania and the world have none. */
const SCOPE_LIST: Readonly<Partial<Record<QuizTopic['scope'], string>>> = {
  africa: 'countries-in-africa',
  americas: 'countries-in-americas',
  asia: 'countries-in-asia',
  europe: 'countries-in-europe',
};

/** The practice board a topic opens: the filtered set in an existing engine. */
export function quizPlayHref(topic: QuizTopic): string {
  if (topic.kind === 'flags') return topic.region ? `/games/flag-quiz/play?mode=practice&region=${topic.region}` : '/games/flag-quiz/play?mode=practice';
  return topic.region === 'world' ? '/games/capital-quiz/play?mode=practice' : `/games/capital-quiz/play?mode=practice&region=${topic.region}`;
}

const gameOf = (topic: QuizTopic) => (topic.kind === 'flags' ? 'flag-quiz' : 'capital-quiz');

function listOf(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** The intro: what the set is, in numbers taken from the data the game deals from. */
function intro(topic: QuizTopic, facts: QuizFacts): string {
  const place = SCOPE_PLACE[topic.scope];
  const n = facts.pool.length;
  const largest = `${facts.largestGroup.name} is the largest group with ${facts.largestGroup.countries.length}`;
  if (topic.kind === 'flags') {
    const set = topic.scope === 'world'
      ? `There are ${n} sovereign states on Countrivo, and every one of their flags can come up in this quiz. ${largest}.`
      : `${place} has ${n} sovereign states on Countrivo, in ${facts.groups.length} subregions. ${largest}, and every flag and every answer option in a round comes from these ${n}.`;
    const families = facts.families.length
      ? ` The set holds ${facts.families.length} look-alike ${facts.families.length === 1 ? 'family' : 'families'}, flags people genuinely mix up; the tips below tell them apart.`
      : '';
    return `${set}${families} Territories are left out, and so are today’s daily Flag Quiz answers, so practice never spoils the daily board.`;
  }
  const set = topic.scope === 'world'
    ? `Countrivo lists a capital for ${n - facts.disputed.length} of the ${n} sovereign states. A round can ask about ${facts.asked} of them.`
    : `${place} has ${n} sovereign states on Countrivo, in ${facts.groups.length} subregions, and a round can ask about ${facts.asked} of them.`;
  const giveaways = facts.giveaways.length
    ? ` ${facts.giveaways.length === 1 ? 'One country is' : `${facts.giveaways.length} countries are`} never asked because the name gives the capital away (${listOf(facts.giveaways.map(c => c.displayName))}), though ${facts.giveaways.length === 1 ? 'its capital still appears' : 'their capitals still appear'} as wrong options.`
    : '';
  const split = facts.split.length
    ? ` In ${listOf(facts.split.map(row => row.country.displayName))} more than one city counts.`
    : '';
  const disputed = facts.disputed.length ? ` The capital status of ${listOf(facts.disputed.map(c => c.displayName))} is disputed, so the quiz never asks about ${facts.disputed.length === 1 ? 'it' : 'them'}.` : '';
  return `${set}${giveaways}${split}${disputed}`;
}

function rules(topic: QuizTopic): string {
  if (topic.kind === 'flags' && topic.region === null) {
    return `You get ${SPRINT_SECONDS} seconds and one flag at a time with ${SPRINT_OPTIONS} country names. Name as many as you can; a wrong answer takes ${PENALTY_SECONDS} seconds off the clock. The first flags are well known, the rest come from every sovereign state, and the wrong names are its look-alikes and neighbours.`;
  }
  if (topic.kind === 'flags') {
    return `A round is ${FLAG_COUNT} flags with ${FLAG_OPTIONS} names each, all from ${SCOPE_PLACE[topic.scope]}. Flags 1 to ${DOUBLE_FROM} score one point. The last ${FLAG_COUNT - DOUBLE_FROM} are the hardest, look-alike flags wherever the set has them, and score two, so a perfect round is ${MAX_POINTS}. The wrong names come from the same subregion first, so they are hard on purpose.`;
  }
  return `A round is ${CAPITAL_ROUNDS} countries${topic.region === 'world' ? '' : ` from ${SCOPE_PLACE[topic.scope]}`}. Each shows ${CAPITAL_OPTIONS} cities: the capitals of nearby countries first, so the wrong answers are plausible. The right one shows after every pick, one point each.`;
}

export function QuizTopicPage({ topic, published }: { topic: QuizTopic; published: (slug: string) => boolean }) {
  const facts = quizFacts(topic);
  const slug = gameOf(topic);
  const game = gamePresentation(slug);
  const hero = game ? gameClayFrame(game.clay, game.done) : null;
  const href = quizPlayHref(topic);
  const path = `/quiz/${topic.slug}`;
  const related = relatedTopics(topic);
  const list = SCOPE_LIST[topic.scope];
  const place = SCOPE_PLACE[topic.scope];
  const cta = topic.kind === 'flags' ? 'Start the flag quiz' : 'Start the capitals quiz';
  const meta = topic.kind === 'flags' && topic.region === null
    ? `${SPRINT_SECONDS} seconds a round · Unlimited rounds · No account`
    : `${topic.kind === 'flags' ? FLAG_COUNT : CAPITAL_ROUNDS} questions a round · Unlimited rounds · No account`;
  return <>
    <script {...jsonLdProps(graph([breadcrumbList([{ name: 'Home', path: '' }, { name: 'Quizzes', path: '/quiz' }, { name: topic.name, path }]), webPage({ path, name: topic.name, dateModified: dateModifiedFor(`quiz:${topic.slug}`) })]))} />
    <div className="game-landing-compact quiz-topic">
      <header className="landing-hero">
        {game && hero ? <span className="landing-plate" data-game={slug}><Clay object={game.clay} state={hero.state} tone={hero.tone} alternate={hero.tone === 'original' ? game.idle : undefined} sizes="160px" loading="eager" /></span> : null}
        <h1 className="t-h1">{topic.name}</h1>
        <p className="t-body text-mute">{topic.lead}</p>
        <GamePlayLink slug={slug} href={href} prefetch className="btn btn-primary t-cta landing-play" pendingLabel="Opening…">{cta}</GamePlayLink>
        <p className="t-meta text-mute quiz-meta">{meta}</p>
      </header>
      <p className="landing-lead t-body">{intro(topic, facts)}</p>

      <section className="quiz-section" aria-labelledby="quiz-how">
        <h2 id="quiz-how" className="t-h2">How a round works</h2>
        <p className="t-body quiz-note">{rules(topic)}</p>
        <p className="t-meta text-mute quiz-note">Practice rounds here are separate from the daily {game?.title ?? 'game'} and never change its leaderboard.</p>
      </section>

      {facts.families.length ? <section className="quiz-section" aria-labelledby="quiz-lookalikes">
        <h2 id="quiz-lookalikes" className="t-h2">Look-alike flags to tell apart</h2>
        <ul className="quiz-families">{facts.families.map(family => <li key={family.id}><span className="quiz-family-flags">{family.members.map(c => <Flag key={c.iso3} iso2={c.iso2} size="s" alt={c.displayName} />)}</span><span className="t-body">{family.line}</span></li>)}</ul>
        <p className="t-meta text-mute quiz-note">Family lines restate the flag notes of the CIA World Factbook.</p>
      </section> : null}

      <section className="quiz-section" aria-labelledby="quiz-key">
        <h2 id="quiz-key" className="t-h2">{topic.kind === 'flags' ? `All ${facts.pool.length} flags` : `All ${facts.pool.length} capitals`}</h2>
        <p className="t-body quiz-note">{topic.kind === 'flags' ? `The answer key, grouped by ${topic.scope === 'world' ? 'continent' : 'subregion'}. Each name links to its country page with capital, neighbours and rankings.` : `The answer key, grouped by ${topic.scope === 'world' ? 'continent' : 'subregion'}. Rows marked in the notes are treated differently by the quiz.`}</p>
        {facts.groups.map(group => <div key={group.name} className="quiz-group">
          <h3 className="t-h3">{group.name}<span className="t-meta text-mute"> · {group.countries.length}</span></h3>
          {topic.kind === 'flags'
            ? <ul className="quiz-flags">{group.countries.map(c => <li key={c.iso3}><Flag iso2={c.iso2} size="m" alt="" /><Link href={`/countries/${c.slug}`}>{c.displayName}</Link></li>)}</ul>
            : <Table caption={`Capitals in ${group.name}`} columns={[{ key: 'country', label: 'Country' }, { key: 'capital', label: 'Capital' }, { key: 'note', label: 'Note' }]} rows={facts.capitals.filter(row => group.countries.includes(row.country)).map(row => ({
              country: <span className="quiz-country"><Flag iso2={row.country.iso2} size="xs" alt="" /><Link href={`/countries/${row.country.slug}`}>{row.country.displayName}</Link></span>,
              capital: row.capitals.length ? row.capitals.join(', ') : 'Disputed',
              note: row.note ? <span className="t-meta text-mute">{row.note}</span> : '',
            }))} />}
        </div>)}
        <p className="t-meta text-mute quiz-note"><Link href="/sources#countries">Which countries count, and where the data comes from</Link></p>
      </section>

      <section className="landing-more ls">
        <h2 className="t-h2">Keep practising</h2>
        {related.otherKind && published(related.otherKind.slug) ? <GameRow slug={gameOf(related.otherKind)} title={related.otherKind.name} meta={related.otherKind.lead} href={`/quiz/${related.otherKind.slug}`} /> : null}
        {topic.scope === 'europe' && topic.kind === 'capitals' ? <GameRow slug="flag-quiz" title="Flags of Europe" meta="Ten flags · Four European names each" href="/practice/europe-flags" /> : null}
        {related.sameKind.filter(other => published(other.slug)).map(other => <GameRow key={other.slug} slug={gameOf(other)} title={other.name} meta={other.lead} href={`/quiz/${other.slug}`} />)}
        {topic.kind === 'flags' && topic.scope !== 'world' ? <GameRow slug="flag-quiz" title="Flags of Europe" meta="Ten flags · Four European names each" href="/practice/europe-flags" /> : null}
        {list ? <GameRow href={`/lists/${list}`} title={`Countries in ${place}`} meta="Name them all on the map, with population and area" lead={<GlobeIcon size={24} />} /> : null}
        <GameRow slug={slug} title={game?.title ?? 'Daily game'} meta={topic.kind === 'flags' ? 'Today’s daily sprint, same flags for everyone' : 'Ten capitals, the whole world or one continent'} href={`/games/${slug}`} />
        {topic.kind === 'flags' ? <GameRow slug="speed-flags" title="Speed Flags" meta="Thirty seconds, two names per flag" href="/games/speed-flags" /> : null}
        <GameRow href="/world-map-quiz" title="World Map Quiz" meta="Find countries on a blank map" lead={<GlobeIcon size={24} />} />
        <GameRow href="/quiz" title="All geography quizzes" meta="Flags and capitals by continent" lead={<GlobeIcon size={24} />} />
      </section>
      <GamePlayLink slug={slug} href={href} className="btn btn-secondary t-cta quiz-again" pendingLabel="Opening…">{cta}</GamePlayLink>
      <p className="t-meta text-mute quiz-stamp">Data updated {dateModifiedFor(`quiz:${topic.slug}`).slice(0, 10)}</p>
    </div>
    <SiteFoot />
  </>;
}
