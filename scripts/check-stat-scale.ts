/**
 * The figures under Stat Guesser's ruler never touch (src/games/stat-guesser/scale.ts), offline.
 *
 * For every statistic a board can ask, in English and German, on every width of the ruler from the one a 320 px
 * phone leaves (244 px) to its widest (596 px), at the phone's 12 px and the desktop's 13 px letters:
 *   1. the two ends and the round numbers between them keep a clear gap, reckoned with letters as wide as a
 *      system font draws them at most (labelWidth; scripts/check-window.mjs measures the real ones on today's board),
 *   2. a unit that follows the figure (km², the German $) is written once, at the right end,
 *   3. a ruler of shares shows its three quarters, a ruler of magnitudes at least one round number on the
 *      narrowest phone and at least two from 480 px on, and the left end is never a bare 0,
 *   4. the round numbers stand in rising order, inside the ruler, each on its true place.
 */
import assert from "node:assert/strict";
import { GUESS_STATS } from "../src/lib/game-logic/stat-guesser/anchors";
import { rulerFor } from "../src/lib/game-logic/stat-guesser/engine";
import { END_OUTSET, WIDE_FROM, labelWidth, rulerScale, scalePosition } from "../src/games/stat-guesser/scale";

let checks = 0;
function ok(value: unknown, what: string): void {
  checks += 1;
  assert.ok(value, what);
}

const MIN_GAP = 6;
for (const stat of GUESS_STATS) for (const locale of ["en", "de"] as const) {
  const ruler = rulerFor(stat), scale = rulerScale(stat, ruler, locale), where = `${stat} ${locale}`;
  const shown = (wide: boolean) => scale.marks.filter(mark => mark.on === "all" || mark.on === (wide ? "wide" : "narrow"));
  const text = (wide: boolean) => [scale.lo, ...shown(wide).map(mark => mark.label), scale.hi].join(" | ");
  const line = `${text(false)}   from ${WIDE_FROM} px: ${text(true)}`;
  for (const wide of [false, true]) {
    const marks = shown(wide), count = marks.length;
    ok(count >= (ruler.kind === "percent" ? 3 : wide ? 2 : 1) && count <= 3, `${where}: ${count} round numbers (${text(wide)})`);
    ok(marks.every((mark, index) => mark.at > 0 && mark.at < 1 && (index === 0 || mark.at > marks[index - 1].at)), `${where}: the round numbers rise inside the ruler (${text(wide)})`);
  }
  ok(scale.marks.every(mark => Math.abs(mark.at - scalePosition(ruler, mark.value)) < 1e-12), `${where}: every round number stands on its place`);
  for (const label of [scale.lo, ...scale.marks.map(mark => mark.label)]) ok(!/km²|\s\$$/.test(label), `${where}: "${label}" repeats the unit of the right end (${line})`);
  if (stat === "area-km2") ok(/km²$/.test(scale.hi), `${where}: the right end names the unit (${scale.hi})`);
  ok(!/^0$/.test(scale.lo) || ruler.min === 0, `${where}: the left end is the smallest value, not nothing (${scale.lo})`);
  // window = ruler + 44 px of its own padding + 32 px of the stage's: a 320 px phone leaves 244 px, 480 px leave 404 px
  for (let box = 244; box <= 596; box += 2) for (const font of box >= 500 ? [12, 13] : [12]) {
    const marks = shown(box + 76 >= WIDE_FROM);
    const spans = [
      { label: scale.lo, from: -END_OUTSET, to: -END_OUTSET + labelWidth(scale.lo, font) },
      ...marks.map(mark => ({ label: mark.label, from: mark.at * box - labelWidth(mark.label, font) / 2, to: mark.at * box + labelWidth(mark.label, font) / 2 })),
      { label: scale.hi, from: box + END_OUTSET - labelWidth(scale.hi, font), to: box + END_OUTSET },
    ];
    spans.slice(1).forEach((span, index) => ok(span.from - spans[index].to >= MIN_GAP, `${where}, ruler of ${box} px at ${font} px: "${spans[index].label}" and "${span.label}" are ${Math.round(span.from - spans[index].to)} px apart (${line})`));
  }
  console.log(`  ${where.padEnd(26)} ${line}`);
}
console.log(`Stat Guesser scale: ${checks} checks passed`);
