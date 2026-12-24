import type { RunDetailProps } from "@/games/types";
import type { Localized } from "@/i18n/locale";
import { SPEED_SECONDS } from "./module";

function count(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

const TEXT: Localized<{ right: (seconds: number) => string; wrong: (count: number) => string; answered: string }> = {
  en: { right: seconds => `right in ${seconds} seconds`, wrong: n => n === 1 ? "wrong, 3 seconds off" : "wrong, 3 seconds off each", answered: "flags answered" },
  de: { right: seconds => `richtig in ${seconds} Sekunden`, wrong: n => n === 1 ? "falsch, 3 Sekunden weg" : "falsch, je 3 Sekunden weg", answered: "Flaggen beantwortet" },
};

/**
 * The rows behind a saved Speed Flags run. The saved resultJson carries counts only: right, wrong
 * (30-second rules) and answers given. Runs from the 20-second rules carry no `wrong` and no `seconds`;
 * they print what they have under their own length.
 */
export function RunDetail({ run, locale }: RunDetailProps) {
  const t = TEXT[locale];
  const json = run.resultJson ?? {};
  const correct = count(json.correct);
  if (correct === null) return null;
  const wrong = count(json.wrong);
  const total = count(json.total);
  const seconds = count(json.seconds) ?? (wrong === null ? 20 : SPEED_SECONDS);

  const rows = [
    { label: t.right(seconds), value: String(correct) },
    ...(wrong === null ? [] : [{ label: t.wrong(wrong), value: String(wrong) }]),
    ...(total === null ? [] : [{ label: t.answered, value: String(total) }]),
  ];

  return (
    <div className="rrows t-row">
      {rows.map((r) => (
        <div key={r.label} className="rrow" style={{ gridTemplateColumns: "1fr auto" }}>
          <span className="nm">{r.label}</span>
          <b className="v t-score num">{r.value}</b>
        </div>
      ))}
    </div>
  );
}
