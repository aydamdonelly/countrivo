"use client";

import { useMemo, useState } from "react";
import { commitBlindSession, startBlindPractice } from "@/app/actions/blind-session";
import { PlayShell } from "@/features/play/shell/play-shell";
import type { RoundMark } from "@/features/play/shell/types";
import { useGameSession, type SessionSpec } from "@/features/play/use-session";
import { useTelling } from "@/features/play/use-telling";
import type { HostProps } from "@/games/types";
import { isComplete, statDefinition, statWording, worldRankLevel } from "@/lib/game-logic/blind-pick/display";
import { useLocale } from "@/i18n/context";
import { localePath, type Locale, type Localized } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import { Board } from "./board";
import type { BlindPickAction, BlindPickState } from "./module";
import { blindPickStory } from "./story";
import { BLIND_WORDS } from "./words";

const TEXT: Localized<{ closed: string; again: string; scoring: string; rules: readonly string[]; rankings: string }> = {
  en: {
    closed: "This board could not be opened.", again: "Try again", scoring: "How scoring works",
    rules: [
      "Rank 1 is the highest value in a ranking. Ranks compare the countries of the world that have a number there.",
      "Your ranks are added up. A perfect board places the same countries, each once, for the lowest sum. Your result is how far you are above it: 0 is perfect.",
      "A weak rank can still be right: sometimes a country has no better ranking left.",
      "You can take back one pick in a game.",
    ],
    rankings: "The rankings",
  },
  de: {
    closed: "Dieses Spiel ließ sich nicht öffnen.", again: "Noch einmal versuchen", scoring: "So wird gezählt",
    rules: [
      "Platz 1 ist der höchste Wert einer Rangliste. Verglichen werden die Länder der Welt, für die es dort eine Zahl gibt.",
      "Deine Plätze werden zusammengezählt. Das Optimum ist die beste Verteilung derselben Länder, jedes einmal, mit der kleinsten Summe. Dein Ergebnis ist der Abstand dazu: 0 ist perfekt.",
      "Auch ein schwacher Platz kann richtig sein: Manchmal ist für ein Land keine bessere Rangliste mehr frei.",
      "Einen Zug pro Spiel kannst du zurücknehmen.",
    ],
    rankings: "Die Ranglisten",
  },
};

/** Blind Pick in the frame. The server owns the board, the ranks and the best board; this file sends a pick and shows the view that comes back. */
export function BlindPickHost(p: HostProps) {
  const locale = useLocale(), t = TEXT[locale];
  if (!p.blindPickView) return <p className="t-body">{t.closed} <a href={localePath(locale, gameHref(p.slug, p.mode))}>{t.again}</a></p>;
  return <Session host={p} initial={p.blindPickView} />;
}

/** What the old board printed above its grid: how ranks are counted, and what each ranking measures. */
function Help({ stats, locale }: { stats: readonly string[]; locale: Locale }) {
  const t = TEXT[locale];
  return <div className="bp-help">
    <h3>{t.scoring}</h3>
    {t.rules.map(rule => <p key={rule}>{rule}</p>)}
    <h3>{t.rankings}</h3>
    <dl>{stats.map(slug => <div key={slug}><dt>{statWording(slug, locale)}</dt><dd>{statDefinition(slug, locale)}</dd></div>)}</dl>
  </div>;
}

const MARKS: readonly RoundMark[] = ["good", "good", "near", "miss"];

function Session({ host, initial }: { host: HostProps; initial: BlindPickState }) {
  const locale = useLocale(), words = BLIND_WORDS[locale];
  // What the last confirmed move of this page was: a pick is told, an undo is not, a board as it opened neither.
  const [last, setLast] = useState<{ move: "place" | "undo"; at: number } | null>(null);
  const spec = useMemo((): SessionSpec<BlindPickState, BlindPickAction> => ({
    finished: view => isComplete(view.g) && view.seen,
    commit: commitBlindSession,
    again: (_token, language) => startBlindPractice(language),
    onConfirmed: (reply, action) => setLast(action.t === "seen" ? null : { move: action.t, at: reply.view.moves }),
  }), []);
  const session = useGameSession(host, initial, spec);
  const { confirmed, pending } = session;
  const { g } = confirmed, cfg = g.config, placed = g.placements.length, total = cfg.countries.length;
  const marks = g.placements.map((slot, index) => MARKS[worldRankLevel(cfg.costMatrix[index][slot], cfg.of[slot]) ?? 3]);
  const told = last?.move === "place" && last.at === confirmed.moves && placed > 0;
  const telling = useTelling({ id: told ? `${session.generation}:${confirmed.moves}` : null, live: session.fresh, mark: told ? marks[placed - 1] : undefined });
  const landed = told ? g.placements[placed - 1] : null;
  const shown = telling.told ? placed : placed - 1;
  const sum = g.placements.slice(0, shown).reduce((all, slot, index) => all + cfg.costMatrix[index][slot], 0);
  return <PlayShell host={host} session={session} started={confirmed.moves > 0} telling={telling}
    rounds={{ total, done: shown, marks, label: words.count(Math.min(placed + 1, total), total) }}
    // A sum of ranks says nothing about the place before the best board is known: no sort value.
    score={{ value: String(sum), sort: null }}
    pendingLabel={pending === null ? undefined : pending.t === "place" ? words.placing : pending.t === "undo" ? words.undoing : words.opening}
    story={session.finished ? blindPickStory(confirmed, host, locale) : null}
    help={<Help stats={cfg.categories.map(category => category.slug)} locale={locale} />}>
    <Board key={session.generation} view={session.view} busy={session.busy || session.closed} commitBusy={session.waiting || session.closed} act={session.act}
      landed={landed} undone={last?.move === "undo" && last.at === confirmed.moves} />
  </PlayShell>;
}
