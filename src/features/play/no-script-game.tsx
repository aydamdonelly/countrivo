import type { ReactNode } from 'react';
import { noScriptMove, noScriptPublish } from '@/app/actions/no-script-games';
import { gamePresentation } from '@/content/table';
import { nextDailyAfter } from '@/features/play/daily-progress';
import { fullResult, isChosenName } from '@/features/play/shell/board-words';
import type { BlindPickState } from '@/games/blind-pick/module';
import { BlindNoScript } from '@/games/blind-pick/no-script';
import { DraftNoScript } from '@/games/country-draft/no-script';
import { FlagNoScript } from '@/games/flag-quiz/no-script';
import { MixerNoScript } from '@/games/flag-mixer/no-script';
import { GeoNoScript } from '@/games/geo-wordle/no-script';
import { HigherNoScript } from '@/games/higher-or-lower/no-script';
import { isFlagSprint, type QuickView } from '@/games/quick-views';
import type { HostProps } from '@/games/types';
import { SizeNoScript } from '@/games/size-up/no-script';
import { StatNoScript } from '@/games/stat-guesser/no-script';
import { localePath, type Locale, type Localized } from '@/i18n/locale';
import type { DraftView } from '@/lib/game-logic/country-draft/public-view';
import type { MixerView } from '@/lib/game-logic/flag-mixer/view';
import type { GeoWordleView } from '@/lib/game-logic/geo-wordle/engine';
import type { SizeUpView } from '@/lib/game-logic/size-up/view';
import { gameHref } from '@/lib/game-href';
import type { GameLine } from '@/types/day';
import type { ServerGameRun } from '@/types/server';

interface Words {
  result: (score: string) => string;
  place: (rank: number, players: number) => string;
  first: string;
  noPlace: string;
  named: (name: string) => string;
  name: string;
  publish: string;
  rename: string;
  next: (title: string) => string;
  board: string;
  practice: string;
  needs: string;
}

const TEXT: Localized<Words> = {
  en: { result: score => `Your result: ${score}`, place: (rank, players) => `Place ${rank} of ${players} today so far.`, first: 'Yours is the first result today.', noPlace: 'No place today: the result stands at the end of the list.', named: name => `You are on the leaderboard as ${name}.`,
    name: 'Your name', publish: 'Put me on the leaderboard', rename: 'Change my name', next: title => `Next game: ${title}`, board: 'See the leaderboard', practice: 'A practice result. It does not count for today.', needs: 'This game needs JavaScript: a map to tap or a clock that runs. The others also work without it: Country Draft, GeoWordle, Higher or Lower, Stat Guesser, Flag Mixer, Size Up and Blind Pick.' },
  de: { result: score => `Dein Ergebnis: ${score}`, place: (rank, players) => `Heute bisher Platz ${rank} von ${players}.`, first: 'Dein Ergebnis ist heute das erste.', noPlace: 'Heute ohne Platz: Das Ergebnis steht am Ende der Liste.', named: name => `Du stehst als ${name} auf der Bestenliste.`,
    name: 'Dein Name', publish: 'Auf die Bestenliste', rename: 'Namen ändern', next: title => `Nächstes Spiel: ${title}`, board: 'Zur Bestenliste', practice: 'Ein Übungsergebnis. Es zählt nicht für heute.', needs: 'Dieses Spiel braucht JavaScript: eine Karte zum Tippen oder eine laufende Uhr. Die anderen gehen auch ohne: Country Draft, GeoWordle, Higher or Lower, Stat Guesser, Flag Mixer, Size Up und Blind Pick.' },
};

const STYLE = '.cv-js-game{display:none !important}.no-script-controls{display:flex;flex-direction:column;gap:12px;max-width:640px;margin-inline:auto;padding:24px 20px}.no-script-controls form{display:flex;flex-direction:column;gap:16px}.no-script-controls select,.no-script-controls input{min-height:48px;width:100%;padding:8px;background:var(--color-card);border-radius:var(--radius-ctl)}.no-script-controls button{min-height:48px;padding:12px 16px;background:var(--color-ink);color:var(--color-paper);border-radius:var(--radius-ctl)}.no-script-controls label{display:block}.no-script-controls .no-script-note{padding:12px 16px;background:var(--color-card);border-radius:var(--radius-ctl)}.no-script-controls .no-script-ways{display:flex;flex-direction:column}.no-script-controls .no-script-ways a{display:flex;align-items:center;min-height:48px;text-decoration:underline}';

/** These two run on a map to tap and on a clock, so a page without scripts never offers them next. */
const NEED_SCRIPTS: ReadonlySet<string> = new Set(['pinpoint', 'flag-quiz']);

/** The sanitized board of the game being played; a game that needs scripts passes none. */
export interface NoScriptBoards {
  draft?: DraftView;
  geo?: GeoWordleView;
  quick?: QuickView;
  blind?: BlindPickState;
  mixer?: MixerView;
  size?: SizeUpView;
}

interface NoScriptProps extends NoScriptBoards {
  slug: string;
  locale: Locale;
  token: string;
  revision: number;
  run?: ServerGameRun;
  /** Why the last move did not count, or that the name was taken. */
  note?: string;
  /** The name on this result, as stored. */
  name?: string | null;
  /** Today, for the place of this result and the way on. Without it the result stands alone. */
  today?: Pick<HostProps, 'dailies' | 'shotToday' | 'day'>;
  /** The board stands on a page with a headline of its own (the home, a quiz page): the name of the game is a second-level heading there. */
  embedded?: boolean;
}

/** Where the result stands today, the name on it, and the way on. */
function DailyResult({ slug, locale, run, name, today }: { slug: string; locale: Locale; run: ServerGameRun; name: string | null; today: NoScriptProps['today'] }) {
  const t = TEXT[locale], line: GameLine | undefined = today?.day?.games[slug];
  const next = today && nextDailyAfter(today.dailies.filter(daily => daily.slug === slug || !NEED_SCRIPTS.has(daily.slug)), new Set([...today.shotToday, slug]), slug);
  return <>
    {line?.you ? <p className="t-body num">{line.you.rank === null ? t.noPlace : line.players === 1 ? t.first : t.place(line.you.rank, line.players)}</p> : null}
    {name ? <p className="t-body">{t.named(name)}</p> : null}
    <form action={noScriptPublish.bind(null, run.id, slug, locale)}><label>{t.name}<input name="name" required minLength={2} maxLength={20} autoComplete="nickname" defaultValue={name ?? undefined} /></label><button>{name ? t.rename : t.publish}</button></form>
    <p className="no-script-ways">
      {next ? <a href={localePath(locale, gameHref(next.slug))}>{t.next(gamePresentation(next.slug, locale)?.title ?? next.slug)}</a> : null}
      <a href={localePath(locale, `/games/${slug}/leaderboard`)}>{t.board}</a>
    </p>
  </>;
}

/**
 * The game for a browser without scripts: the page hides the board that needs them and shows this one. The
 * name of the game is its first-level heading in every state, because the one in the bar is hidden with the bar.
 * On the home and on a quiz page the page has its own headline in other words, and a reader of the raw HTML
 * (a crawler that runs no script) would count two: there the name is a second-level heading.
 * While the game runs, a game's part stands in the one form that commits its move; afterwards it is a review.
 */
export function NoScriptGame({ slug, locale, token, revision, draft, geo, quick, blind, mixer, size, run, note, name, today, embedded }: NoScriptProps) {
  const t = TEXT[locale], over = Boolean(run), Name = embedded ? 'h2' : 'h1';
  // The Flag Quiz sprint runs on a live clock, so it explains its JavaScript need like Pinpoint.
  const plain = quick && !isFlagSprint(quick) ? quick : undefined;
  const part: ReactNode = draft ? <DraftNoScript view={draft} locale={locale} done={over} />
    : geo ? <GeoNoScript view={geo} locale={locale} />
    : plain ? plain.kind === 'higher-or-lower' ? <HigherNoScript view={plain} locale={locale} done={over} />
      : plain.kind === 'flag-quiz' ? <FlagNoScript view={plain} locale={locale} done={over} />
      : <StatNoScript view={plain} locale={locale} done={over} />
    : blind ? <BlindNoScript view={blind} locale={locale} done={over} />
    : mixer ? <MixerNoScript view={mixer} locale={locale} />
    : size ? <SizeNoScript view={size} locale={locale} />
    : null;
  return <noscript><style>{STYLE}</style><div className="no-script-controls">
    <Name className="t-h2">{gamePresentation(slug, locale)?.title ?? slug}</Name>
    {note ? <p className="t-body no-script-note" role="status">{note}</p> : null}
    {run ? <><h2 className="t-h3">{t.result(fullResult(slug, run.scoreDisplay, locale))}</h2>{run.mode === 'daily'
      ? <DailyResult slug={slug} locale={locale} run={run} name={isChosenName(name) ? name : null} today={today} />
      : <p className="t-body">{t.practice}</p>}</> : null}
    {!part ? run ? null : <p className="t-body">{t.needs}</p>
      : run ? part : <form action={noScriptMove.bind(null, token, revision, locale)}>{part}</form>}
  </div></noscript>;
}
