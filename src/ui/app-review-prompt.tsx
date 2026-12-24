"use client";

import { useEffect } from "react";
import { reminderPermission } from "@/features/reach/reminder";
import { askOpen, readReminder, reminderDay } from "@/features/reach/reminder-memory";

const STORAGE_KEY = "cv_review_v1";
const MIN_DAYS_BETWEEN_ASKS = 120;

interface ReviewState {
  /** `${dateKey}#${done}` for every finished daily seen, so a reload never counts twice. */
  finished: string[];
  askedAt: number;
}

/**
 * Inside the iOS app only: Apple's own rating sheet after an engaged session. Needs three
 * finished dailies on two different days, at least three finished today (the second one may ask about the reminder), and 120 days since
 * the last ask (Apple also caps it at three times a year). Never a custom prompt or button.
 * On the day the reminder question is on the screen (or was seen or answered) it stays away: one
 * question a day is enough, and the sheet would cover the other one.
 */
export function AppReviewPrompt({ dateKey, done }: { dateKey: string; done: number }) {
  useEffect(() => {
    let timer: number | undefined;
    let active = true;
    void (async () => {
      const { Capacitor } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios" || !Capacitor.isPluginAvailable("InAppReview")) return;
      let state: ReviewState = { finished: [], askedAt: 0 };
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
        if (stored && typeof stored === "object" && "finished" in stored && Array.isArray(stored.finished) && "askedAt" in stored && typeof stored.askedAt === "number") {
          state = { finished: stored.finished.filter((entry): entry is string => typeof entry === "string"), askedAt: stored.askedAt };
        }
      } catch { /* storage unavailable: treat as a first visit */ }
      const entry = `${dateKey}#${done}`;
      if (!state.finished.includes(entry)) state.finished = [...state.finished, entry].slice(-60);
      const days = new Set(state.finished.map((item) => item.split("#")[0]));
      const reminder = readReminder();
      const reminderToday = reminderDay(reminder, dateKey) || askOpen(reminder, dateKey, done) && await reminderPermission() === "undecided";
      const eligible = !reminderToday && state.finished.length >= 3 && days.size >= 2 && done >= 3 && Date.now() - state.askedAt > MIN_DAYS_BETWEEN_ASKS * 86_400_000;
      const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* best effort */ } };
      save();
      if (!eligible || !active) return;
      const { InAppReview } = await import("@capacitor-community/in-app-review");
      if (!active) return;
      // The ask is remembered when the sheet is really requested, so a view that goes away first has not spent it.
      timer = window.setTimeout(() => { state.askedAt = Date.now(); save(); void InAppReview.requestReview().catch(() => undefined); }, 2500);
    })().catch(() => undefined);
    return () => { active = false; if (timer) window.clearTimeout(timer); };
  }, [dateKey, done]);
  return null;
}
