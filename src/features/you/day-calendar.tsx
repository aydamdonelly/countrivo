import type { ReactNode } from "react";
import { DATE_TAG, type Locale } from "@/i18n/locale";
import { monthGrid } from "@/lib/you-stats";
import { Link } from "@/ui/link";
import "./day-calendar.css";

/** One day of the calendar as its page wants it. */
interface CalendarDay {
  /** How much was played: 0 nothing, 4 everything. Shown as a grey from paper to ink. */
  level: 0 | 1 | 2 | 3 | 4;
  /** Where the day leads. A day without an address is a quiet number. */
  href?: string;
  /** What a screen reader hears after the date: `3 of 9 games`. */
  label: string;
}

interface DayCalendarProps {
  /** `2026-12`, in the order they are shown. */
  months: readonly string[];
  locale: Locale;
  today: string;
  selected?: string | null;
  /** What a day is; null for a day outside the calendar's time (before the first day, after today). */
  day: (dateKey: string) => CalendarDay | null;
  /** The key that explains the greys: `none` ... `all nine`. */
  legend?: readonly [string, string];
}

/** How many games of how many make which grey. */
export function playLevel(played: number, total: number): CalendarDay["level"] {
  if (played <= 0 || total <= 0) return 0;
  if (played >= total) return 4;
  const share = played / total;
  return share >= 0.6 ? 3 : share >= 0.3 ? 2 : 1;
}

const date = (dateKey: string): Date => new Date(`${dateKey}T12:00:00Z`);

/**
 * Months as grids of days, Monday first: the calendar of the archive and of the page "You". Each day is a
 * square in a grey that says how much was played, and a link where its page gives it an address.
 */
export function DayCalendar({ months, locale, today, selected, day, legend }: DayCalendarProps): ReactNode {
  const tag = DATE_TAG[locale];
  const monthName = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric", timeZone: "UTC" });
  const dayName = new Intl.DateTimeFormat(tag, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat(tag, { weekday: "short", timeZone: "UTC" });
  // 5 January 2026 is a Monday.
  const heads = Array.from({ length: 7 }, (_, index) => weekday.format(new Date(Date.UTC(2026, 0, 5 + index))).replace(".", "").slice(0, 2));
  return <div className="cal" data-months={months.length}>
    {months.map(month => <section className="cal-month" key={month} aria-label={monthName.format(date(`${month}-01`))}>
      <h3>{monthName.format(date(`${month}-01`))}</h3>
      <div className="cal-grid">
        {heads.map(head => <span key={head} className="cal-head" aria-hidden="true">{head}</span>)}
        {monthGrid(month).flat().map((key, index) => {
          if (!key) return <span key={index} aria-hidden="true" />;
          const cell = day(key), number = Number(key.slice(8));
          if (!cell) return <span key={key} className="cal-day" data-out={key > today ? "ahead" : "before"} aria-hidden="true"><i>{number}</i></span>;
          const label = `${dayName.format(date(key))}, ${cell.label}`;
          const marks = { "data-level": cell.level, "data-today": key === today || undefined, "data-selected": key === selected || undefined };
          return cell.href
            ? <Link key={key} className="cal-day" href={cell.href} scroll={false} aria-label={label} aria-current={key === selected ? "date" : undefined} {...marks}><i>{number}</i></Link>
            : <span key={key} className="cal-day" role="img" aria-label={label} {...marks}><i>{number}</i></span>;
        })}
      </div>
    </section>)}
    {legend ? <p className="cal-legend" aria-hidden="true"><span>{legend[0]}</span>{([0, 1, 2, 3, 4] as const).map(level => <i key={level} data-level={level} />)}<span>{legend[1]}</span></p> : null}
  </div>;
}
