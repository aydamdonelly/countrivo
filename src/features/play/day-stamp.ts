/*
 * How far this device has played today, as one short line: `geo-wordle:3,size-up:5` is the revision of every
 * daily board it has begun. The server writes it beside a page that shows the day (the home, a game page); the
 * browser reads it to see whether a page it kept in memory is older than a move that was made since
 * (day-fresh.tsx). Pure, used on both sides.
 */
export function dayStamp(rows: readonly { game_slug: string; revision: number }[]): string {
  return rows.filter(row => row.revision > 0).map(row => `${row.game_slug}:${row.revision}`).sort().join(",");
}

export function readDayStamp(stamp: string): Map<string, number> {
  const seen = new Map<string, number>();
  for (const part of stamp.split(",")) {
    const at = part.lastIndexOf(":"), revision = Number(part.slice(at + 1));
    if (at > 0 && Number.isSafeInteger(revision)) seen.set(part.slice(0, at), revision);
  }
  return seen;
}
