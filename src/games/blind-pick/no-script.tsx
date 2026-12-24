import { canUndo, statDefinition, statWording } from "@/lib/game-logic/blind-pick/display";
import type { Locale, Localized } from "@/i18n/locale";
import type { BlindPickState } from "./module";
import { BLIND_WORDS } from "./words";

const TEXT: Localized<{ progress: (placed: number, total: number) => string; rule: string; rank: string; place: string; button: string; undo: string }> = {
  en: {
    progress: (placed, total) => `${placed} of ${total} placed.`, rule: "Use each ranking once, for the lowest sum of ranks.",
    rank: "Rank 1 is the highest value. Ranks compare the countries that have a number there. Lower is better.",
    place: "Put this country on", button: "Lock it", undo: "Undo last pick, once",
  },
  de: {
    progress: (placed, total) => `${placed} von ${total} gesetzt.`, rule: "Nimm jede Rangliste einmal, für die kleinste Summe der Plätze.",
    rank: "Platz 1 ist der höchste Wert. Verglichen werden die Länder, für die es dort eine Zahl gibt. Weniger ist besser.",
    place: "Dieses Land setzen auf", button: "Festlegen", undo: "Letzten Zug zurücknehmen, einmal",
  },
};

/*
 * Blind Pick without JavaScript: a server component inside the play page's <noscript> form. One select names
 * the free rankings; the fields are the ones the form action reads (move, slot). It renders the same sanitized
 * view as the board: the next country and every rank not yet earned are not in it.
 */
export function BlindNoScript({ view, locale, done }: { view: BlindPickState; locale: Locale; done?: boolean }) {
  const t = TEXT[locale], words = BLIND_WORDS[locale], { g } = view, cfg = g.config;
  const placed = g.placements.length, total = cfg.countries.length, country = cfg.countries[placed];
  const rows = g.placements.map((slot, index) => <p className="t-body" key={slot}>{words.placed(cfg.countries[index].displayName, statWording(cfg.categories[slot].slug, locale), cfg.costMatrix[index][slot], cfg.of[slot], "").replace(/\. \.$/, ".")}</p>);
  if (done) return <>{rows}</>;
  return <>
    <p className="t-body">{t.progress(placed, total)} {t.rule}</p>
    <p className="t-meta">{t.rank}</p>
    {rows}
    {placed < total && country ? <>
      <p className="t-h3">{words.ask(country.iso3, country.displayName)}</p>
      <label>{t.place}<select name="slot">{cfg.categories.map((category, slot) => g.placements.includes(slot) ? null
        : <option key={category.slug} value={slot}>{statWording(category.slug, locale)}: {statDefinition(category.slug, locale)}</option>)}</select></label>
      <button name="move" value="place">{t.button}</button>
    </> : <button name="move" value="seen">{words.result}</button>}
    {!view.seen && canUndo(g) ? <button name="move" value="undo">{t.undo}</button> : null}
  </>;
}
