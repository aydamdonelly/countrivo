"use client";

/*
 * The one question about the reminder (24 December 2026). Inside the iPhone app only, after the second
 * finished daily of a day, below the next game: never a sheet, never in front of the board. It is shown
 * only while iOS has not decided about notifications, and the system dialog comes only after a yes, so the
 * one dialog iOS allows is spent on people who want it. Asked once (`cv_remind_v1`): a "Not now" is final,
 * and so is a day on which the question was seen and left alone.
 */
import { useEffect, useId, useRef, useState } from "react";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { Button } from "@/ui/button";
import { BellIcon } from "@/ui/icons/bell";
import { refreshReminder, reminderPermission, turnReminderOn } from "./reminder";
import { askOpen, firstReminder, readReminder, writeReminder } from "./reminder-memory";
import "./reminder-ask.css";

interface ReminderAskProps {
  /** Dailies this device has finished today. */
  done: number;
  dateKey: string;
}

interface Words {
  ask: string; yes: string; no: string; asking: string;
  on: Readonly<Record<"today" | "tomorrow" | "later", string>>; onLine: string;
  refused: string; refusedLine: string; failed: string; failedLine: string; retry: string;
}

const TEXT: Localized<Words> = {
  en: {
    ask: "Remind me when tomorrow’s games are up?", yes: "Yes, at 8:00", no: "Not now", asking: "One moment",
    on: { today: "Today at 8:00", tomorrow: "Tomorrow at 8:00", later: "At 8:00 from now on" }, onLine: "One reminder a day, and none when you have already played.",
    refused: "Notifications are off for Countrivo", refusedLine: "You can allow them in Settings, under Countrivo.",
    failed: "That did not work", failedLine: "Your device gave no answer. Nothing was switched on.", retry: "Try again",
  },
  de: {
    ask: "Soll ich dich erinnern, wenn die Spiele von morgen da sind?", yes: "Ja, um 8 Uhr", no: "Nicht jetzt", asking: "Einen Moment",
    on: { today: "Heute um 8 Uhr", tomorrow: "Morgen um 8 Uhr", later: "Ab jetzt um 8 Uhr" }, onLine: "Eine Erinnerung am Tag, und keine, wenn du schon gespielt hast.",
    refused: "Mitteilungen sind für Countrivo aus", refusedLine: "Du kannst sie in den Einstellungen unter Countrivo erlauben.",
    failed: "Das hat nicht geklappt", failedLine: "Dein Gerät hat nicht geantwortet. Es ist nichts eingeschaltet.", retry: "Noch einmal versuchen",
  },
};

type AskState = "hidden" | "ask" | "asking" | "on" | "refused" | "failed";

/** In the app, once, after the second daily of a day: shall tomorrow's games ring? */
export function ReminderAsk({ done, dateKey }: ReminderAskProps) {
  const t = useText(TEXT), locale = useLocale();
  const [state, setState] = useState<AskState>("hidden");
  const [first, setFirst] = useState<"today" | "tomorrow" | "later">("tomorrow");
  const card = useRef<HTMLElement>(null);
  const title = useId();

  // Every finished daily in the app passes here: the place where a reminder that is on keeps its token fresh.
  useEffect(() => { void refreshReminder(locale); }, [locale]);

  useEffect(() => {
    if (!askOpen(readReminder(), dateKey, done)) return;
    let active = true;
    void reminderPermission().then(permission => { if (active && permission === "undecided") setState(now => now === "hidden" ? "ask" : now); });
    return () => { active = false; };
  }, [dateKey, done]);

  // Asked means seen: the day is remembered once the question has really been on the screen.
  useEffect(() => {
    const element = card.current;
    if (state !== "ask" || !element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      const memory = readReminder();
      if (!memory.seenOn) writeReminder({ ...memory, seenOn: dateKey });
      observer.disconnect();
    }, { threshold: 0.6 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [state, dateKey]);

  async function yes() {
    setState("asking");
    const result = await turnReminderOn(locale, dateKey);
    setFirst(firstReminder(dateKey));
    setState(result === "saved" ? "on" : result === "refused" ? "refused" : "failed");
  }

  function notNow() {
    writeReminder({ seenOn: readReminder().seenOn ?? dateKey, answer: "no", at: Date.now() });
    setState("hidden");
  }

  if (state === "hidden") return null;
  const asking = state === "ask" || state === "asking";
  return <section ref={card} className="remind-ask" aria-labelledby={title} data-state={state}>
    <span className="remind-ask-bell" aria-hidden="true"><BellIcon size={22} /></span>
    {asking ? <>
      <h2 id={title} className="remind-ask-title">{t.ask}</h2>
      <div className="remind-ask-actions">
        <Button variant="secondary" data-usage="remind" onClick={() => void yes()} disabled={state === "asking"} pending={state === "asking"} pendingLabel={t.asking}>{t.yes}</Button>
        <Button variant="tertiary" data-usage="remind_later" onClick={notNow} disabled={state === "asking"}>{t.no}</Button>
      </div>
    </> : <div className="remind-ask-told" role="status">
      <h2 id={title} className="remind-ask-title">{state === "on" ? t.on[first] : state === "refused" ? t.refused : t.failed}</h2>
      <p>{state === "on" ? t.onLine : state === "refused" ? t.refusedLine : t.failedLine}</p>
      {state === "failed" ? <Button variant="tertiary" onClick={() => void yes()}>{t.retry}</Button> : null}
    </div>}
  </section>;
}
