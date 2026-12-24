import "server-only";

import { hashTransferCode, randomTransferCode } from "@/lib/transfer-hash";

/** The keyed hash of a code under this server's secret; see src/lib/transfer-hash.ts. */
export function transferCodeHash(code: string): string {
  const secret = process.env.COUNTRIVO_GAME_SECRET;
  if (!secret) throw new Error("Game persistence is not configured");
  return hashTransferCode(code, secret);
}

export const newTransferCode = randomTransferCode;
