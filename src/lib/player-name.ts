/*
 * The rule for a name other people see, on a leaderboard and in a party room: 2 to 20 letters, numbers, spaces
 * and . _ ' -, and none of the blocked words (blocked-names.ts). Whether this browser may publish names at all is
 * the database's answer (countrivo_publisher_bans).
 */
import { isBlockedName } from "@/lib/blocked-names";

const ALLOWED = /^[\p{L}\p{N} ._'’-]+$/u;

type NameProblem = "letters" | "other";

export function cleanPlayerName(input: string): string {
  return input.normalize("NFKC").trim().replace(/\s+/g, " ");
}

/** Null when the name may stand on a board or in a room. */
export function playerNameProblem(clean: string): NameProblem | null {
  if (clean.length < 2 || clean.length > 20 || !ALLOWED.test(clean)) return "letters";
  return isBlockedName(clean) ? "other" : null;
}
