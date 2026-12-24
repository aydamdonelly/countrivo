import { useEffect, useRef } from "react";
import { preload } from "react-dom";
import { mapBase } from "@/lib/data/map-base";
import { bordersFile, landFile, useInlineMap, watchMapBase } from "./map-base";
import "@/features/play/board.css";

/*
 * The land of the world and its borders. Neither travels with a page or a script any more: both are files
 * under /maps/ that every map draws with `<use>` (see map-base.ts), asked for as early as the stylesheet. A host
 * renders this once beside its frame: it asks for the files, and it carries the coarse coast (12 KB) that stands
 * on every map of the page until the fine one is drawn.
 */
export function MapDefs({ borders = true }: { borders?: boolean }) {
  const probe = useRef<SVGUseElement>(null), inline = useInlineMap();
  // Asked for by hand: a browser fetches what a `<use>` names last of all, and the coast would arrive after the first
  // paint (measured on a mid-range phone: 1.6 s against 1.0 s). The browser's note that the preload "was not used"
  // is about its own bookkeeping; the `<use>` takes the file from the cache.
  preload(landFile, { as: "image", fetchPriority: "high" });
  // A board that draws no borders before its reveal still has them ready when the pin drops.
  preload(bordersFile, { as: "image", fetchPriority: borders ? "high" : "low" });
  useEffect(() => { if (probe.current) watchMapBase(probe.current); }, []);
  return <svg className="map-defs" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <path id="map-coarse" d={mapBase.coarse} transform="scale(.1)" vectorEffect="non-scaling-stroke" />
      {inline ? <>
        <path id="map-land" d={inline.land} transform="scale(.01)" vectorEffect="non-scaling-stroke" />
        <path id="map-borders" d={inline.borders} transform="scale(.01)" vectorEffect="non-scaling-stroke" />
      </> : null}
    </defs>
    <use ref={probe} href={mapBase.land} xlinkHref={mapBase.land} />
  </svg>;
}

/** The land, in the colours of the class it is given. */
export function Land({ className = "map-land" }: { className?: string }) {
  const href = useInlineMap() ? "#map-land" : mapBase.land;
  return <>
    <use href="#map-coarse" xlinkHref="#map-coarse" className={`${className} map-coarse`} />
    <use href={href} xlinkHref={href} className={className} />
  </>;
}

/** The borders between countries. Pinpoint draws them only once a pin is committed. */
export function Borders({ className = "map-borders" }: { className?: string }) {
  const href = useInlineMap() ? "#map-borders" : mapBase.borders;
  return <use href={href} xlinkHref={href} className={className} />;
}

function Globe() {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.75" /><path d="M3.5 12h17M12 3.5c-4.6 4.9-4.6 12.1 0 17M12 3.5c4.6 4.9 4.6 12.1 0 17" fill="none" stroke="currentColor" strokeWidth="1.75" /></svg>;
}

interface MapButtonsProps {
  label: string;
  /** Leave one out and its button is not drawn. */
  zoomIn?: { label: string; press(): void; off?: boolean };
  zoomOut?: { label: string; press(): void; off?: boolean };
  world?: { label: string; press(): void; off?: boolean };
}

/** The buttons on a map: closer, further, the whole world. 44 px each. */
export function MapButtons({ label, zoomIn, zoomOut, world }: MapButtonsProps) {
  return <div className="map-buttons" role="group" aria-label={label}>
    {zoomIn ? <button type="button" onClick={zoomIn.press} aria-label={zoomIn.label} disabled={zoomIn.off}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button> : null}
    {zoomOut ? <button type="button" onClick={zoomOut.press} aria-label={zoomOut.label} disabled={zoomOut.off}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button> : null}
    {world ? <button type="button" onClick={world.press} aria-label={world.label} disabled={world.off}><Globe /></button> : null}
  </div>;
}

interface PlaceStoryProps {
  /** `Paraguay`, or a line such as `Where your best pin landed`. */
  kicker: string;
  title?: string;
  text: string;
  source: { label: string; url: string };
  sourceWord: string;
}

/** Something true about the place, with where it comes from. Stands in the dark card of a result. */
export function PlaceStory({ kicker, title, text, source, sourceWord }: PlaceStoryProps) {
  return <div className="place-story">
    <p className="place-story-kicker">{kicker}</p>
    {title ? <h2 className="place-story-title">{title}</h2> : null}
    <p className="place-story-text">{text}</p>
    <a className="place-story-source" href={source.url} target="_blank" rel="noreferrer">{sourceWord}: {source.label}</a>
  </div>;
}
