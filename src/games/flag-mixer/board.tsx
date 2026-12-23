import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { cssRgb, hslToRgb, hueName, unpackRgb, type Hsl } from "@/lib/game-logic/flag-mixer/colour";
import type { MixerPhase } from "@/lib/game-logic/flag-mixer/rules";
import type { MixerRoundView, MixerView } from "@/lib/game-logic/flag-mixer/view";
import type { EstimateBoardProps } from "@/features/play/estimate-remote-host";
import { isGameHelpOpen } from "@/features/play/keys";
import { useSlide, type Track } from "@/games/estimate-slide";
import { roundWord } from "@/games/estimate-views";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { CountUp } from "@/ui/count-up";
import { FlagArt } from "./flag-art";
import type { MixerAction } from "./codec";
import "./flag-mixer.css";

/** The hue slider starts at 300 degrees: the reds sit together a sixth of the way in, and no flag colour lies on the seam. */
const HUE_SEAM = 300;
/** The thumb's width in CSS pixels; the track picture is inset by half of it (flag-mixer.css). */
const THUMB = 28;
/** A reveal ignores Next for this long, so a second tap meant for "Lock in" cannot skip it. */
const ARM_MS = 350;
/** The stripes are taken out of the page this long after they began to fade, whether or not the fade reported its end. */
const STRIPES_OUT_MS = 600;
/** A press counts in the lower part of a row, this high: the track with room for a finger around it. */
const PRESS_BAND = 44;
interface SliderProps {
  label: string;
  /** The value in words, shown at the right of the caption. */
  caption: string;
  min: number;
  max: number;
  value: number;
  /** What a screen reader says for the value. */
  valueText: string;
  /** The track picture, when it follows the mix. */
  track?: string;
  className?: string;
  disabled: boolean;
  onChange(value: number): void;
}

/**
 * One slider row: a caption line (the label, and the value in words) over the track. The row
 * draws the slider and takes the pointer; a native range input inside it owns the keyboard and
 * the screen reader. Arrows move by one, Shift with an arrow or Page Up and Page Down by ten.
 *
 * A press counts where the slider is: in the lower 44 px of the row, and never on the words of
 * the caption. How the thumb follows a finger, a mouse or a pen: src/games/estimate-slide.ts.
 */
function Slider({ label, caption, min, max, value, valueText, track, className, disabled, onChange }: SliderProps) {
  const id = useId();
  const ratio = (value - min) / (max - min);

  /** The thumb's centre runs along the track picture. */
  function trackOf(row: HTMLElement): Track {
    const box = (row.querySelector(".fm-track") ?? row).getBoundingClientRect();
    return { left: box.left, width: box.width };
  }
  /** True where the slider is: the lower part of the row, off the words of the caption. */
  function onSlider(event: ReactPointerEvent<HTMLElement>): boolean {
    const row = event.currentTarget;
    if (event.clientY < row.getBoundingClientRect().bottom - PRESS_BAND) return false;
    for (const word of row.querySelectorAll(".fm-cap > *")) {
      const box = word.getBoundingClientRect();
      if (event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom) return false;
    }
    return true;
  }
  const slide = useSlide({
    disabled,
    at: ratio,
    track: trackOf,
    takes: onSlider,
    onSlide(at) {
      // A thumb that was only taken hold of has mixed nothing.
      const to = Math.round(min + at * (max - min));
      if (to !== value) onChange(to);
    },
  });
  function key(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const up = event.key === "PageUp" || (event.shiftKey && (event.key === "ArrowRight" || event.key === "ArrowUp"));
    const down = event.key === "PageDown" || (event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowDown"));
    if (!up && !down) return;
    event.preventDefault();
    onChange(Math.max(min, Math.min(max, value + (up ? 10 : -10))));
  }

  return (
    <div className={cn("fm-row", className)} {...slide}>
      <div className="fm-cap t-meta">
        <label htmlFor={id}>{label}</label>
        <span className="num" aria-hidden="true">{caption}</span>
      </div>
      <div className="fm-slider">
        <span className="fm-track" style={track ? { backgroundImage: track } : undefined} aria-hidden="true" />
        <input id={id} className="fm-range" type="range" min={min} max={max} step={1} value={value} aria-valuetext={valueText} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} onKeyDown={key} />
        <span className="fm-thumb" style={{ left: `calc(${ratio} * (100% - ${THUMB}px))` }} aria-hidden="true" />
      </div>
    </div>
  );
}

interface RoundProps {
  round: MixerRoundView;
  phase: MixerPhase;
  busy: boolean;
  commitBusy: boolean;
  act(action: MixerAction): void;
  /** Whether the last step was made with the keyboard; it outlives a round, so the board owns it. */
  keyboardRef: RefObject<boolean>;
}

/**
 * One flag from its opening colour to its reveal. Keyed by the round, so a new flag (or a
 * fresh practice board) starts from its own opening colour, untouched and striped.
 */
function Round({ round, phase, busy, commitBusy, act, keyboardRef }: RoundProps) {
  const [mix, setMix] = useState<Hsl>(round.start);
  const [touched, setTouched] = useState(false);
  /** The stripes over the part to mix: on until a slider moves, then fading out, then gone. */
  const [stripes, setStripes] = useState<"on" | "out" | "off">("on");
  const [nudge, setNudge] = useState(false);
  /** The waiting button was pressed: the hue thumb wears the ring, whatever the pointer was, until a slider moves. */
  const [asked, setAsked] = useState(false);
  const hintId = useId();
  const revealedAt = useRef(0);
  const controls = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLDivElement>(null);
  const reveal = phase === "reveal" && round.guess !== null && round.target !== null;

  function lock() {
    if (commitBusy || reveal || !touched) return;
    act({ t: "lock", h: mix.h, s: mix.s, l: mix.l });
  }
  function next() {
    if (commitBusy || !reveal || performance.now() - revealedAt.current < ARM_MS) return;
    act({ t: "next" });
  }
  /** The untouched button is no dead end: it sends the player to the sliders. */
  function remind() {
    controls.current?.querySelector("input")?.focus({ preventScroll: true });
    setNudge(true);
    setAsked(true);
  }
  function change(part: Partial<Hsl>) {
    setMix((current) => ({ ...current, ...part }));
    setAsked(false);
    if (touched) return;
    setTouched(true);
    setStripes(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "off" : "out");
  }
  function step() {
    if (reveal) next();
    else if (touched) lock();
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
      step();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The reveal arms Next after a beat. A keyboard player keeps a place to stand: the button
  // after a lock, the hue slider on a new flag.
  useEffect(() => {
    if (reveal) revealedAt.current = performance.now();
    if (!keyboardRef.current) return;
    if (reveal) action.current?.querySelector("button")?.focus();
    else controls.current?.querySelector("input")?.focus();
  }, [reveal, keyboardRef]);

  // The faded stripes leave the page even when the fade never reports its end (a hidden tab).
  useEffect(() => {
    if (stripes !== "out") return;
    const id = window.setTimeout(() => setStripes("off"), STRIPES_OUT_MS);
    return () => window.clearTimeout(id);
  }, [stripes]);

  const mixed = cssRgb(hslToRgb(reveal && round.guess ? round.guess : mix));
  const target = reveal && round.target !== null ? cssRgb(unpackRgb(round.target)) : null;
  const weight = round.doubled ? 2 : 1;
  const points = (round.points ?? 0) * weight;
  const last = round.index + 1 >= round.total;
  const flagProps = { art: round.art, palette: round.palette, mixSlot: round.mixSlot };
  const at = (h: number, s: number, l: number) => cssRgb(hslToRgb({ h, s, l }));
  const waiting = !reveal && !touched;

  function press(event: ReactMouseEvent<HTMLElement>) {
    keyboardRef.current = event.detail === 0;
    // The second click of a double click belongs to "Lock in", not to Next.
    if (reveal && event.detail >= 2) return;
    step();
  }

  return (
    <div className="fm" data-phase={reveal ? "reveal" : "mixing"}>
      <div className="fm-head">
        {/* the same mark as on the other dailies: it stands beside the task and adds no line, so the last flag sits where the others sat */}
        <div className="fm-task">
          <p className="fm-lead t-body">{reveal ? "The flag of" : <>Mix the <b>{round.family}</b> in the flag of</>}</p>
          {round.doubled ? <span className="fm-multiplier t-meta" aria-label="This round counts double">×2</span> : null}
        </div>
        <h2 className="fm-country t-h2">{round.name}</h2>
      </div>

      {reveal && target ? (
        <>
          <div className="fm-pair">
            <figure className="fm-fig">
              <FlagArt {...flagProps} colour={mixed} prefix="fm-a-" label={`Your mix in the flag of ${round.name}`} />
              <figcaption className="t-meta">Your mix</figcaption>
            </figure>
            <figure className="fm-fig fm-real">
              <FlagArt {...flagProps} colour={target} prefix="fm-b-" label={`The flag of ${round.name}`} />
              <figcaption className="t-meta">The flag</figcaption>
            </figure>
          </div>
          {/* hidden from a screen reader: the number counts up, and the status line below says all of it once */}
          <div className="fm-out" aria-hidden="true">
            <span className="fm-seam">
              <i style={{ backgroundColor: mixed }} />
              <i style={{ backgroundColor: target }} />
            </span>
            <p className="fm-pts">
              <b className="fm-word t-h3">{roundWord(round.points ?? 0)}</b>
              <CountUp value={points} duration={400} animate className="t-score-l" />
              <span className="fm-of t-body">of {100 * weight}</span>
            </p>
            <p className="fm-diff t-body">{round.difference}</p>
          </div>
        </>
      ) : (
        <>
          <div
            className="fm-stage"
            data-hatch={stripes}
            onTransitionEnd={(event) => {
              if (stripes === "out" && event.propertyName === "opacity") setStripes("off");
            }}
          >
            <FlagArt {...flagProps} colour={mixed} prefix="fm-a-" hatch={stripes !== "off"} label={`The flag of ${round.name} with your mix in place of the ${round.family}`} />
          </div>
          <div
            className={cn("fm-controls", nudge && "fm-nudge")}
            role="group"
            aria-label={`Mix the ${round.family}`}
            data-asked={asked ? "" : undefined}
            ref={controls}
            onAnimationEnd={(event) => {
              if (event.animationName === "fm-nudge") setNudge(false);
            }}
          >
            {/* always rendered and as tall when it empties, so nothing jumps when the stripes go */}
            <p className="fm-yours t-meta" id={hintId}>{touched ? "" : "The striped part is yours."}</p>
            <Slider
              label="Hue"
              className="fm-hue"
              caption={hueName(mix.h)}
              min={0}
              max={359}
              value={(mix.h - HUE_SEAM + 360) % 360}
              valueText={`${hueName(mix.h)}, ${mix.h} degrees`}
              disabled={busy}
              onChange={(position) => change({ h: (position + HUE_SEAM) % 360 })}
            />
            <Slider
              label="Vividness"
              caption={`${mix.s}%`}
              min={0}
              max={100}
              value={mix.s}
              valueText={`${mix.s} percent`}
              track={`linear-gradient(to right, ${at(mix.h, 0, mix.l)}, ${at(mix.h, 100, mix.l)})`}
              disabled={busy}
              onChange={(s) => change({ s })}
            />
            <Slider
              label="Lightness"
              caption={`${mix.l}%`}
              min={0}
              max={100}
              value={mix.l}
              valueText={`${mix.l} percent`}
              track={`linear-gradient(to right, ${at(mix.h, mix.s, 0)}, ${at(mix.h, mix.s, 50)}, ${at(mix.h, mix.s, 100)})`}
              disabled={busy}
              onChange={(l) => change({ l })}
            />
          </div>
        </>
      )}

      {/* a screen reader hears the outcome of a lock, and the task of each new flag */}
      <p className="sr-only" role="status">
        {reveal
          ? `${roundWord(round.points ?? 0)}. ${points} of ${100 * weight}. ${round.difference ?? ""}`
          : `Flag ${round.index + 1} of ${round.total}. Mix the ${round.family} in the flag of ${round.name}.${round.doubled ? " Counts double." : ""}`}
      </p>
      <div className="fm-act" ref={action}>
        <Button
          block
          variant={waiting ? "secondary" : "primary"}
          className="fm-cta"
          aria-disabled={waiting ? true : undefined}
          aria-describedby={waiting ? hintId : undefined}
          disabled={commitBusy && !waiting}
          onClick={press}
          onKeyDown={(event) => {
            // A held key repeats the click; one press is one step.
            if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
          }}
        >
          {reveal ? (last ? "See result" : "Next") : touched ? "Lock in" : "Mix the colour first"}
        </Button>
        {reveal ? null : <p className="fm-keys t-meta">Arrows mix, Shift for steps of ten, Enter locks</p>}
      </div>
    </div>
  );
}

/**
 * The board, driven by the server's view alone: the flag with one colour swapped for the mix,
 * three sliders and "Lock in"; after the lock both flags side by side, the two colours
 * touching, the word, the points and one sentence about the difference. Nothing here knows
 * the shade to mix before the lock: the view does not carry it.
 */
export function Board({ view, busy, commitBusy, act }: EstimateBoardProps<MixerView, MixerAction>) {
  const keyboardRef = useRef(false);
  const round = view.round;
  if (!round) return null;
  // What makes a round this round: its place, its flag, its colour and where the sliders open.
  const roundKey = `${round.index}:${round.name}:${round.mixSlot}:${round.start.h}`;
  return <Round key={roundKey} round={round} phase={view.phase} busy={busy} commitBusy={commitBusy} act={act} keyboardRef={keyboardRef} />;
}
