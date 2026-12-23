import { gamePresentation } from "@/content/table";
import { gameClayFrame, restFrame } from "@/ui/clay";

/**
 * A game's still as one image path (26 November 2026 for the play header, 22 December 2026 for
 * the leaderboard picker and the challenge page): the colour frame where one exists, like the
 * game's home tile, otherwise its rest frame. Every game has one, so no place needs a per-slug PNG.
 */
export function gameStill(slug: string, size: 128 | 256 = 128): string {
  const game = gamePresentation(slug);
  const object = game?.clay ?? "cl-01";
  const frame = game ? gameClayFrame(object, game.done) : { state: restFrame(object), tone: "original" as const };
  return `/clay/${object}/${frame.tone === "color" ? `${frame.state}-color` : frame.state}.${size}.webp`;
}
