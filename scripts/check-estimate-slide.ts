/**
 * How the sliders of Size Up and Flag Mixer follow a hand (src/games/estimate-slide.ts), offline.
 *
 * Asserts, on tracks from a small phone to a desktop:
 *   1. a finger that goes up or down the page, or has not yet chosen its way, moves nothing,
 *   2. a press on the thumb never makes it jump: a tap leaves it, a drag starts from where it
 *      stands and moves it pixel by pixel, whichever part of the thumb was pressed,
 *   3. a press on the free track brings the thumb to the hand,
 *   4. a held thumb follows pixel for pixel, reaches both ends without the hand leaving a phone's
 *      screen (over the last stretch it makes up what the hand is ahead), never turns
 *      back while the hand goes on, and comes back to its place with the hand,
 *   5. the step a browser holds back is not made up, and a fast first move is not swallowed.
 *
 * The same with real touch input in a browser: scripts/check-estimate-ui.mjs, part "fingers".
 */
import assert from "node:assert/strict";
import { EDGE, GRIP, PAN_SLOP, RIM, follow, land, placeAt, tapped, type Hold, type Reach, type Track } from "../src/games/estimate-slide";

let checks = 0;
function ok(value: unknown, what: string): void {
  checks += 1;
  assert.ok(value, what);
}
const near = (a: number, b: number, by = 1e-9): boolean => Math.abs(a - b) <= by;

/** The thumb's way on a phone of 320, 375 and 430 px, with the 16 px a page leaves at each side and half a thumb, and in the column of a desktop window. */
const TRACKS: readonly Reach[] = [...[320, 375, 430].map((screen) => ({ left: 30, width: screen - 60, screen })), { left: 350, width: 580, screen: 1280 }];
const PLACES: readonly number[] = [0, 0.02, 0.04, 0.25, 0.5, 0.73, 0.97, 0.985, 1];
const thumbX = (at: number, track: Track): number => track.left + at * track.width;

/** One hand: down at the first x, along the others, up at the last. Where the thumb stands after each move, and after the lift. */
function drag(at: number, track: Reach, xs: readonly number[], touch = true, y = 0): { moves: number[]; end: number; way: Hold["way"] } {
  let hold = land(1, xs[0], 0, at, track, touch);
  let now = !touch && hold.from === null ? placeAt(hold, xs[0], track) : at;
  const moves: number[] = [];
  for (const x of xs.slice(1)) {
    const next = follow(hold, x, y, track);
    hold = next.hold;
    if (next.at !== null) now = next.at;
    moves.push(now);
  }
  const lifted = tapped(hold, xs[xs.length - 1], track);
  return { moves, end: lifted ?? now, way: hold.way };
}
const line = (from: number, to: number, by = 1): number[] => {
  const n = Math.max(1, Math.round(Math.abs(to - from) / by));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
};

for (const track of TRACKS) {
  for (const at of PLACES) {
    const where = `a ${track.screen} px screen, the thumb at ${at}`;
    const thumb = thumbX(at, track);

    // 1. No way chosen yet, or the way down the page.
    ok(drag(at, track, [thumb + 90, thumb + 90 + PAN_SLOP - 1]).way === "open", `${where}: under ${PAN_SLOP} px a finger has not chosen its way`);
    for (const y of [-60, 60]) {
      const down = drag(at, track, line(thumb + 40, thumb + 46), true, y);
      ok(down.way === "scroll" && down.end === at, `${where}: a finger that goes ${y > 0 ? "down" : "up"} the page moves nothing`);
      let hold = land(1, thumb, 0, at, track, true);
      hold = follow(hold, thumb + 2, y, track).hold;
      ok(follow(hold, thumb + 120, y, track).at === null, `${where}: once it scrolls, it does not come back to the slider`);
    }

    // 2. The thumb is held where it was pressed.
    for (const off of [-GRIP, -11, 0, 11, GRIP]) {
      ok(drag(at, track, [thumb + off]).end === at, `${where}: a tap ${off} px beside its centre leaves it`);
      // A mouse is exact: beside the thumb it presses the track.
      const click = drag(at, track, [thumb + off], false).end;
      ok(Math.abs(off) <= RIM ? click === at : near(click, Math.max(0, Math.min(1, at + off / track.width))), `${where}: a click ${off} px beside its centre ${Math.abs(off) <= RIM ? "leaves it" : "sets it there"} (${click})`);
      for (const way of [-1, 1]) {
        const free = way > 0 ? 1 - at : at;
        const by = drag(at, track, line(thumb + off, thumb + off + way * 60));
        const steps = [at, ...by.moves].map((place, i, all) => (i ? Math.abs(place - all[i - 1]) * track.width : 0));
        // One pixel of the hand is one of the thumb. Only where the hand is at the edge of the screen too soon are the last few two for one.
        const most = Math.max(...steps), soon = way > 0 ? track.screen - EDGE - (thumb + off) : thumb + off - EDGE;
        if (free * track.width > 80 || soon - PAN_SLOP >= free * track.width) ok(most <= 1.001, `${where}: pressed ${off} px beside its centre, no pixel of a drag moves it by more than one (${most.toFixed(2)})`);
        else if (free * track.width >= 2) ok(most <= 2.1, `${where}: pressed ${off} px beside its centre, near the end no pixel of a drag moves it by much more than two (${most.toFixed(2)})`);
        ok(steps.every((step, i) => i === 0 || (by.moves[i - 1] - (i > 1 ? by.moves[i - 2] : at)) * way >= -1e-12), `${where}: a drag one way never moves it the other`);
        const back = drag(at, track, [...line(thumb + off, thumb + off + way * 60), ...line(thumb + off + way * 60, thumb + off + way * PAN_SLOP)]);
        ok(near(back.end, at, 1.5 / track.width), `${where}: led back to where the drag began, it stands where it stood (${back.end})`);
      }
    }

    // 3. The free track: the thumb comes to the hand, with a tap, a drag or a click.
    for (const to of [0.02, 0.3, 0.61, 0.99]) {
      const x = thumbX(to, track);
      if (Math.abs(x - thumb) <= GRIP) continue;
      ok(near(drag(at, track, [x]).end, to), `${where}: a tap at ${to} sets it there`);
      ok(near(drag(at, track, [x], false).end, to), `${where}: a click at ${to} sets it there`);
      const led = drag(at, track, line(x, x + (to > 0.5 ? -40 : 40)));
      ok(near(led.end, Math.max(0, Math.min(1, to + (to > 0.5 ? -40 : 40) / track.width))), `${where}: a drag from ${to} keeps it under the finger`);
    }

    // 4. Both ends, with the hand on the screen: a fingertip has its middle EDGE px from the edge at best. The browser may
    // hold back the first 16 px of the way, and the hand may hold the thumb by the rim that faces the end.
    for (const off of [-GRIP, -11, 0, 11, GRIP]) {
      for (const [end, edge] of [[0, EDGE], [1, track.screen - EDGE]] as const) {
        for (const late of [1, 16]) {
          const way = edge < thumb + off ? -1 : 1;
          const xs = [thumb + off, ...line(thumb + off + way * Math.min(late, Math.abs(edge - thumb - off)), edge)];
          const led = drag(at, track, xs);
          ok(led.way === "open" ? led.end === at && Math.abs(edge - thumb - off) < PAN_SLOP : near(led.end, end, 1e-6), `${where}: pressed ${off} px beside its centre, a drag to the edge of the screen takes it to ${end}, the first ${late} px held back (${led.end.toFixed(3)})`);
        }
      }
    }
  }

  // 5. A browser that holds back the first 15 px, and one that reports a fast finger late.
  const thumb = thumbX(0.5, track);
  const held = drag(0.5, track, [thumb, thumb + 15, thumb + 16, thumb + 17]);
  ok(near(held.moves[0], 0.5) && held.moves[2] - held.moves[0] > 0 && (held.moves[2] - held.moves[0]) * track.width < 2.5, "the pixels a browser holds back are not made up in one jump");
  const fast = drag(0.5, track, [thumb, thumb + 60]);
  ok((fast.end - 0.5) * track.width > 40, "a fast first move of 60 px moves the thumb by most of it");
}

console.log(`check-estimate-slide: ${checks} assertions on ${TRACKS.length} tracks, clean`);
