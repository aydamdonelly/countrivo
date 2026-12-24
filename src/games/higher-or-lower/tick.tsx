import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/locale";
import { cardParts, type HoLStat } from "@/lib/game-logic/higher-or-lower/stats";

/** 12 changes a second (concept 3.7, `--step-num`). */
const STEP_MS = 83;

interface TickProps {
  stat: HoLStat;
  value: number;
  locale: Locale;
  /** The reveal is being told: the figure waits, then counts. False draws the final figure at once. */
  run: boolean;
  /** The breath before the figure moves. */
  delay: number;
  /** The whole count, fixed whatever the value, so its length tells nothing. */
  ms: number;
}

/**
 * The value of the asked country arriving in its card: a question mark for the breath, then the figure
 * counting up from zero for a fixed time. The final figure is what a screen reader gets, at once; only
 * the painted copy counts. A reveal that is not being told (a reload, a skipped telling, reduced motion)
 * shows the final figure.
 */
export function Tick({ stat, value, locale, run, delay, ms }: TickProps) {
  const [shown, setShown] = useState<number | "wait" | null>(run ? "wait" : null);
  useEffect(() => {
    if (!run) return;
    let step = 0;
    const start = window.setTimeout(() => {
      const t0 = performance.now();
      setShown(0);
      step = window.setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        if (k >= 1) { setShown(null); window.clearInterval(step); return; }
        setShown(value * (1 - Math.pow(1 - k, 3)));
      }, STEP_MS);
    }, delay);
    return () => { window.clearTimeout(start); window.clearInterval(step); };
  }, [run, value, delay, ms]);
  const final = cardParts(stat, value, locale);
  const painted = !run || shown === null ? final : shown === "wait" ? null : cardParts(stat, shown, locale);
  return <>
    <span aria-hidden="true" className="hl-paint">{painted ? <><span className="hl-figure">{painted.figure}</span>{painted.word ? <> <span className="hl-word">{painted.word}</span></> : null}</> : <span className="hl-figure hl-open">?</span>}</span>
    <span className="sr-only">{final.word ? `${final.figure} ${final.word}` : final.figure}</span>
  </>;
}
