import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { SLIDER_STEPS, START_STEP, STEPS_PER_DOUBLING, areaForStep, clampStep, type SizeUpPhase } from "@/lib/game-logic/size-up/rules";
import type { SizeUpRoundView, SizeUpView } from "@/lib/game-logic/size-up/view";
import { SIZE_WORDS, areaText, gapOf, gapText, held, sizeAnswer, sizeLine, relationText, startOf } from "@/lib/game-logic/size-up/words";
import { useLocale } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import type { EstimateBoardProps } from "@/features/play/estimate-remote-host";
import { KeyHint } from "@/features/play/key-hint";
import { boardOwnsKeys, isGameHelpOpen, typingIn, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import { useSlide, type Track } from "@/games/estimate-slide";
import { Button } from "@/ui/button";
import { CountUp } from "@/ui/count-up";
import { Flag } from "@/ui/flag";
import type { SizeUpAction } from "./codec";
import { doubledMark } from "./format";
import { Stage, StageKey } from "./stage";
import "@/games/games.css";

/** One press of "Smaller" or "Larger", in slider steps: 9 percent of the size, which an eye sees and the stated number follows. */
const PRESS_STEPS = 5;
/** Held down, a step button goes on after this long, by two steps every beat: a doubling a second. */
const HOLD_MS = 350;
const BEAT_MS = 50;
const BEAT_STEPS = 2;
/** The thumb is this wide (size-up.css), so its centre runs from half of it to the track's width less half of it. */
const THUMB = 28;
/** A slider nobody has touched moves once by itself, this long after the pair came up: out by this many steps and back. */
const NUDGE_AFTER_MS = 1500;
const NUDGE_MS = 900;
const NUDGE_STEPS = 16;

/** The keys of the slider, under the grey line of the dock where a keyboard is likely. */
const KEYS: Localized<string> = { en: "Arrow keys resize, with Shift in steps of ten, Enter locks", de: "Pfeiltasten ändern die Größe, mit Umschalt in Zehnerschritten, Enter legt fest" };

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

/**
 * The invitation of an untouched slider: after a moment the thumb goes out a little and comes back, and the
 * second country grows and shrinks with it, once. It is a picture only: the step the board would lock stays
 * where it was, and the first touch ends it. Not for a player who asked for less motion.
 */
function useNudge(idle: boolean): number {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (!idle || reducedMotion()) return;
    let frame = 0;
    const timer = window.setTimeout(() => {
      const began = performance.now();
      const draw = (now: number) => {
        const k = Math.min(1, (now - began) / NUDGE_MS);
        // out and back, then half as far the other way and back: a thumb that was tapped, not one that slides
        setOffset(Math.round(NUDGE_STEPS * Math.sin(k * Math.PI * 2) * (k < 0.5 ? 1 : 0.5)));
        if (k < 1) frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    }, NUDGE_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      setOffset(0);
    };
  }, [idle]);
  return idle ? offset : 0;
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
  const reveal = phase === "reveal" && round.guess !== null && round.truth !== null && round.points !== null;
  /** A reveal is drawn in two frames, so the shapes travel; a board loaded in a reveal starts settled. */
  const [settled, setSettled] = useState(reveal);
  const telling = useFrameTelling();
  const rangeRef = useRef<HTMLInputElement>(null);
  const action = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null);
  /** The way a step button that is held down goes, and whether it has already gone on by itself. */
  const [pressed, setPressed] = useState<-1 | 0 | 1>(0);
  const wentOn = useRef(false);
  const locale = useLocale(), t = SIZE_WORDS[locale];
  const nudge = useNudge(!touched && !reveal && !busy);

  function lockIn() {
    if (commitBusy || reveal || !touched) return;
    act({ t: "lock", s: step });
  }
  function goOn() {
    if (commitBusy || !reveal) return;
    // The first press of an impatient player ends the telling, the next one goes on.
    if (telling.armed()) act({ t: "next" });
    else telling.skip();
  }
  function move(to: number) {
    // A thumb that was only taken hold of has set no size.
    if (busy || reveal || clampStep(to) === step) return;
    setStep(clampStep(to));
    setTouched(true);
  }
  const slide = useSlide({ disabled: busy || reveal, at: (step + SLIDER_STEPS) / (2 * SLIDER_STEPS), track: trackOf, onSlide: (at) => move(-SLIDER_STEPS + at * 2 * SLIDER_STEPS) });
  function go() {
    if (reveal) goOn();
    else if (touched) lockIn();
    else rangeRef.current?.focus({ preventScroll: true });
  }

  // Enter does what the button does, from anywhere on the page.
  useWindowKey(event => {
    if (event.key !== "Enter" || event.repeat || event.metaKey || event.ctrlKey || event.altKey || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      // Enter on a focused button or link already presses it.
      if (target.isContentEditable || /^(BUTTON|A|SUMMARY|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target instanceof HTMLInputElement && target.type !== "range") return;
    }
    event.preventDefault();
    keyboardRef.current = true;
    go();
  });

  // Left and right size the country wherever the focus is, as on the slider: it takes the key and the focus, the page stays.
  useWindowKey(event => {
    const range = rangeRef.current;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" || event.metaKey || event.ctrlKey || event.altKey) return;
    if (!range || event.target === range || typingIn(event.target) || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    event.preventDefault();
    keyboardRef.current = true;
    range.focus({ preventScroll: true });
    move(step + (event.key === "ArrowRight" ? 1 : -1) * (event.shiftKey ? 10 : 1));
  });

  // A keyboard player keeps a place to stand: the button after a lock, the slider on a new pair.
  useEffect(() => {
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
    if (!pressed || busy || reveal) return;
    let timer = window.setTimeout(function beat() {
      wentOn.current = true;
      setStep((now) => clampStep(now + pressed * BEAT_STEPS));
      setTouched(true);
      timer = window.setTimeout(beat, BEAT_MS);
    }, HOLD_MS);
    const letGo = () => setPressed(0);
    window.addEventListener("pointerup", letGo);
    window.addEventListener("pointercancel", letGo);
    window.addEventListener("blur", letGo);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerup", letGo);
      window.removeEventListener("pointercancel", letGo);
      window.removeEventListener("blur", letGo);
    };
  }, [pressed, busy, reveal]);

  const { reference, target } = round;
  const locked = reveal && round.guess !== null ? round.guess : step;
  /** What is drawn: the locked or the set size, and for a moment the nudge on top of it. */
  const shown = clampStep(locked + nudge);
  const weight = round.doubled ? 2 : 1;
  const points = (round.points ?? 0) * weight;
  const last = round.index + 1 >= round.total;
  const fact = round.truth?.fact ?? "";
  const guessArea = areaForStep(reference.area, locked);
  const gap = round.truth ? gapText(gapOf(guessArea, round.truth.area), locale) : "";
  const relation = round.truth ? `${startOf(relationText(reference, { ...target, area: round.truth.area }, locale))}.` : "";
  const [before, between, after] = t.ask(target);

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
      "data-way": way,
      disabled: busy,
      // At its end the button keeps taking the pointer: a disabled one would swallow the news that it was let go.
      "aria-disabled": atEnd ? true : undefined,
      onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
        wentOn.current = false;
        if (event.pointerType !== "mouse" || event.button === 0) setPressed(way);
      },
      onPointerLeave: () => setPressed(0),
      onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>) => event.preventDefault(),
      onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
        // The click that ends a hold is not one more step. A press with a key (detail 0) always is one.
        if (!wentOn.current || event.detail === 0) move(step + way * PRESS_STEPS);
        wentOn.current = false;
      },
    };
  }

  return <>
    <PlayStage ref={root} className="su" data-phase={reveal ? "reveal" : "sizing"}>
      <div className="su-ask">
        <h2 className="su-title t-h3">
          {/* "next to" and every article with its noun are held by no-break spaces: no line of the question ends with "next" or "the" */}
          {before}<b className={wholeName(target.called)}>{held(target.called)}</b>{between}<b className={wholeName(reference.beside)}>{held(reference.beside)}</b>{after}
          {/* the mark of the round that counts double: it stands in the line of the question and adds none */}
          {round.doubled ? <> <span className="su-multiplier t-meta" aria-label={t.doubled}>{doubledMark(target.called, reference.beside) === "long" ? t.doubledLong : t.doubledShort}</span></> : null}
        </h2>
      </div>

      <div className="su-frame">
        <div className="su-stage-box">
          <Stage
            reference={reference}
            target={target}
            step={shown}
            truthArea={reveal && round.truth ? round.truth.area : null}
            settled={settled || (reveal && reducedMotion())}
            points={round.points ?? 0}
            label={reveal ? t.drawnTrue(fact) : t.drawn(target, reference, sizeLine(reference, step, locale))}
          />
        </div>
        {/* under the ground line: which shape is which. While sizing the black one is the true size and the ember one is the player's; the areas come with the lock */}
        <div className="su-names">
          <p className="su-name">
            <span className="su-name-line"><Flag iso2={reference.iso2} size="xs" alt="" eager /><b>{reference.name}</b></span>
            <span className="su-tag t-meta num">{reveal ? areaText(reference.area, locale) : t.trueSize}</span>
          </p>
          <p className="su-name su-name-target">
            <span className="su-name-line"><Flag iso2={target.iso2} size="xs" alt="" eager /><b>{target.name}</b></span>
            <span className="su-tag t-meta num">{reveal && round.truth ? areaText(round.truth.area, locale) : t.yours}</span>
          </p>
        </div>
      </div>

      <div className="su-foot">
        {reveal ? (
          /* hidden from a screen reader: the number counts up, and the status line below says all of it once */
          <div className="su-out" aria-hidden="true">
            <p className="su-verdict rv-verdict">
              <b className="su-gap">{gap}</b>
              <span className="su-points">
                <CountUp key={String(telling.told)} value={points} duration={400} animate={telling.told && telling.live} className="t-score" />
                <span className="su-of t-body">{t.of(100 * weight)}</span>
              </span>
            </p>
            {/* the two areas stand under the names now, so the line says only how the two compare */}
            <p className="su-fact rv-verdict">{relation}</p>
            {round.truth ? <StageKey guessArea={guessArea} truthArea={round.truth.area} points={round.points ?? 0} locale={locale} /> : null}
          </div>
        ) : (
          <div className="su-controls" role="group" aria-label={t.groupLabel(target)}>
            {/* not a live region: the slider's value text already speaks. It answers the question above and names no country, so it keeps its place while the number moves */}
            <p className="su-live" aria-live="off">{sizeAnswer(step, locale)}</p>
            <button {...stepper(-1)}>{t.smaller}</button>
            <div className="su-range" data-idle={touched ? undefined : ""} {...slide}>
              <input
                ref={rangeRef}
                type="range"
                min={-SLIDER_STEPS}
                max={SLIDER_STEPS}
                step={1}
                value={shown}
                aria-label={t.sliderLabel(target, reference)}
                aria-valuetext={sizeLine(reference, step, locale)}
                disabled={busy}
                onChange={(event) => move(Number(event.target.value))}
                onKeyDown={onRangeKey}
              />
            </div>
            <button {...stepper(1)}>{t.larger}</button>
          </div>
        )}

        {/* a screen reader hears the outcome of a lock, and the task of each new pair */}
        <p className="sr-only" role="status">
          {reveal
            ? `${gap}. ${points} ${t.of(100 * weight)}. ${t.said(sizeLine(reference, locked, locale))} ${fact}`
            : `${t.pair(round.index + 1, round.total)}. ${t.question(target, reference)}${round.doubled ? ` ${t.doubled}.` : ""}`}
        </p>
      </div>
    </PlayStage>
    <PlayDock ref={action} hint={<KeyHint keys={KEYS[locale]}>{t.hint}</KeyHint>}>
      {reveal || touched ? <Button
        block
        disabled={commitBusy}
        onClick={press}
        onKeyDown={(event) => {
          // A held key repeats the click; one press is one step.
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        }}
      >
        {reveal ? (last ? t.result : t.next) : t.lock}
      </Button> : undefined}
    </PlayDock>
  </>;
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
  const roundKey = `${round.index}:${round.target.iso2}:${round.reference.iso2}`;
  return <Round key={roundKey} round={round} phase={view.phase} busy={busy} commitBusy={commitBusy} act={act} keyboardRef={keyboardRef} />;
}
