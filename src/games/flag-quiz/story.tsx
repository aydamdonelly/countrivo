import type { ResultStory } from "@/features/play/shell/types";
import type { FlagQuickView, FlagSprintView } from "@/games/quick-views";
import type { HostProps } from "@/games/types";
import type { Locale, Localized } from "@/i18n/locale";
import { buildFlagQuizShareText, buildFlagSprintShareText } from "@/lib/share/flag-quiz";
import type { DayView } from "@/types/day";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import { sentenceNumber } from "@/ui/result-format";

interface Words {
  headline: (count: number, seconds: number) => string;
  none: (seconds: number) => string;
  clean: string;
  misses: (count: number, seconds: number) => string;
  passed: (more: number, name: string) => string;
  top: string;
  over: (count: number, target: number) => string;
  on: (target: number) => string;
  under: (count: number, target: number) => string;
  title: string;
  count: (right: number, wrong: number) => string;
  nothing: string;
  ranOut: string;
  picked: (guess: string) => string;
  quizAll: string;
  quiz: (right: number, total: number) => string;
  quizLine: (count: number) => string;
  quizClean: string;
  quizTitle: string;
  of: (max: number) => string;
}

const TEXT: Localized<Words> = {
  en: {
    headline: (count, seconds) => `${count} ${count === 1 ? "flag" : "flags"} in ${seconds} seconds`, none: seconds => `No flag in ${seconds} seconds`,
    clean: "No miss.", misses: (count, seconds) => count === 1 ? `One miss cost ${seconds} seconds.` : `${sentenceNumber(count, "en")} misses cost ${seconds} seconds.`,
    passed: (more, name) => `${more === 1 ? "One" : sentenceNumber(more, "en")} more and you would have passed ${name}.`, top: "Nobody named more today.",
    over: (count, target) => `${count === 1 ? "One" : sentenceNumber(count, "en")} over the target of ${target}.`, on: target => `Right on the target of ${target}.`, under: (count, target) => `${count === 1 ? "One" : sentenceNumber(count, "en")} under the target of ${target}.`,
    title: "Flags you saw", count: (right, wrong) => `${right} right, ${wrong} wrong`, nothing: "The clock ran out before the first answer.", ranOut: "Time ran out", picked: guess => `You picked ${guess}`,
    quizAll: "All ten flags right", quiz: (right, total) => `${right} of ${total} flags right`, quizLine: count => count === 1 ? "One lookalike got you." : `${sentenceNumber(count, "en")} flags got you.`, quizClean: "Not one lookalike fooled you.",
    quizTitle: "Your ten flags", of: max => `of ${max}`,
  },
  de: {
    headline: (count, seconds) => `${count} ${count === 1 ? "Flagge" : "Flaggen"} in ${seconds} Sekunden`, none: seconds => `Keine Flagge in ${seconds} Sekunden`,
    clean: "Kein Fehler.", misses: (count, seconds) => count === 1 ? `Ein Fehler hat ${seconds} Sekunden gekostet.` : `${sentenceNumber(count, "de")} Fehler haben ${seconds} Sekunden gekostet.`,
    passed: (more, name) => `${more === 1 ? "Eine" : sentenceNumber(more, "de")} mehr und du wärst an ${name} vorbei.`, top: "Niemand hat heute mehr geschafft.",
    over: (count, target) => `${count === 1 ? "Eine" : sentenceNumber(count, "de")} über dem Ziel von ${target}.`, on: target => `Genau das Ziel von ${target}.`, under: (count, target) => `${count === 1 ? "Eine" : sentenceNumber(count, "de")} unter dem Ziel von ${target}.`,
    title: "Deine Flaggen", count: (right, wrong) => `${right} richtig, ${wrong} falsch`, nothing: "Die Uhr lief ab, bevor die erste Antwort kam.", ranOut: "Zeit um", picked: guess => `Du hast ${guess} gewählt`,
    quizAll: "Alle zehn Flaggen richtig", quiz: (right, total) => `${right} von ${total} Flaggen richtig`, quizLine: count => count === 1 ? "Eine hat dich erwischt." : `${sentenceNumber(count, "de")} haben dich erwischt.`, quizClean: "Keine Doppelgängerin hat dich getäuscht.",
    quizTitle: "Deine zehn Flaggen", of: max => `von ${max}`,
  },
};

interface SeenRow { iso2: string; name: string; ok: boolean; value?: string }

/** The flags of a run, one per row: flag, name, what was picked instead, and a check or a cross. */
function SeenRows({ items }: { items: readonly SeenRow[] }) {
  return <ol className="fs-seen-rows">
    {items.map((item, index) => <li key={`${item.iso2}-${index}`} className="fs-seen-row" data-ok={item.ok || undefined}>
      <Flag iso2={item.iso2} size="xs" alt="" />
      <span className="fs-seen-text"><b>{item.name}</b>{item.value ? <small>{item.value}</small> : null}</span>
      {item.ok ? <CheckIcon size={16} /> : <CrossIcon size={16} />}
    </li>)}
  </ol>;
}

/** How many more flags would have put this run alone ahead of the nearest named player at or above it; null when nobody is in reach. */
function withinReach(day: DayView | null | undefined, count: number): { more: number; name: string } | null {
  const rows = day?.board?.slug === "flag-quiz" ? day.board.rows : [];
  let near: { more: number; name: string } | null = null;
  for (const row of rows) {
    if (row.you || !row.name || row.sort < count) continue;
    const more = row.sort - count + 1;
    if (more <= 2 && (!near || more < near.more)) near = { more, name: row.name };
  }
  return near;
}

/**
 * The sprint in one line: how many flags in twenty seconds. Under it what the misses cost and how close the
 * next place was, from today's board, or the distance to the target while nobody is in reach.
 */
export function flagSprintStory(view: FlagSprintView, host: HostProps, locale: Locale, day: DayView | null | undefined, roundTrip: number | null): ResultStory {
  const t = TEXT[locale], { correct, wrong, target } = view;
  const daily = view.mode === "daily";
  const near = daily ? withinReach(day, correct) : null;
  const board = day?.board?.slug === "flag-quiz" ? day.board : null;
  const best = daily && board && board.players > 1 && board.rows.every(row => row.you || row.sort < correct);
  const distance = near ? t.passed(near.more, near.name) : best ? t.top : correct > target ? t.over(correct - target, target) : correct === target ? t.on(target) : t.under(target - correct, target);
  const first = view.seen.find(row => row.correct);
  return {
    headline: correct > 0 ? t.headline(correct, view.seconds) : t.none(view.seconds),
    mark: first ? <Flag iso2={first.iso2} size="s" alt="" eager /> : undefined,
    line: `${wrong > 0 ? t.misses(wrong, wrong * view.penaltySeconds) : correct > 0 ? t.clean : ""} ${distance}`.trim(),
    won: correct >= target,
    review: {
      title: t.title, count: t.count(correct, wrong),
      body: <div className="fs-seen" data-round-trip-ms={roundTrip ?? undefined}>
        {view.seen.length ? <SeenRows items={view.seen.map(row => ({ iso2: row.iso2, name: row.name, ok: row.correct, value: row.correct ? undefined : row.guess === null ? t.ranOut : t.picked(row.guess) }))} /> : <p className="t-meta text-mute">{t.nothing}</p>}
      </div>,
    },
    share: buildFlagSprintShareText({ correct, hits: view.seen.filter(row => row.guess !== null).map(row => row.correct), seconds: view.seconds, dateKey: host.dateKey, practice: !daily }, locale),
  };
}

/** The ten-flag quiz of the days frozen under it: how many of the ten were named. */
export function flagQuizStory(view: FlagQuickView, host: HostProps, locale: Locale): ResultStory {
  const t = TEXT[locale];
  const right = view.rows.filter(row => row.correct).length, missed = view.rows.length - right;
  const first = view.rows.find(row => !row.correct) ?? view.rows[view.rows.length - 1];
  return {
    headline: missed === 0 && view.rows.length >= 10 ? t.quizAll : t.quiz(right, view.rows.length),
    mark: first ? <Flag iso2={first.iso2} size="s" alt="" eager /> : undefined,
    line: missed === 0 ? t.quizClean : t.quizLine(missed),
    figure: { value: String(view.points), of: t.of(view.max) },
    won: view.points >= 9, full: missed === 0 && view.rows.length >= 10,
    review: {
      title: t.quizTitle, count: t.count(right, missed),
      body: <div className="fs-seen"><SeenRows items={view.rows.map(row => ({ iso2: row.iso2, name: row.name, ok: row.correct, value: row.correct ? row.doubled ? "+2" : undefined : t.picked(row.guess) }))} /></div>,
    },
    share: buildFlagQuizShareText({ points: view.points, max: view.max, hits: view.rows.map(row => row.correct), dateKey: host.dateKey, practice: view.mode === "practice" }, locale),
  };
}
