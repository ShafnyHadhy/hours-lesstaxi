import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { NavLink, Outlet } from "react-router";
import { Button } from "@/components/ui/button";
import { SignOut } from "@/features/auth/screens";
import {
  historyQuery,
  todayQuery,
  useAttendanceAction,
  type DaySession,
} from "./api";

const dayLabel = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

function formatDate(date: string) {
  return dayLabel.format(new Date(`${date}T00:00:00Z`));
}

function completedTime(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  if (minutes === 0) return milliseconds > 0 ? "<1 min" : "0m";
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

function formatTime(instant: string, timeZone: string, withDate = false) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    ...(withDate && { dateStyle: "medium" }),
    timeStyle: "short",
    hourCycle: "h23",
  }).format(new Date(instant));
}

function ElapsedTime({
  checkInAt,
  serverTime,
  receivedAt,
}: {
  checkInAt: string;
  serverTime: string;
  receivedAt: number;
}) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const milliseconds =
    Date.parse(serverTime) -
    Date.parse(checkInAt) +
    Math.max(0, now - receivedAt);
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const elapsed = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((unit) => String(unit).padStart(2, "0"))
    .join(":");

  return (
    <p>
      Live elapsed time <strong className="attendance-digits">{elapsed}</strong>
    </p>
  );
}

export function AttendanceLayout() {
  return (
    <main className="directory attendance">
      <header className="directory-header">
        <div>
          <p className="eyebrow">Hours · LessTaxi</p>
          <nav className="attendance-nav" aria-label="Attendance">
            <NavLink to="/today">Today</NavLink>
            <NavLink to="/history">History</NavLink>
          </nav>
        </div>
        <SignOut />
      </header>
      <Outlet />
    </main>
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

function SessionList({
  sessions,
  timeZone,
}: {
  sessions: DaySession[];
  timeZone: string;
}) {
  return (
    <ul className="attendance-sessions" aria-label="Work sessions">
      {sessions.map((session) => (
        <li key={session.sessionId}>
          <span>
            <time dateTime={session.start}>
              {formatTime(session.start, timeZone)}
            </time>
            {session.end && (
              <>
                {" "}
                –{" "}
                <time dateTime={session.end}>
                  {formatTime(session.end, timeZone)}
                </time>
              </>
            )}
          </span>
          <span>{session.status === "OPEN" ? "Open" : "Completed"}</span>
        </li>
      ))}
    </ul>
  );
}

export function AttendanceToday() {
  const today = useQuery(todayQuery);
  const action = useAttendanceAction();
  const data = today.data;
  const activeSession = data?.activeSession;
  return (
    <section aria-labelledby="today-title">
      <h1 id="today-title">Today</h1>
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
          <p className="attendance-zone">
            {formatDate(data.date)} · {data.timeZone}
          </p>
          <section
            className="attendance-card"
            aria-labelledby="attendance-status"
          >
            <div className="attendance-status">
              <div>
                <h2 id="attendance-status">
                  {activeSession ? "Checked in" : "Checked out"}
                </h2>
                {activeSession && (
                  <>
                    <p>
                      Checked in at{" "}
                      <time dateTime={activeSession.checkInAt}>
                        {formatTime(
                          activeSession.checkInAt,
                          data.timeZone,
                          true,
                        )}
                      </time>
                    </p>
                    <ElapsedTime
                      checkInAt={activeSession.checkInAt}
                      serverTime={data.serverTime}
                      receivedAt={data.receivedAt}
                    />
                  </>
                )}
              </div>
              <Button
                type="button"
                disabled={action.isPending || today.isFetching}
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
                {action.isPending
                  ? "Updating…"
                  : activeSession
                    ? "Check out"
                    : "Check in"}
              </Button>
            </div>
            {action.error && (
              <p role="alert" className="auth-error">
                {action.error.message}
              </p>
            )}
            {action.isSuccess && (
              <p role="status">
                {action.variables.type === "check-in"
                  ? "Check-in recorded."
                  : "Checkout recorded."}
              </p>
            )}
            <p className="attendance-total">
              Completed today{" "}
              <strong className="attendance-digits">
                {completedTime(data.completedMs)}
              </strong>
            </p>
          </section>
          <section className="attendance-card" aria-labelledby="today-sessions">
            <h2 id="today-sessions">Today’s sessions</h2>
            {data.sessions.length ? (
              <SessionList sessions={data.sessions} timeZone={data.timeZone} />
            ) : (
              <p>No sessions today.</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}

export function AttendanceHistory() {
  const [month, setMonth] = useState("");
  const history = useQuery(historyQuery(month));
  return (
    <section aria-labelledby="history-title">
      <h1 id="history-title">Attendance history</h1>
      <label className="attendance-month">
        Month
        <input
          type="month"
          min="1000-01"
          max="9999-12"
          value={month || history.data?.month || ""}
          onChange={(event) => {
            const value = event.target.value;
            if (!value || /^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(value))
              setMonth(value);
          }}
        />
      </label>
      {history.isPending && <p role="status">Loading history…</p>}
      {history.isError && (
        <AttendanceError
          error={history.error}
          refreshing={history.isFetching}
          retry={() => void history.refetch()}
        />
      )}
      {history.isSuccess && (
        <>
          <p className="attendance-zone">{history.data.timeZone}</p>
          <p className="attendance-total">
            Completed this month{" "}
            <strong className="attendance-digits">
              {completedTime(history.data.completedMs)}
            </strong>
          </p>
          {history.data.days.length === 0 && (
            <p role="status">No sessions this month.</p>
          )}
          {history.data.days.map((day) => (
            <section key={day.date} className="attendance-card">
              <div className="attendance-status">
                <h2>
                  <time dateTime={day.date}>{formatDate(day.date)}</time>
                </h2>
                <p className="attendance-total">
                  Completed{" "}
                  <strong className="attendance-digits">
                    {completedTime(day.completedMs)}
                  </strong>
                </p>
              </div>
              <SessionList
                sessions={day.sessions}
                timeZone={history.data.timeZone}
              />
            </section>
          ))}
        </>
      )}
    </section>
  );
}
