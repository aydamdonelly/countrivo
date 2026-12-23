/*
 * The date in the head of a daily share text, shared by the Flag Mixer and Size Up builders.
 * The older builders keep their private copies (stat-guesser.ts has this one, flag-quiz.ts a
 * differently typed one).
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `2026-12-22` as `22 Dec`; an empty string for anything that is not a date key. */
export function shortDate(dateKey: string): string {
  const m = dateKey.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return `${Number(m[2])} ${MONTHS[Number(m[1]) - 1] ?? ""}`.trim();
}
