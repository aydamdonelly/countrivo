import { mulberry32 } from "./seeded-random";

export function dateSeed(dateKey: string): number {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = ((hash << 5) - hash + dateKey.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

// The edition is a seed salt sourced at runtime from app_config (see
// getDailyEdition). Passing a new edition re-rolls every RNG daily. Callers
// thread it through: client boards receive it as a prop (so SSR + client agree),
// server validators read it from the DB — keeping puzzle and validation in sync.
export function getDailyRng(dateKey: string, edition: string = ""): () => number {
  return mulberry32(dateSeed(dateKey + edition));
}

/** Returns YYYY-MM-DD in Europe/Berlin timezone — the global Countrivo "today". */
export function getTodayDateKey(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
}

const BERLIN = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** How far the clock in Berlin is ahead of UTC at an instant, in ms. */
function berlinAhead(at: number): number {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const part of BERLIN.formatToParts(at)) parts[part.type] = Number(part.value);
  return Date.UTC(parts.year ?? 1970, (parts.month ?? 1) - 1, parts.day ?? 1, parts.hour ?? 0, parts.minute ?? 0, parts.second ?? 0) - Math.floor(at / 1000) * 1000;
}

/** Milliseconds until the next daily reset (00:00 Europe/Berlin), also on the two days a year on which the clocks change. */
export function msUntilReset(now: number = Date.now()): number {
  const here = new Date(now + berlinAhead(now));
  const midnight = Date.UTC(here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate() + 1);
  // The offset that holds at that midnight, not the one that holds now.
  return Math.max(0, midnight - berlinAhead(midnight - berlinAhead(now)) - now);
}
