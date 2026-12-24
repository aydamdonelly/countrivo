import { useLocale, useText } from "@/i18n/context";
import { scoreText } from "@/i18n/format";
import type { Localized } from "@/i18n/locale";
import { Link } from "@/ui/link";
import type { ServerGameRun } from "@/types/server";
import { compareChallenge, type ChallengeTarget } from "@/lib/challenges";
import "@/features/play/board.css";

interface Words { region: string; kicker: string; open: string; won: string; tied: string; lost: string; you: string; versus: string; them: string; view: string }

const TEXT: Localized<Words> = {
  en: { region: "Score challenge", kicker: "Same board, two players", open: "Score to beat", won: "You won the duel", tied: "A tie", lost: "The other one was better", you: "You", versus: "to", them: "Challenger", view: "See the duel" },
  de: { region: "Duell", kicker: "Dasselbe Spiel, zwei Leute", open: "Zu schlagen", won: "Du hast das Duell gewonnen", tied: "Unentschieden", lost: "Diesmal war das andere Ergebnis besser", you: "Du", versus: "zu", them: "Gegenüber", view: "Zum Duell" },
};

/** The result somebody sent you, above the board you play and beside your own at the end. */
export function ChallengeResult({ challenge, run }: { challenge?: ChallengeTarget; run: ServerGameRun | null | undefined }) {
  const t = useText(TEXT), locale = useLocale();
  if (!challenge) return null;
  const outcome = run ? compareChallenge(challenge, run) : null;
  return <aside className={`challenge-match${outcome ? ` ${outcome}` : ""}`} aria-label={t.region} aria-live="polite">
    <div><p className="t-meta text-mute">{t.kicker}</p><p className="t-h3">{outcome ? t[outcome] : t.open}</p></div>
    {run ? <div className="challenge-match-scores"><div><b>{scoreText(run.scoreDisplay, locale)}</b><span className="t-meta text-mute">{t.you}</span></div><span className="t-meta text-mute">{t.versus}</span><div><b>{scoreText(challenge.scoreDisplay, locale)}</b><span className="t-meta text-mute">{t.them}</span></div></div> : <strong className="t-h3">{scoreText(challenge.scoreDisplay, locale)}</strong>}
    {run?.mode === "daily" ? <Link className="challenge-compare-link t-meta" href={`/challenge/${challenge.token}`}>{t.view}</Link> : null}
  </aside>;
}
