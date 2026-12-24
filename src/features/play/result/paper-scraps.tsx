import type { CSSProperties } from "react";

/**
 * Where each scrap falls: its place from the left in percent, when it starts in ms, how far it drifts in px and how it is
 * turned in degrees. Fixed, so it is the same fall every time and no two neighbours are alike.
 */
const FALL: readonly (readonly [left: number, wait: number, drift: number, turn: number])[] = [
  [5, 180, 22, 35], [17, 0, -14, 110], [29, 320, 18, 12], [41, 90, -20, 150], [53, 420, 12, 70], [65, 40, 24, 20], [77, 260, -18, 95], [88, 130, 14, 130], [95, 380, -24, 50],
  [11, 560, -16, 80], [23, 700, 20, 140], [35, 520, -12, 25], [47, 760, 16, 100], [59, 610, -22, 45], [71, 680, 14, 160], [82, 540, 20, 10], [91, 780, -16, 120], [2, 640, 18, 65],
];

/** Paper in the colours of the nine games falls once behind the result: for a perfect game, and for the game that completes the day. */
export function PaperScraps({ slugs }: { slugs: readonly string[] }) {
  return <span className="result-scraps" aria-hidden="true">
    {FALL.map(([left, wait, drift, turn], index) => <i key={left} data-game={slugs[index % slugs.length]}
      style={{ "--left": `${left}%`, "--wait": `${wait}ms`, "--drift": `${drift}px`, "--turn": `${turn}deg` } as CSSProperties} />)}
  </span>;
}
