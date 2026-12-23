import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { cssRgb, hslToRgb, hueName, unpackRgb, type Hsl } from "@/lib/game-logic/flag-mixer/colour";
import { mixerView, type FlagMixerState, type MixerView } from "@/lib/game-logic/flag-mixer/engine";
import { isGameHelpOpen } from "@/features/play/keys";
import type { BoardProps } from "@/games/types";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { CountUp } from "@/ui/count-up";
import { FlagArt } from "./flag-art";
import type { MixerAction } from "./module";
import "./flag-mixer.css";

/** The hue slider starts at 300 degrees: the reds sit together a sixth of the way in, and no flag colour lies on the seam. */
const HUE_SEAM = 300;
/** The thumb's width in CSS pixels; the track picture is inset by half of it (flag-mixer.css). */
const THUMB = 28;
/** A reveal ignores Next for this long, so a second tap meant for "Lock in" cannot skip it. */
const ARM_MS = 350;

interface SliderProps {
  label: string;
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
 * One slider row, 44 px tall. The row owns the pointer (press or drag anywhere on it, and the
 * page does not scroll under the finger); a native range input inside it owns the keyboard and
 * the screen reader. Arrows move by one, Shift with an arrow or Page Up and Page Down by ten.
 */
function Slider({ label, min, max, value, valueText, track, className, disabled, onChange }: SliderProps) {
  const id = useId();
  const dragging = useRef(false);
  const ratio = (value - min) / (max - min);

  function valueAt(clientX: number, row: HTMLElement): number {
    const box = row.getBoundingClientRect();
    const at = Math.max(0, Math.min(1, (clientX - box.left - THUMB / 2) / (box.width - THUMB)));
    return Math.round(min + at * (max - min));
  }
  function start(event: ReactPointerEvent<HTMLDivElement>) {
    if (disabled || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = true;
    event.currentTarget.querySelector("input")?.focus({ preventScroll: true });
    onChange(valueAt(event.clientX, event.currentTarget));
  }
  function move(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragging.current && !disabled) onChange(valueAt(event.clientX, event.currentTarget));
  }
  function end(event: ReactPointerEvent<HTMLDivElement>) {
    dragging.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function key(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const up = event.key === "PageUp" || (event.shiftKey && (event.key === "ArrowRight" || event.key === "ArrowUp"));
    const down = event.key === "PageDown" || (event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowDown"));
    if (!up && !down) return;
    event.preventDefault();
    onChange(Math.max(min, Math.min(max, value + (up ? 10 : -10))));
  }

  return (
    <div className="fm-row">
      <label className="fm-label t-meta" htmlFor={id}>{label}</label>
      <div className={cn("fm-slider", className)} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <span className="fm-track" style={track ? { backgroundImage: track } : undefined} aria-hidden="true" />
        <input id={id} className="fm-range" type="range" min={min} max={max} step={1} value={value} aria-valuetext={valueText} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} onKeyDown={key} />
        <span className="fm-thumb" style={{ left: `calc(${ratio} * (100% - ${THUMB}px))` }} aria-hidden="true" />
      </div>
    </div>
  );
}

export interface MixerBoardProps {
  view: MixerView;
  busy: boolean;
  onLock(mix: Hsl): void;
  onNext(): void;
}

/**
 * The board, driven by a view alone: the flag with one colour swapped for the mix, three
 * sliders and "Lock in"; after the lock both flags side by side, the two colours touching, the
 * points and one sentence about the difference. A server-owned daily can render this component
 * from the view it sends.
 */
export function MixerBoard({ view, busy, onLock, onNext }: MixerBoardProps) {
  const round = view.round;
  // What makes a round this round: its place, its flag, its colour and where the sliders open.
  const roundKey = round ? `${round.index}:${round.iso3}:${round.mixSlot}:${round.start.h}` : "";
  const [seenKey, setSeenKey] = useState(roundKey);
  const [mix, setMix] = useState<Hsl>(round?.start ?? { h: 0, s: 0, l: 0 });
  const [touched, setTouched] = useState(false);
  // A new flag resets the sliders to its opening colour (state from a prop, no effect).
  if (round && roundKey !== seenKey) {
    setSeenKey(roundKey);
    setMix(round.start);
    setTouched(false);
  }
  const hintId = useId();
  const keyboard = useRef(false);
  const revealedAt = useRef(0);
  const controls = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLDivElement>(null);
  const reveal = view.phase === "reveal" && round !== null && round.guess !== null && round.target !== null;

  function lock() {
    if (busy || reveal || !touched) return;
    onLock(mix);
  }
  function next() {
    if (busy || !reveal || performance.now() - revealedAt.current < ARM_MS) return;
    onNext();
  }
  function change(part: Partial<Hsl>) {
    setMix((current) => ({ ...current, ...part }));
    setTouched(true);
  }

  // Enter locks the mix or takes the next flag from anywhere on the page.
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
      keyboard.current = true;
      if (reveal) next();
      else lock();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The reveal arms Next after a beat. A keyboard player keeps a place to stand: the button
  // after a lock, the hue slider on a new flag.
  useEffect(() => {
    if (reveal) revealedAt.current = performance.now();
    if (!keyboard.current) return;
    if (reveal) action.current?.querySelector("button")?.focus();
    else controls.current?.querySelector("input")?.focus();
  }, [reveal, roundKey]);

  if (!round) return null;

  const mixed = cssRgb(hslToRgb(reveal && round.guess ? round.guess : mix));
  const target = reveal && round.target !== null ? cssRgb(unpackRgb(round.target)) : null;
  const weight = round.doubled ? 2 : 1;
  const last = round.index + 1 >= round.total;
  const flagProps = { art: round.art, palette: round.palette, mixSlot: round.mixSlot };
  const at = (h: number, s: number, l: number) => cssRgb(hslToRgb({ h, s, l }));

  function press(event: ReactMouseEvent<HTMLElement>) {
    keyboard.current = event.detail === 0;
    // The second click of a double click belongs to "Lock in", not to Next.
    if (reveal) {
      if (event.detail < 2) next();
    } else lock();
  }

  return (
    <div className="fm" data-phase={reveal ? "reveal" : "mixing"}>
      <div className="fm-head">
        {round.doubled ? <p className="fm-double t-meta">Last flag, counts double</p> : null}
        <p className="fm-lead t-meta">{reveal ? "The flag of" : `Mix the ${round.family} in the flag of`}</p>
        <h2 className="fm-country t-h3">{round.name}</h2>
      </div>

      {reveal && target ? (
        <>
          <div className="fm-pair">
            <figure className="fm-fig">
              <FlagArt {...flagProps} colour={mixed} prefix="fm-a-" label={`Your mix in the flag of ${round.name}`} />
              <figcaption className="t-meta">Your mix</figcaption>
            </figure>
            <figure className="fm-fig fm-real">
              <FlagArt {...flagProps} colour={target} prefix="fm-b-" label={`The flag of ${round.name} in our flag set`} />
              <figcaption className="t-meta">Our flag set</figcaption>
            </figure>
          </div>
          <div className="fm-out" aria-hidden="true">
            <span className="fm-seam">
              <i style={{ backgroundColor: mixed }} />
              <i style={{ backgroundColor: target }} />
            </span>
            <span className="fm-pts">
              <CountUp value={(round.points ?? 0) * weight} duration={400} animate className="t-score-l" />
              <span className="fm-of t-body">of {100 * weight}</span>
            </span>
            <p className="fm-diff t-body">{round.difference}</p>
          </div>
        </>
      ) : (
        <>
          <div className="fm-stage">
            <FlagArt {...flagProps} colour={mixed} prefix="fm-a-" label={`The flag of ${round.name} with your mix in place of the ${round.family}`} />
          </div>
          <div className="fm-controls" role="group" aria-label={`Mix the ${round.family}`} ref={controls}>
            <Slider
              label="Hue"
              className="fm-hue"
              min={0}
              max={359}
              value={(mix.h - HUE_SEAM + 360) % 360}
              valueText={`${hueName(mix.h)}, ${mix.h} degrees`}
              disabled={busy}
              onChange={(position) => change({ h: (position + HUE_SEAM) % 360 })}
            />
            <Slider
              label="Vividness"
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
          ? `${(round.points ?? 0) * weight} of ${100 * weight} points. ${round.difference ?? ""}`
          : `Flag ${round.index + 1} of ${round.total}. Mix the ${round.family} in the flag of ${round.name}.${round.doubled ? " Counts double." : ""}`}
      </p>
      <p className="sr-only" id={hintId}>Move a slider before you lock in.</p>
      <div className="fm-act" ref={action}>
        <Button
          block
          className="fm-cta"
          aria-disabled={!reveal && !touched ? true : undefined}
          aria-describedby={!reveal && !touched ? hintId : undefined}
          disabled={busy}
          onClick={press}
          onKeyDown={(event) => {
            // A held key repeats the click; one press is one step.
            if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
          }}
        >
          {reveal ? (last ? "See result" : "Next") : "Lock in"}
        </Button>
      </div>
    </div>
  );
}

/** The generic host's board: the local state turned into the view. */
export function Board({ state, dispatch, busy }: BoardProps<FlagMixerState, MixerAction>) {
  const view = useMemo(() => mixerView(state), [state]);
  return <MixerBoard view={view} busy={busy} onLock={(mix) => dispatch({ t: "lock", h: mix.h, s: mix.s, l: mix.l })} onNext={() => dispatch({ t: "next" })} />;
}
