import type { HigherQuickView } from "@/games/quick-views";
import type { Locale, Localized } from "@/i18n/locale";
import { callWords, cardValue } from "@/lib/game-logic/higher-or-lower/stats";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import "@/games/games.css";

const TEXT: Localized<{ right: string; wrong: string; said: (word: string) => string; was: (word: string) => string; double: string }> = {
  en: { right: "Right", wrong: "Wrong", said: word => `You said ${word}`, was: word => `it was ${word}`, double: "Counted double" },
  de: { right: "Richtig", wrong: "Falsch", said: word => `Du hast ${word} gesagt`, was: word => `es war ${word}`, double: "Zählte doppelt" },
};

/**
 * Every call of a finished game: the two countries with their values, what the player said and whether it held.
 * A server component as much as a client one: it reads the view and nothing else.
 */
export function Review({ view, locale }: { view: HigherQuickView; locale: Locale }) {
  const t = TEXT[locale], words = callWords(view.stat, locale);
  const scored = view.mode === "daily";
  return <ol className="hl-review">
    {view.calls.map((row, index) => {
      const answer = row.right.value > row.left.value ? "higher" : "lower";
      return <li key={`${index}:${row.right.iso3}`} className="hl-review-row" data-ok={row.ok || undefined}>
        <span className="hl-review-mark">{row.ok ? <CheckIcon size={18} title={t.right} /> : <CrossIcon size={18} title={t.wrong} />}</span>
        <span className="hl-review-body">
          <span className="hl-review-pair">
            <span><Flag iso2={row.right.iso2} size="xs" alt="" /> <b>{row.right.name}</b> <span className="num">{cardValue(view.stat, row.right.value, locale)}</span></span>
            <span><Flag iso2={row.left.iso2} size="xs" alt="" /> {row.left.name} <span className="num">{cardValue(view.stat, row.left.value, locale)}</span></span>
          </span>
          <small>{t.said(words[row.call].toLowerCase())}{row.ok ? "" : `, ${t.was(words[answer].toLowerCase())}`}.{scored && row.doubled ? ` ${t.double}.` : ""}</small>
        </span>
        {scored ? <b className="hl-review-points num">+{row.points}</b> : null}
      </li>;
    })}
  </ol>;
}
