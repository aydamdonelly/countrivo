/**
 * Speed Flags share line. Practice only, so no date and no grid:
 *
 *   Countrivo Speed Flags practice: 21 in 30 seconds
 *   https://countrivo.com/games/speed-flags?via=share
 *
 * A German share says it in German and links to the German page. The link sits alone on the last line like
 * every other share, so it auto-links.
 */
import { localePath, type Locale } from "@/i18n/locale";
import { withShareSource } from "@/lib/share-source";

/** Mirrors the engine's DURATION_MS; share builders import nothing from game logic. */
const SECONDS = 30;

export function buildSpeedFlagsShare(correct: number, locale: Locale = "en"): string {
  const line = locale === "de" ? `Countrivo Speed Flags, Übung: ${correct} in ${SECONDS} Sekunden` : `Countrivo Speed Flags practice: ${correct} in ${SECONDS} seconds`;
  return [line, withShareSource(`https://countrivo.com${localePath(locale, "/games/speed-flags")}`, "share")].join("\n");
}
