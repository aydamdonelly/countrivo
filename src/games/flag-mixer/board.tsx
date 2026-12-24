import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { cssRgb, hslToRgb, hueName, unpackRgb, type Hsl } from "@/lib/game-logic/flag-mixer/colour";
import type { MixerPhase } from "@/lib/game-logic/flag-mixer/rules";
import type { MixerRoundView, MixerView } from "@/lib/game-logic/flag-mixer/view";
import { MIX_WORDS, familyWord, hueWord, lightWord, ownerText, vividWord } from "@/lib/game-logic/flag-mixer/words";
import { useLocale } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import type { EstimateBoardProps } from "@/features/play/estimate-remote-host";
import { KeyHint } from "@/features/play/key-hint";
import { boardOwnsKeys, isGameHelpOpen, typingIn, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import { useSlide, type Track } from "@/games/estimate-slide";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { CountUp } from "@/ui/count-up";
import { FlagArt } from "./flag-art";
import type { MixerAction } from "./codec";
import "@/games/games.css";

/** The hue slider starts at 300 degrees: the reds sit together a sixth of the way in, and no flag colour lies on the seam. */
const HUE_SEAM = 300;
/** The stripes are taken out of the page this long after they began to fade, whether or not the fade reported its end. */
const STRIPES_OUT_MS = 600;
/** A press counts in the lower part of a row, this high: the track with room for a finger around it. */
const PRESS_BAND = 44;
/** The keys of the three sliders, under the grey line of the dock where a keyboard is likely: it names the slider the arrows move. */
const KEYS: Localized<(slider: string) => string> = {
  en: slider => `Left and right mix ${slider}, up and down change the slider, Enter locks`,
  de: slider => `Links und rechts: ${slider}. Hoch und runter: anderer Regler. Enter legt fest`,
};

interface SliderProps {
  label: string;
  /** The value in words, shown at the right of the caption: a colour, "strong", "pale". Never a number. */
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
  /** Up or down on this slider: the keyboard goes to the one above (-1) or below (1). */
  onLeave(way: -1 | 1): void;
  /** The keyboard stands on this slider. */
  onEnter(): void;
}

/**
 * One slider row: a caption line (the label, and the value in words) over the track. The row
 * draws the slider and takes the pointer; a native range input inside it owns the keyboard and
 * the screen reader. Left and right move by one, with Shift or Page Up and Page Down by ten; up and down go to
 * the slider above or below, because there are three of them and a hand on the arrows should reach them all.
 *
 * A press counts where the slider is: in the lower 44 px of the row, and never on the words of
 * the caption. How the thumb follows a finger, a mouse or a pen: src/games/estimate-slide.ts.
 */
function Slider({ label, caption, min, max, value, valueText, track, className, disabled, onChange, onLeave, onEnter }: SliderProps) {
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
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      onLeave(event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    const up = event.key === "PageUp" || (event.shiftKey && event.key === "ArrowRight");
    const down = event.key === "PageDown" || (event.shiftKey && event.key === "ArrowLeft");
    if (!up && !down) return;
    event.preventDefault();
    onChange(Math.max(min, Math.min(max, value + (up ? 10 : -10))));
  }

  return (
    <div className={cn("fm-row", className)} {...slide}>
      <div className="fm-cap t-meta">
        <label htmlFor={id}>{label}</label>
        <span aria-hidden="true">{caption}</span>
      </div>
      <div className="fm-slider">
        <span className="fm-track" style={track ? { backgroundImage: track } : undefined} aria-hidden="true" />
        <input id={id} className="fm-range" type="range" min={min} max={max} step={1} value={value} aria-valuetext={valueText} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} onKeyDown={key} onFocus={onEnter} />
        {/* the thumb's place along the track; its width is the sheet's (--fm-thumb), so the hue slider can be the large one */}
        <span className="fm-thumb" style={{ left: `calc(${ratio} * (100% - var(--fm-thumb)))` }} aria-hidden="true" />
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
  /** The slider the arrows move: hue, vividness or lightness. It is the one the keyboard last stood on. */
  const [slider, setSlider] = useState(0);
  const telling = useFrameTelling();
  const controls = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null);
  const reveal = phase === "reveal" && round.guess !== null && round.target !== null;
  const locale = useLocale(), t = MIX_WORDS[locale];

  function lock() {
    if (commitBusy || reveal || !touched) return;
    act({ t: "lock", h: mix.h, s: mix.s, l: mix.l });
  }
  function next() {
    if (commitBusy || !reveal) return;
    // The first press of an impatient player ends the telling, the next one goes on.
    if (telling.armed()) act({ t: "next" });
    else telling.skip();
  }
  function change(part: Partial<Hsl>) {
    setMix((current) => ({ ...current, ...part }));
    if (touched) return;
    setTouched(true);
    setStripes(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "off" : "out");
  }
  function step() {
    if (reveal) next();
    else if (touched) lock();
    else controls.current?.querySelector("input")?.focus({ preventScroll: true });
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
    step();
  });

  /** The keyboard goes to the slider above or below and stays inside the three. */
  function leave(way: -1 | 1) {
    const inputs = controls.current?.querySelectorAll("input");
    inputs?.[Math.max(0, Math.min(inputs.length - 1, slider + way))]?.focus({ preventScroll: true });
  }

  // The arrows mix wherever the focus is: left and right move the slider the keyboard last stood on, up and down
  // go to the next one. The slider takes the key and the focus, the page stays.
  useWindowKey(event => {
    if (!/^Arrow(Left|Right|Up|Down)$/.test(event.key) || event.metaKey || event.ctrlKey || event.altKey) return;
    const inputs = controls.current?.querySelectorAll("input");
    if (!inputs?.length || busy || typingIn(event.target) || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    // On a slider the slider itself answers.
    if (event.target instanceof Node && controls.current?.contains(event.target)) return;
    event.preventDefault();
    keyboardRef.current = true;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") { leave(event.key === "ArrowDown" ? 1 : -1); return; }
    inputs[slider]?.focus({ preventScroll: true });
    const by = (event.key === "ArrowRight" ? 1 : -1) * (event.shiftKey ? 10 : 1);
    if (slider === 0) change({ h: (Math.max(0, Math.min(359, (mix.h - HUE_SEAM + 360) % 360 + by)) + HUE_SEAM) % 360 });
    else if (slider === 1) change({ s: Math.max(0, Math.min(100, mix.s + by)) });
    else change({ l: Math.max(0, Math.min(100, mix.l + by)) });
  });

  // A keyboard player keeps a place to stand: the button after a lock, the hue slider on a new flag.
  useEffect(() => {
    if (!keyboardRef.current) return;
    if (reveal) action.current?.querySelector("button")?.focus({ preventScroll: true });
    else controls.current?.querySelector("input")?.focus({ preventScroll: true });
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

  function press(event: ReactMouseEvent<HTMLElement>) {
    keyboardRef.current = event.detail === 0;
    // The second click of a double click belongs to "Lock in", not to Next.
    if (reveal && event.detail >= 2) return;
    step();
  }

  const owner = ownerText(round.owner);
  const multiplier = round.doubled ? <> <span className="fm-multiplier t-meta" aria-label={t.doubled}>×2</span></> : null;

  return <>
    <PlayStage ref={root} className="fm" data-phase={reveal ? "reveal" : "mixing"}>
      <div className="fm-ask">
        {/* one sentence, the colour and the country in ink; the mark of the doubled round stands in its line and adds none */}
        <h2 className="fm-title t-h3">
          {reveal ? <>{t.flag}{round.owner.lead}<b>{round.owner.name}</b></> : <>{t.task[0]}<b>{familyWord(round.family, locale)}</b>{t.task[1]}{round.owner.lead}<b>{round.owner.name}</b></>}
          {multiplier}
        </h2>
      </div>

      {reveal && target ? (
        <>
          <div className="fm-pair">
            <figure className="fm-fig">
              <FlagArt {...flagProps} colour={mixed} prefix="fm-a-" label={t.mixed(owner)} />
              <figcaption className="t-meta">{t.yourMix}</figcaption>
            </figure>
            <figure className="fm-fig fm-real">
              <FlagArt {...flagProps} colour={target} prefix="fm-b-" label={t.real(owner)} />
              <figcaption className="t-meta">{t.theFlag}</figcaption>
            </figure>
          </div>
          {/* hidden from a screen reader: the number counts up, and the status line below says all of it once */}
          <div className="fm-out" aria-hidden="true">
            <span className="fm-seam">
              <i style={{ backgroundColor: mixed }} />
              <i style={{ backgroundColor: target }} />
            </span>
            <p className="fm-verdict rv-verdict">
              <b className="fm-gap">{round.verdict}</b>
              <span className="fm-points">
                <CountUp key={String(telling.told)} value={points} duration={400} animate={telling.told && telling.live} className="t-score" />
                <span className="fm-of">{t.of(100 * weight)}</span>
              </span>
            </p>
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
            <FlagArt {...flagProps} colour={mixed} prefix="fm-a-" hatch={stripes !== "off"} label={t.mixing(owner, round.family)} />
          </div>
          {/* Hue first: it is the large slider, and it moves once by itself when nobody has touched anything. The two
              fine ones stand back until a slider has moved, then come up. All three work from the first second. */}
          <div className="fm-controls" role="group" aria-label={t.groupLabel(round.family)} data-quiet={touched ? undefined : ""} ref={controls}>
            <Slider
              label={t.hue}
              className="fm-hue"
              caption={hueWord(hueName(mix.h), locale)}
              min={0}
              max={359}
              value={(mix.h - HUE_SEAM + 360) % 360}
              valueText={t.degrees(hueWord(hueName(mix.h), locale), mix.h)}
              disabled={busy}
              onChange={(position) => change({ h: (position + HUE_SEAM) % 360 })}
              onLeave={leave}
              onEnter={() => setSlider(0)}
            />
            <Slider
              label={t.vividness}
              className="fm-fine"
              caption={vividWord(mix.s, locale)}
              min={0}
              max={100}
              value={mix.s}
              valueText={t.level(vividWord(mix.s, locale), mix.s)}
              track={`linear-gradient(to right, ${at(mix.h, 0, mix.l)}, ${at(mix.h, 100, mix.l)})`}
              disabled={busy}
              onChange={(s) => change({ s })}
              onLeave={leave}
              onEnter={() => setSlider(1)}
            />
            <Slider
              label={t.lightness}
              className="fm-fine"
              caption={lightWord(mix.l, locale)}
              min={0}
              max={100}
              value={mix.l}
              valueText={t.level(lightWord(mix.l, locale), mix.l)}
              track={`linear-gradient(to right, ${at(mix.h, mix.s, 0)}, ${at(mix.h, mix.s, 50)}, ${at(mix.h, mix.s, 100)})`}
              disabled={busy}
              onChange={(l) => change({ l })}
              onLeave={leave}
              onEnter={() => setSlider(2)}
            />
          </div>
        </>
      )}

      {/* a screen reader hears the outcome of a lock, and the task of each new flag */}
      <p className="sr-only" role="status">
        {reveal
          ? `${round.verdict ?? ""}. ${points} ${t.of(100 * weight)}. ${round.difference ?? ""}`
          : `${t.round(round.index + 1, round.total)}. ${t.taskLine(round.family, owner)}.${round.doubled ? ` ${t.doubled}.` : ""}`}
      </p>
    </PlayStage>
    <PlayDock ref={action} hint={<KeyHint keys={KEYS[locale]([t.hue, t.vividness, t.lightness][slider])}>{t.hint}</KeyHint>}>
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
 * The board, driven by the server's view alone: the flag with one colour swapped for the mix,
 * three sliders and "Lock in"; after the lock both flags side by side, the two colours
 * touching, the difference in colour words and the points. Nothing here knows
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
