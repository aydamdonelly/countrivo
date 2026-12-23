import type { Codec } from "@/games/types";
import type { SizeUpAction } from "./module";

/**
 * The resume log: the version tag `z1`, then one token per action. `l` plus three digits is a
 * lock at slider step (digits - 100), so `l140` locks at +40; `n` closes the reveal. A finished
 * board is 27 characters; anything over 40 is refused.
 *
 * The slider range is spelled out here rather than imported from the engine: the play page
 * loads the codec on its own, so this file must not pull the country data in.
 */
const VERSION = "z1";
const RANGE = 100;
const MAX_LENGTH = 40;

export const codec: Codec<SizeUpAction> = {
  enc(log) {
    let body = "";
    for (const a of log) {
      if (a.t === "lock") body += `l${String(a.s + RANGE).padStart(3, "0")}`;
      else if (a.t === "next") body += "n";
    }
    return VERSION + body;
  },
  dec(s) {
    if (!s.startsWith(VERSION)) throw new Error("size-up: resume log from another version");
    if (s.length > MAX_LENGTH) throw new Error("size-up: resume log too long");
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
