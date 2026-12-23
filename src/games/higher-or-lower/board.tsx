import type { QuickAction, HigherQuickView } from "@/games/quick-views";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import { ArrowUpRightIcon } from "@/ui/icons/arrow-up-right";
import { ArrowUpIcon } from "@/ui/icons/arrow-up";
import { ArrowDownIcon } from "@/ui/icons/arrow-down";
import { useEffect, useRef, type ReactNode } from "react";
import { useAutoAdvance, useAutoNextSetting } from "@/games/higher-or-lower/auto-advance";

/** `5.52 million` as figure and word: on a phone the word sits whole under its figure (quick-remote.css). */
function valueParts(value: string | null): { figure: string; word: string | null } {
  const match = /^(.*\S)\s+([A-Za-z]+)$/.exec(value ?? "");
  return match ? { figure: match[1], word: match[2] } : { figure: value ?? "?", word: null };
}
/**
 * The game counts things (people, square kilometres, dollars of a whole economy). A count is written with a word from
 * ten thousand on ("677 thousand", "$405 billion") and as a bare whole number below ("468", "5 765"); no other
 * statistic prints either. One game plays one statistic, so every pair of it answers alike.
 */
const showsCount = (view: HigherQuickView) => [view.left.value, view.right.value].some((value) => valueParts(value).word !== null || (value !== null && /^\d[\d\s]*$/.test(value)));
/** The longest names of the pool are set a step smaller on a phone, so that none needs a third line (quick-remote.css). */
const nameStep = (name: string) => (name.length > 28 ? 2 : name.length > 22 ? 1 : undefined);

interface BoardProps {
  view: HigherQuickView;
  busy: boolean;
  /** An error notice is showing. */
  failed?: boolean;
  pendingChoice?: "higher" | "lower" | null;
  /** `automatic`: the board's own timer sends this Next, not the player. */
  send: (action: QuickAction, automatic?: boolean) => Promise<void>;
  /** The host's status and error notice. The board places it under the buttons. */
  notice?: ReactNode;
}

export function Board({ view, busy, failed = false, pendingChoice, send, notice }: BoardProps) {
  const reveal = view.phase === "reveal";
  const controls = useRef<HTMLDivElement>(null);
  const keyboardChoice = useRef(false);
  const [autoNext, setAutoNext] = useAutoNextSetting();
  const auto = useAutoAdvance({ reveal, round: view.round, busy, failed, enabled: autoNext, controls, advance: () => void send({ t: "next" }, true) });
  useEffect(() => {
    if (!busy && keyboardChoice.current) controls.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [reveal, busy]);
  // On a phone a value with a word takes two lines. A game that counts keeps that room for both values from its first
  // pair to its last: the hidden value and a figure without a word then change no height, neither when a pair is
  // dealt nor when it is revealed.
  const twoLines = showsCount(view);
  return <><div className="qr-higher"><div className="qr-stage-title"><p className="t-body qr-stat">{view.stat}</p>{view.doubled ? <span className="qr-multiplier t-meta" aria-label="This round counts double">×2</span> : null}</div>
    <div className="qr-pair">{[view.left, view.right].map((country, index) => {
      const shown = index === 1 && reveal, value = valueParts(country.value);
      return <div className={cn("qr-country", shown && "qr-country-reveal")} key={`${index}-${country.name}`}>
        <div><Flag iso2={country.iso2} size="s" alt="" eager /><b className="t-h3" data-long={nameStep(country.name)}>{country.name}</b>{index === 1 ? <span className="qr-mark">{reveal ? <span className={cn("qr-verdict t-body", !view.correct && "text-ember")}>{view.correct ? <CheckIcon size={18} /> : <CrossIcon size={18} />}{view.correct ? "Right" : "Wrong"}</span> : null}</span> : null}</div>
        <b className="qr-value num" data-lines={twoLines ? 2 : undefined}><span>{value.figure}</span>{value.word ? <>{" "}<span className="qr-value-word">{value.word}</span></> : null}{shown && view.correct !== null ? <span className="qr-direction" aria-hidden="true">{(view.chosen === "higher") === view.correct ? <ArrowUpIcon size={22} /> : <ArrowDownIcon size={22} />}</span> : null}</b>
        <small className="t-meta">{view.unit}</small>
      </div>;
    })}</div>
    {/* One slot for the question and the verdict that replaces it: the question keeps its room, so Next stands where the calls stood. */}
    <div className="qr-prompt">{reveal ? <><p key="room" className="qr-prompt-room t-h3" aria-hidden="true">{view.question}</p><p key="verdict" className={cn("qr-verdict-line t-body", !view.correct && "is-wrong")}>{view.comparison}</p></> : <p key="question" className="qr-question t-h3">{view.question}</p>}</div>
    <p className="sr-only" role="status" aria-atomic="true">{reveal ? view.comparison ?? "" : ""}</p>
    <div ref={controls} className="qr-call-controls" role="group" aria-label={reveal ? "Next round" : view.question}>{reveal ? <Button block variant="primary" disabled={busy} pending={busy} pendingLabel={view.round + 1 >= view.total ? "Opening result…" : "Next…"} data-auto={auto.armed ? "armed" : undefined} onClick={(event) => {
      if (event.detail > 1 || !auto.live(event)) return;
      keyboardChoice.current = event.detail === 0; auto.cancel(); void send({ t: "next" });
    }}>{view.round + 1 >= view.total ? "Result" : "Next"}</Button> : <>{["higher", "lower"].map((direction) => <button className="qr-call" key={direction} type="button" disabled={busy || auto.dealing} aria-pressed={pendingChoice === direction} onClick={(event) => {
      if (event.detail > 1 || !auto.live(event)) return;
      keyboardChoice.current = event.detail === 0; auto.arm(view.round, event); void send({ t: "guess", c: direction === "higher" ? "higher" : "lower" });
    }}><span className={direction === "higher" ? "up" : "down"} aria-hidden="true"><ArrowUpRightIcon size={18} /></span>{direction === "higher" ? "Higher" : "Lower"}</button>)}</>}</div>
  </div>
  {/* One row under the buttons in both phases, so nothing next to a finger moves. On the right the switch for the
      automatic Next, there before the first countdown ever runs. On the left Source while a reveal rests, and the
      host's notice: the status of a slow request in the row, an error on a line of its own between buttons and row.
      The notice comes first in the document, so the retry of an error is reached before Source, as it is seen.
      The row follows the board as its sibling: the board itself keeps one status region, the one of its verdict. */}
  <div className="qr-under" data-state={failed ? "error" : undefined}>
    {notice}
    {reveal && !busy ? <div className="qr-info"><details onToggle={(event) => { if (event.currentTarget.open) auto.cancel(); }}><summary className="t-meta">Source</summary><p className="t-meta text-mute">{view.source}</p></details></div> : null}
    <button type="button" role="switch" aria-checked={autoNext} className="qr-auto t-meta" onClick={() => setAutoNext(!autoNext)}>Auto next<span className="qr-auto-track" aria-hidden="true" /></button>
  </div></>;
}
