"use client";

import type { CSSProperties } from "react";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import type { BoardView } from "@/types/day";
import { boardResult } from "./board-words";
import { scoreStrip } from "./score-strip";
import "@/features/play/board.css";

const TEXT: Localized<{ you: string; label: (players: number) => string }> = {
  en: { you: "You", label: players => `Today’s ${players} results from the lowest to the best, yours marked` },
  de: { you: "Du", label: players => `Die ${players} Ergebnisse von heute vom niedrigsten bis zum besten, deins ist markiert` },
};

/** One dot per player of today, yours in ember. Nothing at all while there are too few to compare. */
export function ScoreDots({ board, fresh }: { board: BoardView | null; fresh?: boolean }) {
  const locale = useLocale();
  const t = useText(TEXT);
  const strip = scoreStrip(board);
  if (!strip || !board) return null;
  const own = strip.dots.find(dot => dot.you);
  // Your label stands above every pile it is wide enough to touch, and the strip is as tall as the taller of
  // the two, so it never lies on a dot or on the line above.
  const beside = own ? Math.max(...strip.dots.filter(dot => Math.abs(dot.x - own.x) < 0.055).map(dot => dot.level)) : 0;
  // Two sizes of one picture: piles up to 36 px tall, and up to 16 px on a low phone, where your row with the name
  // field shares the first screen with it (score-dots.css picks).
  const size = (tall: number, least: number) => {
    const step = strip.levels > 1 ? Math.min(least, tall / (strip.levels - 1)) : least, over = Math.round(beside * step) + 17;
    return { step, over, height: Math.max(Math.round((strip.levels - 1) * step) + 14, own ? over + 16 : 0) };
  };
  const wide = size(36, 12), low = size(16, 8);
  return <div className="score-dots" role="img" aria-label={t.label(board.players)} data-fresh={fresh || undefined}
    style={{ "--dots-h-wide": `${wide.height}px`, "--dots-h-low": `${low.height}px`, "--dots-step-wide": `${wide.step.toFixed(2)}px`, "--dots-step-low": `${low.step.toFixed(2)}px`, "--dots-over-wide": `${wide.over}px`, "--dots-over-low": `${low.over}px` } as CSSProperties}>
    <div className="score-dots-line" aria-hidden="true">
      {strip.dots.map((dot, index) => <i key={index} data-you={dot.you || undefined} style={{ left: `${(dot.x * 100).toFixed(2)}%`, bottom: `calc(${dot.level} * var(--dots-step))`, "--i": index } as CSSProperties} />)}
      {own ? <b style={{ left: `${(own.x * 100).toFixed(2)}%`, bottom: "var(--dots-over)" }} data-side={own.x < 0.06 ? "left" : own.x > 0.94 ? "right" : undefined}>{t.you}</b> : null}
    </div>
    <p className="score-dots-ends" aria-hidden="true"><span>{boardResult(board.slug, strip.low, locale)}</span><span>{boardResult(board.slug, strip.high, locale)}</span></p>
  </div>;
}
