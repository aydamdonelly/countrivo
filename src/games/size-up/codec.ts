import type { Codec } from "@/games/types";

/** `lock` carries the slider step; `next` closes the reveal. */
export type SizeUpAction = { t: "lock"; s: number } | { t: "next" };

/**
 * The action log: the version tag `z2`, then one token per action. `l` plus three digits is a
 * lock at slider step (digits - 200), so `l240` locks at +40 and the slider's ends are `l000`
 * and `l400`; `n` closes the reveal. A finished board is 27 characters; anything over 40 is
 * refused.
 *
 * The tag is the range: `z1` logs were written when the slider ran from -100 to 100 and a lock
 * was the step plus 100. Read with today's offset, `l140` would be a lock at -60 where +40 was
 * meant. So a log of another tag is refused whole, never read: the board it belongs to starts
 * over (src/features/play/replay.ts).
 *
 * The session layer uses this codec as its validator: a move is accepted only when it can be
 * written and read back (src/server/game-sessions.ts, plan). So `enc` throws on everything
 * that is not exactly a next or a lock of a whole step in range, and `dec` throws on every
 * token it does not fully consume.
 *
 * The slider range is spelled out here rather than imported: the file imports types only, so
 * it pulls neither the rules nor the country data in wherever it is loaded.
 * scripts/check-size-up.ts holds it to SLIDER_STEPS of the rules.
 */
const VERSION = "z2";
const RANGE = 200;
const MAX_LENGTH = 40;

/**
 * One action as its token. Typed as unknown because the value arrives from a request: anything
 * but a next or a lock of a whole step from -200 to 200 throws, so an unknown `t` is never
 * skipped and `true` is never written as step 1. Keys the token has no place for (a `points`
 * a client might add) are simply not written: what is stored and scored is the token read back.
 */
function token(action: unknown): string {
  if (typeof action !== "object" || action === null || Array.isArray(action) || !("t" in action)) throw new Error("size-up: not an action");
  if (action.t === "next") return "n";
  if (action.t === "lock" && "s" in action && typeof action.s === "number" && Number.isInteger(action.s) && action.s >= -RANGE && action.s <= RANGE) {
    return `l${String(action.s + RANGE).padStart(3, "0")}`;
  }
  throw new Error("size-up: not an action");
}

export const codec: Codec<SizeUpAction> = {
  enc(log) {
    return VERSION + log.map(token).join("");
  },
  dec(s) {
    if (s === "") return [];
    if (!s.startsWith(VERSION)) throw new Error("size-up: log from another version");
    if (s.length > MAX_LENGTH) throw new Error("size-up: log too long");
    const out: SizeUpAction[] = [];
    const body = s.slice(VERSION.length);
    for (let k = 0; k < body.length; k += 1) {
      const ch = body[k];
      if (ch === "n") {
        out.push({ t: "next" });
      } else if (ch === "l") {
        const digits = body.slice(k + 1, k + 4);
        if (!/^\d{3}$/.test(digits) || Number(digits) > 2 * RANGE) throw new Error("size-up: bad lock");
        out.push({ t: "lock", s: Number(digits) - RANGE });
        k += 3;
      } else {
        throw new Error(`size-up: bad token "${ch}"`);
      }
    }
    return out;
  },
};
