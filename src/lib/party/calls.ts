/*
 * When a browser asks the server for its room again. Pure, so the plan can be read and checked in one place;
 * the loop that follows it is `useParty`.
 */
import { phaseOf, settledAt } from "./standing";
import type { PartyView } from "./types";

const POLL_MS = 2000;
const HIDDEN_MS = 15000;
const PODIUM_MS = 2000;
/** A podium nobody has left for ten minutes is a forgotten tab. */
const PODIUM_QUIET_MS = 10000;
const QUIET_AFTER_MS = 10 * 60 * 1000;

/** When to ask the server again, in ms from now. Pure, so the plan can be read (and checked) in one place. */
export function nextCallIn(view: PartyView, now: number, visible: boolean, failures: number, needsQuestion: boolean): number {
  if (failures > 0) return Math.min(5000, 2000 * failures);
  if (!visible) return HIDDEN_MS;
  const phase = phaseOf(view, now);
  const until = (at: number | null, slack: number) => (at === null ? POLL_MS : Math.max(60, Math.min(POLL_MS, at - now + slack)));
  if (phase === "lobby") return POLL_MS;
  if (phase === "podium") return view.endsAt !== null && now - view.endsAt > QUIET_AFTER_MS ? PODIUM_QUIET_MS : PODIUM_MS;
  if (phase === "countdown") return until(view.startsAt, 40);
  if (phase === "closing") return Math.max(150, (settledAt(view) ?? now) - now + 120);
  if (view.reveal) return until(view.lockedUntil, 40);
  if (needsQuestion) return 300;
  return until(view.endsAt, 40);
}
