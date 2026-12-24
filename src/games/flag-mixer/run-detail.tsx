import { countryName } from "@/i18n/countries";
import type { Localized } from "@/i18n/locale";
import { getCountryByIso3 } from "@/lib/data/countries";
import { cssRgb, isMixFamily, unpackRgb } from "@/lib/game-logic/flag-mixer/colour";
import { MIX_WORDS, familyNoun, familyWord, flagOwner, ownerText } from "@/lib/game-logic/flag-mixer/words";
import type { RunDetailProps } from "@/games/types";
import { Flag } from "@/ui/flag";
import { pointsTone } from "./format";
import "@/games/games.css";

/** Round 5 counts double. Spelled out here so this server component does not load the flag data. */
const WEIGHTS: readonly number[] = [1, 1, 1, 1, 2];

function numbers(value: unknown): (number | null)[] {
  return Array.isArray(value) ? value.map((x) => (typeof x === "number" && Number.isInteger(x) ? x : null)) : [];
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
}

function swatch(packed: number | null): string | undefined {
  return packed === null || packed < 0 || packed > 0xffffff ? undefined : cssRgb(unpackRgb(packed));
}

const TEXT: Localized<{ title: string; best: (shade: string, points: number) => string; shade: (colour: string, owner: string) => string; swatch: string }> = {
  en: { title: "Five mixes", best: (shade, points) => `${shade}, ${points} of 100`, shade: (colour, owner) => `The ${colour} ${owner}`, swatch: "The mix beside the shade in our flag set" },
  de: { title: "Fünf Mischungen", best: (shade, points) => `${shade}, ${points} von 100`, shade: (colour, owner) => `Das ${colour} ${owner}`, swatch: "Die Mischung neben dem Ton in unserem Flaggensatz" },
};

/**
 * The rows behind a shared Flag Mixer run. A run page exists for daily runs only, so it shows
 * nothing before the game is listed as a daily. It reads nothing but the stored result, and
 * the server hands that to another device only once the day is over (anonymousRunDetail in
 * src/server/anonymous-runs.ts), so today's shades are never read from a shared run. The stored
 * result holds country codes, colour names and numbers only, so the page is written in the
 * language it is read in.
 */
export function RunDetail({ run, locale }: RunDetailProps) {
  const json = run.resultJson ?? {};
  const flags = strings(json.flags);
  if (json.v !== 1 || flags.length === 0) return null;
  const t = TEXT[locale], words = MIX_WORDS[locale];
  const families = strings(json.families);
  const points = numbers(json.points);
  const guesses = numbers(json.guesses);
  const targets = numbers(json.targets);
  const total = typeof json.total === "number" ? json.total : null;
  const nameOf = (iso3: string) => countryName(locale, iso3, getCountryByIso3(iso3)?.displayName ?? iso3);
  // The headline of the run is its best mix, as on the result: the most points, and of equals the later one.
  const best = flags.reduce<number>((top, _iso3, i) => ((points[i] ?? -1) >= (points[top] ?? -1) ? i : top), 0);
  const bestFamily = families[best], bestPoints = points[best];
  return (
    <div>
      {total !== null ? (
        <div className="rhead">
          <b className="t-h3">{bestFamily && isMixFamily(bestFamily) && bestPoints !== null && bestPoints !== undefined
            ? t.best(t.shade(familyWord(bestFamily, locale), ownerText(flagOwner(locale, flags[best], nameOf(flags[best])))), bestPoints)
            : t.title}</b>
          <span className="rfacts t-body">
            <b className="num">{total}</b> {words.of(600)}
          </span>
        </div>
      ) : null}
      <div className="rrows t-row">
        {flags.map((iso3, i) => {
          const country = getCountryByIso3(iso3);
          const p = points[i] ?? null;
          const w = WEIGHTS[i] ?? 1;
          const family = families[i];
          return (
            <div key={`${iso3}-${i}`} className="rrow cols4">
              <Flag iso2={country?.iso2 ?? null} size="xs" alt="" />
              <span className="nm">
                {nameOf(iso3)}
                {family && isMixFamily(family) ? <small className="t-meta">{familyNoun(family, locale)}</small> : null}
              </span>
              <span className="v fm-swatch" role="img" aria-label={t.swatch}>
                <i style={{ backgroundColor: swatch(guesses[i] ?? null) }} />
                <i style={{ backgroundColor: swatch(targets[i] ?? null) }} />
              </span>
              <span className={`v fm-rowpts t-meta num ${p !== null && pointsTone(p) === "bad" ? "bad" : "mute"}`}>{p === null ? "" : `${p * w} ${words.of(100 * w)}`}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
