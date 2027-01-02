import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import {
  completedTime,
  formatDate,
  formatTime,
} from "@/features/attendance/format";
import { employeeProfile } from "@/features/employees/api";
import {
  attendanceReport,
  reportingEmployeeId,
  reportingMonth,
  type AttendanceReport,
} from "./api";
import { ReportEmployeeSelector } from "./employee-selector";

function AttendanceReportResult({ report }: { report: AttendanceReport }) {
  const {
    employee,
    month,
    timeZone,
    completedMs,
    days,
    incompleteSessions,
    summary,
  } = report;
  return (
    <section aria-labelledby="report-result">
      <div className="directory-title">
        <h2 id="report-result">{employee.fullName}</h2>
        <span className="employee-status" data-active={employee.active}>
          {employee.active ? "Active" : "Inactive"}
        </span>
      </div>
      <p className="attendance-zone">
        {employee.employeeCode} · {month} · {timeZone}
      </p>
      <dl className="employee-details report-summary">
        <div>
          <dt>Completed this month</dt>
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

      {incompleteSessions.length > 0 && (
        <section
          className="attendance-card"
          aria-labelledby="report-incomplete"
        >
          <h3 id="report-incomplete">Incomplete sessions</h3>
          <ul className="attendance-sessions">
            {incompleteSessions.map((session) => (
              <li key={session.sessionId}>
                <span>
                  Checked in{" "}
                  <time dateTime={session.checkInAt}>
                    {formatTime(session.checkInAt, timeZone, true)}
                  </time>
                  {session.startedBeforeMonth && " · Started before this month"}
                </span>
                <span>
                  {session.status === "UNCLOSED" ? "Unclosed" : "Open"}
                </span>
              </li>
            ))}
          </ul>
          <p>Incomplete sessions contribute zero to completed hours.</p>
        </section>
      )}

      <section aria-labelledby="report-days">
        <h3 id="report-days">Daily breakdown</h3>
        {days.length === 0 && (
          <p role="status">
            {incompleteSessions.length
              ? "No daily sessions in this month."
              : "No attendance records for this month."}
          </p>
        )}
        {days.map((day) => (
          <details className="attendance-card report-day" key={day.date}>
            <summary>
              <time dateTime={day.date}>{formatDate(day.date)}</time>
              {" · Completed "}
              <strong className="attendance-digits">
                {completedTime(day.completedMs)}
              </strong>
            </summary>
            <ul
              className="report-sessions"
              aria-label={`Sessions on ${formatDate(day.date)}`}
            >
              {day.sessions.map((session) => (
                <li key={session.sessionId}>
                  <strong>
                    {session.status === "CLOSED"
                      ? "Completed"
                      : session.status === "UNCLOSED"
                        ? "Unclosed"
                        : "Open"}
                  </strong>
                  <dl className="employee-details">
                    <div>
                      <dt>Original check-in</dt>
                      <dd>
                        <time dateTime={session.checkInAt}>
                          {formatTime(session.checkInAt, timeZone, true)}
                        </time>
                      </dd>
                    </div>
                    <div>
                      <dt>Original checkout</dt>
                      <dd>
                        {session.checkOutAt ? (
                          <time dateTime={session.checkOutAt}>
                            {formatTime(session.checkOutAt, timeZone, true)}
                          </time>
                        ) : (
                          "No checkout recorded"
                        )}
                      </dd>
                    </div>
                    {session.end && (
                      <div>
                        <dt>Allocated to this day</dt>
                        <dd>
                          <time dateTime={session.start}>
                            {formatTime(session.start, timeZone)}
                          </time>
                          {" – "}
                          <time dateTime={session.end}>
                            {formatTime(session.end, timeZone)}
                          </time>
                          {" · "}
                          {completedTime(session.completedMs)}
                        </dd>
                      </div>
                    )}
                  </dl>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>
    </section>
  );
}

export function ReportsPage() {
  const [filters, setFilters] = useSearchParams();
  const employeeId = filters.get("employeeId") ?? "";
  const month = filters.get("month") ?? "";
  const report = useQuery(attendanceReport(employeeId, month));
  const preview = useQuery({
    ...employeeProfile(employeeId),
    enabled:
      reportingEmployeeId.test(employeeId) && !reportingMonth.test(month),
  });
  function setFilter(key: "employeeId" | "month", value: string) {
    const next = new URLSearchParams(filters);
    if (value) next.set(key, value);
    else next.delete(key);
    setFilters(next);
  }

  return (
    <section aria-labelledby="reports-title">
      <h1 id="reports-title">Attendance reports</h1>
      <ReportEmployeeSelector
        employeeId={employeeId}
        select={(id) => setFilter("employeeId", id)}
      />
      {preview.isEnabled && preview.isSuccess && (
        <p>
          Selected employee <strong>{preview.data.fullName}</strong> ·{" "}
          {preview.data.active ? "Active" : "Inactive"}
        </p>
      )}
      {preview.isEnabled && preview.isError && (
        <p className="auth-error" role="alert">
          {preview.error.message}
        </p>
      )}
      <label className="attendance-month">
        Reporting month
        <input
          type="month"
          min="1000-01"
          max="9999-12"
          value={reportingMonth.test(month) ? month : ""}
          onChange={(event) => setFilter("month", event.target.value)}
        />
      </label>
      {!report.isEnabled && (
        <p role="status">
          {preview.isSuccess
            ? "Select a month to view attendance."
            : "Select an employee and a valid month to view attendance."}
        </p>
      )}
      {report.isEnabled && report.isPending && (
        <p role="status">Loading report…</p>
      )}
      {report.isError && (
        <>
          <p role="alert" className="auth-error">
            {report.error.message}
          </p>
          <Button
            type="button"
            variant="secondary"
            disabled={report.isFetching}
            onClick={() => void report.refetch()}
          >
            Retry report
          </Button>
        </>
      )}
      {report.isSuccess && (
        <AttendanceReportResult
          key={`${employeeId}/${month}`}
          report={report.data}
        />
      )}
    </section>
  );
}
