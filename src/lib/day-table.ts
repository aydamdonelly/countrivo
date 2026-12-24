/*
 * The day's table: nine boards, 100 points each, one sum. Pure, so the server, the result screen
 * and scripts/check-day-table.ts all reckon the same way.
 */
import type { BoardScore, BoardView, Cut, DayClimb, DayGoal, DayPlayer, DayStanding, DayTable, DayView, GameLine } from "@/types/day";

/** Points a daily board gives its winner; lower places get their share of it. */
export const POINTS_PER_GAME = 100;

/** One finished daily run, as the table needs it. */
export interface DayRun {
  /** A one-way tag of the device. It never leaves the server. */
  player: string;
  slug: string;
  sort: number;
  display: string;
  name: string | null;
  iso2: string | null;
  at: string;
}

/** Games whose best result is stored as 0: Blind Pick counts what a board is worse than perfect. */
const BEST_AT_ZERO: ReadonlySet<string> = new Set(["blind-pick"]);

/**
 * True for a finished game that brought nothing: the country not found, no point, no flag. It stands on its
 * board, but without a place and without points for the day. On a morning on which nobody has found the country
 * yet, everybody would otherwise be first.
 */
export function scoredNothing(slug: string, sort: number): boolean {
  return sort <= 0 && !BEST_AT_ZERO.has(slug);
}

/** What a result is worth for the day: the share of the board that is not strictly ahead of it. */
export function boardPoints(slug: string, scores: readonly number[], score: number): number {
  if (scoredNothing(slug, score)) return 0;
  const ahead = scores.filter(other => other > score).length;
  return Math.round(POINTS_PER_GAME * (scores.length - ahead) / scores.length);
}

export function buildDayTable(runs: readonly DayRun[], order: readonly string[], dateKey: string, you: string | null): DayTable {
  const boards: Record<string, BoardScore[]> = {};
  const players = new Map<string, { name: string | null; iso2: string | null; at: string; points: number; games: Set<string> }>();
  for (const slug of order) {
    const rows = runs.filter(run => run.slug === slug);
    if (!rows.length) continue;
    const sorts = rows.map(run => run.sort);
    boards[slug] = [...rows].sort((a, b) => b.sort - a.sort || a.at.localeCompare(b.at)).map(run => ({
      name: run.name, iso2: run.iso2, display: run.display, sort: run.sort,
      rank: scoredNothing(slug, run.sort) ? null : 1 + sorts.filter(other => other > run.sort).length, points: boardPoints(slug, sorts, run.sort),
      ...(run.player === you ? { you: true as const } : {}),
    }));
    for (const run of rows) {
      const player = players.get(run.player) ?? { name: null, iso2: run.iso2, at: "", points: 0, games: new Set<string>() };
      // A chosen name speaks for all of a player's rows, the newest one first; a guest row never replaces it.
      if (run.name && (!player.name || run.at > player.at)) { player.name = run.name; player.iso2 = run.iso2; player.at = run.at; }
      player.points += boardPoints(slug, sorts, run.sort);
      player.games.add(slug);
      players.set(run.player, player);
    }
  }
  const all = [...players.entries()].sort((a, b) => b[1].points - a[1].points || b[1].games.size - a[1].games.size || Number(a[1].name === null) - Number(b[1].name === null) || a[0].localeCompare(b[0]));
  return {
    available: true, dateKey, boards,
    players: all.map(([key, player]): DayPlayer => ({
      name: player.name, iso2: player.iso2, points: player.points,
      rank: 1 + all.filter(([, other]) => other.points > player.points).length,
      games: order.filter(slug => player.games.has(slug)), ...(key === you ? { you: true as const } : {}),
    })),
    lastAt: runs.reduce<string | null>((last, run) => !last || run.at > last ? run.at : last, null),
  };
}

/** Finished games from which on a place across all nine compares like with like. */
const PLACE_FROM = 3;

/**
 * Whether the place across all nine says something yet. After one game it holds one result against other
 * people's nine, and the first thing a newcomer would learn is that they are last of everybody. Without a point
 * there is no place to tell either: alone on an empty morning, nothing found would otherwise read "1st of 1".
 */
export function placeTells(standing: DayStanding): boolean {
  return standing.rank !== null && standing.points > 0 && (standing.rank <= 3 || standing.games.length >= PLACE_FROM);
}

export const EMPTY_DAY = (dateKey: string, available = true): DayTable => ({ available, dateKey, players: [], boards: {}, lastAt: null });

export function standingIn(table: DayTable): DayStanding {
  const own = table.players.find(player => player.you);
  return own ? { points: own.points, rank: own.rank, of: table.players.length, games: own.games }
    : { points: 0, rank: null, of: table.players.length + 1, games: [] };
}

/**
 * What the next game can win: the nearest place above and the best one that up to 100 points reach. Whoever
 * has as many points as you shares your place, so the nearest place above is the next one with more.
 * Points are a snapshot, because every new result moves the shares a little, so the copy says "so far".
 */
export function goalsWithin(table: DayTable, reach = POINTS_PER_GAME): DayGoal[] {
  const own = standingIn(table);
  const ahead = table.players.filter(player => player.points > own.points && player.points - own.points + 1 <= reach);
  if (!ahead.length) return [];
  const goal = (player: DayPlayer): DayGoal => ({
    gain: player.points - own.points + 1, name: player.name, iso2: player.iso2,
    rank: 1 + table.players.filter(other => !other.you && other.points > player.points).length,
  });
  const nearest = goal(ahead[ahead.length - 1]), best = goal(ahead[0]);
  return best.gain === nearest.gain ? [nearest] : [nearest, best];
}

/** How many names a climb lists; the rest is a number. */
const PASSED_NAMES = 3;

/** The day before one of its games: what a result added, and who was passed by it. */
export function climbBy(table: DayTable, slug: string): DayClimb | null {
  const own = table.players.find(player => player.you), row = table.boards[slug]?.find(score => score.you);
  if (!own || !row) return null;
  const before = own.points - row.points;
  const passed = table.players.filter(player => !player.you && player.points >= before && player.points < own.points);
  // A name says more than "a guest", so the named come first; both parts stay best first.
  const listed = [...passed.filter(player => player.name), ...passed.filter(player => !player.name)].slice(0, PASSED_NAMES);
  return {
    before, after: own.points, gained: row.points, rank: own.rank,
    from: own.games.length > 1 ? 1 + table.players.filter(player => !player.you && player.points > before).length : null,
    passed: listed.map(({ name, iso2 }) => ({ name, iso2 })), passedCount: passed.length,
  };
}

/** Share of the others on a board whose result is strictly worse, 0 to 100; null while nobody else has played. */
export function beatShare(board: readonly BoardScore[] | undefined): { beaten: number; others: number } | null {
  const own = board?.find(score => score.you);
  if (!board || !own) return null;
  const others = board.length - 1;
  return others > 0 ? { beaten: board.filter(score => !score.you && score.sort < own.sort).length, others } : null;
}

/** Leaders shown before the first gap, and the rows on each side of your own. */
const TOP_ROWS = 10, AROUND = 3;
/** Up to this size a board travels whole, so the race line can name everyone. */
export const WHOLE_BOARD = 120;

/** The first `top` rows and those around your own; a row after a gap says how many are missing. */
export function cutRows<T extends { you?: true }>(rows: readonly T[], top = TOP_ROWS, around = AROUND): Cut<T>[] {
  const own = rows.findIndex(row => row.you);
  const kept: Cut<T>[] = [];
  let last = -1;
  rows.forEach((row, index) => {
    if (index >= top && (own < 0 || Math.abs(index - own) > around)) return;
    const gap = index - last - 1;
    kept.push(gap ? { ...row, gap } : { ...row });
    last = index;
  });
  return kept;
}

export function boardView(table: DayTable, slug: string): BoardView {
  const rows = table.boards[slug] ?? [];
  const whole = rows.length <= WHOLE_BOARD;
  return {
    slug, dateKey: table.dateKey, players: rows.length, rows: whole ? rows : cutRows(rows, 40, 10),
    ...(whole ? {} : { sorts: rows.map(row => row.sort) }),
  };
}

/** Below this many other results today, yesterday's board is the better company. */
export const LONELY_BOARD = 3;

/** The day as one page shows it. `slug` is the game on screen; `yesterday` fills in for an empty board. */
export function dayView(table: DayTable, order: readonly string[], slug: string | null, yesterday: DayTable | null = null): DayView {
  const board = slug ? boardView(table, slug) : null;
  const games = Object.fromEntries(order.map((game): [string, GameLine] => {
    const rows = table.boards[game] ?? [], best = rows.find(row => row.name) ?? rows[0], you = rows.find(row => row.you);
    return [game, {
      players: rows.length,
      // The best result, told with a name when somebody who gave one shares it.
      best: best && rows[0].rank !== null ? best.sort === rows[0].sort ? { name: best.name, iso2: best.iso2, display: best.display } : { name: rows[0].name, iso2: rows[0].iso2, display: rows[0].display } : null,
      you: you ? { display: you.display, rank: you.rank, points: you.points } : null,
    }];
  }));
  const earlier = slug && yesterday?.available ? boardView(yesterday, slug) : null;
  return {
    available: table.available, dateKey: table.dateKey, you: standingIn(table), rows: cutRows(table.players), goals: goalsWithin(table), games, board,
    climb: slug ? climbBy(table, slug) : null, yesterday: earlier?.players ? earlier : null, lastAt: table.lastAt,
  };
}

/** Where a score would stand on a board right now, and who comes next. */
export interface Race {
  /** Others with a strictly lower result. */
  passed: number;
  others: number;
  rank: number;
  /** The lowest result still ahead. */
  next: BoardScore | null;
}

export function raceAt(board: BoardView, score: number): Race {
  const rows = board.rows.filter(row => !row.you);
  const own = board.rows.find(row => row.you);
  const sorts = board.sorts ? board.sorts.slice() : rows.map(row => row.sort);
  if (board.sorts && own) sorts.splice(sorts.indexOf(own.sort), 1);
  const ahead = rows.filter(row => row.sort > score);
  return { passed: sorts.filter(sort => sort < score).length, others: sorts.length, rank: 1 + sorts.filter(sort => sort > score).length, next: ahead[ahead.length - 1] ?? null };
}
