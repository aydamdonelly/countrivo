"use client";

/*
 * The race: the clock of the room, the question on this player's screen and its answers. Nothing here
 * knows a right answer before the server has judged one: a right answer simply brings the next question,
 * a wrong one comes back with the truth and a pause.
 */
import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { useWindowKey } from "@/features/play/keys";
import { useText } from "@/i18n/context";
import { clockText } from "@/lib/party/standing";
import type { PartyQuestionView, PartyRevealView } from "@/lib/party/types";
import { Flag } from "@/ui/flag";
import { PARTY_TEXT } from "./text";
import type { PartyRoomState } from "./use-party";

interface AnswerProps {
  options: readonly string[];
  /** The option on its way to the server. */
  picked: number | null;
  reveal: PartyRevealView | null;
  closed: boolean;
  /** What is asked, as the name of the group of answers: a screen reader hears it when the focus comes in. */
  asked: string;
  /** Whether the answers of the question before had the focus when they left. */
  keepRef: RefObject<boolean>;
  onAnswer(choice: number): void;
}

/** A held key answers once: the question after it is not answered by the same press. */
const once = (event: ReactKeyboardEvent) => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };

/*
 * The answers of one question. A button that cannot be pressed just now (the answer is on its way, the
 * truth is shown) says so but keeps the focus; a disabled one would drop it to the page. When the next
 * question takes this one's place, its first answer takes the focus over (as it does when the round begins
 * and the focus is nowhere), so a player without a mouse stays in the round.
 */
function Answers({ options, picked, reveal, closed, asked, keepRef, onAnswer }: AnswerProps) {
  const settled = reveal !== null;
  const off = closed || settled || picked !== null;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = box.current;
    // Also when nothing has the focus: the button that started the round is gone, and so was the question before a pause.
    if (keepRef.current || document.activeElement === document.body) { keepRef.current = false; node?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true }); }
    return () => { keepRef.current = !!node && node.contains(document.activeElement); };
  }, [keepRef]);
  return <div ref={box} className="pq-opts" data-count={options.length} role="group" aria-label={asked}>
    {options.map((label, index) => {
      const state = settled ? (index === reveal.correct ? "right" : index === reveal.picked ? "wrong" : "dim") : picked === index ? "picked" : picked !== null ? "dim" : undefined;
      return <button key={index} type="button" className="pq-opt" data-state={state} aria-disabled={off || undefined} onKeyDown={once} onClick={() => { if (!off) onAnswer(index); }}>
        <span>{label}</span>
      </button>;
    })}
  </div>;
}

function Question({ question, reveal }: { question: PartyQuestionView; reveal: PartyRevealView | null }) {
  const t = useText(PARTY_TEXT);
  if (question.kind === "flags") {
    return <div className="pq-flag">
      {/* eslint-disable-next-line @next/next/no-img-element -- the opaque file name deliberately never names the flag */}
      <img key={question.src} src={question.src} alt={t.flagAlt} width={640} height={480} decoding="async" fetchPriority="high" />
    </div>;
  }
  if (question.kind === "capitals") {
    return <div className="pq-ask">
      {/* Keyed: the picture of the country before never stands under the name of this one. */}
      <Flag key={question.iso2} iso2={question.iso2} size="l" alt="" eager />
      <h2>{question.country}</h2>
    </div>;
  }
  return <div className="pq-pair">
    <p className="pq-stat">{question.stat}</p>
    <div className="pq-card">
      <Flag key={question.left.iso2} iso2={question.left.iso2} size="m" alt="" eager />
      <b>{question.left.name}</b>
      <span className="num">{question.left.value}</span>
    </div>
    <div className="pq-card" data-ask={reveal ? undefined : true}>
      <Flag key={question.right.iso2} iso2={question.right.iso2} size="m" alt="" eager />
      <b>{question.right.name}</b>
      <span className="num">{reveal?.value ?? "?"}</span>
    </div>
  </div>;
}

/** Countdown, race and the second after the clock, on the field of the game. */
export function RoomRace({ room }: { room: PartyRoomState }) {
  const t = useText(PARTY_TEXT);
  const { view, me, now, phase, picked } = room;
  const words = t.games[view.game];
  const shown = view.reveal?.question ?? view.question;
  const playing = !!me?.playing;
  const closed = phase !== "race";
  const pickedHere = picked && me && picked.position === me.position ? picked.choice : null;
  const keepFocus = useRef(false);
  const asked = !shown ? "" : shown.kind === "flags" ? t.flagAlt : shown.kind === "capitals" ? shown.country : `${shown.stat}: ${shown.right.name}`;

  // 1 to 4 answer on a keyboard, as the buttons do on glass.
  useWindowKey(event => {
    if (closed || !view.question || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    const index = Number(event.key) - 1;
    if (Number.isInteger(index) && index >= 0 && index < view.question.options.length) { event.preventDefault(); room.answer(index); }
  });

  if (phase === "countdown" || (phase === "race" && playing && !shown && (me?.position ?? 0) < view.total)) {
    const seconds = view.startsAt === null ? 0 : Math.max(1, Math.ceil((view.startsAt - now) / 1000));
    return <div className="party-stage pr" data-kind={view.game}>
      <div className="pr-count">
        <p className="pr-ready">{phase === "countdown" ? t.ready : words.name}</p>
        <b className="pr-number num" key={phase === "countdown" ? seconds : "go"} aria-live="assertive">{phase === "countdown" ? seconds : ""}</b>
        <p className="pr-rule">{words.rule}</p>
      </div>
    </div>;
  }

  if (phase === "closing") {
    return <div className="party-stage pr" data-kind={view.game}>
      <div className="pr-count">
        <b className="pr-word">{t.timeUp}</b>
        <p className="pr-rule">{t.counting}</p>
      </div>
    </div>;
  }

  const left = view.endsAt === null ? 0 : view.endsAt - now;
  const wait = view.reveal && view.lockedUntil !== null ? Math.max(0, view.lockedUntil - now) : 0;
  const waitStyle: CSSProperties = { transform: `scaleX(${view.lockMs > 0 ? Math.min(1, wait / view.lockMs) : 0})` };
  return <div className="party-stage pr" data-kind={view.game}>
    <p className="pr-clock num" role="timer" data-last={left <= 10000 || undefined}><b>{clockText(left)}</b>{" "}<span>{t.left}</span></p>
    {!playing ? <p className="pr-note">{t.watching}</p>
      : !shown ? <p className="pr-note">{t.through}</p>
        : <div className="pq" data-reveal={view.reveal ? true : undefined}>
          <Question question={shown} reveal={view.reveal} />
          <p className="pq-line" aria-live="polite">{view.reveal ? view.reveal.line : ""}</p>
          {view.reveal ? <span className="pq-wait" aria-hidden="true"><i style={waitStyle} /></span> : null}
          <Answers key={me?.position} options={shown.options} picked={pickedHere} reveal={view.reveal} closed={closed} asked={asked} keepRef={keepFocus} onAnswer={room.answer} />
        </div>}
  </div>;
}
