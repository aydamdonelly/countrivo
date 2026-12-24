/*
 * Which place stands in which week. The places are written down in a public repository, so the order of the file must
 * say nothing about the calendar: the server deals them with a rank only it can compute (src/server/weekly.ts).
 */

/** The weeks are dealt thirty at a time. New places come as a whole block at the end, so a week that has begun keeps its place. */
export const WEEK_BLOCK = 30;

/**
 * The positions of the places in the order of their weeks. The first place of a block was written for the week the
 * block begins in and stays there. Two places of one kind do not follow each other while there is another to take.
 */
export function dealWeeks(places: readonly { kind: string }[], rank: (index: number) => string): number[] {
  const order: number[] = [];
  for (let start = 0; start < places.length; start += WEEK_BLOCK) {
    const left = places.slice(start + 1, start + WEEK_BLOCK)
      .map((_, i) => ({ index: start + 1 + i, rank: rank(start + 1 + i) }))
      .sort((a, b) => a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.index - b.index);
    let last = start;
    order.push(start);
    while (left.length) {
      const other = left.findIndex(place => places[place.index].kind !== places[last].kind);
      last = left.splice(Math.max(0, other), 1)[0].index;
      order.push(last);
    }
  }
  return order;
}
