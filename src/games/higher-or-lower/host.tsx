"use client";

import { useCallback, type ReactNode } from "react";
import { PlayShell } from "@/features/play/shell/play-shell";
import { useQuickSession } from "@/features/play/use-quick-session";
import { useTelling } from "@/features/play/use-telling";
import type { HigherQuickView, QuickView } from "@/games/quick-views";
import type { HostProps } from "@/games/types";
import { useLocale, useText } from "@/i18n/context";
import { localePath, type Localized } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import { Board } from "./board";
import { higherStory } from "./story";
import { TOLD_MS } from "./timing";

const TEXT: Localized<{ closed: string; again: string; of: string; row: string; call: (index: number, total: number) => string; streak: (count: number) => string; checking: string; next: string; result: string }> = {
  en: { closed: "This game could not be opened.", again: "Try again", of: "of 13", row: "in a row", call: (index, total) => `Call ${index} of ${total}`, streak: count => `${count} right in a row`,
    checking: "Checking your call…", next: "Opening the next pair…", result: "Opening your result…" },
  de: { closed: "Dieses Spiel ließ sich nicht öffnen.", again: "Noch einmal versuchen", of: "von 13", row: "in Folge", call: (index, total) => `Frage ${index} von ${total}`, streak: count => `${count} in Folge richtig`,
    checking: "Deine Antwort wird geprüft…", next: "Das nächste Paar kommt…", result: "Dein Ergebnis kommt…" },
};

/** The rounds that count double: the last three of the daily ten. */
const DOUBLED = [7, 8, 9] as const;

export function HigherOrLowerHost(p: HostProps): ReactNode {
  const locale = useLocale(), t = useText(TEXT);
  const view = p.quickView;
  if (!view || view.kind !== "higher-or-lower" || !p.sessionToken) return <p className="t-body">{t.closed} <a href={localePath(locale, gameHref(p.slug, p.mode))}>{t.again}</a></p>;
  return <Session host={p} initial={view} />;
}

function higher(view: QuickView, fallback: HigherQuickView): HigherQuickView {
  return view.kind === "higher-or-lower" ? view : fallback;
}

function Session({ host, initial }: { host: HostProps; initial: HigherQuickView }) {
  const locale = useLocale(), t = useText(TEXT);
  const session = useQuickSession(host, initial);
  const view = higher(session.view, initial), confirmed = higher(session.confirmed, initial);
  const daily = confirmed.mode === "daily";
  const made = confirmed.calls.length, row = confirmed.calls[made - 1];
  const telling = useTelling({ id: confirmed.phase === "reveal" ? `${session.generation}:${confirmed.round}` : null, live: session.fresh, mark: row ? row.ok ? "good" : "miss" : undefined, ms: TOLD_MS });
  // Until the verdict is out the bar still shows the call before.
  const points = telling.told || !row ? confirmed.points : confirmed.points - row.points;
  const streak = telling.told || !row ? confirmed.streak : row.ok ? confirmed.streak - 1 : confirmed.streak;
  const { act } = session;
  const advance = useCallback(() => act({ t: "next" }), [act]);
  const pending = session.pending;
  return <PlayShell host={host} session={session} started={made > 0} telling={telling}
    rounds={daily ? { total: confirmed.total, done: telling.told ? made : made - 1, doubled: DOUBLED, marks: confirmed.calls.map(call => call.ok ? "good" : "miss"), label: t.call(Math.min(view.round + 1, view.total), view.total) } : undefined}
    score={daily ? { value: String(points), of: t.of, sort: points } : { value: String(streak), of: t.row, sort: streak }}
    pendingLabel={pending === null ? undefined : pending.t !== "next" ? t.checking : view === confirmed ? t.result : t.next}
    story={session.finished ? higherStory(confirmed, host, locale) : null}>
    <Board key={session.generation} view={view} busy={session.busy || session.closed} waiting={session.waiting || session.closed} failed={session.error !== null} pendingCall={pending?.t === "guess" ? pending.c : null} act={act} advance={advance} />
  </PlayShell>;
}
