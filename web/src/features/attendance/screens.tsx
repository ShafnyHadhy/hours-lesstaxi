import { SessionTable } from "./session-table";
import { MonthlySummary, DailyBreakdown, DayDetails } from "./monthly";
import {
  currentReportingMonth,
  reportingMonth,
} from "@/features/reports/selection";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  historyQuery,
  todayQuery,
  useAttendanceAction,
  type Today,
  type DaySession,
} from "./api";
import {
  completedTime,
  formatDate,
  formatElapsed,
  monthLabel,
  formatTime,
} from "./format";

const businessDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Colombo",
});
function SessionTimer({ data }: { data: Today & { receivedAt: number } }) {
  const [tick, setTick] = useState(() => performance.now());
  useEffect(() => {
    const timer = window.setInterval(() => setTick(performance.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const now = Date.parse(data.serverTime) + Math.max(0, tick - data.receivedAt);
  const active = data.activeSession;
  const value = active
    ? formatElapsed(now - Date.parse(active.checkInAt))
    : completedTime(data.completedMs);
  return (
    <>
      <p
        className="today-elapsed"
        data-long={value.length > 8}
        role="timer"
        aria-label={active ? "Elapsed session time" : "Completed today"}
        aria-live="off"
      >
        {active
          ? Array.from(value, (digit, index) => (
              <span
                key={index}
                className={digit === ":" ? undefined : "timer-digit"}
              >
                {digit}
              </span>
            ))
          : value}
      </p>
      <p className="today-start">
        {active ? (
          <>
            Current session since{" "}
            <time dateTime={active.checkInAt}>
              {formatTime(
                active.checkInAt,
                data.timeZone,
                businessDate.format(new Date(active.checkInAt)) !== data.date,
              )}
            </time>
          </>
        ) : (
          "Completed today"
        )}
      </p>
    </>
  );
}

function AttendanceError({
  error,
  retry,
  refreshing,
}: {
  error: Error;
  retry: () => void;
  refreshing: boolean;
}) {
  return (
    <div>
      <p className="auth-error" role="alert">
        {error.message}
      </p>
      <Button
        type="button"
        variant="secondary"
        disabled={refreshing}
        onClick={retry}
      >
        Retry
      </Button>
    </div>
  );
}

export function AttendanceToday() {
  const today = useQuery(todayQuery);
  const action = useAttendanceAction();
  const data = today.data;
  const activeSession = data?.activeSession;
  return (
    <section aria-labelledby="today-title">
      {today.isSuccess && data ? (
        <header className="today-heading">
          <h1 id="today-title">Today</h1>
          <p className="attendance-zone">
            {formatDate(data.date)} · Sri Lanka time
          </p>
        </header>
      ) : (
        <h1 id="today-title">Today</h1>
      )}
      {today.isPending && <p role="status">Loading attendance…</p>}
      {today.isError && (
        <AttendanceError
          error={today.error}
          refreshing={today.isFetching}
          retry={() => void today.refetch()}
        />
      )}
      {today.isSuccess && data && (
        <>
          <section className="today-hero" aria-labelledby="attendance-status">
            <div className="today-hero-content">
              <h2
                id="attendance-status"
                className="today-live"
                data-active={Boolean(activeSession)}
              >
                {activeSession
                  ? "Checked in"
                  : data.sessions.length
                    ? "Checked out"
                    : "Ready to check in"}
              </h2>
              <SessionTimer data={data} />
              <Button
                className="today-action"
                type="button"
                disabled={
                  action.isPending || today.isFetching || today.isPending
                }
                onClick={() =>
                  action.mutate(
                    activeSession
                      ? {
                          type: "check-out",
                          sessionId: activeSession.sessionId,
                        }
                      : { type: "check-in" },
                  )
                }
              >
                {activeSession ? (
                  <Square aria-hidden="true" />
                ) : (
                  <Play aria-hidden="true" />
                )}
                {action.isPending
                  ? "Updating…"
                  : activeSession
                    ? "Check out"
                    : "Check in"}
              </Button>
            </div>
            {action.error && (
              <p role="alert" className="today-error">
                {action.error.message}
              </p>
            )}
            {action.isSuccess && (
              <p role="status" className="sr-only">
                {action.variables.type === "check-in"
                  ? "Check-in recorded."
                  : "Checkout recorded."}
              </p>
            )}
          </section>
          <section className="today-sessions" aria-labelledby="today-sessions">
            <div className="today-sessions-heading">
              <h2 id="today-sessions">Today’s sessions</h2>
              <p className="attendance-total">
                Completed <strong>{completedTime(data.completedMs)}</strong>
              </p>
            </div>
            {data.sessions.length ? (
              <SessionTable
                sessions={[...data.sessions]
                  .sort((a, b) => b.start.localeCompare(a.start))
                  .map((session) =>
                    session.status === "OPEN" && activeSession
                      ? { ...session, start: activeSession.checkInAt }
                      : session,
                  )}
                timeZone={data.timeZone}
                date={data.date}
              />
            ) : (
              <p className="empty-message empty-message-today">
                No sessions yet today. Check in to start your first session.
              </p>
            )}
          </section>
        </>
      )}
    </section>
  );
}

export function AttendanceHistory() {
  const [month, setMonth] = useState("");
  const invalidMonth = Boolean(month) && !reportingMonth.test(month);
  const history = useQuery({ ...historyQuery(month), enabled: !invalidMonth });
  const days = history.data?.days ?? [];
  const segments = days.flatMap((day) => day.sessions);
  // A session split at midnight contributes only once to the count.
  const distinct = (status: DaySession["status"]) =>
    new Set(
      segments
        .filter((session) => session.status === status)
        .map((session) => session.sessionId),
    ).size;
  return (
    <section aria-labelledby="history-title">
      <h1 id="history-title">Attendance history</h1>
      <p className="attendance-zone">Sri Lanka time</p>
      <label className="attendance-month">
        Month
        <input
          type="month"
          min="1000-01"
          max="9999-12"
          value={month || history.data?.month || ""}
          aria-invalid={invalidMonth}
          aria-describedby={invalidMonth ? "history-month-error" : undefined}
          onChange={(event) => setMonth(event.target.value)}
        />
      </label>
      {invalidMonth && (
        <p id="history-month-error" className="auth-error" role="alert">
          Choose a month from January 1000 through December 9999.
        </p>
      )}
      {!invalidMonth && history.isPending && (
        <p role="status">Loading history…</p>
      )}
      {history.isError && (
        <AttendanceError
          error={history.error}
          refreshing={history.isFetching}
          retry={() => void history.refetch()}
        />
      )}
      {history.isSuccess && (
        <>
          {history.isFetching && <p role="status">Refreshing attendance…</p>}
          {days.length > 0 && (
            <MonthlySummary
              completedMs={history.data.completedMs}
              summary={{
                daysWorked: days.filter((day) => day.completedMs > 0).length,
                completedSessions: distinct("CLOSED"),
                incompleteSessions: distinct("OPEN"),
              }}
            />
          )}
          {distinct("OPEN") > 0 && history.data.activeSession && (
            <aside className="incomplete-notice">
              <strong>Session in progress</strong>
              <p>
                {formatTime(
                  history.data.activeSession.checkInAt,
                  history.data.timeZone,
                  true,
                )}{" "}
                · Excluded from completed time.
              </p>
            </aside>
          )}
          {history.data.days.length === 0 && (
            <section className="empty-state" role="status">
              <h2>No sessions in {monthLabel(history.data.month)}</h2>
              <p>You have no check-ins for this month.</p>{" "}
              {history.data.month !== currentReportingMonth() && (
                <Button variant="outline" onClick={() => setMonth("")}>
                  View current month
                </Button>
              )}
            </section>
          )}
          {days.length > 0 && (
            <DailyBreakdown key={history.data.month}>
              {days.map((day) => (
                <DayDetails key={day.date} day={day}>
                  <SessionTable
                    sessions={day.sessions}
                    date={day.date}
                    timeZone={history.data.timeZone}
                  />
                </DayDetails>
              ))}
            </DailyBreakdown>
          )}
        </>
      )}
    </section>
  );
}
