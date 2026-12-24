import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { boardOwnsKeys, isGameHelpOpen, standOn, typingIn, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import { BREATH_MS } from "@/features/play/use-telling";
import { ATLAS_SCALE, ATLAS_UNITS, loadAtlas, useAtlas, type Atlas } from "@/games/_shared/map-atlas";
import { Borders, Land, MapButtons } from "@/games/_shared/map-defs";
import { WORLD, useMapHand, useMapView, viewBox, zoomFrame, type MapXY } from "@/games/_shared/map-view";
import { useCountryName, useLocale, useText } from "@/i18n/context";
import { formatPlain } from "@/i18n/format";
import { countryBriefs } from "@/lib/data/briefs";
import { inGameGuesses } from "@/lib/data/guessable";
import type { GeoGuess, GeoWordleView } from "@/lib/game-logic/geo-wordle/engine";
import { resolveGuess, suggestCountries } from "@/lib/game-logic/geo-wordle/input";
import { Button } from "@/ui/button";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { Suggest, type SuggestItem } from "@/ui/suggest";
import { Arrow, GuessLands, centre, searchFrame } from "./map";
import type { GeoCommitAction } from "./module";
import { GEO_TEXT, MAX_ROWS, anyClose, bandWord, type GeoWords } from "./text";
import "@/features/play/board.css";

interface GeoBoardProps {
  view: GeoWordleView;
  /** A move is out: nothing else may be sent. */
  busy: boolean;
  /** The move that is out, to show the row it will fill. */
  pending: GeoCommitAction | null;
  act(action: GeoCommitAction): void;
}

const PLACES = new Map(countryBriefs.map(country => [country.iso3, country]));

const outlines = new Map<string, Path2D>();

/** The country a point of the map lies in; a small one answers to a tap beside it. */
function countryAt(paths: Atlas, context: CanvasRenderingContext2D | null, point: MapXY, reach: number): string | null {
  if (context) for (const iso3 of Object.keys(paths)) {
    if (!inGameGuesses(iso3)) continue;
    let outline = outlines.get(iso3);
    if (!outline) { outline = new Path2D(paths[iso3]); outlines.set(iso3, outline); }
    if (context.isPointInPath(outline, point.x * ATLAS_UNITS, point.y * ATLAS_UNITS)) return iso3;
  }
  let best: string | null = null, nearest = reach;
  for (const country of countryBriefs) {
    if (!inGameGuesses(country.iso3)) continue;
    const c = centre(country.iso3);
    const distance = c ? Math.hypot(c.x - point.x, c.y - point.y) : Infinity;
    if (distance < nearest) { nearest = distance; best = country.iso3; }
  }
  return best;
}

/** The distance of a row. It counts up once, when the verdict of a fresh guess stands. */
function Km({ value, run }: { value: number; run: boolean }) {
  const locale = useLocale();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!run || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const began = performance.now();
    const step = (time: number) => {
      const t = Math.min(1, (time - began) / 400);
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, run]);
  return <>{formatPlain(run ? shown : value, locale)} km</>;
}

function OutlineIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 3 5 2 4-1 3 5-2 4 1 5-6 3-5-2-4-5 2-4Z" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2" strokeLinejoin="round" /></svg>;
}

interface RowProps { n: number; guess: GeoGuess; t: GeoWords; fresh: boolean; counting: boolean }

/** One decided guess: name, distance, direction, and the word of its colour. */
function GuessRow({ n, guess, t, fresh, counting }: RowProps) {
  const rv = (kind: string) => fresh ? ` ${kind}` : "";
  return <li className={`gw-row gw-heat-${guess.sharedBorder && !guess.correct ? "burning" : guess.band}`} data-state="told">
    <span className="gw-n num" aria-hidden="true">{n}</span>
    <Flag iso2={guess.iso2} size="xs" alt="" eager />
    <span className="gw-name" aria-hidden="true" data-long={guess.name.split(/[\s-]+/).some(word => word.length > 11) || undefined}>{guess.name}</span>
    {guess.correct ? <span className={`gw-found${rv("rv-verdict")}`} aria-hidden="true"><CheckIcon size={20} />{t.found}</span> : <>
      <b className={`gw-km num${rv("rv-verdict")}`} aria-hidden="true">{guess.sharedBorder ? "0 km" : guess.distanceKm === 0 ? t.veryClose : <Km value={guess.distanceKm} run={counting} />}</b>
      <span className={`gw-dir${rv("rv-gap")}`} aria-hidden="true"><Arrow bearing={guess.bearingDeg} /></span>
      <span className={`gw-band${rv("rv-verdict")}`} aria-hidden="true">{bandWord(guess, t)}</span>
    </>}
    <span className="sr-only">{t.heard(guess)}</span>
  </li>;
}

/**
 * The board, driven by the server's view alone. The map is the hero and the first move: a tap names a
 * country and offers it as a guess, the field under it takes a name. After every guess the map frames where
 * the country can still be. Nothing here knows the answer before the view of a finished board carries it.
 */
export function Board({ view, busy, pending, act }: GeoBoardProps) {
  const t = useText(GEO_TEXT), locale = useLocale(), nameOf = useCountryName(), telling = useFrameTelling();
  const live = view.phase === "playing";
  const turn = view.guesses.length + (view.clueAt === null ? 0 : 1);
  // What a player typed, chose or was told belongs to one turn: the next row starts clean.
  const [query, setQuery] = useState({ text: "", turn });
  const [choice, setChoice] = useState<{ iso3: string; turn: number } | null>(null);
  const [said, setSaid] = useState<{ text: string; turn: number } | null>(null);
  const [asking, setAsking] = useState(-1);
  // The turn whose guess was sent and still stands in the field: no list of names opens over it.
  const [sentAt, setSentAt] = useState(-1);
  const [keys, setKeys] = useState(false);
  // The outlines a tap is tested against are fetched when a hand first shows itself; the lands of the guesses come with the view.
  const shapes = useAtlas();
  const text = query.turn === turn ? query.text : "";
  const chosen = live && choice?.turn === turn ? choice.iso3 : null;
  const note = said?.turn === turn ? said.text : null;
  const root = useRef<HTMLDivElement>(null), map = useRef<SVGSVGElement>(null), entry = useRef<HTMLDivElement>(null);
  const hit = useRef<CanvasRenderingContext2D | null>(null), turnRef = useRef(turn);
  useEffect(() => { turnRef.current = turn; });

  const guessed = useMemo(() => new Set(view.guesses.map(g => g.iso3)), [view.guesses]);
  const sent = sentAt === turn;
  const items: SuggestItem[] = useMemo(() => sent ? [] : suggestCountries(text, guessed, 6, locale).map(c => ({ key: c.iso3, iso2: c.iso2, name: nameOf(c.iso3, c.displayName) })), [sent, text, guessed, locale, nameOf]);
  const label = useCallback((iso3: string) => nameOf(iso3, PLACES.get(iso3)?.displayName ?? iso3), [nameOf]);

  // The frame follows the guesses; between two guesses it belongs to the player.
  const search = useMemo(() => searchFrame(view), [view]);
  const mapView = useMapView(search), glide = mapView.glide;
  const target = viewBox(search), shownFor = useRef(target);
  useEffect(() => {
    if (shownFor.current === target) return;
    // Nothing moves during the breath of a guess: the map travels when the colour arrives. The frame counts as shown
    // only once it was set, so a telling that ends early (reduced motion) cannot swallow the move.
    const timer = window.setTimeout(() => { shownFor.current = target; glide(search); }, telling.told ? 0 : BREATH_MS);
    return () => window.clearTimeout(timer);
  }, [target, search, glide, telling.told]);
  const frame = mapView.frame, zoomed = frame.w < WORLD.w - 1;

  // With a phone's keyboard open there is little room: the newest row and the names move next to the field.
  useEffect(() => {
    const port = window.visualViewport;
    const check = () => window.setTimeout(() => {
      const input = entry.current?.querySelector("input");
      setKeys(!!input && document.activeElement === input && (port?.height ?? window.innerHeight) < 520);
    }, 0);
    port?.addEventListener("resize", check);
    window.addEventListener("resize", check);
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", check);
    return () => { port?.removeEventListener("resize", check); window.removeEventListener("resize", check); document.removeEventListener("focusin", check); document.removeEventListener("focusout", check); };
  }, []);

  function say(message: string | null) { setSaid(message ? { text: message, turn } : null); }
  function choose(iso3: string) {
    setChoice({ iso3, turn });
    setQuery({ text: label(iso3), turn }); setSentAt(-1);
    say(null);
  }
  function guess(iso3: string) {
    if (busy || !live) return;
    if (guessed.has(iso3)) { say(t.already); return; }
    say(null); setAsking(-1);
    // The guess stays in the field until it is answered: both belong to this turn, so they leave with it. A move the
    // network lost is still there to read and to send again.
    setChoice({ iso3, turn }); setQuery({ text: label(iso3), turn }); setSentAt(turn);
    act({ t: "guess", iso3 });
  }
  function submit(raw: string) {
    if (busy || !raw.trim()) return;
    if (chosen && raw === label(chosen)) { guess(chosen); return; }
    const country = resolveGuess(raw);
    if (country) guess(country.iso3);
    // The beginning of a name: Enter takes the first country of the list into the field, and the next Enter guesses it.
    else if (items.length) choose(items[0].key);
    else say(t.unknown);
  }
  function type(value: string) {
    setQuery({ text: value, turn }); setSentAt(-1);
    say(null);
    // A name written out in full is a choice, as a tap on the map is.
    const exact = resolveGuess(value);
    setChoice(exact && !guessed.has(exact.iso3) ? { iso3: exact.iso3, turn } : null);
  }
  function tap(point: MapXY) {
    if (!live || busy) return;
    const unit = 1 / (map.current?.getScreenCTM()?.a ?? 1), at = turn;
    void loadAtlas().then(paths => {
      if (turnRef.current !== at) return;
      hit.current ??= document.createElement("canvas").getContext("2d");
      const iso3 = countryAt(paths, hit.current, point, 14 * unit);
      if (!iso3) { setChoice(null); say(t.water); }
      else if (guessed.has(iso3)) { setChoice(null); say(t.already); }
      else choose(iso3);
    }).catch(() => say(t.water));
  }
  const hand = useMapHand({ map, view: mapView, off: !live, onTap: tap, pan: zoomed });

  // Under a mouse the map says what a click would choose: the country lights up and its name stands at the pointer.
  // A finger has no "over", and a mouse that drags the map is busy with that.
  const [over, setOver] = useState<{ iso3: string; shape: string | undefined; x: number; y: number; turn: number } | null>(null);
  const asked = useRef(0);
  function point(event: ReactPointerEvent<SVGSVGElement>) {
    hand.onPointerMove(event);
    const node = map.current, box = node?.parentElement?.getBoundingClientRect(), matrix = node?.getScreenCTM();
    if (event.pointerType !== "mouse" || event.buttons || !live || busy || !box || !matrix) { asked.current += 1; if (over) setOver(null); return; }
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const x = event.clientX - box.left, y = event.clientY - box.top, unit = 1 / matrix.a, id = asked.current += 1, now = turn;
    // Only the newest place of the pointer is answered, and once a frame at most.
    void loadAtlas().then(paths => requestAnimationFrame(() => {
      if (asked.current !== id || turnRef.current !== now) return;
      hit.current ??= document.createElement("canvas").getContext("2d");
      const iso3 = countryAt(paths, hit.current, at, 14 * unit);
      setOver(iso3 ? { iso3, shape: paths[iso3], x, y, turn: now } : null);
    })).catch(() => undefined);
  }
  function leave() { asked.current += 1; setOver(null); }
  const hovered = over && over.turn === turn && live ? over : null;

  // A letter typed anywhere on the board goes into the field: the field takes the focus before the letter lands.
  // Nothing is focused when the page opens: a phone would raise its keyboard, a screen reader would start in the field.
  useWindowKey(event => {
    if (!live || event.metaKey || event.ctrlKey || event.altKey || event.isComposing || !/^\p{L}$/u.test(event.key)) return;
    if (typingIn(event.target) || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    standOn(entry.current?.querySelector("input"));
  });

  // Enter guesses the chosen country from anywhere on the board; in the field the field itself answers.
  useWindowKey(event => {
    if (event.key !== "Enter" || event.repeat || event.metaKey || event.ctrlKey || event.altKey || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    const from = event.target;
    if (from instanceof HTMLElement && (from.isContentEditable || /^(BUTTON|A|SUMMARY|TEXTAREA|SELECT|INPUT)$/.test(from.tagName))) return;
    if (!chosen) return;
    event.preventDefault();
    guess(chosen);
  });

  const latest = view.guesses.at(-1);
  const waiting = pending?.t === "guess" ? PLACES.get(pending.iso3) : undefined;
  const canOutline = live && view.clueAt === null && view.guesses.length >= 2 && !pending;
  // Offered loudly at the moment of need: half the rows are gone and no guess is close.
  const stuck = canOutline && turn >= 3 && !anyClose(view.guesses);
  const chosenShape = chosen ? shapes?.[chosen] : undefined, chosenAt = chosen ? centre(chosen) : null;

  function row(i: number): ReactNode {
    const isClue = view.clueAt === i, told = isClue ? undefined : view.guesses[view.clueAt !== null && i > view.clueAt ? i - 1 : i];
    if (isClue) return <li key="clue" className="gw-row" data-state="clue"><span className="gw-n num" aria-hidden="true">{i + 1}</span><OutlineIcon /><span className="gw-name">{t.outline}</span><span className="gw-spent">{t.outlineCost}</span></li>;
    if (told) return <GuessRow key={told.iso3} n={i + 1} guess={told} t={t} fresh={told === latest} counting={told === latest && telling.told && telling.live} />;
    if (i === turn && waiting) return <li key="waiting" className="gw-row" data-state="waiting"><span className="gw-n num" aria-hidden="true">{i + 1}</span><Flag iso2={waiting.iso2} size="xs" alt="" eager /><span className="gw-name">{label(waiting.iso3)}</span></li>;
    if (i === turn && live && asking === turn) return <li key="ask" className="gw-row gw-ask" data-state="ask"><span className="gw-ask-line">{t.confirm}</span>
      <button type="button" className="gw-mini gw-mini-ink" disabled={busy} onClick={() => { setAsking(-1); act({ t: "clue" }); }}>{t.show}</button>
      <button type="button" className="gw-mini" onClick={() => setAsking(-1)}>{t.notNow}</button></li>;
    if (i === turn && live && stuck) return <li key="offer" className="gw-row gw-offer" data-state="offer"><button type="button" disabled={busy} onClick={() => setAsking(turn)}>
      <span className="gw-n num" aria-hidden="true">{i + 1}</span><OutlineIcon /><span className="gw-name">{t.stuck}</span><span className="gw-spent">{t.cost}</span></button></li>;
    // Before the first guess the first row says the aim, on the room of two rows; the second comes back with the first guess.
    if (turn === 0 && i === 1 && live && !waiting) return <li key={i} className="gw-row" data-state="empty" data-under="" />;
    if (i === turn && live) return <li key="next" className="gw-row" data-state="next" data-aim={turn === 0 || undefined} data-offers={canOutline || undefined}><span className="gw-n num" aria-hidden="true">{i + 1}</span><span className="gw-wait">{turn === 0 ? t.first : t.next}</span>
      {canOutline ? <button type="button" className="gw-quiet" disabled={busy} onClick={() => setAsking(turn)}><OutlineIcon />{t.outline}</button> : null}</li>;
    return <li key={i} className="gw-row" data-state="empty"><span className="gw-n num" aria-hidden="true">{i + 1}</span></li>;
  }
  const head = (second = false) => <li className="gw-cols" aria-hidden="true" data-second={second || undefined}><span>{t.cols[0]}</span><span>{t.cols[1]}</span><span>{t.cols[2]}</span></li>;
  const newest = turn > 0 ? row(turn - 1) : null;

  return <>
    <PlayStage ref={root} className="gw" data-zoomed={zoomed || undefined} data-keys={keys || undefined}>
      <div className="gw-mapbox">
        <svg ref={map} className="gw-map" viewBox={viewBox(frame)} role="img" aria-label={t.mapLabel(view.guesses.length)} data-live={live || undefined} {...hand} onPointerMove={point} onPointerLeave={leave}>
          <Land className="map-land gw-ground" /><Borders />
          <GuessLands view={view} frame={frame} fresh={latest?.iso3} />
          {hovered?.shape && hovered.iso3 !== chosen ? <path className="gw-over" d={hovered.shape} transform={ATLAS_SCALE} vectorEffect="non-scaling-stroke" /> : null}
          {chosenShape ? <path className="gw-choice" d={chosenShape} transform={ATLAS_SCALE} vectorEffect="non-scaling-stroke" /> : null}
          {chosen && chosenAt && !chosenShape ? <circle className="gw-choice" cx={chosenAt.x} cy={chosenAt.y} r={5 * frame.w / 720} vectorEffect="non-scaling-stroke" /> : null}
        </svg>
        {live && turn === 0 && !chosen && !text ? <p className="gw-tip">{t.tip}</p> : null}
        {/* The name stands over the pointer, under it near the top edge, and never sticks out at the sides. */}
        {hovered ? <p className="gw-over-name" aria-hidden="true" data-under={hovered.y < 44 || undefined}
          style={{ left: `clamp(${label(hovered.iso3).length * 4 + 14}px, ${Math.round(hovered.x)}px, calc(100% - ${label(hovered.iso3).length * 4 + 14}px))`, top: Math.round(hovered.y) }}>{label(hovered.iso3)}</p> : null}
        {view.clue ? <figure className="gw-clue">{view.clue.label ? <b>{view.clue.label}</b>
          : <svg viewBox={view.clue.viewBox} role="img" aria-label={t.outlineAlt}><path d={view.clue.path} /></svg>}<figcaption>{t.outline}</figcaption></figure> : null}
        {/* On the whole world only the way in is offered: three buttons would cover South America on a phone. */}
        <MapButtons label={t.mapView}
          zoomIn={{ label: t.zoomIn, press: () => mapView.glide(zoomFrame(frame, 1 / 1.7)), off: frame.w <= 12 }}
          zoomOut={zoomed ? { label: t.zoomOut, press: () => mapView.glide(zoomFrame(frame, 1.7)) } : undefined}
          world={zoomed ? { label: t.world, press: () => mapView.glide(WORLD) } : undefined} />
      </div>
      <ol className="gw-rows" aria-label={t.cols[0]}>
        {head()}{head(true)}
        {Array.from({ length: MAX_ROWS }, (_, i) => row(i))}
      </ol>
      <p className="sr-only" role="status">{latest && telling.told ? `${t.heard(latest)} ${live ? t.ask(MAX_ROWS - turn) : ""}` : ""}</p>
    </PlayStage>
    <PlayDock className="gw-dock" hint={view.phase === "won" ? t.won : t.lost}>
      {live ? <>
        {note ? <p className="gw-note" role="alert">{note}</p> : null}
        {keys && newest ? <ol className="gw-rows gw-rows-keys">{newest}</ol> : null}
        <div ref={entry} className="play-dock-row gw-entry" data-first={turn === 0 || undefined}>
          <Suggest id="geo-guess" label={t.field} hideLabel placeholder={t.placeholder} value={text} onChange={type} items={items} onSelect={item => guess(item.key)} onSubmit={submit}
            autoSelectFirst={false} readOnly={busy} max={keys ? 3 : 6} inline={keys} tall autoComplete="off" autoCapitalize="words" enterKeyHint="go" />
          {chosen ? <Button block disabled={busy} onClick={() => guess(chosen)}>{t.guess(label(chosen))}</Button> : null}
        </div>
      </> : undefined}
    </PlayDock>
  </>;
}

