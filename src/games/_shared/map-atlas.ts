import { useEffect, useState } from "react";
import { mapBase } from "@/lib/data/map-base";

/** Every country's outline in whole hundredths of a map unit: draw it with `transform={ATLAS_SCALE}`, test a point times `ATLAS_UNITS`. */
export type Atlas = Readonly<Record<string, string>>;
export const ATLAS_UNITS = 100, ATLAS_SCALE = "scale(.01)";

/*
 * The outlines of all countries are the heaviest thing a map game owns (66 KB on the wire). Only a tap that
 * asks "which country is this" needs them, and the outline of the country a player chose. They are a file of
 * their own (public/maps, cached for ever) that is fetched once the page has long been painted, or the moment a
 * hand shows itself before that: the first paint never waits for it, and neither does the first tap.
 */
let atlas: Promise<Atlas> | null = null;

function isAtlas(value: unknown): value is Atlas {
  return typeof value === "object" && value !== null && Object.values(value).every(path => typeof path === "string");
}

export function loadAtlas(): Promise<Atlas> {
  atlas ??= fetch(mapBase.outlines).then(async response => {
    if (!response.ok) throw new Error(`outlines ${response.status}`);
    const data: unknown = await response.json();
    if (!isAtlas(data)) throw new Error("outlines are not outlines");
    return data;
  });
  // A fetch that failed may be tried again by the next tap.
  atlas.catch(() => { atlas = null; });
  return atlas;
}

const HAND = ["pointerdown", "keydown", "touchstart"] as const;
/** After the page's own `load`: everything the first picture needs has arrived by then. */
const AFTER_LOAD_MS = 600;

/** The outlines, once they are here: null before, and a board must work with null. */
export function useAtlas(): Atlas | null {
  const [paths, setPaths] = useState<Atlas | null>(null);
  useEffect(() => {
    let on = true, timer = 0;
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", soon);
      for (const kind of HAND) window.removeEventListener(kind, start, true);
    };
    const start = () => {
      stop();
      void loadAtlas().then(data => { if (on) setPaths(data); }).catch(() => undefined);
    };
    const soon = () => { timer = window.setTimeout(start, AFTER_LOAD_MS); };
    // Already fetched by a board before this one: nothing is waited for.
    if (atlas) start(); else {
      for (const kind of HAND) window.addEventListener(kind, start, { capture: true, passive: true });
      if (document.readyState === "complete") soon(); else window.addEventListener("load", soon);
    }
    return () => { on = false; stop(); };
  }, []);
  return paths;
}
