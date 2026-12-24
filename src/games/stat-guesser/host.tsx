"use client";

import type { ReactNode } from "react";
import { PlayShell } from "@/features/play/shell/play-shell";
import type { RoundMark } from "@/features/play/shell/types";
import { useQuickSession } from "@/features/play/use-quick-session";
import { useTelling } from "@/features/play/use-telling";
import type { QuickView, StatQuickView } from "@/games/quick-views";
import type { HostProps } from "@/games/types";
import { useLocale, useText } from "@/i18n/context";
import { localePath, type Localized } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import { Board } from "./board";
import { statStory } from "./story";

const TEXT: Localized<{ closed: string; again: string; of: (max: number) => string; round: (index: number, total: number) => string; lock: string; next: string; result: string }> = {
  en: { closed: "This game could not be opened.", again: "Try again", of: max => `of ${max}`, round: (index, total) => `Number ${index} of ${total}`, lock: "Checking your number…", next: "Opening the next number…", result: "Opening your result…" },
  de: { closed: "Dieses Spiel ließ sich nicht öffnen.", again: "Noch einmal versuchen", of: max => `von ${max}`, round: (index, total) => `Zahl ${index} von ${total}`, lock: "Deine Zahl wird geprüft…", next: "Die nächste Zahl kommt…", result: "Dein Ergebnis kommt…" },
};

/** The last of the five counts double. */
const DOUBLED = [4] as const;

/** How a round went, as the share squares tell it: green from 80, yellow from 50. */
export function statMark(points: number): RoundMark {
  return points >= 80 ? "good" : points >= 50 ? "near" : "miss";
}

export function StatGuesserHost(p: HostProps): ReactNode {
  const locale = useLocale(), t = useText(TEXT);
  const view = p.quickView;
  if (!view || view.kind !== "stat-guesser" || !p.sessionToken) return <p className="t-body">{t.closed} <a href={localePath(locale, gameHref(p.slug, p.mode))}>{t.again}</a></p>;
  return <Session host={p} initial={view} />;
}

function stat(view: QuickView, fallback: StatQuickView): StatQuickView {
  return view.kind === "stat-guesser" ? view : fallback;
}

function Session({ host, initial }: { host: HostProps; initial: StatQuickView }) {
  const locale = useLocale(), t = useText(TEXT);
  const session = useQuickSession(host, initial);
  const view = stat(session.view, initial), confirmed = stat(session.confirmed, initial);
  const locked = confirmed.rows.length, row = confirmed.rows[locked - 1];
  const telling = useTelling({ id: confirmed.phase === "reveal" ? `${session.generation}:${confirmed.round}` : null, live: session.fresh, mark: row ? statMark(row.points) : undefined });
  // Until the verdict is out the bar still shows the round before.
  const sum = telling.told || !row ? confirmed.sum : confirmed.sum - row.points * (row.doubled ? 2 : 1);
  const pending = session.pending;
  return <PlayShell host={host} session={session} started={locked > 0} telling={telling}
    rounds={{ total: confirmed.total, done: telling.told ? locked : locked - 1, doubled: DOUBLED, marks: confirmed.rows.map(item => statMark(item.points)), label: t.round(Math.min(view.round + 1, view.total), view.total) }}
    score={{ value: String(sum), of: t.of(confirmed.max), sort: sum }}
    pendingLabel={pending === null ? undefined : pending.t !== "next" ? t.lock : view === confirmed ? t.result : t.next}
    story={session.finished ? statStory(confirmed, host, locale) : null}>
    <Board key={`${session.generation}:${view.round}`} view={view} busy={session.busy || session.closed} commitBusy={session.waiting || session.closed} act={session.act} />
  </PlayShell>;
}
