import { useSyncExternalStore } from "react";
import { mapBase } from "@/lib/data/map-base";

/*
 * The coast and the borders are files of their own (public/maps, 47 KB and 11 KB on the wire, cached for
 * ever): a map draws them with `<use href="/maps/land.….svg#l">`, so they stay vectors under every zoom and
 * take their colours from the page. Two things are watched here, once per page:
 *
 * - until the coast file is drawn, the coarse coast of the first HTML stands in its place, so a map is never
 *   empty; the moment the fine one has a size, `data-map="fine"` on the root hides the coarse one (map.css);
 * - a browser that draws nothing from a file gets the same paths fetched and written into the page, and every
 *   map then points at those. Nobody is left with the coarse coast.
 */
export interface InlineMap { land: string; borders: string }

/** How long the file may take before the paths are fetched by hand. */
const PATIENCE_MS = 6000, LOOK_MS = 80, REMEMBER = "countrivo-map-inline";

let inline: InlineMap | null = null, watching = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** The paths written into the page, for a browser that draws none from a file; null everywhere else. */
export function useInlineMap(): InlineMap | null {
  return useSyncExternalStore(subscribe, () => inline, () => null);
}

const file = (address: string) => address.split("#")[0];
export const landFile = file(mapBase.land), bordersFile = file(mapBase.borders);

async function pathOf(address: string): Promise<string> {
  const response = await fetch(file(address));
  if (!response.ok) throw new Error(`map ${response.status}`);
  const d = / d="([^"]+)"/.exec(await response.text())?.[1];
  if (!d) throw new Error("map without a path");
  return d;
}

/** Called by the page's one `MapDefs` with the element that draws the coast from its file, outside every map. */
export function watchMapBase(probe: SVGGraphicsElement): void {
  if (watching || document.documentElement.dataset.map === "fine") return;
  watching = true;
  const began = performance.now();
  const fine = () => { document.documentElement.dataset.map = "fine"; };
  // A browser that needed the paths written out once needs them on the next page too: it does not wait again.
  const remembered = () => { try { return window.sessionStorage.getItem(REMEMBER) === "1"; } catch { return false; } };
  const write = () => void Promise.all([pathOf(mapBase.land), pathOf(mapBase.borders)]).then(([land, borders]) => {
    inline = { land, borders };
    for (const listener of listeners) listener();
    fine();
    try { window.sessionStorage.setItem(REMEMBER, "1"); } catch { /* a private window keeps nothing, and waits again */ }
  }).catch(() => { watching = false; });
  const look = () => {
    // The page went on to one without a map: the next map starts its own watch.
    if (!probe.isConnected) { watching = false; return; }
    let width = 0;
    try { width = probe.getBBox().width; } catch { width = 0; }
    if (width > 0) { fine(); return; }
    if (performance.now() - began < PATIENCE_MS) { window.setTimeout(look, LOOK_MS); return; }
    write();
  };
  if (remembered()) write(); else look();
}
