import { useEffect, useRef, useState } from "react";
import { boardOwnsKeys, isGameHelpOpen, oncePerPress, playedByKeys, standOn, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import { canUndo, isComplete, statLabel } from "@/lib/game-logic/blind-pick/display";
import { useLocale } from "@/i18n/context";
import { Button } from "@/ui/button";
import { Clay } from "@/ui/clay";
import { UndoIcon } from "@/ui/icons/undo";
import { BpFlag } from "./bp-flag";
import type { BlindPickAction, BlindPickState } from "./module";
import { Tiles } from "./tiles";
import { BLIND_WORDS } from "./words";
import "@/games/games.css";

interface BlindBoardProps {
  view: BlindPickState;
  busy: boolean;
  commitBusy: boolean;
  act(action: BlindPickAction): void;
  /** The ranking the last move filled, while its rank is told. */
  landed: number | null;
  /** The last move took a country back. */
  undone: boolean;
}

/**
 * The country is the hero, the rankings are the board. A tap chooses a ranking and shows the flag there; the
 * one button in the dock locks it and the rank comes up. Choosing and locking are two steps because a rank
 * once shown cannot be unseen and the single undo is too dear to spend on a slip of the thumb in a grid of
 * eight. A new country starts with nothing chosen: the count of placed countries is the key.
 */
export function Board(props: BlindBoardProps) {
  return <Turn key={`${props.view.g.placements.length}:${props.view.g.undoUsed ? 1 : 0}`} {...props} />;
}

function Turn({ view, busy, commitBusy, act, landed, undone }: BlindBoardProps) {
  const locale = useLocale(), t = BLIND_WORDS[locale];
  const telling = useFrameTelling();
  const root = useRef<HTMLDivElement>(null), dock = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const { g } = view, cfg = g.config;
  const total = cfg.countries.length, placed = g.placements.length, complete = isComplete(g);
  const country = complete ? null : cfg.countries[placed];
  // Only ranks that are on the board count, and the one being told joins with its verdict.
  const sum = g.placements.reduce((all, slot, index) => all + (landed === slot && !telling.told ? 0 : cfg.costMatrix[index][slot]), 0);
  const undo = canUndo(g) && !view.seen;

  function choose(slot: number) {
    if (busy || complete || g.placements.includes(slot)) return;
    setChosen(slot);
  }
  function go() {
    if (commitBusy) return;
    if (complete) { if (telling.armed()) act({ t: "seen" }); else telling.skip(); }
    else if (chosen !== null) act({ t: "place", s: chosen });
  }

  // 1 to 8 choose a ranking, Enter does what the button does, U spends the undo.
  useWindowKey(event => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    const slot = /^[1-8]$/.test(event.key) ? Number(event.key) - 1 : -1;
    // The focus goes with the choice: Enter then stands on the ranking it locks.
    if (slot >= 0 && slot < cfg.categories.length) { event.preventDefault(); choose(slot); standOn(root.current?.querySelector<HTMLElement>(`[data-slot="${slot}"] button.bp-tile`)); }
    else if (event.key.toLowerCase() === "u" && undo && !commitBusy) { event.preventDefault(); act({ t: "undo" }); }
    else if (event.key === "Enter") {
      // Enter on a ranking that is already chosen locks it; on any other button or link it presses that one.
      const onChosen = target instanceof HTMLElement && target.matches('button.bp-tile[aria-pressed="true"]');
      if (!onChosen && target instanceof HTMLElement && /^(BUTTON|A|SUMMARY)$/.test(target.tagName)) return;
      event.preventDefault();
      go();
    }
  });

  // A keyboard player keeps a place to stand: the first free ranking for the next country, the button once all are
  // placed. The board is drawn anew for every country, so what the player used last is asked, not remembered here.
  useEffect(() => {
    if (!playedByKeys() || placed === 0 && !g.undoUsed) return;
    standOn(complete ? dock.current?.querySelector("button") : root.current?.querySelector<HTMLElement>("button.bp-tile:enabled") ?? root.current?.querySelector<HTMLElement>("button.bp-tile"));
  }, [complete, placed, g.undoUsed]);

  const lastCountry = placed > 0 ? cfg.countries[placed - 1] : null;
  const lastSlot = placed > 0 ? g.placements[placed - 1] : null;
  return <>
    <PlayStage ref={root} className="bp" data-phase={complete ? "complete" : "placing"}>
      {country ? <div className="bp-hero" key={country.iso3}>
        <BpFlag iso2={country.iso2} w={78} h={52} alt="" className="bp-hero-flag" />
        <div className="bp-hero-text">
          <p className="bp-count">{t.count(placed + 1, total)}</p>
          <h2 data-long={country.displayName.length > 18 || undefined}>{country.displayName}</h2>
          <p className="bp-ask">{t.askIt}</p>
        </div>
      </div> : <div className="bp-hero bp-hero-done">
        <Clay object="cl-07" state="flip" sizes="84px" loading="eager" />
        <div className="bp-hero-text"><h2>{t.allPlaced}</h2><p className="bp-ask">{t.allPlacedLine}</p></div>
      </div>}
      <Tiles g={g} locale={locale} chosen={chosen} onChoose={complete ? undefined : choose} disabled={busy} landed={landed} pending={commitBusy && chosen !== null} />
      <div className="bp-under">
        <p className="bp-sum">{placed > 0 ? <><b className="num">{t.sum(sum)}</b> <span>{t.lower}</span></> : t.lower}</p>
        {total === 8 ? <button type="button" className="bp-undo" disabled={!undo || commitBusy} onClick={() => act({ t: "undo" })}>
          <UndoIcon size={16} />{g.undoUsed ? t.undoUsed : <>{t.undo} <small>{t.undoLeft}</small></>}
        </button> : null}
      </div>
      <p className="sr-only" role="status">
        {undone && country ? t.undone(country.displayName)
          : landed !== null && lastCountry && lastSlot !== null ? `${t.placed(lastCountry.displayName, statLabel(cfg.categories[lastSlot].slug, locale), cfg.costMatrix[placed - 1][lastSlot], cfg.of[lastSlot], "").replace(/\. \.$/, ".")} ${t.sum(sum)}.`
          : ""}
      </p>
      <p className="bp-keys" aria-hidden="true">{t.keys}</p>
    </PlayStage>
    <PlayDock ref={dock} hint={t.hint}>
      {complete ? <Button block disabled={commitBusy} onClick={go} onKeyDown={oncePerPress}>{t.result}</Button>
        : chosen !== null ? <Button block className="bp-go" disabled={commitBusy} onClick={go}>{t.put(statLabel(cfg.categories[chosen].slug, locale))}</Button> : undefined}
    </PlayDock>
  </>;
}
