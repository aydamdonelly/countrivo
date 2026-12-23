import type { Codec } from "@/games/types";

/** `lock` carries the three slider values; `next` closes the reveal. */
export type MixerAction = { t: "lock"; h: number; s: number; l: number } | { t: "next" };

/**
 * The action log: the version tag `m1`, then one token per action. `l{h}.{s}.{l};` locks a mix
 * (hue 0 to 359, vividness and lightness 0 to 100, plain decimals without leading zeros, so a
 * stored log reads at a glance), `n` closes the reveal. A finished run is five locks and five
 * closes, 72 characters at most; anything over 80 is refused.
 *
 * The session layer uses this codec as its validator: a move is accepted only when it can be
 * written and read back (src/server/game-sessions.ts, plan). So `enc` throws on everything
 * that is not exactly a lock of three whole numbers in range or a next, and `dec` throws on
 * every token it does not fully consume. The file imports types only and no flag data.
 */
const VERSION = "m1";
const MAX_LENGTH = 80;
const PART = "(0|[1-9]\\d{0,2})";
const LOCK = new RegExp(`^l${PART}\\.${PART}\\.${PART};`);

function whole(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
}

/**
 * One action as its token. Typed as unknown because the value arrives from a request: anything
 * but a next or a lock of three whole numbers in range throws, so an unknown `t` is never
 * written as a next and a numeric string never as a number. Keys the token has no place for
 * (a `points` a client might add) are simply not written: what is stored and scored is the
 * token read back.
 */
function token(action: unknown): string {
  if (typeof action !== "object" || action === null || Array.isArray(action) || !("t" in action)) throw new Error("flag-mixer: not an action");
  if (action.t === "next") return "n";
  if (action.t === "lock" && "h" in action && "s" in action && "l" in action && whole(action.h, 359) && whole(action.s, 100) && whole(action.l, 100)) {
    return `l${action.h}.${action.s}.${action.l};`;
  }
  throw new Error("flag-mixer: not an action");
}

export const codec: Codec<MixerAction> = {
  enc(log) {
    return VERSION + log.map(token).join("");
  },
  dec(s) {
    if (s === "") return [];
    if (!s.startsWith(VERSION)) throw new Error("flag-mixer: log from another version");
    if (s.length > MAX_LENGTH) throw new Error("flag-mixer: log too long");
    const out: MixerAction[] = [];
    let rest = s.slice(VERSION.length);
    while (rest.length > 0) {
      if (rest.startsWith("n")) {
        out.push({ t: "next" });
        rest = rest.slice(1);
        continue;
      }
      const lock = LOCK.exec(rest);
      if (!lock) throw new Error(`flag-mixer: bad token at ${s.length - rest.length}`);
      const h = Number(lock[1]);
      const sat = Number(lock[2]);
      const l = Number(lock[3]);
      if (h > 359 || sat > 100 || l > 100) throw new Error("flag-mixer: mix out of range");
      out.push({ t: "lock", h, s: sat, l });
      rest = rest.slice(lock[0].length);
    }
    return out;
  },
};
