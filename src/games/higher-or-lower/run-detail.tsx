import type { RunDetailProps } from "@/games/types";
import { DAILY_MAX } from "@/lib/game-logic/higher-or-lower/engine";
import type { Localized } from "@/i18n/locale";
import { isHoLStat, statMeta } from "@/lib/game-logic/higher-or-lower/stats";

const TEXT: Localized<{ score: string; right: string; streak: string; stat: string; of: (a: number, b: number) => string }> = {
  en: { score: "score", right: "right calls", streak: "streak", stat: "stat", of: (a, b) => `${a} of ${b}` },
  de: { score: "Punkte", right: "richtig getippt", streak: "in Folge", stat: "Statistik", of: (a, b) => `${a} von ${b}` },
};

/**
 * The run page rows (blueprint 7.7). A daily run: the points of 13, the stat and how many
 * of the ten calls were right. A practice run: the streak and the stat. Runs saved under the
 * old sudden-death rules carry only `streak` and print that.
 */
export function RunDetail({ run, locale }: RunDetailProps) {
  const t = TEXT[locale];
  const json = run.resultJson ?? {};
  const rows: { k: string; v: string; num?: boolean }[] = [];
  const stat = typeof json.stat === "string" && isHoLStat(json.stat) ? statMeta(json.stat, locale).label : null;
  if (typeof json.points === "number") {
    rows.push({ k: t.score, v: t.of(json.points, DAILY_MAX), num: true });
    if (Array.isArray(json.hits)) {
      const right = json.hits.filter((h) => h === true).length;
      rows.push({ k: t.right, v: t.of(right, json.hits.length), num: true });
    }
  } else if (typeof json.streak === "number") {
    rows.push({ k: t.streak, v: String(json.streak), num: true });
  }
  if (stat) rows.push({ k: t.stat, v: stat });
  if (rows.length === 0) return null;
  return (
    <div className="rrows t-row">
      {rows.map((r) => (
        <div key={r.k} className="rrow" style={{ gridTemplateColumns: "1fr auto" }}>
          <span className="nm">{r.k}</span>
          {r.num ? <b className="v t-score num">{r.v}</b> : <span className="v mute t-meta">{r.v}</span>}
        </div>
      ))}
    </div>
  );
}
