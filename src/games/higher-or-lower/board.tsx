import { useEffect, useRef, type MouseEvent as ReactMouseEvent } from "react";
import { boardOwnsKeys, isGameHelpOpen, oncePerPress, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import type { HigherCall, HigherQuickView, QuickAction } from "@/games/quick-views";
import { held } from "@/games/quick-words";
import { useLocale } from "@/i18n/context";
import { callWords, cardParts, gapText } from "@/lib/game-logic/higher-or-lower/stats";
import { Button } from "@/ui/button";
import { ArrowDownIcon } from "@/ui/icons/arrow-down";
import { ArrowUpIcon } from "@/ui/icons/arrow-up";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import { useAutoAdvance, useAutoNextSetting } from "./auto-advance";
import { Tick } from "./tick";
import { BREATH_MS, TICK_MS } from "./timing";
import { higherWords, question, spokenVerdict, truthLine, unitLine } from "./words";
import "@/games/games.css";

interface BoardProps {
  view: HigherQuickView;
  /** A move is out and nothing covers the wait. */
  busy: boolean;
  /** Any move is out, also one the next pair already covers: a call waits until the pair is confirmed. */
  waiting: boolean;
  /** An error notice is showing. */
  failed: boolean;
  /** The call that is being confirmed. */
  pendingCall: HigherCall | null;
  act(action: QuickAction): void;
  /** The board's own timer sends this Next, not the player. */
  advance(): void;
}

/** The flag of a card: the clay relief at the size the card gives it. */
function CardFlag({ iso2 }: { iso2: string }) {
  const code = iso2.toLowerCase();
  // eslint-disable-next-line @next/next/no-img-element -- pre-sized local material renders
  return <span className="hl-flag"><img src={`/clay-flags/${code}.webp`} srcSet={`/clay-flags/${code}.240.webp 240w, /clay-flags/${code}.384.webp 384w, /clay-flags/${code}.webp 640w`} sizes="(min-width: 1024px) 200px, 96px" width={96} height={72} alt="" decoding="async" /></span>;
}

/** The longest names of the pool are set a step smaller, so that none needs a third line. */
const nameStep = (name: string) => (name.length > 24 ? 2 : name.length > 18 ? 1 : undefined);

export function Board({ view, busy, waiting, failed, pendingCall, act, advance }: BoardProps) {
  const locale = useLocale();
  const t = higherWords(locale), calls = callWords(view.stat, locale);
  const telling = useFrameTelling();
  const reveal = view.phase === "reveal" && view.right.value !== null;
  /** The verdict is out: the reveal is told, or it was never told here (a reload). */
  const told = reveal && telling.told;
  const root = useRef<HTMLDivElement>(null), controls = useRef<HTMLDivElement>(null);
  const keyboard = useRef(false);
  const [autoNext, setAutoNext] = useAutoNextSetting();
  const auto = useAutoAdvance({ reveal, told, round: view.round, busy, failed, enabled: autoNext, controls, advance });
  const last = view.round + 1 >= view.total;
  const answer: HigherCall | null = view.right.value === null ? null : view.right.value > view.left.value ? "higher" : "lower";
  const winner = told ? answer === "higher" ? "asked" : "known" : null;
  const ask = question(view.stat, view.right, locale);

  function call(direction: HigherCall, event?: ReactMouseEvent<HTMLElement>) {
    if (waiting || reveal || auto.dealing) return;
    if (event) { if (event.detail > 1 || !auto.live(event)) return; keyboard.current = event.detail === 0; auto.arm(view.round, event); }
    act({ t: "guess", c: direction });
  }
  function goOn() {
    if (busy || !reveal) return;
    // The first tap of an impatient player ends the telling, the next one goes on.
    if (!telling.armed()) { telling.skip(); return; }
    auto.cancel();
    act({ t: "next" });
  }
  /** Any tap on the stage goes on, except one on a control of its own (the switch, the source). */
  function stageTap(event: ReactMouseEvent<HTMLElement>) {
    if (!reveal || event.detail > 1 || !auto.live(event)) return;
    if (event.target instanceof Element && event.target.closest("button, a, summary, details, input, label")) return;
    goOn();
  }

  // The arrows answer, Enter goes on, from anywhere on the board.
  useWindowKey(event => {
    if (event.metaKey || event.ctrlKey || event.altKey || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    const onControl = target instanceof HTMLElement && /^(BUTTON|A|SUMMARY)$/.test(target.tagName);
    // Focus on a control that is not a call (help, back, the switch) keeps its keys to itself.
    const foreign = onControl && !target.closest(".hl-controls");
    const arrow = !foreign && (event.key === "ArrowUp" || event.key === "ArrowDown");
    // An arrow that comes too early or is held down is no call, but it does not move the page under the game either.
    if (arrow && (!reveal || keyboard.current)) event.preventDefault();
    if (event.repeat) return;
    if (arrow && !reveal) {
      keyboard.current = true;
      call(event.key === "ArrowUp" ? "higher" : "lower");
    } else if (reveal && event.key === "Enter" && !onControl) {
      event.preventDefault();
      keyboard.current = true;
      goOn();
    }
  });

  // A keyboard player keeps a place to stand when the buttons change.
  useEffect(() => {
    // The calls of a previewed pair are closed until the server has confirmed it: focus lands once they open.
    if (!busy && (reveal || !waiting) && keyboard.current) controls.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [reveal, busy, waiting]);

  const known = cardParts(view.stat, view.left.value, locale);
  const unit = unitLine(view.stat, view.year, locale);
  const gap = view.right.value === null ? "" : gapText(view.stat, view.left.value, view.right.value, locale);
  return <>
    <PlayStage ref={root} className="hl" data-round={view.round} data-state={told ? view.correct ? "right" : "wrong" : reveal ? "telling" : "open"} onClick={stageTap}>
      {/* One place for the question and the verdict that follows it: both keep two lines, so nothing below moves. */}
      <div className="hl-prompt">
        {told ? <p className="hl-verdict rv-verdict" data-ok={view.correct || undefined}>
          <span className="hl-verdict-mark" aria-hidden="true">{view.correct ? <CheckIcon size={20} /> : <CrossIcon size={20} />}</span>
          <span><b>{view.correct ? t.right : t.wrong}</b> {answer ? held(truthLine(view.stat, view.right, answer, locale)) : null}</span>
        </p> : <h2 className="hl-question" data-long={ask.length > 52 || undefined}>{held(ask)}</h2>}
      </div>
      <div className="hl-pair" key={view.round} data-doubled={view.doubled || undefined}>
        <div className="hl-card" data-side="known" data-win={winner === "known" || undefined}>
          <CardFlag iso2={view.left.iso2} />
          <div className="hl-text">
            <b className="hl-name" data-long={nameStep(view.left.name)}>{view.left.name}</b>
            <b className="hl-value num"><span className="hl-figure">{known.figure}</span>{known.word ? <> <span className="hl-word">{known.word}</span></> : null}</b>
            <small className="hl-unit">{winner === "known" ? <span className="hl-gap rv-verdict">{gap}</span> : unit}</small>
          </div>
        </div>
        <span className="hl-or" aria-hidden="true">{t.or}</span>
        <div className="hl-card" data-side="asked" data-open={!reveal || undefined} data-win={winner === "asked" || undefined}>
          <CardFlag iso2={view.right.iso2} />
          <div className="hl-text">
            {view.doubled ? <span className="hl-double">{t.double}</span> : null}
            <b className="hl-name" data-long={nameStep(view.right.name)}>{view.right.name}</b>
            <b className="hl-value num">{view.right.value === null || !reveal ? <><span className="hl-figure hl-open" aria-hidden="true">?</span><span className="sr-only">{t.open}</span></>
              : <Tick key={view.round} stat={view.stat} value={view.right.value} locale={locale} run={!telling.told} delay={BREATH_MS} ms={TICK_MS} />}</b>
            <small className="hl-unit">{winner === "asked" ? <span className="hl-gap rv-verdict">{gap}</span> : unit}</small>
          </div>
        </div>
      </div>
      <p className="sr-only" role="status" aria-atomic="true">{told ? spokenVerdict(view, locale) : ""}</p>
      {/* One row at the foot of the stage in both phases: the source of the figures and the switch for the automatic Next,
          there before the first countdown ever runs. */}
      <div className="hl-foot">
        <details className="hl-source" onToggle={event => { if (event.currentTarget.open) auto.cancel(); }}><summary>{t.source}</summary><p>{t.sourceLine(view.source, view.year)}</p></details>
        <button type="button" role="switch" aria-checked={autoNext} className="hl-auto" onClick={() => setAutoNext(!autoNext)}>{t.auto}<span className="hl-auto-track" aria-hidden="true" /></button>
      </div>
    </PlayStage>
    <PlayDock>
      <div ref={controls} className="hl-controls play-dock-row" role="group" aria-label={reveal ? last ? t.result : t.next : ask}>
        {reveal ? <Button block variant="primary" className="hl-next" disabled={busy} data-auto={auto.armed ? "armed" : undefined} onKeyDown={oncePerPress} onClick={event => {
          if (event.detail > 1 || !auto.live(event)) return;
          keyboard.current = event.detail === 0;
          goOn();
        }}>{last ? t.result : t.next}</Button> : (["lower", "higher"] as const).map(direction => <button className="hl-call" key={direction} type="button" data-call={direction}
          disabled={waiting || auto.dealing} data-rest={pendingCall !== null && pendingCall !== direction || undefined} aria-pressed={pendingCall === direction} onKeyDown={oncePerPress} onClick={event => call(direction, event)}>
          {direction === "higher" ? <ArrowUpIcon size={22} /> : <ArrowDownIcon size={22} />}{calls[direction]}
        </button>)}
      </div>
    </PlayDock>
  </>;
}
