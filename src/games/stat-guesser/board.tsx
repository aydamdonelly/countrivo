import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { KeyHint } from "@/features/play/key-hint";
import { boardOwnsKeys, isGameHelpOpen, oncePerPress, playedByKeys, standOn, typingIn, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import type { QuickAction, StatQuickView, StatRuler } from "@/games/quick-views";
import { held, inSentence } from "@/games/quick-words";
import { useLocale } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { Button } from "@/ui/button";
import { CountUp } from "@/ui/count-up";
import { Flag } from "@/ui/flag";
import { rulerScale } from "./scale";
import { contextLine, gapText, relationText, statName, statQuestion, valueText } from "./words";
import "@/games/games.css";

interface Words {
  hint: string; keys: string; lock: string; next: string; result: string; guess: string; answer: string; double: string; of: (max: number) => string;
  slider: (name: string) => string; none: string; spoken: (guess: string, answer: string, gap: string, points: number, max: number) => string;
}

const TEXT: Localized<Words> = {
  en: { hint: "Slide to your number", keys: "Arrow keys slide, with Shift in small steps, Enter locks", lock: "Lock in", next: "Next", result: "See result", guess: "Your guess", answer: "Answer", double: "Counts double", of: max => `of ${max}`,
    slider: name => `Your guess for ${name}`, none: "No guess yet", spoken: (guess, answer, gap, points, max) => `You said ${guess}. The answer is ${answer}. ${gap}. ${points} of ${max} points.` },
  de: { hint: "Zieh den Regler auf deine Zahl", keys: "Pfeiltasten schieben, mit Umschalt feiner, Enter legt fest", lock: "Festlegen", next: "Weiter", result: "Zum Ergebnis", guess: "Dein Tipp", answer: "Antwort", double: "Zählt doppelt", of: max => `von ${max}`,
    slider: name => `Dein Tipp für ${name}`, none: "Noch kein Tipp", spoken: (guess, answer, gap, points, max) => `Dein Tipp: ${guess}. Die Antwort ist ${answer}. ${gap}. ${points} von ${max} Punkten.` },
};

function position(ruler: StatRuler, value: number): number {
  const raw = ruler.kind === "magnitude" ? Math.log(Math.max(value, ruler.min) / ruler.min) / Math.log(ruler.max / ruler.min) : (value - ruler.min) / (ruler.max - ruler.min);
  return Math.max(0, Math.min(1, raw));
}
function nearest(ruler: StatRuler, point: number): number {
  let index = 0, distance = Infinity;
  ruler.steps.forEach((value, i) => { const d = Math.abs(position(ruler, value) - point); if (d < distance) { index = i; distance = d; } });
  return index;
}

/** How far a label keeps from the line that runs past it. */
const LINE_CLEAR = 5;

/**
 * A label stands centred over its mark and stays inside the ruler: the one thing a style sheet cannot work out.
 * The line of the upper country runs past the lower label, not through it: where the two marks are close, the
 * lower label steps aside and still stands over its own mark.
 */
function fitLabels(box: HTMLElement): void {
  const width = box.clientWidth, left = box.getBoundingClientRect().left;
  const marks = [...box.querySelectorAll<HTMLElement>(".sg-ref")].map(mark => ({ row: mark.dataset.row, label: mark.querySelector<HTMLElement>(".sg-ref-label"), point: mark.getBoundingClientRect().left - left }));
  const line = marks.find(({ row }) => row === "far")?.point;
  const moves: { label: HTMLElement; by: number }[] = [];
  for (const { row, label, point } of marks) {
    if (!label) continue;
    const own = label.offsetWidth, away = line === undefined ? 0 : line - point;
    let start = point - own / 2;
    if (line !== undefined && row === "near" && Math.abs(away) > LINE_CLEAR && Math.abs(away) < own / 2 + LINE_CLEAR) start = away > 0 ? line - LINE_CLEAR - own : line + LINE_CLEAR;
    moves.push({ label, by: Math.max(0, Math.min(width - own, start)) - point });
  }
  for (const { label, by } of moves) label.style.transform = `translateX(${by}px)`;
}

interface BoardProps {
  view: StatQuickView;
  /** A move is out and nothing covers the wait: the pin rests. */
  busy: boolean;
  /** Any move is out: the button waits. */
  commitBusy: boolean;
  act(action: QuickAction): void;
}

/**
 * One round from the untouched ruler to its reveal. Keyed by the round, so a new country starts with the pin at
 * rest: no guess is made for the player, the number shows a dash and the button comes with the first move.
 */
export function Board({ view, busy, commitBusy, act }: BoardProps) {
  const locale = useLocale(), t = TEXT[locale];
  const telling = useFrameTelling();
  const { ruler, stat } = view;
  const [pin, setPin] = useState(0);
  const [touched, setTouched] = useState(false);
  const box = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null), dock = useRef<HTMLDivElement>(null);
  const dragging = useRef(false), keyboard = useRef(false);
  const reveal = view.phase === "reveal" && view.actualValue !== null && view.guessValue !== null && view.points !== null;
  const guess = reveal && view.guessValue !== null ? view.guessValue : ruler.steps[pin];
  const actual = reveal ? view.actualValue : null;
  const pinAt = reveal || touched ? position(ruler, guess) : 0;
  const truthAt = actual === null ? null : position(ruler, actual);
  const live = !busy && !reveal;
  const last = view.round + 1 >= view.total;
  const weight = view.doubled ? 2 : 1;
  const scale = rulerScale(stat, ruler, locale);

  useLayoutEffect(() => { if (box.current) fitLabels(box.current); }, [view.refs]);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let active = true;
    const observer = new ResizeObserver(() => fitLabels(element));
    observer.observe(element);
    void document.fonts.ready.then(() => { if (active) fitLabels(element); });
    return () => { active = false; observer.disconnect(); };
  }, [view.refs]);

  function move(to: number) {
    if (!live) return;
    setPin(Math.min(ruler.steps.length - 1, Math.max(0, to)));
    setTouched(true);
  }
  function moveAt(clientX: number) {
    const bounds = box.current?.getBoundingClientRect();
    if (bounds) move(nearest(ruler, (clientX - bounds.left) / bounds.width));
  }
  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!live || event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = true;
    keyboard.current = false;
    moveAt(event.clientX);
  }
  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    dragging.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function lockIn() {
    if (commitBusy || reveal || !touched) return;
    act({ t: "lock", i: pin });
  }
  function goOn() {
    if (commitBusy || !reveal) return;
    // The first press of an impatient player ends the telling, the next one goes on.
    if (telling.armed()) act({ t: "next" });
    else telling.skip();
  }
  function go() {
    if (reveal) goOn();
    else if (touched) lockIn();
    else root.current?.querySelector<HTMLElement>(".sg-knob")?.focus({ preventScroll: true });
  }
  /** Where a key takes the pin, or null for a key that is not the ruler's. */
  function keyStep(event: { key: string; shiftKey: boolean }): number | null {
    const upward = event.key === "ArrowRight" || event.key === "ArrowUp", downward = event.key === "ArrowLeft" || event.key === "ArrowDown";
    const end = ruler.steps.length - 1, above = ruler.coarse.filter(step => step > pin), below = ruler.coarse.filter(step => step < pin).reverse();
    // An arrow goes to the next round number, Shift with an arrow one fine step.
    if (upward || downward) return !touched ? upward ? ruler.coarse.find(step => step > 0) ?? 1 : 0 : event.shiftKey ? pin + (upward ? 1 : -1) : upward ? above[0] ?? end : below[0] ?? 0;
    // Page Up and Page Down go three round numbers: a power of ten, or fifteen points of a share.
    if (event.key === "PageUp") return above[2] ?? end;
    if (event.key === "PageDown") return below[2] ?? 0;
    if (event.key === "Home") return 0;
    if (event.key === "End") return end;
    return null;
  }
  function onKnobKey(event: ReactKeyboardEvent<HTMLSpanElement>) {
    if (isGameHelpOpen() || !live || event.ctrlKey || event.altKey || event.metaKey) return;
    const next = keyStep(event);
    if (next === null) return;
    event.preventDefault();
    keyboard.current = true;
    move(next);
  }

  // Left and right set the number wherever the focus is, as on the pin: it takes the key and the focus, the page stays.
  useWindowKey(event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" || event.metaKey || event.ctrlKey || event.altKey) return;
    const knob = root.current?.querySelector<HTMLElement>(".sg-knob");
    if (!knob || !live || event.target === knob || typingIn(event.target) || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    const next = keyStep(event);
    if (next === null) return;
    event.preventDefault();
    keyboard.current = true;
    standOn(knob);
    move(next);
  });

  // A new number of a game played with the keys starts with the focus on the pin: the board is drawn anew for every round.
  useEffect(() => {
    if (view.round > 0 && playedByKeys()) { keyboard.current = true; standOn(root.current?.querySelector<HTMLElement>(".sg-knob")); }
  }, [view.round]);

  // Enter does what the button does, from anywhere on the board.
  useWindowKey(event => {
    if (event.key !== "Enter" || event.repeat || event.metaKey || event.ctrlKey || event.altKey || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(BUTTON|A|SUMMARY|TEXTAREA|SELECT|INPUT)$/.test(target.tagName))) return;
    event.preventDefault();
    keyboard.current = true;
    go();
  });

  // A keyboard player keeps a place to stand: the button after a lock.
  useEffect(() => {
    if (keyboard.current && reveal) dock.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [reveal]);

  function press(event: ReactMouseEvent<HTMLElement>) {
    keyboard.current = event.detail === 0;
    // The second click of a double click belongs to "Lock in", not to Next.
    if (event.detail >= 2) return;
    go();
  }

  const shownGuess = valueText(stat, guess, locale);
  const gap = reveal && actual !== null ? gapText(stat, guess, actual, locale) : "";
  const points = (view.points ?? 0) * weight;
  // One line of neighbours: a third name goes when the three would not fit a phone.
  const near = view.context.map(country => inSentence(country, locale));
  while (near.length > 1 && contextLine(near, locale).length > 46) near.pop();
  const context = reveal ? contextLine(near, locale) : "";
  return <>
    <PlayStage ref={root} className="sg" data-round={view.round} data-state={reveal ? "reveal" : touched ? "set" : "rest"}>
      <div className="sg-q">
        <h2 className="sg-question">{held(statQuestion(stat, view.country, locale))}</h2>
        <p className="sg-stat"><Flag iso2={view.country.iso2} size="xs" alt="" eager />{statName(stat, locale)}{view.year ? `, ${view.year}` : ""}{view.doubled ? <span className="sg-double">{t.double}</span> : null}</p>
      </div>
      {reveal && actual !== null ? <div className="sg-live" data-reveal>
        <p className="sg-you"><i className="sg-key-pin" aria-hidden="true" />{t.guess}: <b className="num">{shownGuess}</b></p>
        <p className="sg-answer rv-truth"><i className="sg-key-truth" aria-hidden="true" /><span className="sr-only">{t.answer}: </span><b className="num">{valueText(stat, actual, locale)}</b></p>
        <p className="sg-outcome"><span className="sg-gap rv-gap">{gap}</span><span className="sg-points rv-verdict num"><b>+{telling.live ? <CountUp value={points} duration={400} /> : points}</b> {t.of(100 * weight)}</span></p>
        <p className="sg-context rv-verdict">{context}</p>
      </div> : <div className="sg-live">
        <span className="sg-cap">{t.guess}</span>
        <b className="sg-number num" data-open={!touched || undefined}>{touched ? shownGuess : <><span aria-hidden="true">–</span><span className="sr-only">{t.none}</span></>}</b>
        <p className="sg-relation">{touched ? held(relationText(stat, guess, view.refs, locale)) : ""}</p>
      </div>}
      <p className="sr-only" role="status" aria-atomic="true">{reveal && actual !== null && telling.told ? t.spoken(shownGuess, valueText(stat, actual, locale), gap, points, 100 * weight) : ""}</p>
      <div className="sg-ruler" data-done={!live || undefined} onPointerDown={startDrag} onPointerMove={event => { if (dragging.current && live) moveAt(event.clientX); }} onPointerUp={endDrag} onPointerCancel={endDrag}>
        <div className="sg-box" ref={box}>
          <span className="sg-line" aria-hidden="true" />
          <span className="sg-end lo">{scale.lo}</span>
          <span className="sg-end hi">{scale.hi}</span>
          {scale.marks.map(mark => <span className="sg-mark sg-scale" key={mark.value} data-on={mark.on === "all" ? undefined : mark.on} style={{ left: `${mark.at * 100}%` }}><i>{mark.label}</i></span>)}
          {view.refs.map((ref, i) => <span className="sg-mark sg-ref" data-row={i === 0 ? "near" : "far"} key={ref.iso3} style={{ left: `${position(ruler, ref.value) * 100}%` }}>
            <span className="sg-tick" />
            <span className="sg-ref-label"><Flag iso2={ref.iso2} size="xs" alt="" /><span className="sg-ref-text"><span className="sg-ref-name">{ref.name}</span><b className="num">{valueText(stat, ref.value, locale)}</b></span></span>
          </span>)}
          {reveal && truthAt !== null ? <span className="sg-span rv-gap" aria-hidden="true" data-way={truthAt >= pinAt ? "up" : "down"} style={{ left: `${Math.min(pinAt, truthAt) * 100}%`, width: `${Math.abs(truthAt - pinAt) * 100}%` }} /> : null}
          {truthAt !== null ? <span className="sg-mark sg-truth rv-truth" style={{ left: `${truthAt * 100}%` }} aria-hidden="true"><span className="sg-tick" /><span className="sg-dot" /></span> : null}
          <span className="sg-mark sg-pin" data-rest={!reveal && !touched || undefined} style={{ left: `${pinAt * 100}%` }}>
            <span className="sg-knob" role="slider" tabIndex={live ? 0 : -1} aria-label={t.slider(view.country.name)} aria-valuemin={0} aria-valuemax={ruler.steps.length - 1} aria-valuenow={pin}
              aria-valuetext={touched || reveal ? shownGuess : t.none} aria-disabled={!live} onKeyDown={onKnobKey}><i /></span>
          </span>
        </div>
      </div>
    </PlayStage>
    <PlayDock ref={dock} hint={<KeyHint keys={t.keys}>{t.hint}</KeyHint>}>
      {reveal ? <Button block variant="primary" className="sg-cta" disabled={commitBusy} onClick={press} onKeyDown={oncePerPress}>{last ? t.result : t.next}</Button>
        : touched ? <Button block variant="primary" className="sg-cta" disabled={commitBusy} pending={commitBusy} onClick={press}>{t.lock}</Button> : null}
    </PlayDock>
  </>;
}
