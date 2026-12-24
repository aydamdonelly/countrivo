import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { boardOwnsKeys, isGameHelpOpen, playedByKeys, standOn, typingIn, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage } from "@/features/play/shell/stage";
import type { FlagSprintView, QuickAction } from "@/games/quick-views";
import { useLocale } from "@/i18n/context";
import { clayFlagSrc } from "@/lib/flag-assets";
import { Button } from "@/ui/button";
import { Clay } from "@/ui/clay";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import { Flag } from "@/ui/flag";
import { flagWords, longName } from "./words";
import "@/features/play/board.css";

/** Under this many ms the clock turns ember. */
const HOT_MS = 5000;
const TICK_MS = 100;
/**
 * An answer this soon after a flag came up was aimed at the one before it: a double tap, or the second tap on Start.
 * Nobody has read a flag and four names by then, so it is dropped instead of costing two seconds.
 */
const EARLY_MS = 250;
const tooEarly = (shownAt: number): boolean => performance.now() - shownAt < EARLY_MS;

/** `14.2`: tenths, rounded up so the clock reads 0.0 only when it has run out. */
function clockText(ms: number, comma: boolean): string {
  const text = (Math.ceil(Math.max(0, ms) / 100) / 10).toFixed(1);
  return comma ? text.replace(".", ",") : text;
}

function serverLeft(view: FlagSprintView): number {
  return view.deadline === null ? view.seconds * 1000 : view.deadline - view.serverNow;
}

interface SprintBoardProps {
  view: FlagSprintView;
  /** A move is out. */
  busy: boolean;
  /** The answer that is being confirmed. */
  pendingChoice: number | null;
  /** The median time an answer of this run took to come back, in ms; null before the first one. */
  roundTrip: number | null;
  act(action: QuickAction): void;
}

/**
 * The Flag Quiz sprint. Everything renders from the server view, so the first HTML already shows the ready
 * screen or the running flag. The countdown is derived from the server's deadline and the server time the view
 * was made at: the client only adds the time elapsed since it received the view. When the countdown reaches
 * zero the board asks the server to close the run; the server decides on its own clock either way.
 *
 * An answer is sent when the finger goes down, not when it comes up: the server stamps the time of receipt, so
 * every millisecond here is the player's. How the answer went shows with the next flag, which is already there.
 */
export function Board({ view, busy, pendingChoice, roundTrip, act }: SprintBoardProps) {
  const locale = useLocale(), t = flagWords(locale);
  const running = view.stage === "running" && view.deadline !== null;
  // The time left as last measured for this view; a new view starts from its own server values.
  const [tick, setTick] = useState(() => ({ view, left: serverLeft(view) }));
  const left = tick.view === view ? tick.left : serverLeft(view);
  const finishedFor = useRef<FlagSprintView | null>(null);
  const root = useRef<HTMLDivElement>(null), opts = useRef<HTMLDivElement>(null);
  /** The answer the keyboard stands on, or null while it stands on the four as a whole. */
  const stood = useRef<number | null>(null);
  /** A finger went down on an answer: the click at the end of that press says nothing of its own, whichever flag stands there by then. */
  const pressed = useRef(false);
  /** When the flag on screen came up. */
  const shownAt = useRef(0);
  const out = running && left <= 0;

  useEffect(() => {
    if (view.stage !== "running" || view.deadline === null) return;
    const deadline = view.deadline;
    const offset = view.serverNow - Date.now();
    const measure = () => setTick({ view, left: deadline - (Date.now() + offset) });
    measure();
    const id = window.setInterval(measure, TICK_MS);
    return () => window.clearInterval(id);
  }, [view]);

  // Time is up on this client: close the run once per view, after any answer in flight.
  useEffect(() => {
    if (!out || busy || finishedFor.current === view) return;
    finishedFor.current = view;
    act({ t: "finish" });
  }, [out, busy, view, act]);

  useLayoutEffect(() => { shownAt.current = performance.now(); }, [view.stage, view.round]);

  function answer(i: number) {
    if (busy || out || view.stage !== "running" || tooEarly(shownAt.current)) return;
    act({ t: "answer", i });
  }
  function onDown(event: ReactPointerEvent<HTMLButtonElement>, i: number) {
    if (!event.isPrimary || event.pointerType === "mouse" && event.button !== 0) return;
    pressed.current = true;
    answer(i);
  }
  function onClick(event: ReactMouseEvent<HTMLButtonElement>, i: number) {
    const ending = pressed.current && event.detail > 0;
    pressed.current = false;
    // A key, a screen reader or a script: no finger went down for this click.
    if (!ending) answer(i);
  }

  useWindowKey(event => {
    const target = event.target;
    if (typingIn(target) || event.metaKey || event.ctrlKey || event.altKey || isGameHelpOpen()) return;
    if (view.stage === "running") {
      // While the clock runs the page stays: one stray Space or Page Down would scroll the flag away and cost the
      // only run of the day. Space on a button still presses it. And 1 to 4 answer wherever the page stands.
      if (target instanceof HTMLElement && target.closest("dialog")) return;
      const pressing = event.key === " " && target instanceof HTMLElement && /^(BUTTON|SUMMARY)$/.test(target.tagName);
      if (/^( |PageDown|PageUp|Home|End|Arrow(Up|Down|Left|Right))$/.test(event.key) && !pressing) event.preventDefault();
      const i = Number(event.key) - 1;
      if (event.repeat || busy || out || !Number.isInteger(i) || i < 0 || i >= view.options.length) return;
      event.preventDefault();
      if (!tooEarly(shownAt.current)) act({ t: "answer", i });
      return;
    }
    if (event.repeat || !boardOwnsKeys(root.current)) return;
    if (view.stage === "ready" && (event.key === "Enter" || event.key === " ")) {
      if (target instanceof HTMLElement && /^(BUTTON|A|SUMMARY)$/.test(target.tagName)) return;
      event.preventDefault();
      if (!busy) act({ t: "start" });
    }
  });

  // A keyboard player keeps a place to stand through the sprint: the four answers as a whole, where 1 to 4 answer and
  // Space presses nothing, or the answer they chose to stand on. Never the first answer by itself: the Space that
  // started the clock would name the first flag.
  useEffect(() => {
    if (view.stage !== "running" || busy || !playedByKeys() || document.activeElement && document.activeElement !== document.body) return;
    standOn(stood.current === null ? opts.current : opts.current?.querySelectorAll("button")[stood.current] ?? opts.current);
  }, [view.stage, view.round, busy]);

  if (view.stage === "ready") {
    return <>
      <PlayStage ref={root} className="fs" data-stage="ready">
        <div className="fs-ready">
          <Clay object="cl-05" state="wave1" alternate="wave2" className="fs-clay" sizes="160px" loading="eager" />
          <p className="fs-seconds"><b className="num">{view.seconds}</b> <span>{t.seconds}</span></p>
          <p className="fs-rule">{t.rule}</p>
          {view.known ? null : <ul className="fs-facts" aria-label={t.factsLabel}>{t.facts(view.penaltySeconds, view.target, view.mode === "daily").map(fact => <li key={fact}>{fact}</li>)}</ul>}
        </div>
      </PlayStage>
      <PlayDock>
        <Button block variant="primary" className="fs-start-button" disabled={busy} onClick={event => { if (event.detail < 2) act({ t: "start" }); }}>{t.start}</Button>
      </PlayDock>
    </>;
  }

  if (view.stage !== "running" || !view.flagSrc) return <><PlayStage ref={root} className="fs" data-stage="over"><p className="fs-time" role="status">{t.timeUp}</p></PlayStage><PlayDock hint={t.result} /></>;
  const ms = Math.max(0, left);
  const fraction = Math.max(0, Math.min(1, ms / (view.seconds * 1000)));
  const hot = ms <= HOT_MS;
  return <>
    <PlayStage ref={root} className="fs" data-stage="running" data-hot={hot || undefined} data-out={out || undefined} data-round-trip-ms={roundTrip ?? undefined}>
      <div className="fs-head">
        <p className="fs-clock" role="timer" aria-label={t.left(Math.ceil(ms / 1000))}><b className="num" suppressHydrationWarning>{clockText(ms, locale === "de")}</b><span>s</span></p>
        <div className="fs-bar" aria-hidden="true"><i style={{ transform: `scaleX(${fraction})` }} /></div>
      </div>
      {/* How the answer before went, over the flag that is already the next one: told at once, never by a wait. Its own small
          flag stands before the name, so that nobody reads it as the name of the flag below. */}
      <p className="fs-last" aria-live="polite">
        {view.last ? <span key={view.round} className="fs-told" data-ok={view.last.correct || undefined}>
          <i aria-hidden="true">{view.last.correct ? <CheckIcon size={14} /> : <CrossIcon size={14} />}</i>
          <Flag iso2={view.last.iso2} size="xs" alt="" eager />
          {view.last.correct ? t.right(view.last.answer) : <><b className="num">{t.penalty(view.penaltySeconds)}</b> {view.last.told}</>}
        </span> : null}
      </p>
      <div className="fs-box">
        {/* eslint-disable-next-line @next/next/no-img-element -- opaque filename deliberately never identifies the flag */}
        <img key={view.flagSrc} src={clayFlagSrc(view.flagSrc)} alt={t.flagAlt} width={640} height={480} decoding="async" fetchPriority="high" />
        {out ? <p className="fs-time" role="status">{t.timeUp}</p> : null}
      </div>
    </PlayStage>
    <PlayDock>
      <div ref={opts} className="fs-opts play-dock-row" role="group" aria-label={t.which} tabIndex={-1} onFocus={event => { if (event.target === event.currentTarget) stood.current = null; }}>
        {/* One button per place, not per flag: the answer a keyboard stands on is still there when the next flag comes. */}
        {view.options.map((option, i) => <button type="button" className="fs-opt" key={i} disabled={busy || out} aria-pressed={pendingChoice === i}
          onPointerDown={event => onDown(event, i)} onClick={event => onClick(event, i)} onFocus={() => { stood.current = playedByKeys() ? i : null; }}>
          <span className="fs-opt-name" data-long={longName(option) || undefined}>{option}</span>
          <span className="fs-opt-key num" aria-hidden="true">{i + 1}</span>
        </button>)}
      </div>
    </PlayDock>
  </>;
}
