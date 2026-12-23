import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { SLIDER_STEPS, START_STEP, STEPS_PER_DOUBLING, areaForStep, clampStep, formatArea, formatGuess, guessLine, guessRelation, heldName, type SizeUpPhase } from "@/lib/game-logic/size-up/rules";
import type { SizeUpRoundView, SizeUpView } from "@/lib/game-logic/size-up/view";
import type { EstimateBoardProps } from "@/features/play/estimate-remote-host";
import { isGameHelpOpen } from "@/features/play/keys";
import { useSlide, type Track } from "@/games/estimate-slide";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { CountUp } from "@/ui/count-up";
import { Flag } from "@/ui/flag";
import type { SizeUpAction } from "./codec";
import { doubledMark, sizeWord } from "./format";
import { Stage, StageKey } from "./stage";
import "./size-up.css";

/** A reveal ignores Next for this long, so a second tap meant for "Lock in" cannot skip it. */
const ARM_MS = 350;
/** One press of "Smaller" or "Larger", in slider steps: 9 percent of the size, which an eye sees and the stated number follows. */
const PRESS_STEPS = 5;
/** Held down, a step button goes on after this long, by two steps every beat: a doubling a second. */
const HOLD_MS = 350;
const BEAT_MS = 50;
const BEAT_STEPS = 2;
/** The thumb is this wide (size-up.css), so its centre runs from half of it to the track's width less half of it. */
const THUMB = 28;

function trackOf(element: HTMLElement): Track {
  const box = element.getBoundingClientRect();
  return { left: box.left + THUMB / 2, width: box.width - THUMB };
}

/** Nothing travels for a player who asked for less motion: their reveal is drawn in its final state at once. */
function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The class of a name that is one word with a hyphen in it ("Guinea-Bissau", "Timor-Leste"): the question is
 * balanced over its lines and would end the first one after the hyphen, so such a name is kept whole. A name of
 * several words still breaks between them.
 */
function wholeName(called: string): string | undefined {
  return called.includes("-") && !/\s/.test(called) ? "su-whole" : undefined;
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
  /** The way a step button that is held down goes, and whether it has already gone on by itself. */
  const [held, setHeld] = useState<-1 | 0 | 1>(0);
  const wentOn = useRef(false);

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
    // A thumb that was only taken hold of has set no size.
    if (busy || reveal || clampStep(to) === step) return;
    setStep(clampStep(to));
    setTouched(true);
    setAsked(false);
  }
  const slide = useSlide({ disabled: busy || reveal, at: (step + SLIDER_STEPS) / (2 * SLIDER_STEPS), track: trackOf, onSlide: (at) => move(-SLIDER_STEPS + at * 2 * SLIDER_STEPS) });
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

  // A step button held down goes on until it is let go, wherever that happens.
  useEffect(() => {
    if (!held || busy || reveal) return;
    let timer = window.setTimeout(function beat() {
      wentOn.current = true;
      setStep((now) => clampStep(now + held * BEAT_STEPS));
      setTouched(true);
      setAsked(false);
      timer = window.setTimeout(beat, BEAT_MS);
    }, HOLD_MS);
    const letGo = () => setHeld(0);
    window.addEventListener("pointerup", letGo);
    window.addEventListener("pointercancel", letGo);
    window.addEventListener("blur", letGo);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerup", letGo);
      window.removeEventListener("pointercancel", letGo);
      window.removeEventListener("blur", letGo);
    };
  }, [held, busy, reveal]);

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
    // The arrows move one fine step and Shift with an arrow ten, as in Flag Mixer. Page Up doubles the size and Page
    // Down halves it: five presses from the middle to an end. Home and End are the browser's own.
    if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      move(step + (event.key === "PageUp" ? STEPS_PER_DOUBLING : -STEPS_PER_DOUBLING));
      return;
    }
    const up = event.shiftKey && (event.key === "ArrowRight" || event.key === "ArrowUp");
    const down = event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowDown");
    if (!up && !down) return;
    event.preventDefault();
    move(step + (up ? 10 : -10));
  }

  /** The handlers of "Smaller" (-1) and "Larger" (1): a press moves PRESS_STEPS, holding it goes on. */
  function stepper(way: -1 | 1) {
    const atEnd = step === way * SLIDER_STEPS;
    return {
      type: "button" as const,
      className: "su-step t-cta",
      disabled: busy,
      // At its end the button keeps taking the pointer: a disabled one would swallow the news that it was let go.
      "aria-disabled": atEnd ? true : undefined,
      onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
        wentOn.current = false;
        if (event.pointerType !== "mouse" || event.button === 0) setHeld(way);
      },
      onPointerLeave: () => setHeld(0),
      onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>) => event.preventDefault(),
      onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
        // The click that ends a hold is not one more step. A press with a key (detail 0) always is one.
        if (!wentOn.current || event.detail === 0) move(step + way * PRESS_STEPS);
        wentOn.current = false;
      },
    };
  }

  return (
    <div className="su" data-phase={reveal ? "reveal" : "sizing"}>
      <div className="su-ask">
        <h2 className="su-title t-h3">
          {/* "next to" and every article with its noun are held by no-break spaces: no line of the question ends with "next" or "the" */}
          How big is <b className={wholeName(target.called)}>{heldName(target.called)}</b> next&nbsp;to <b className={wholeName(reference.called)}>{heldName(reference.called)}</b>?
          {/* the mark of the round that counts double: it stands in the line of the question and adds none */}
          {round.doubled ? <> <span className="su-multiplier t-meta" aria-label="This round counts double">{doubledMark(target.called, reference.called)}</span></> : null}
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
            <span className="su-area t-meta num">{reveal && round.truth ? formatArea(round.truth.area) : `about ${formatGuess(areaForStep(reference.area, shown))}`}</span>
          </p>
        </div>
        <div className="su-stage-box">
          <Stage
            reference={reference}
            target={target}
            step={shown}
            truthArea={reveal && round.truth ? round.truth.area : null}
            settled={settled || (reveal && reducedMotion())}
            points={round.points ?? 0}
            label={reveal ? `At the true size. ${fact}` : `${target.name} drawn at ${guessLine(reference.called, shown)}, beside ${reference.called} at its true size`}
          />
        </div>
      </div>

      <div className="su-foot">
        {reveal ? (
          /* hidden from a screen reader: the number counts up, and the status line below says all of it once */
          <div className="su-out" aria-hidden="true">
            {round.truth ? <StageKey guessArea={areaForStep(reference.area, shown)} truthArea={round.truth.area} points={round.points ?? 0} /> : null}
            <p className="su-points">
              <b className="su-word t-h3">{sizeWord(round.points ?? 0)}</b>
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
            <div className="su-range" {...slide}>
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
              <button {...stepper(-1)}>Smaller</button>
              {/* not a live region: the slider's value text already speaks; two blocks, so the country keeps its line while the number moves */}
              <p className="su-live" aria-live="off"><span>{guessRelation(step)}</span> <span>{reference.called}</span></p>
              <button {...stepper(1)}>Larger</button>
            </div>
            {/* shown where a keyboard is at hand (the sheet decides); it stands in the room the outcome of a lock needs anyway */}
            <p className="su-keys t-meta">Arrows size, Shift for steps of ten, Enter locks</p>
          </div>
        )}

        {/* a screen reader hears the outcome of a lock, and the task of each new pair */}
        <p className="sr-only" role="status">
          {reveal
            ? `${sizeWord(round.points ?? 0)}. ${points} of ${100 * weight}. You said ${guessLine(reference.called, shown)}. ${fact}`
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
