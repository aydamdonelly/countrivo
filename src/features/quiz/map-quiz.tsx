"use client";

/*
 * The map quiz of a quiz page: ten countries of one continent, or of the world, tapped on the map. It runs
 * in the frame of every game with a board of its own, keeps nothing on the server and measures a run against
 * this browser's best. Small states carry a ring a finger can hit; the map can be zoomed and moved.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { QuizRegion } from "@/content/quiz-regions";
import { DrillSide, type DrillWords } from "@/features/play/drill-side";
import { PlayShell, type ShellSession } from "@/features/play/shell/play-shell";
import { PlayDock, PlayStage } from "@/features/play/shell/stage";
import type { ResultStory, RoundMark } from "@/features/play/shell/types";
import { gotAway, inSentence } from "@/games/quick-words";
import type { HostProps } from "@/games/types";
import { juice } from "@/hooks/use-juice";
import { useLocale, useText } from "@/i18n/context";
import type { Locale, Localized } from "@/i18n/locale";
import { MAP_BEST_COOKIE, createMapQuiz, mapNextStep, mapScore, mapTarget, reduceMapQuiz, type MapQuizState } from "@/lib/game-logic/map-quiz/engine";
import { mulberry32 } from "@/lib/seeded-random";
import { buildMapQuizShare } from "@/lib/share/map-quiz";
import { trackUsage } from "@/lib/usage-events";
import { EMPTY_DRILL, withDrillRun, type DrillRecord } from "@/types/drill";
import { Button } from "@/ui/button";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import { MinusIcon } from "@/ui/icons/minus";
import { PlusIcon } from "@/ui/icons/plus";
import { numberWord, sentenceNumber } from "@/ui/result-format";
import { clamped, pickLand, regionMap, zoomed, type Box } from "./map-geometry";
import "./map-quiz.css";

/**
 * A round dot of a fixed size on screen: the caps of the shortest line there is. A line of no length at all would do in
 * Chrome, but Safari leaves it out of `non-scaling-stroke` and draws it as many times too large as the map is.
 */
const dot = ({ cx, cy }: { cx: number; cy: number }) => `M${cx} ${cy}h.01`;

interface MapCountry {
  iso3: string;
  iso2: string;
  /** In the page's language. */
  name: string;
}

interface MapQuizProps {
  host: HostProps;
  region: QuizRegion;
  /** The set in the page's language: `Europe`, `Europa`. */
  scope: string;
  /** What the best counts: `countries of Europe`, `Länder Europas`. */
  unit: string;
  /** The page of this quiz without a language. */
  path: string;
  countries: readonly MapCountry[];
  seed: number;
  /** This browser's best for the set, from its cookie. */
  best: number | null;
}

/** How long a right answer stands before the next country is asked. */
const RIGHT_MS = 750;
/** A press that moves further than this is a drag, not a tap. */
const DRAG = 8;

interface Words {
  find: string;
  hint: string;
  right: string;
  tapped: (name: string) => string;
  shown: string;
  again: (count: number) => string;
  next: string;
  retry: string;
  result: string;
  round: (index: number, total: number) => string;
  of: (total: number) => string;
  map: (scope: string) => string;
  land: string;
  zoomIn: string;
  zoomOut: string;
  all: (total: number) => string;
  none: string;
  count: (score: number, total: number) => string;
  first: string;
  record: (before: number) => string;
  level: string;
  short: (gap: number, best: number, total: number) => string;
  second: (fixed: number, missed: number) => string;
  title: string;
  secondTry: string;
  ok: string;
  miss: string;
}

const TEXT: Localized<Words> = {
  en: {
    find: "Find", hint: "Tap the country. Plus brings the map closer.", right: "Right.", tapped: name => `You tapped ${name}.`, shown: "It is the dark one.",
    again: count => count === 1 ? "Once more: the one you missed" : `Once more: the ${count} you missed`,
    next: "Next country", retry: "Try the missed ones again", result: "See result",
    round: (index, total) => `Country ${index} of ${total}`, of: total => `of ${total}`, map: scope => `Map: ${scope}`, land: "A country on the map", zoomIn: "Zoom in", zoomOut: "Zoom out",
    all: total => `All ${numberWord(total, "en") ?? total} found`, none: "None at the first try",
    count: (score, total) => `${score === 1 ? "One" : sentenceNumber(score, "en")} of ${numberWord(total, "en") ?? total} on the map`,
    first: "Your first run here. That is the mark to beat.", record: before => `A new best. It was ${before} before.`, level: "Level with your best.",
    short: (gap, best, total) => `${gap} short of your best of ${best} of ${total}.`,
    second: (fixed, missed) => `${fixed} of ${missed} found at the second try.`,
    title: "The ten countries", secondTry: "second try", ok: "Found", miss: "Missed",
  },
  de: {
    find: "Gesucht", hint: "Wähl das Land auf der Karte. Plus holt die Karte näher.", right: "Richtig.", tapped: name => `Getippt: ${name}.`, shown: "Es ist das dunkle Land.",
    again: count => count === 1 ? "Noch einmal: das eine, das fehlte" : `Noch einmal: die ${count}, die fehlten`,
    next: "Nächstes Land", retry: "Die verpassten noch einmal", result: "Zum Ergebnis",
    round: (index, total) => `Land ${index} von ${total}`, of: total => `von ${total}`, map: scope => `Karte: ${scope}`, land: "Ein Land auf der Karte", zoomIn: "Vergrößern", zoomOut: "Verkleinern",
    all: total => `Alle ${numberWord(total, "de") ?? total} gefunden`, none: "Keines im ersten Anlauf",
    count: (score, total) => `${score === 1 ? "Eines" : sentenceNumber(score, "de")} von ${numberWord(total, "de") ?? total} auf der Karte`,
    first: "Deine erste Runde hier. Das ist jetzt die Marke.", record: before => `Neuer Bestwert. Vorher waren es ${before}.`, level: "Genau dein Bestwert.",
    short: (gap, best, total) => `${gap} unter deinem Bestwert von ${best} von ${total}.`,
    second: (fixed, missed) => `${fixed} von ${missed} im zweiten Anlauf gefunden.`,
    title: "Die zehn Länder", secondTry: "zweiter Anlauf", ok: "Gefunden", miss: "Verpasst",
  },
};

/** How many missed countries a headline can still name. */
const NAMED = 2;

function nextSeed(seed: number, generation: number): number {
  return (Math.imul(seed, 1664525) + 1013904223 + generation) >>> 0;
}

/** Writes the best of the set just played into the cookie and keeps what it holds for the other sets. */
function keepBest(region: QuizRegion, score: number) {
  const kept = (document.cookie.split("; ").find(part => part.startsWith(`${MAP_BEST_COOKIE}=`))?.slice(MAP_BEST_COOKIE.length + 1) ?? "").split(".").filter(part => /^[a-z]+:\d{1,2}$/.test(part) && !part.startsWith(`${region}:`));
  document.cookie = `${MAP_BEST_COOKIE}=${[...kept, `${region}:${score}`].join(".")}; path=/; max-age=31536000; samesite=lax`;
}

export function MapQuiz(props: MapQuizProps) {
  const [generation, setGeneration] = useState(0);
  const [seed, setSeed] = useState(props.seed);
  const [record, setRecord] = useState<DrillRecord>(() => (props.best === null ? EMPTY_DRILL : { runs: [], best: { [props.region]: props.best } }));
  const onRun = useCallback((score: number, of: number) => {
    setRecord(old => {
      const fresh = withDrillRun(old, { score, of, scope: props.region, day: props.host.dateKey });
      keepBest(props.region, fresh.best[props.region] ?? score);
      return fresh;
    });
  }, [props.region, props.host.dateKey]);
  const again = useCallback(() => { trackUsage("game_control", { action: "replay", target: "quiz" }); setSeed(old => nextSeed(old, generation + 1)); setGeneration(old => old + 1); }, [generation]);
  return <Run key={generation} {...props} seed={seed} generation={generation} record={record} onRun={onRun} onAgain={again} />;
}

interface RunProps extends MapQuizProps {
  generation: number;
  record: DrillRecord;
  onRun(score: number, of: number): void;
  onAgain(): void;
}

function Run({ host, region, scope, unit, path, countries, seed, generation, record, onRun, onAgain }: RunProps) {
  const t = useText(TEXT);
  const locale = useLocale();
  const iso3s = useMemo(() => countries.map(country => country.iso3), [countries]);
  const map = useMemo(() => regionMap(region, iso3s), [region, iso3s]);
  const byIso = useMemo(() => new Map(countries.map(country => [country.iso3, country])), [countries]);
  const [state, setState] = useState<MapQuizState>(() => createMapQuiz(map.lands.map(land => land.iso3), mulberry32(seed)));
  const [bestAtEnd, setBestAtEnd] = useState<number | null>(null);
  const [view, setView] = useState<Box>(map.box);
  const svg = useRef<SVGSVGElement>(null);
  const reported = useRef(false);
  // "One more" deals a fresh board in place of the result: the eye goes back to its top.
  useEffect(() => {
    const frame = generation > 0 ? svg.current?.closest(".play") : null;
    if (frame && frame.getBoundingClientRect().top < 0) frame.scrollIntoView({ block: "start", behavior: "instant" });
  }, [generation]);
  const best = record.best[region] ?? null;
  const total = state.targets.length;
  const finished = state.phase === "done";
  // The frame ends at the lower edge of the window: it takes the window less what stands above it (--play-top in
  // play-shell.css, a number that fits the home page). Above a quiz stand its own headline and line, two lines long
  // in German, and one more bar when the other language is offered. Measured here, so the dock never lies on the map.
  useEffect(() => {
    const play = svg.current?.closest<HTMLElement>(".play[data-home]");
    const table = play?.querySelector<HTMLElement>(".play-table");
    if (!play || !table) return;
    const fit = () => {
      const top = `${Math.round(table.getBoundingClientRect().top + window.scrollY)}px`;
      if (play.style.getPropertyValue("--play-top") !== top) play.style.setProperty("--play-top", top);
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(document.body);
    window.addEventListener("resize", fit);
    return () => { seen.disconnect(); window.removeEventListener("resize", fit); };
  }, [generation, finished]);

  const target = mapTarget(state);
  const asked = target ? byIso.get(target) : undefined;

  // One move: the board, its haptic, and what follows from it. A miss shows the whole map again, so the
  // country that was meant is in the picture; the last answer measures the run against the best.
  const live = useRef(state);
  const act = useCallback((action: Parameters<typeof reduceMapQuiz>[1]) => {
    const old = live.current, next = reduceMapQuiz(old, action);
    if (next === old) return;
    live.current = next;
    setState(next);
    // No run is kept on the server, so the first tap and the last are what the figures know of a map quiz.
    if (action.t === "tap" && old.at === 0 && old.pass === 1) trackUsage("game_control", { action: "game", target: "quiz" });
    if (action.t === "tap") juice.haptic(next.phase === "right" ? "success" : "error");
    if (next.phase === "wrong") setView(map.box);
    if (next.phase === "done" && !reported.current) {
      reported.current = true;
      trackUsage("game_control", { action: "result", target: "quiz" });
      setBestAtEnd(best);
      onRun(mapScore(next), next.targets.length);
    }
  }, [map.box, best, onRun]);

  // A right answer goes on by itself; a wrong one waits for the player.
  useEffect(() => {
    if (state.phase !== "right") return;
    const id = window.setTimeout(() => act({ t: "next" }), RIGHT_MS);
    return () => window.clearTimeout(id);
  }, [state.phase, state.at, state.pass, act]);

  /* The map: one finger taps, or moves the map once it is zoomed; two fingers zoom. */
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ x: number; y: number; view: Box; spread: number; moved: boolean } | null>(null);
  const zoomedIn = view[2] < map.box[2] - 0.01;

  const unitAt = useCallback((x: number, y: number): [number, number] | null => {
    const matrix = svg.current?.getScreenCTM();
    return matrix && matrix.a ? [(x - matrix.e) / matrix.a, (y - matrix.f) / matrix.d] : null;
  }, []);

  const landAt = useCallback((x: number, y: number): string | null => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix || !matrix.a) return null;
    // The outline under the finger, whatever ring lies over it.
    const under = document.elementsFromPoint(x, y).find(element => element.classList.contains("mq-land"))?.getAttribute("data-iso") ?? null;
    return pickLand(map.lands, (x - matrix.e) / matrix.a, (y - matrix.f) / matrix.d, matrix.a, under);
  }, [map.lands]);

  function spreadOf(): number {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
  function down(event: PointerEvent<SVGSVGElement>) {
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    gesture.current = { x: event.clientX, y: event.clientY, view, spread: spreadOf(), moved: fingers.current.size > 1 };
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    const start = gesture.current;
    if (!start || !fingers.current.has(event.pointerId)) return;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const matrix = svg.current?.getScreenCTM();
    if (!matrix || !matrix.a) return;
    if (fingers.current.size > 1) {
      const spread = spreadOf(), [a, b] = [...fingers.current.values()];
      const middle = unitAt((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (start.spread > 0 && spread > 0 && middle) setView(old => zoomed(map.box, old, Math.max(0.8, Math.min(1.25, spread / start.spread)), middle[0], middle[1]));
      start.spread = spread;
      return;
    }
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.hypot(dx, dy) > DRAG) start.moved = true;
    if (start.moved && zoomedIn) setView(clamped(map.box, [start.view[0] - dx / matrix.a, start.view[1] - dy / matrix.d, start.view[2], start.view[3]]));
  }
  function up(event: PointerEvent<SVGSVGElement>) {
    const start = gesture.current;
    const known = fingers.current.delete(event.pointerId);
    if (fingers.current.size) return;
    gesture.current = null;
    if (!known || !start || start.moved || event.button !== 0) return;
    const iso3 = landAt(event.clientX, event.clientY);
    if (iso3) act({ t: "tap", iso3 });
  }
  function cancel(event: PointerEvent<SVGSVGElement>) {
    fingers.current.delete(event.pointerId);
    if (!fingers.current.size) gesture.current = null;
  }
  function key(event: KeyboardEvent<SVGElement>, iso3: string) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    act({ t: "tap", iso3 });
  }
  function zoom(factor: number) {
    setView(old => zoomed(map.box, old, factor, old[0] + old[2] / 2, old[1] + old[3] / 2));
  }

  const found = new Set([...state.hits, ...state.fixed]);
  function stateOf(iso3: string): string {
    if (iso3 === target && state.phase === "right") return "right";
    if (iso3 === target && state.phase === "wrong") return "answer";
    if (iso3 === state.tapped && state.phase === "wrong") return "wrong";
    return found.has(iso3) ? "found" : "idle";
  }

  const firstDone = state.pass === 1 ? state.at + (state.phase === "ask" ? 0 : 1) : total;
  const marks: RoundMark[] = state.targets.slice(0, firstDone).map(iso3 => (state.hits.includes(iso3) ? "good" : state.fixed.includes(iso3) ? "near" : "miss"));
  const step = mapNextStep(state);
  const tapped = state.tapped ? byIso.get(state.tapped) : undefined;
  const answer = state.phase === "wrong" ? map.lands.find(land => land.iso3 === target) : undefined;

  const words: DrillWords = { figure: run => `${run.score} ${t.of(run.of ?? total)}`, unit: () => unit, set: () => scope };
  const session: ShellSession = {
    run: null, name: null, named: () => undefined, finished, waiting: false, closed: false, notice: null, challenge: undefined,
    error: null, retry: undefined, generation, fresh: true, again: onAgain,
  };
  const story = finished ? storyOf(state, { t, locale, byIso, best: bestAtEnd, scope, path }) : null;

  return <PlayShell help={false} host={host} session={session} started={state.at > 0 || state.phase !== "ask" || state.pass === 2} story={story}
    rounds={{ total, done: firstDone, marks, label: t.round(Math.min(firstDone + 1, total), total) }}
    score={{ value: String(mapScore(state)), of: t.of(total), sort: null }}
    side={<DrillSide slug="map-quiz" record={record} scope={region} words={words} today={host.dateKey} others={["capital-quiz", "speed-flags"]} map={region !== "world"} />}>
    <PlayStage className="mq" data-phase={state.phase} data-pass={state.pass} data-zoomed={zoomedIn || undefined}>
      <div className="mq-head">
        <div className="mq-ask">
          <p className="mq-lead">{state.pass === 2 ? t.again(state.queue.length) : t.find}</p>
          {asked ? <h2 className="mq-country"><Flag iso2={asked.iso2} size="s" alt="" eager /><span>{asked.name}</span></h2> : null}
          <p className="mq-told" role="status" data-phase={state.phase}>
            {state.phase === "right" ? <b>{t.right}</b> : state.phase === "wrong" ? <>{tapped ? `${t.tapped(locale === "de" ? tapped.name : inSentence(tapped, locale))} ` : null}{t.shown}</> : null}
          </p>
        </div>
        <div className="mq-zoom">
          <button type="button" aria-label={t.zoomIn} onClick={() => zoom(1.6)}><PlusIcon size={20} /></button>
          <button type="button" aria-label={t.zoomOut} onClick={() => zoom(1 / 1.6)} disabled={!zoomedIn}><MinusIcon size={20} /></button>
        </div>
      </div>
      <div className="mq-frame">
        <svg ref={svg} className="mq-map" viewBox={view.map(value => Math.round(value * 100) / 100).join(" ")} preserveAspectRatio="xMidYMid meet" role="group" aria-label={t.map(scope)}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onPointerLeave={cancel}>
          <path className="mq-context" d={map.context} />
          {map.lands.map(land => land.d ? <path key={land.iso3} className="mq-land" data-iso={land.iso3} data-small={land.small || undefined} data-state={stateOf(land.iso3)} d={land.d}
            role="button" aria-label={t.land} tabIndex={land.small ? -1 : 0} onKeyDown={event => key(event, land.iso3)} /> : null)}
          {map.lands.map(land => land.small ? <g key={land.iso3} className="mq-ring" data-iso={land.iso3} data-state={stateOf(land.iso3)} role="button" aria-label={t.land} tabIndex={0} onKeyDown={event => key(event, land.iso3)}>
            <path className="mq-ring-edge" d={dot(land)} />
            <path className="mq-ring-fill" d={dot(land)} />
            <path className="mq-ring-dot" d={dot(land)} />
          </g> : null)}
          {answer ? <path className="mq-locator" d={dot(answer)} /> : null}
        </svg>
      </div>
    </PlayStage>
    <PlayDock hint={state.phase === "right" ? t.right : t.hint}>
      {state.phase === "wrong" ? <Button block onClick={() => act({ t: "next" })}>{step === "next" ? t.next : step === "retry" ? t.retry : t.result}</Button> : null}
    </PlayDock>
  </PlayShell>;
}

interface StoryContext {
  t: Words;
  locale: Locale;
  byIso: ReadonlyMap<string, MapCountry>;
  best: number | null;
  scope: string;
  path: string;
}

/** A run is told by what got away, and measured against this browser's own best. */
function storyOf(state: MapQuizState, { t, locale, byIso, best, scope, path }: StoryContext): ResultStory {
  const total = state.targets.length, score = mapScore(state);
  const headline = score === total ? t.all(total) : score === 0 ? t.none : state.missed.length <= NAMED ? gotAway(state.missed.map(iso3 => ({ iso3, name: byIso.get(iso3)?.name ?? iso3 })), locale) : t.count(score, total);
  const against = best === null ? t.first : score > best ? t.record(best) : score === best ? t.level : t.short(best - score, best, total);
  const only = state.missed.length === 1 ? byIso.get(state.missed[0]) : undefined;
  return {
    headline,
    mark: only ? <Flag iso2={only.iso2} size="s" alt="" eager /> : undefined,
    line: state.fixed.length ? `${against} ${t.second(state.fixed.length, state.missed.length)}` : against,
    figure: { value: String(score), of: t.of(total) },
    won: score > 0,
    review: {
      title: t.title, count: `${score} ${t.of(total)}`,
      body: <ol className="rrows t-row mq-review">{state.targets.map(iso3 => {
        const country = byIso.get(iso3), hit = state.hits.includes(iso3);
        return <li key={iso3} className="rrow">
          <Flag iso2={country?.iso2 ?? null} size="xs" alt="" />
          <span className="nm">{country?.name ?? iso3}{!hit && state.fixed.includes(iso3) ? <small className="t-meta">{t.secondTry}</small> : null}</span>
          <span className={hit ? "ic-ok" : "ic-miss"}>{hit ? <CheckIcon size={18} /> : <CrossIcon size={18} />}<span className="sr-only">{hit ? t.ok : t.miss}</span></span>
        </li>;
      })}</ol>,
    },
    share: buildMapQuizShare({ score, total, hits: state.targets.map(iso3 => state.hits.includes(iso3)), scope, path }, locale),
  };
}
