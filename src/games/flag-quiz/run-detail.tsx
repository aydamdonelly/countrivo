import type { RunDetailProps } from "@/games/types";
import type { Localized } from "@/i18n/locale";

const TEXT: Localized<{ right: string; wrong: string; lost: string; named: string; missed: string; singles: string; doubles: string; of: (a: number, b: number) => string }> = {
  en: { right: "named right", wrong: "wrong answers", lost: "seconds lost to wrong answers", named: "named", missed: "missed", singles: "flags 1 to 7", doubles: "lookalikes, counting double", of: (a, b) => `${a} of ${b}` },
  de: { right: "richtig benannt", wrong: "falsche Antworten", lost: "Sekunden durch Fehler verloren", named: "benannt", missed: "verfehlt", singles: "Flaggen 1 bis 7", doubles: "Doppelgänger, zählen doppelt", of: (a, b) => `${a} von ${b}` },
};

const FLAGS = 10;
const DOUBLE_FROM = 7;

/**
 * The run rows behind a shared Flag Quiz run. A sprint run (`v: 3`) prints its counts.
 * A ten-flag run: The saved resultJson is
 * `{ v: 2, score, total, answers, hits }`, total being the 13-point maximum. `hits` marks
 * each of the ten flags right or wrong, so the rows split the run into the seven single
 * flags and the three lookalikes that count double. The flags are not named back: a run page can be opened while the day's board is
 * still live. A run saved under the old ten-point rules (no `hits`) prints its old split.
 */
export function RunDetail({ run, locale }: RunDetailProps) {
  const t = TEXT[locale];
  const json = run.resultJson ?? {};
  if (json.v === 3) {
    // The twenty-second sprint: counts only, never the flags (today's board may still be live).
    const correct = typeof json.correct === "number" ? json.correct : run.scoreRaw;
    const wrong = typeof json.wrong === "number" ? json.wrong : 0;
    const penalty = typeof json.penalty === "number" ? json.penalty : 2;
    return <Rows rows={[[t.right, `${correct}`, false], [t.wrong, `${wrong}`, wrong > 0], [t.lost, `${wrong * penalty}`, wrong > 0]]} />;
  }
  const hits = isHits(json.hits) ? json.hits : null;

  if (!hits) {
    const total = typeof json.total === "number" ? json.total : run.scoreMax;
    const named = typeof json.score === "number" ? json.score : run.scoreRaw;
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(named) || named < 0 || named > total) return null;
    return <Rows rows={[[t.named, `${named}`, false], [t.missed, `${total - named}`, total - named > 0]]} />;
  }

  const single = hits.slice(0, DOUBLE_FROM).filter(Boolean).length;
  const double = hits.slice(DOUBLE_FROM).filter(Boolean).length;
  return (
    <Rows
      rows={[
        [t.singles, t.of(single, DOUBLE_FROM), single < DOUBLE_FROM],
        [t.doubles, t.of(double, FLAGS - DOUBLE_FROM), double < FLAGS - DOUBLE_FROM],
      ]}
    />
  );
}

function isHits(v: unknown): v is boolean[] {
  return Array.isArray(v) && v.length === FLAGS && v.every((h) => typeof h === "boolean");
}

function Rows({ rows }: { rows: readonly (readonly [string, string, boolean])[] }) {
  return (
    <div className="rrows t-row">
      {rows.map(([label, value, bad]) => (
        <div key={label} className="rrow" style={{ gridTemplateColumns: "1fr auto" }}>
          <span className="nm">{label}</span>
          <b className={`v t-score num${bad ? " bad" : ""}`}>{value}</b>
        </div>
      ))}
    </div>
  );
}
