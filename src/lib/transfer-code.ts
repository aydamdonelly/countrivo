/*
 * The code that takes a device's name, streak and results to another device. Pure: the action, the
 * page and scripts/check-device-transfer.ts use the same alphabet and the same reading of what was typed.
 */

/** 32 signs, five bits each, without the ones people confuse: no 0 and O, no 1 and I. */
export const TRANSFER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
/** Twelve signs are 60 bits. */
export const TRANSFER_LENGTH = 12;
export const TRANSFER_BITS = TRANSFER_LENGTH * 5;
/** How long a code lives, in minutes. The database holds the same ten. */
export const TRANSFER_MINUTES = 10;

/** A code from random bytes: one byte per sign, its low five bits. 256 is a multiple of 32, so no sign is favoured. */
export function transferCodeFrom(bytes: Uint8Array): string {
  if (bytes.length < TRANSFER_LENGTH) throw new Error("Not enough random bytes for a transfer code");
  let code = "";
  for (let index = 0; index < TRANSFER_LENGTH; index += 1) code += TRANSFER_ALPHABET[bytes[index] & 31];
  return code;
}

/** `K7QM 2XPA 9RTD`: three groups of four, as it is shown and read out. */
export function groupTransferCode(code: string): string {
  return code.match(/.{1,4}/g)?.join(" ") ?? code;
}

/** What somebody typed, as a code: any case, with or without spaces and dashes. Null when it cannot be one. */
export function readTransferCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const code = input.toUpperCase().replace(/[\s\-·.]/g, "");
  return code.length === TRANSFER_LENGTH && [...code].every(sign => TRANSFER_ALPHABET.includes(sign)) ? code : null;
}
