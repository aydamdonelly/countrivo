import type { ReactNode } from "react";
import { keepUnits } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { ChevronDownIcon } from "@/ui/icons/chevron-down";

interface QaItem {
  q: string;
  a: ReactNode;
  id?: string;
}

interface QaListProps {
  items: readonly QaItem[];
  /** `all` = every answer open with h2 questions; `details` = native details per item. */
  open: "all" | "details";
  className?: string;
}

/** A figure stays with its unit on the page; the structured data of the page keeps the plain text. */
function shown(answer: ReactNode): ReactNode {
  return typeof answer === "string" ? keepUnits(answer) : answer;
}

/** Questions and answers (blueprint 3.35): real <details> controls, no JS. */
export function QaList({ items, open, className }: QaListProps) {
  if (open === "all") {
    return (
      <div className={cn("qa", className)}>
        {items.map((it) => (
          <div key={it.q} id={it.id} className="item">
            <h2 className="q t-list">{it.q}</h2>
            <p className="a t-body">{shown(it.a)}</p>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={cn("qa", className)}>
      {items.map((it) => (
        <details key={it.q} id={it.id}>
          <summary className="t-list">
            <span>{it.q}</span>
            <ChevronDownIcon size={20} className="chev" />
          </summary>
          <div className="a t-body">{shown(it.a)}</div>
        </details>
      ))}
    </div>
  );
}
