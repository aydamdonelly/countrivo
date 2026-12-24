import type { ResultStory } from "@/features/play/shell/types";
import { estimateMark } from "@/games/estimate-views";
import type { HostProps } from "@/games/types";
import type { Locale, Localized } from "@/i18n/locale";
import { cssRgb, hslToRgb, unpackRgb, type MixFamily } from "@/lib/game-logic/flag-mixer/colour";
import type { MixerHistoryRow, MixerView } from "@/lib/game-logic/flag-mixer/view";
import { MIX_WORDS, familyWord, ownerText, type FlagOwner } from "@/lib/game-logic/flag-mixer/words";
import { buildFlagMixerShare } from "@/lib/share/flag-mixer";
import { Flag } from "@/ui/flag";
import { sentenceNumber } from "@/ui/result-format";
import { Review } from "./result";
import "@/games/games.css";

interface Words {
  /** `The yellow of Ethiopia`, `Das Gelb von Äthiopien`. */
  shade: (family: MixFamily, owner: FlagOwner) => string;
  best: (shade: string, points: number) => string;
  exact: (shade: string) => string;
  line: (hits: number) => string;
  /** Every point there was: that is the news, not one of five equal mixes. */
  full: string;
  fullLine: string;
  /** Not one of the five brought a point: there is no best one to name. */
  none: string;
  noneLine: string;
  title: string;
}

const TEXT: Localized<Words> = {
  en: {
    shade: (family, owner) => `The ${familyWord(family, "en")} ${ownerText(owner)}`,
    best: (shade, points) => `${shade}, ${points} of 100`, exact: shade => `${shade}, spot on`,
    line: hits => hits >= 2 ? `Your best mix. ${sentenceNumber(hits, "en")} of five were very close.` : "Your best mix of the five.",
    full: "All five spot on", fullLine: "Five mixes, not a point lost.",
    none: "No mix came close", noneLine: "Below stands every mix beside the colour of its flag.",
    title: "Your five mixes",
  },
  de: {
    shade: (family, owner) => `Das ${familyWord(family, "de")} ${ownerText(owner)}`,
    best: (shade, points) => `${shade}, ${points} von 100`, exact: shade => `${shade}, auf den Punkt`,
    line: hits => hits >= 2 ? `Deine beste Mischung. ${sentenceNumber(hits, "de")} von fünf lagen dicht dran.` : "Deine beste Mischung von fünf.",
    full: "Alle fünf auf den Punkt", fullLine: "Fünf Mischungen, kein Punkt verloren.",
    none: "Keine Mischung kam hin", noneLine: "Unten steht jede Mischung neben der Farbe ihrer Flagge.",
    title: "Deine fünf Mischungen",
  },
};

/** The best of the five mixes is the headline, and its two colours touching are the picture. */
export function flagMixerStory(view: MixerView, host: HostProps, locale: Locale): ResultStory {
  const t = TEXT[locale], words = MIX_WORDS[locale];
  const best = view.history.reduce<MixerHistoryRow | undefined>((top, row) => !top || row.points >= top.points ? row : top, undefined);
  const shade = best ? t.shade(best.family, best.owner) : "", none = best?.points === 0, full = view.total === 600;
  return {
    headline: !best ? t.title : full ? t.full : none ? t.none : best.points >= 95 ? t.exact(shade) : t.best(shade, best.points),
    mark: best && !none && !full ? <Flag iso2={best.iso2} size="s" alt="" eager /> : undefined,
    line: full ? t.fullLine : none ? t.noneLine : t.line(view.history.filter(row => estimateMark(row.points) === "good").length),
    figure: { value: String(view.total), of: words.of(600) }, full,
    picture: best ? <figure className="fm-picture">
      <span className="fm-picture-seam" role="img" aria-label={words.swatch}>
        <i style={{ backgroundColor: cssRgb(hslToRgb(best.guess)) }} />
        <i style={{ backgroundColor: cssRgb(unpackRgb(best.target)) }} />
      </span>
      <figcaption className="t-meta"><span>{words.yourMix}</span><span>{words.theFlag}</span></figcaption>
    </figure> : undefined,
    review: { title: t.title, count: `${view.total} ${words.of(600)}`, body: <Review view={view} locale={locale} /> },
    share: buildFlagMixerShare({ total: view.total, max: 600, practice: host.mode === "practice", rounds: view.history.map(row => ({ family: row.family, points: row.points, weight: row.weight })) }, host.dateKey, locale),
  };
}
