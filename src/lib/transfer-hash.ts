/* Node only: the keyed hash and the random source of transfer codes. The server and scripts/check-device-transfer.ts share it. */
import { createHmac, randomBytes } from "node:crypto";
import { transferCodeFrom } from "./transfer-code";

/**
 * What the database keeps of a code: HMAC-SHA-256 under the server's secret. The code has 60 random bits
 * and is never stored; somebody who reads the table can neither use a row nor try codes against it offline.
 * The database compares these digests, not the codes: how long that comparison takes tells nothing about
 * a code, because nobody without the secret can choose or predict a digest.
 */
export function hashTransferCode(code: string, secret: string): string {
  if (secret.length < 32) throw new Error("The secret is too short to key transfer codes");
  return createHmac("sha256", secret).update(`transfer-code|${code}`).digest("hex");
}

/** A fresh code from the system's random source. It is derived from nothing: not from the device, not from the secret. */
export function randomTransferCode(): string {
  return transferCodeFrom(randomBytes(16));
}
