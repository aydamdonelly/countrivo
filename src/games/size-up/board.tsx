import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import { SLIDER_STEPS, START_STEP, areaForStep, formatArea, guessLine, guessRelation, heldName, type SizeUpPhase } from "@/lib/game-logic/size-up/rules";
import type { SizeUpRoundView, SizeUpView } from "@/lib/game-logic/size-up/view";
import type { EstimateBoardProps } from "@/features/play/estimate-remote-host";
import { isGameHelpOpen } from "@/features/play/keys";
import { roundWord } from "@/games/estimate-views";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { CountUp } from "@/ui/count-up";
import { Flag } from "@/ui/flag";
import type { SizeUpAction } from "./codec";
import { Stage } from "./stage";
import "./size-up.css";

/** A reveal ignores Next for this long, so a second tap meant for "Lock in" cannot skip it. */
const ARM_MS = 350;

/** Nothing travels for a player who asked for less motion: their reveal is drawn in its final state at once. */
function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface RoundProps {
  round: SizeUpRoundView;
  phase: SizeUpPhase;
  busy: boolean;
  commitBusy: boolean;
  act(action: SizeUpAction): void;
  /** Whether the last step was made with the keyboard; it outlives a round, so the board owns it. */
  keyboardRef: RefObject<boolean>;
}

/**
 * One pair from its equal-area opening to its reveal. Keyed by the round, so a new pair (or a
 * fresh practice board) starts at equal area, untouched.
 */
function Round({ round, phase, busy, commitBusy, act, keyboardRef }: RoundProps) {
  const [step, setStep] = useState(START_STEP);
  const [touched, setTouched] = useState(false);
  /** The waiting button was pressed: the slider wiggles once and shows where the hand goes. */
  const [nudge, setNudge] = useState(false);
  const [asked, setAsked] = useState(false);
  const reveal = phase === "reveal" && round.guess !== null && round.truth !== null && round.points !== null;
  /** A reveal is drawn in two frames, so the shapes travel; a board loaded in a reveal starts settled. */
  const [settled, setSettled] = useState(reveal);
  const revealedAt = useRef(0);
  const rangeRef = useRef<HTMLInputElement>(null);
  const action = useRef<HTMLDivElement>(null);

  function lockIn() {
    if (commitBusy || reveal || !touched) return;
    act({ t: "lock", s: step });
  }
  function goOn() {
    if (commitBusy || !reveal || performance.now() - revealedAt.current < ARM_MS) return;
    act({ t: "next" });
  }
  /** The untouched button is no dead end: it sends the player to the slider. */
  function remind() {
    rangeRef.current?.focus({ preventScroll: true });
    setNudge(true);
    setAsked(true);
  }
  function move(to: number) {
    if (busy || reveal) return;
    setStep(Math.max(-SLIDER_STEPS, Math.min(SLIDER_STEPS, Math.round(to))));
    setTouched(true);
    setAsked(false);
  }
  function go() {
    if (reveal) goOn();
    else if (touched) lockIn();
    else remind();
  }

  // Enter does what the button does, from anywhere on the page.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Enter" || event.repeat || event.metaKey || event.ctrlKey || event.altKey || isGameHelpOpen()) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        // Enter on a focused button or link already presses it.
        if (target.isContentEditable || /^(BUTTON|A|SUMMARY|TEXTAREA|SELECT)$/.test(target.tagName)) return;
        if (target instanceof HTMLInputElement && target.type !== "range") return;
      }
      event.preventDefault();
      keyboardRef.current = true;
      go();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The reveal arms Next after a beat. A keyboard player keeps a place to stand: the button
  // after a lock, the slider on a new pair.
  useEffect(() => {
    if (reveal) revealedAt.current = performance.now();
    if (!keyboardRef.current) return;
    if (reveal) action.current?.querySelector("button")?.focus({ preventScroll: true });
    else rangeRef.current?.focus({ preventScroll: true });
  }, [reveal, keyboardRef]);

  // The first frame of a reveal is the picture that was on screen plus the trace of the guess. It
  // has to be painted before the final transforms are committed, or nothing travels: so the
  // switch waits two animation frames, in an effect and not in a layout effect. With reduced
  // motion there is no first frame to wait for: the render below draws the final one directly.
  useEffect(() => {
    if (!reveal || settled) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setSettled(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [reveal, settled]);

  const { reference, target } = round;
  const shown = reveal && round.guess !== null ? round.guess : step;
  const weight = round.doubled ? 2 : 1;
  const points = (round.points ?? 0) * weight;
  const last = round.index + 1 >= round.total;
  const waiting = !reveal && !touched;
  const fact = round.truth?.fact ?? "";

  function press(event: ReactMouseEvent<HTMLElement>) {
    keyboardRef.current = event.detail === 0;
    // The second click of a double click belongs to "Lock in", not to Next.
    if (reveal && event.detail >= 2) return;
    go();
  }
  function onRangeKey(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    // Page Up and Page Down move a quarter doubling; the arrows move one fine step.
    if (event.key !== "PageUp" && event.key !== "PageDown") return;
    event.preventDefault();
    move(step + (event.key === "PageUp" ? 10 : -10));
  }

  return (
    <div className="su" data-phase={reveal ? "reveal" : "sizing"}>
      <div className="su-ask">
        <h2 className="su-title t-h3">
          {/* "next to" and every article with its noun are held by no-break spaces: no line of the question ends with "next" or "the" */}
          How big is <b>{heldName(target.called)}</b> next&nbsp;to <b>{heldName(reference.called)}</b>?
          {round.doubled ? <> <span className="su-double t-meta" aria-label="This round counts double">Counts double</span></> : null}
        </h2>
      </div>

      <div className="su-frame">
        <div className="su-names">
          <p className="su-name">
            <span className="su-name-line"><Flag iso2={reference.iso2} size="xs" alt="" eager /><b>{reference.name}</b></span>
            <span className="su-area-line t-meta"><span className="su-area num">{formatArea(reference.area)}</span><span className="su-tag">true size</span></span>
          </p>
          <p className="su-name su-name-target">
            <span className="su-name-line"><Flag iso2={target.iso2} size="xs" alt="" eager /><b>{target.name}</b></span>
            <span className="su-area t-meta num">{reveal && round.truth ? formatArea(round.truth.area) : `about ${formatArea(areaForStep(reference.area, shown))}`}</span>
          </p>
        </div>
        <div className="su-stage-box">
          <Stage
            reference={reference}
            target={target}
            step={shown}
            truthArea={reveal && round.truth ? round.truth.area : null}
            settled={settled || (reveal && reducedMotion())}
            label={reveal ? `${target.name} at its true size, ${fact}` : `${target.name} drawn at ${guessLine(reference.called, shown)}, beside ${reference.called} at its true size`}
          />
        </div>
      </div>

      <div className="su-foot">
        {reveal ? (
          /* hidden from a screen reader: the number counts up, and the status line below says all of it once */
          <div className="su-out" aria-hidden="true">
            <p className="su-key t-meta"><i className="su-key-truth" aria-hidden="true" />true size<i className="su-key-ghost" aria-hidden="true" />your guess</p>
            <p className="su-points">
              <b className="su-word t-h3">{roundWord(round.points ?? 0)}</b>
              <CountUp value={points} duration={400} animate className="t-score-l" />
              <span className="su-of t-body">of {100 * weight}</span>
            </p>
            <p className="su-fact t-body">{fact}</p>
          </div>
        ) : (
          <div
            className={cn("su-controls", nudge && "su-nudge")}
            data-asked={asked ? "" : undefined}
            role="group"
            aria-label={`Set the size of ${target.called}`}
            onAnimationEnd={(event) => {
              if (event.animationName === "su-nudge") setNudge(false);
            }}
          >
            <div className="su-range">
              <input
                ref={rangeRef}
                type="range"
                min={-SLIDER_STEPS}
                max={SLIDER_STEPS}
                step={1}
                value={step}
                aria-label={`Size of ${target.called} next to ${reference.called}`}
                aria-valuetext={guessLine(reference.called, step)}
                disabled={busy}
                onChange={(event) => move(Number(event.target.value))}
                onKeyDown={onRangeKey}
              />
            </div>
            <div className="su-steps">
              <button type="button" className="su-step t-cta" disabled={busy || step <= -SLIDER_STEPS} onClick={() => move(step - 1)}>Smaller</button>
              {/* not a live region: the slider's value text already speaks; two blocks, so the country keeps its line while the number moves */}
              <p className="su-live" aria-live="off"><span>{guessRelation(step)}</span> <span>{reference.called}</span></p>
              <button type="button" className="su-step t-cta" disabled={busy || step >= SLIDER_STEPS} onClick={() => move(step + 1)}>Larger</button>
            </div>
            {/* shown where a keyboard is at hand (the sheet decides); it stands in the room the outcome of a lock needs anyway */}
            <p className="su-keys t-meta">Arrows size, Page keys for steps of ten, Enter locks</p>
          </div>
        )}

        {/* a screen reader hears the outcome of a lock, and the task of each new pair */}
        <p className="sr-only" role="status">
          {reveal
            ? `${roundWord(round.points ?? 0)}. ${points} of ${100 * weight}. ${fact}`
            : `Pair ${round.index + 1} of ${round.total}. How big is ${target.called} next to ${reference.called}?${round.doubled ? " Counts double." : ""}`}
        </p>
        <div className="su-act" ref={action}>
          <Button
            block
            className="su-cta"
            aria-disabled={waiting ? true : undefined}
            disabled={commitBusy && !waiting}
            onClick={press}
            onKeyDown={(event) => {
              // A held key repeats the click; one press is one step.
              if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
            }}
          >
            {reveal ? (last ? "See result" : "Next") : touched ? "Lock in" : "Resize it first"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * The board, driven by the server's view alone: the first country at its true size, the second
 * at the size the slider says, on one ground line; after the lock the second travels to its
 * true size and leaves the guess behind as a dashed trace, with the word, the points and one
 * fact. Nothing here knows the size to find before the lock: the view does not carry it, and
 * the two outlines share no scale.
 */
export function Board({ view, busy, commitBusy, act }: EstimateBoardProps<SizeUpView, SizeUpAction>) {
  const keyboardRef = useRef(false);
  const round = view.round;
  if (!round) return null;
  // What makes a round this round: its place and its two countries.
  const roundKey = `${round.index}:${round.target.name}:${round.reference.name}`;
  return <Round key={roundKey} round={round} phase={view.phase} busy={busy} commitBusy={commitBusy} act={act} keyboardRef={keyboardRef} />;
}
