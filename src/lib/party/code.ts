/*
 * The code of a party room: four letters somebody reads out across a sofa. Consonants only and no L, so no
 * word can appear by chance and nothing is mixed up with I, 1, O or 0. 20^4 = 160,000 codes: a code is not a
 * secret, which is why looking at a room and joining it are both counted and limited on the server.
 * Pure: the random number comes in.
 */
export const CODE_LETTERS = "BCDFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 4;
const CODE_PATTERN = /^[BCDFGHJKMNPQRSTVWXYZ]{4}$/;

export function isPartyCode(value: unknown): value is string {
  return typeof value === "string" && CODE_PATTERN.test(value);
}

/** What somebody typed or pasted (`kv rt`, a whole link, `k-v-r-t`) as a code, or null. */
export function readPartyCode(input: string): string | null {
  const tail = input.trim().split(/[/?#]/).filter(Boolean).pop() ?? "";
  const letters = tail.toUpperCase().replace(/[^A-Z]/g, "");
  return isPartyCode(letters) ? letters : null;
}

/** The letters of a field while somebody types: upper case, only letters, at most four. */
export function typedPartyCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z]/g, "").slice(0, CODE_LENGTH);
}

export function drawPartyCode(rng: () => number): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_LETTERS[Math.min(CODE_LETTERS.length - 1, Math.floor(rng() * CODE_LETTERS.length))];
  return code;
}
