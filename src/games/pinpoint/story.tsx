import type { ResultStory } from "@/features/play/shell/types";
import { PlaceStory } from "@/games/_shared/map-defs";
import { pathBox } from "@/games/_shared/map-view";
import type { HostProps } from "@/games/types";
import { englishCountry } from "@/i18n/english";
import { formatPlain } from "@/i18n/format";
import { germanCountry, sentenceStart } from "@/i18n/german";
import type { Locale, Localized } from "@/i18n/locale";
import type { PinpointReveal, PinpointView } from "@/lib/game-logic/pinpoint/engine";
import { buildPinpointShareText } from "@/lib/share/pinpoint";
import { Flag } from "@/ui/flag";
import { PinReview, PlacesMap } from "./result";
import { MAX, km } from "./text";

interface Words {
  /** Every point there was: that is the news, not the best of five equal pins. */
  full: string;
  inside: (r: PinpointReveal) => string; from: (r: PinpointReveal) => string;
  all: string; some: (inside: number, total: number) => string; none: string;
  far: (r: PinpointReveal) => string;
  of: string; title: string; count: (n: number) => string;
  map: (names: string) => string;
  /** Over the story: the best pin hit its country, or it only came near it. */
  best: string; near: string; source: string;
}

const TEXT: Localized<Words> = {
  en: {
    full: "All five found",
    inside: r => `Inside ${englishCountry(r.iso3, r.name)}`, from: r => `${km(r.distanceKm, "en")} from ${englishCountry(r.iso3, r.name)}`,
    all: "Every pin landed inside its country.", some: (inside, total) => `${inside} of ${total} pins landed inside ${inside === 1 ? "its" : "their"} country.`, none: "No pin landed inside this time. That was your closest.",
    far: r => `Furthest off: ${r.name}, ${km(r.distanceKm, "en")}.`,
    of: `of ${formatPlain(MAX, "en")}`, title: "Your five pins", count: n => `${n} inside`,
    map: names => `World map with the five countries in colour, your five pins and a dashed line from each pin to its country: ${names}.`,
    best: "Where your best pin landed", near: "The country you came closest to", source: "Source",
  },
  de: {
    full: "Alle fünf gefunden",
    inside: r => sentenceStart(germanCountry(r.iso3, r.name, "in")), from: r => `${km(r.distanceKm, "de")} neben ${germanCountry(r.iso3, r.name, "dat")}`,
    all: "Jeder Pin lag in seinem Land.", some: (inside, total) => `${inside} von ${total} Pins ${inside === 1 ? "lag in seinem" : "lagen in ihrem"} Land.`, none: "Diesmal lag kein Pin im Land. Das war dein bester.",
    far: r => `Am weitesten daneben: ${r.name}, ${km(r.distanceKm, "de")}.`,
    of: `von ${formatPlain(MAX, "de")}`, title: "Deine fünf Pins", count: n => `${n} im Land`,
    map: names => `Weltkarte mit den fünf Ländern in Farbe, deinen fünf Pins und je einer gestrichelten Linie vom Pin zum Land: ${names}.`,
    best: "Wo dein bester Pin gelandet ist", near: "Hier warst du am nächsten dran", source: "Quelle",
  },
};

function size(r: PinpointReveal): number {
  const box = pathBox(r.path);
  return box ? (box.maxX - box.minX) * (box.maxY - box.minY) : Infinity;
}

/** The pin to tell the game by: inside the smallest country it hit, or else the one that came closest. */
function bestPin(results: readonly PinpointReveal[]): PinpointReveal | null {
  const inside = results.filter(r => r.inside);
  if (inside.length) return inside.reduce((best, r) => size(r) < size(best) ? r : best);
  return results.reduce<PinpointReveal | null>((best, r) => !best || r.distanceKm < best.distanceKm ? r : best, null);
}

/** Pinpoint is told by its best pin (`Inside Tanzania`, `41 km from Mongolia`), a full score by itself; the figure is the score. */
export function pinpointStory(view: PinpointView, host: HostProps, locale: Locale): ResultStory {
  const t = TEXT[locale], results = view.results, best = bestPin(results);
  const inside = results.filter(r => r.inside).length, full = view.score === MAX;
  const worst = results.reduce<PinpointReveal | null>((far, r) => !far || r.distanceKm > far.distanceKm ? r : far, null);
  const line = [inside === results.length ? t.all : inside ? t.some(inside, results.length) : t.none, worst && !worst.inside && worst !== best ? t.far(worst) : null].filter(Boolean).join(" ");
  return {
    headline: full ? t.full : best ? (best.inside ? t.inside(best) : t.from(best)) : "",
    mark: best && !full ? <Flag iso2={best.iso2} size="s" alt="" eager /> : undefined,
    line,
    figure: { value: formatPlain(view.score, locale), of: t.of },
    won: view.score > 0, full,
    picture: <PlacesMap results={results} label={t.map(results.map(r => r.name).join(", "))} />,
    review: { title: t.title, count: t.count(inside), body: <PinReview results={results} /> },
    story: best?.source ? <PlaceStory kicker={best.inside ? t.best : t.near} title={best.name} text={best.source.text} source={{ label: best.source.label, url: best.source.url }} sourceWord={t.source} /> : undefined,
    share: buildPinpointShareText(results, host.dateKey, locale, host.mode === "practice"),
  };
}
