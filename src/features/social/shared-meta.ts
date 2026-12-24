import type { Metadata } from "next";
import { getRunDetail } from "@/app/actions/game-runs";
import { gamePresentation } from "@/content/table";
import { beatQuestion, fullResult, isChosenName } from "@/features/play/shell/board-words";
import type { Locale } from "@/i18n/locale";
import { openChallenge } from "@/server/challenges";
import { boardDate } from "@/ui/result-format";
import { sharedWords } from "./shared-words";

/** What a shared run says in a link preview: who, which game, which day, how many points. Never a move. */
export async function runMetadata(slug: string, runId: string, locale: Locale): Promise<Metadata> {
  const t = sharedWords(locale);
  const id = Number(runId);
  const run = Number.isSafeInteger(id) ? await getRunDetail(id) : null;
  const game = gamePresentation(slug, locale);
  if (!run || !game || run.gameSlug !== slug || !run.dailyDate) return { title: t.notFound, robots: { index: false } };
  const name = isChosenName(run.displayName) ? run.displayName : t.guest;
  const date = boardDate(String(run.dailyDate).slice(0, 10), locale), score = fullResult(slug, run.scoreDisplay, locale);
  const title = `${name} · ${game.title} · ${date}`;
  const description = locale === "de"
    ? `${name}: ${score} in ${game.title} am ${date}. Spiel dasselbe Spiel, ohne Konto.`
    : `${name}: ${score} in ${game.title} on ${date}. Play the same game, no account needed.`;
  return { title, description, robots: { index: false }, openGraph: { title, description, type: "website" }, twitter: { card: "summary_large_image", title } };
}

export async function challengeMetadata(token: string, locale: Locale): Promise<Metadata> {
  const t = sharedWords(locale);
  const board = await openChallenge(token);
  const game = board ? gamePresentation(board.challenge.slug, locale) : undefined;
  const title = game && board
    ? `${game.title}: ${beatQuestion(game.slug, board.challenge.scoreDisplay, locale)}`
    : locale === "de" ? "Herausforderung" : "Score challenge";
  const description = t.sameToday;
  return { title, description, robots: { index: false, follow: true }, twitter: { card: "summary_large_image", title }, openGraph: { title, description, type: "website" } };
}
