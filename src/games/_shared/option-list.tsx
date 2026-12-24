"use client";

import { type OptionState } from "@/ui/options";

/** The option state a quiz row takes (blueprint 3.21): chosen-right, chosen-wrong, answer (when missed), dim. */
export function optionState(i: number, chosen: number | null, correctIndex: number, revealed: boolean): OptionState {
  if (!revealed) return "idle";
  if (i === chosen) return i === correctIndex ? "chosen-right" : "chosen-wrong";
  if (i === correctIndex) return "answer";
  return "dim";
}
