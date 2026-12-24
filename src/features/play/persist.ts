"use client";

import { DONE_COOKIE, encodeDone, mergeDone, readDone, type CookieReader } from "@/server/progress";

/*
 * The cookies the host writes (blueprint 8.6), through document.cookie. The encoders and the
 * readers are the pure helpers of src/server/progress.ts, so the page and the host agree
 * byte for byte. Practice runs write nothing.
 */

/** document.cookie as the CookieReader the server helpers take. */
function documentCookies(): CookieReader {
  return {
    get(name: string) {
      if (typeof document === "undefined") return undefined;
      for (const part of document.cookie.split("; ")) {
        const eq = part.indexOf("=");
        if (eq < 0) continue;
        if (part.slice(0, eq) === name) return { value: part.slice(eq + 1) };
      }
      return undefined;
    },
  };
}

function write(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}; SameSite=Lax`;
}

/** Rewrites cv_done with this game's score added (about 20 bytes per game). */
export function writeDone(dateKey: string, edition: string, slug: string, scoreLabel: string, maxAge: number): void {
  const existing = readDone(documentCookies(), dateKey, edition);
  write(DONE_COOKIE, encodeDone(mergeDone(existing, dateKey, edition, slug, scoreLabel)), maxAge);
}
