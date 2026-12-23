/**
 * Flag Mixer share text. No country is named, so it spoils nothing.
 *
 *   Countrivo Flag Mixer 22 Dec
 *   412 of 600
 *   🟥71 🟨93 🟥82 🟦40 🟩63 x2
 *   https://countrivo.com/games/flag-mixer?via=share
 *
 * The head carries the board's date for a daily and reads "Countrivo Flag Mixer practice" for
 * a practice board. One token per round: a square in the colour that was mixed and the round's
 * points before doubling; `x2` marks the round that counts double. The link sits alone on the
 * last line like every other share, so it auto-links.
 */
import { gameShareUrl } from "./share-utils";
import { shortDate } from "./short-date";

export interface FlagMixerShareInput {
  total: number;
  max: number;
  rounds: readonly { family: string; points: number; weight: number }[];
  practice?: boolean;
}

const SQUARE: Readonly<Record<string, string>> = { red: "🟥", orange: "🟧", yellow: "🟨", green: "🟩", blue: "🟦" };

export function buildFlagMixerShare(input: FlagMixerShareInput, dateKey?: string): string {
  const date = input.practice || !dateKey ? "" : shortDate(dateKey);
  return [
    date ? `Countrivo Flag Mixer ${date}` : "Countrivo Flag Mixer practice",
    `${input.total} of ${input.max}`,
    input.rounds.map((round) => `${SQUARE[round.family] ?? "⬜"}${round.points}${round.weight > 1 ? ` x${round.weight}` : ""}`).join(" "),
    gameShareUrl("flag-mixer"),
  ].join("\n");
}
