"use client";

import { useMemo } from "react";
import { commitDraftSession, startDraftPractice } from "@/app/actions/draft-session";
import { PlayShell } from "@/features/play/shell/play-shell";
import { useGameSession, type SessionSpec } from "@/features/play/use-session";
import { useTelling } from "@/features/play/use-telling";
import type { HostProps } from "@/games/types";
import type { DraftView } from "@/lib/game-logic/country-draft/public-view";
import { MAX_FAME, MAX_FIT, MAX_SCORE, ROUNDS } from "@/lib/game-logic/country-draft/tables";
import { BONUS_WORDS, DRAFT_WORDS, JOBS, fitMark } from "@/lib/game-logic/country-draft/words";
import { useLocale } from "@/i18n/context";
import { localePath, type Locale, type Localized } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import { Board } from "./board";
import type { DraftCommitAction } from "./module";
import { JobArt } from "./seats";
import { countryDraftStory } from "./story";

const TEXT: Localized<{ closed: string; again: string; open: string; seat: string; next: string; result: string; jobs: string; points: string; bonuses: string }> = {
  en: {
    closed: "This board could not be opened.", again: "Try again",
    open: "Opening the country…", seat: "Seating…", next: "Opening the next country…", result: "Opening your cabinet…",
    jobs: "The five jobs", points: `A person brings up to ${MAX_FIT} points for how well the career fits the job and up to ${MAX_FAME} for fame. You see the points once somebody is seated.`,
    bonuses: "Three bonuses",
  },
  de: {
    closed: "Dieses Spiel ließ sich nicht öffnen.", again: "Noch einmal versuchen",
    open: "Das Land kommt…", seat: "Wird gesetzt…", next: "Das nächste Land kommt…", result: "Dein Kabinett kommt…",
    jobs: "Die fünf Ämter", points: `Eine Person bringt bis zu ${MAX_FIT} Punkte dafür, wie gut ihr Werdegang zum Amt passt, und bis zu ${MAX_FAME} für ihre Bekanntheit. Die Punkte siehst du, sobald jemand sitzt.`,
    bonuses: "Drei Boni",
  },
};

/** Country Draft in the frame. The server owns the board and every score; this file sends a choice and shows the view that comes back. */
export function CountryDraftHost(p: HostProps) {
  const locale = useLocale(), t = TEXT[locale];
  if (!p.draftView) return <p className="t-body">{t.closed} <a href={localePath(locale, gameHref(p.slug, p.mode))}>{t.again}</a></p>;
  return <Session host={p} initial={p.draftView} />;
}

/** What the three steps of the help sheet leave out: what each job asks for, how a seat is scored, the three bonuses. */
function Help({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  return <div className="dr-help">
    <h3>{t.jobs}</h3>
    <ul className="dr-help-jobs">{JOBS[locale].map((job, seat) => <li key={job.name}><JobArt seat={seat} size={32} /><span><b>{job.name}</b> {job.wants}</span></li>)}</ul>
    <p>{t.points}</p>
    <h3>{t.bonuses}</h3>
    <ul className="dr-help-bonuses">{BONUS_WORDS[locale].map(bonus => <li key={bonus.key}><b className="num">+{bonus.points}</b><span>{bonus.needs}</span></li>)}</ul>
  </div>;
}

function Session({ host, initial }: { host: HostProps; initial: DraftView }) {
  const locale = useLocale(), t = TEXT[locale], words = DRAFT_WORDS[locale];
  const spec = useMemo((): SessionSpec<DraftView, DraftCommitAction> => ({
    finished: view => view.phase === "done",
    commit: commitDraftSession,
    again: (_token, language) => startDraftPractice(language),
    // The next three countries are already here by name: they show while the server confirms the step.
    preview: (view, action) => action.t === "next" ? view.nextView ?? null : null,
  }), []);
  const session = useGameSession(host, initial, spec);
  const { view, confirmed, pending } = session;
  const picks = confirmed.seats.flatMap(pick => pick ? [pick] : []).sort((a, b) => a.round - b.round);
  const marks = picks.map(pick => fitMark(pick.fit));
  const landed = confirmed.phase === "seated" && confirmed.lastSeat !== null ? confirmed.seats[confirmed.lastSeat] : null;
  const telling = useTelling({ id: landed ? `${session.generation}:${confirmed.round}` : null, live: session.fresh, mark: landed ? fitMark(landed.fit) : undefined });
  // Until the verdict is out the bar still shows the cabinet of the round before. Bonuses count once the fifth seat is filled, so the seats before it are the whole sum.
  const before = landed && !telling.told ? picks.filter(pick => pick !== landed).reduce((sum, pick) => sum + pick.points, 0) : null;
  const points = before ?? confirmed.score;
  const done = before === null ? picks.length : picks.length - 1;
  return <PlayShell host={host} session={session} started={picks.length > 0 || confirmed.phase !== "country"} telling={telling}
    rounds={{ total: ROUNDS, done, marks, label: words.round(Math.min(view.round + 1, ROUNDS), ROUNDS) }}
    score={{ value: String(points), of: words.of(MAX_SCORE), sort: points }}
    pendingLabel={pending === null ? undefined : pending.t === "open" ? t.open : pending.t === "appoint" ? t.seat : view === confirmed ? t.result : t.next}
    story={session.finished ? countryDraftStory(confirmed, host, locale) : null}
    help={<Help locale={locale} />}>
    <Board key={session.generation} view={view} busy={session.busy || session.closed} commitBusy={session.waiting || session.closed} act={session.act} />
  </PlayShell>;
}
