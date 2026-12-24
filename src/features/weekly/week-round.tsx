"use client";

/*
 * The running week for this device. Monday to Thursday: four clue cards and a private pin. Friday to Sunday: the
 * clues beside the map and the one guess. After it: the place. Only what the server put into the view is here; the
 * place arrives with the answer to the guess.
 */
import { useState, useTransition } from "react";
import { guessWeekPlace } from "@/app/actions/weekly";
import { useLocale, useText } from "@/i18n/context";
import { gameHref } from "@/lib/game-href";
import { withShareSource } from "@/lib/share-source";
import { controlEvent } from "@/lib/usage";
import { trackUsage } from "@/lib/usage-events";
import type { LatLon } from "@/lib/weekly/distance";
import type { GuessRefusal, WeekView } from "@/lib/weekly/types";
import { Button } from "@/ui/button";
import { groupedCount } from "@/ui/result-format";
import { ShareButton } from "@/ui/share-button";
import { saveHunch, useHunch } from "./hunch";
import { WeekMap } from "./week-map";
import { WeekOn, type WeekClock } from "./week-on";
import { WeekTold } from "./week-told";
import { WEEK_TEXT, weekday } from "./words";

export function WeekRound({ initial, clock }: { initial: WeekView; clock: WeekClock }) {
  const locale = useLocale();
  const t = useText(WEEK_TEXT);
  const [view, setView] = useState(initial);
  const [placed, setPlaced] = useState<LatLon | null>(null);
  const [problem, setProblem] = useState<GuessRefusal | null>(null);
  const [already, setAlready] = useState(false);
  const [pending, startTransition] = useTransition();
  const hunch = useHunch(view.weekKey);
  const pin = placed ?? hunch;

  function place(next: LatLon) {
    setPlaced(next);
    setProblem(null);
    saveHunch(view.weekKey, next);
  }
  function guess() {
    if (!pin || pending) return;
    trackUsage(controlEvent("place_guess"), { action: "place_guess", target: "week" });
    startTransition(async () => {
      try {
        const reply = await guessWeekPlace({ week: view.weekKey, lat: pin.lat, lon: pin.lon, locale });
        if (reply.ok) { setAlready(reply.already); setProblem(null); setView(reply.view); }
        else { setProblem(reply.reason); if (reply.view) setView(reply.view); }
      } catch {
        setProblem("unavailable");
      }
    });
  }

  if (view.reveal) {
    const km = view.board?.you?.km;
    return <WeekTold locale={locale} reveal={view.reveal} board={view.board} level="h1" note={already ? t.already : undefined}>
      <div className="week-actions">
        <WeekOn locale={locale} view={view} clock={clock} />
        {km !== undefined ? <ShareButton kind="week" source="result" label={t.share} text={`${t.shareText(km, view.reveal.spotKm)}\n${withShareSource(`https://countrivo.com${locale === "de" ? "/de" : ""}/weekly`, "week")}`} /> : null}
        <p className="week-fine">{t.untilMonday}</p>
      </div>
    </WeekTold>;
  }

  const guessing = view.phase === "guess";
  // On a guess day a row of four closed cards says nothing the heading has not said.
  const clues = guessing && view.held === 0 ? null : <ol className="week-clues" data-phase={view.phase}>
    {view.clues.map((clue, index) => <li key={clue.dateKey} data-state={clue.state}>
      <p className="week-clue-label"><b>{t.clue(index + 1)}</b><span>{weekday(clue.dateKey, locale)}</span></p>
      {clue.state === "open" ? <p className="week-clue-text">{clue.text}</p>
        : clue.state === "missed" ? <p className="week-clue-closed">{guessing ? t.closedClue : t.missed}</p>
        : clue.state === "ahead" ? <p className="week-clue-closed">{t.ahead(weekday(clue.dateKey, locale))}</p>
        : <div className="week-clue-wait"><p>{t.waiting}</p>{view.next ? <Button href={gameHref(view.next.slug)}>{t.play(view.next.title)}</Button> : null}</div>}
    </li>)}
  </ol>;

  return <section className="week-round" data-phase={view.phase}>
    <header className="week-head">
      <h1>{guessing ? t.guessTitle : t.title}</h1>
      <p>{guessing ? `${t.held(view.held)} ${t.once}` : t.lead}</p>
      {view.available ? null : <p className="week-problem" role="status">{t.unread}</p>}
      {/* A guess refused because the day changed under an open page: the page now shows the day as it is, and says why. */}
      {problem && !guessing ? <p className="week-problem" role="alert">{t.refusal[problem]}</p> : null}
    </header>
    <div className="week-cols">
      <div className="week-col-clues">
        {clues}
        {guessing ? null : <p className="week-fine">{t.friday}</p>}
        {/* The clue that waits has the button of the next game itself. */}
        {guessing ? null : <WeekOn locale={locale} view={view} clock={clock} button={view.clues[view.dayIndex]?.state !== "waiting"} />}
      </div>
      <div className="week-col-map">
        {guessing ? null : <div className="week-hunch"><h2>{t.hunchTitle}</h2><p>{t.hunch}</p></div>}
        <WeekMap pin={pin} onPin={place} busy={pending} />
        {guessing ? <div className="week-guess">
          {problem ? <p className="week-problem" role="alert">{t.refusal[problem]}</p> : null}
          {/* Until a pin stands there is nothing to press: a grey line says what to do, as in every game. */}
          {pin ? <Button block disabled={pending} pending={pending} pendingLabel={t.measuring} onClick={event => { if (event.detail < 2) guess(); }}>{t.guess}</Button> : <p className="week-nopin">{t.noPin}</p>}
          <p className="week-fine">{pin && !placed && hunch ? `${t.kept} ` : ""}{t.final}</p>
          {view.guessCount > 0 ? <p className="week-fine num">{t.guesses(groupedCount(view.guessCount, locale), view.guessCount === 1)}</p> : null}
          {/* On a guess day the guess is the button of the page: only the week's standings follow, below it. */}
          <WeekOn locale={locale} view={view} clock={clock} button={false} />
        </div> : null}
      </div>
    </div>
  </section>;
}
