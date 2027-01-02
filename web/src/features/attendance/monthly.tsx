import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { completedTime, formatDate } from "./format";

export function MonthlySummary({
  completedMs,
  summary,
}: {
  completedMs: number;
  summary: {
    daysWorked: number;
    completedSessions: number;
    incompleteSessions: number;
  };
}) {
  return (
    <dl className="report-summary">
      <div>
        <dt>Completed time</dt>
        <dd>{completedTime(completedMs)}</dd>
      </div>
      <div>
        <dt>Days worked</dt>
        <dd>{summary.daysWorked}</dd>
      </div>
      <div>
        <dt>Completed sessions</dt>
        <dd>{summary.completedSessions}</dd>
      </div>
      <div>
        <dt>Incomplete sessions</dt>
        <dd>{summary.incompleteSessions}</dd>
      </div>
    </dl>
  );
}

export function DailyBreakdown({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby="report-days">
      <h2 id="report-days">Daily breakdown</h2>
      <div className="report-day-list">{children}</div>
    </section>
  );
}
export function DayDetails({
  day,
  children,
}: {
  day: { date: string; completedMs: number };
  children: ReactNode;
}) {
  return (
    <details className="report-day">
      <summary>
        <ChevronRight className="report-chevron" aria-hidden="true" />
        <time dateTime={day.date}>{formatDate(day.date)}</time>
        <strong>{completedTime(day.completedMs)}</strong>
      </summary>
      {children}
    </details>
  );
}
