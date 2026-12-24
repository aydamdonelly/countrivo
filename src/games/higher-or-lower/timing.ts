/*
 * The beats of a Higher or Lower reveal. The game is fast, so its telling is the compressed form of the
 * shared rhythm (src/features/play/use-telling.ts): a short breath, the figure counting into the second
 * card, the verdict with its last frame. higher-or-lower.css runs on the same numbers.
 */

/** Nothing moves this long after the answer arrived: the breath. `--rv-breath` of the board. */
export const BREATH_MS = 150;
/** The value counts in over this, whatever its size: fixed, so its length tells nothing. */
export const TICK_MS = 600;
/** When the verdict stands: the last frame of the count. */
export const TOLD_MS = BREATH_MS + TICK_MS;
