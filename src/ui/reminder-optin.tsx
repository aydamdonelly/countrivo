"use client";

import { useEffect, useId, useState } from "react";
import { refreshReminder, reminderPermission, turnReminderOff, turnReminderOn } from "@/features/reach/reminder";
import { readReminder, reminderWanted } from "@/features/reach/reminder-memory";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import "@/features/reach/reminder-ask.css";

interface Words {
  title: string; on: string; off: string; offLine: string; denied: string; failed: string; switchLabel: string;
  remind: string; reminderOn: string; asking: string; sheetTitle: string; sheetLine: string; at: string; add: string; added: string;
}

const TEXT: Localized<Words> = {
  en: {
    title: "Daily reminder", on: "At 8:00, and never when you have already played.", off: "Off", offLine: "One notification at 8:00 when the new games are up.",
    denied: "Notifications are off for Countrivo. You can allow them in Settings, under Countrivo.", failed: "That did not work. Your device gave no answer.", switchLabel: "Remind me every day at 8:00",
    remind: "Remind me", reminderOn: "Reminder on", asking: "One moment", sheetTitle: "Daily reminder", sheetLine: "Adds one short event a day to your own calendar. You can remove it there.", at: "Remind me at", add: "Add to calendar", added: "Open the calendar file to save your reminder.",
  },
  de: {
    title: "Tägliche Erinnerung", on: "Um 8 Uhr, und nie, wenn du schon gespielt hast.", off: "Aus", offLine: "Eine Mitteilung um 8 Uhr, wenn die neuen Spiele da sind.",
    denied: "Mitteilungen sind für Countrivo aus. Du kannst sie in den Einstellungen unter Countrivo erlauben.", failed: "Das hat nicht geklappt. Dein Gerät hat nicht geantwortet.", switchLabel: "Jeden Tag um 8 Uhr erinnern",
    remind: "Erinnere mich", reminderOn: "Erinnerung an", asking: "Einen Moment", sheetTitle: "Tägliche Erinnerung", sheetLine: "Legt einen kurzen Termin pro Tag in deinen eigenen Kalender. Dort kannst du ihn wieder löschen.", at: "Erinnere mich um", add: "In den Kalender", added: "Öffne die Kalenderdatei, um die Erinnerung zu sichern.",
  },
};

type OptinState = "web" | "off" | "on" | "denied" | "busy";

/**
 * The reminder switch for You. Inside the iPhone app only: on the website, and while the plugin does not
 * answer, it renders nothing, so the page that holds it needs no check of its own. On is a token on the
 * server (the system dialog comes with the first switch-on), off forgets it. When iOS has refused, the
 * row says where that is undone, because only Settings can.
 */
export function ReminderOptin({ className }: { className?: string }) {
  const t = useText(TEXT), locale = useLocale();
  const [state, setState] = useState<OptinState>("web");
  const [failed, setFailed] = useState(false);
  const label = useId();
  useEffect(() => {
    let active = true;
    void reminderPermission().then(async permission => {
      if (!active || permission === "web") return;
      if (permission === "denied") { setState("denied"); return; }
      if (permission === "granted" && reminderWanted(readReminder())) {
        setState("on");
        void refreshReminder(locale);
      } else setState("off");
    });
    return () => { active = false; };
  }, [locale]);

  async function flip() {
    const turningOn = state === "off";
    setState("busy");
    setFailed(false);
    if (turningOn) {
      const result = await turnReminderOn(locale, null);
      setState(result === "saved" ? "on" : result === "refused" ? "denied" : "off");
      setFailed(result === "failed");
    } else {
      const stopped = await turnReminderOff();
      setState(stopped ? "off" : "on");
      setFailed(!stopped);
    }
  }

  if (state === "web") return null;
  const on = state === "on";
  return <div className={className ? `remind-row ${className}` : "remind-row"} data-state={state}>
    <div className="remind-row-copy" role="status">
      <b id={label}>{t.title}</b>
      <span>{failed ? t.failed : state === "denied" ? t.denied : on ? t.on : t.offLine}</span>
    </div>
    {state === "denied" ? null : <button type="button" role="switch" className="remind-switch" aria-checked={on} aria-labelledby={label} aria-busy={state === "busy" || undefined} disabled={state === "busy"} data-usage={on ? "remind_later" : "remind"} onClick={() => void flip()} />}
  </div>;
}
