import type { Codec } from "@/games/types";
import type { MixerAction } from "./module";

/**
 * The action log: the version tag `m1`, then one token per action. `l{h}.{s}.{l};` locks a mix
 * (hue 0 to 359, vividness and lightness 0 to 100, plain decimals without leading zeros, so a
 * stored log reads at a glance), `n` closes the reveal. A finished run is five locks and five
 * closes, 72 characters at most; anything over 80 is refused.
 *
 * Only the action type is imported, so this file pulls no flag data into the play page.
 */
const VERSION = "m1";
const MAX_LENGTH = 80;
const PART = "(0|[1-9]\\d{0,2})";
const LOCK = new RegExp(`^l${PART}\\.${PART}\\.${PART};`);

export const codec: Codec<MixerAction> = {
  enc(log) {
    return VERSION + log.map((a) => (a.t === "lock" ? `l${a.h}.${a.s}.${a.l};` : "n")).join("");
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
