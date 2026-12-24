import { useRef } from "react";
import { boardOwnsKeys, isGameHelpOpen, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import type { FlagQuickView, QuickAction } from "@/games/quick-views";
import { useLocale } from "@/i18n/context";
import { clayFlagSrc } from "@/lib/flag-assets";
import { Button } from "@/ui/button";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import { flagWords, longName } from "./words";
import "@/features/play/board.css";

interface QuizBoardProps {
  view: FlagQuickView;
  busy: boolean;
  pendingChoice: number | null;
  act(action: QuickAction): void;
}

/**
 * The ten-flag quiz, for the days that were frozen under it and for the regional flag practice: one flag, four
 * names, and after the pick the right name under the flag with Next in the place of the names.
 */
export function Board({ view, busy, pendingChoice, act }: QuizBoardProps) {
  const locale = useLocale(), t = flagWords(locale);
  const telling = useFrameTelling();
  const reveal = view.phase === "reveal" && view.picked !== null && view.correctIndex !== null;
  const right = reveal && view.picked === view.correctIndex;
  const answer = view.correctIndex === null ? "" : view.options[view.correctIndex] ?? "";
  const guess = view.picked === null ? "" : view.options[view.picked] ?? "";
  const last = view.round + 1 >= view.total;
  const root = useRef<HTMLDivElement>(null);

  function goOn() {
    if (busy || !reveal) return;
    if (telling.armed()) act({ t: "next" });
    else telling.skip();
  }
  useWindowKey(event => {
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(target.tagName))) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || busy || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    if (reveal) { if (event.key === "Enter") { event.preventDefault(); goOn(); } return; }
    const i = Number(event.key) - 1;
    if (Number.isInteger(i) && i >= 0 && i < view.options.length) { event.preventDefault(); act({ t: "answer", i }); }
  });

  return <>
    <PlayStage ref={root} className="fs" data-stage="quiz" data-phase={view.phase}>
      <p className="fs-last">{view.doubled ? <span className="fs-double">{t.double}</span> : null}</p>
      <div className="fs-box">
        {/* eslint-disable-next-line @next/next/no-img-element -- opaque filename deliberately never identifies the flag */}
        <img key={view.flagSrc} src={clayFlagSrc(view.flagSrc)} alt={t.flagAlt} width={640} height={480} decoding="async" />
      </div>
      <div className="fs-answer" role="status" aria-atomic="true">
        {reveal ? <p className="fs-told rv-verdict" data-ok={right || undefined}><i aria-hidden="true">{right ? <CheckIcon size={14} /> : <CrossIcon size={14} />}</i><b>{answer}</b></p> : null}
        {reveal && !right ? <p className="fs-picked">{t.picked(guess, answer)}</p> : null}
        {reveal && view.fact ? <p className="fs-fact">{view.fact}{view.source ? <small> {view.source}</small> : null}</p> : null}
      </div>
    </PlayStage>
    <PlayDock>
      {reveal ? <Button block variant="primary" disabled={busy} onClick={event => { if (event.detail < 2) goOn(); }}>{last ? t.seeResult : t.next}</Button>
        : <div className="fs-opts play-dock-row" role="group" aria-label={t.which}>
          {view.options.map((option, i) => <button type="button" className="fs-opt" key={`${view.round}-${i}`} disabled={busy} aria-pressed={pendingChoice === i} onClick={event => { if (event.detail < 2) act({ t: "answer", i }); }}>
            <span className="fs-opt-name" data-long={longName(option) || undefined}>{option}</span>
            <span className="fs-opt-key num" aria-hidden="true">{i + 1}</span>
          </button>)}
        </div>}
    </PlayDock>
  </>;
}
