/**
 * Flag Mixer share text. Practice only, so no date, and no country is named.
 *
 *   Countrivo Flag Mixer practice
 *   412 of 600
 *   🟥71 🟨93 🟥82 🟦40 🟩63 x2
 *   https://countrivo.com/games/flag-mixer?via=share
 *
 * One token per round: a square in the colour that was mixed and the round's points before
 * doubling; `x2` marks the round that counts double. The link sits alone on the last line like
 * every other share, so it auto-links.
 */
import { gameShareUrl } from "./share-utils";

export interface FlagMixerShareInput {
  total: number;
  max: number;
  rounds: readonly { family: string; points: number; weight: number }[];
}

const SQUARE: Readonly<Record<string, string>> = { red: "🟥", orange: "🟧", yellow: "🟨", green: "🟩", blue: "🟦" };

export function buildFlagMixerShare(input: FlagMixerShareInput): string {
  return [
    "Countrivo Flag Mixer practice",
    `${input.total} of ${input.max}`,
    input.rounds.map((round) => `${SQUARE[round.family] ?? "⬜"}${round.points}${round.weight > 1 ? ` x${round.weight}` : ""}`).join(" "),
    gameShareUrl("flag-mixer"),
  ].join("\n");
}
