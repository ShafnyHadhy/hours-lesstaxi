import { SessionTable } from "@/features/attendance/session-table";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import {
  MonthlySummary,
  DailyBreakdown,
  DayDetails,
} from "@/features/attendance/monthly";
import { Button } from "@/components/ui/button";
import { formatTime, monthLabel } from "@/features/attendance/format";
import { Avatar } from "@/features/employees/identity";
import { employeeProfile } from "@/features/employees/api";
import { ApiError } from "@/features/auth/api";
import { attendanceReport, type AttendanceReport } from "./api";
import {
  missingReportEmployee,
  reportingEmployeeId,
  resolveReportingMonth,
  currentReportingMonth,
  withReportFilter,
} from "./selection";
import { ReportEmployeeSelector } from "./employee-selector";

function AttendanceReportResult({
  report,
  currentMonth,
  viewCurrentMonth,
}: {
  report: AttendanceReport;
  currentMonth: string;
  viewCurrentMonth: () => void;
}) {
  const { timeZone, completedMs, days, incompleteSessions, summary } = report;
  return (
    <section aria-label="Attendance summary">
      {(days.length > 0 || incompleteSessions.length > 0) && (
        <MonthlySummary completedMs={completedMs} summary={summary} />
      )}

      {incompleteSessions.length > 0 && (
        <aside className="incomplete-notice" aria-label="Incomplete sessions">
          {incompleteSessions.map((session) => (
            <div key={session.sessionId}>
              <strong>
                {session.status === "UNCLOSED"
                  ? "Unclosed session"
                  : "Session in progress"}
              </strong>
              <p>
                <time dateTime={session.checkInAt}>
                  {formatTime(session.checkInAt, timeZone, true)}
                </time>
                {session.startedBeforeMonth && " · Started before this month"} ·
                Excluded from completed time.
              </p>
            </div>
          ))}
        </aside>
      )}

      {days.length === 0 && incompleteSessions.length === 0 && (
        <section className="empty-state report-empty" role="status">
          <h2>No sessions in {monthLabel(report.month)}</h2>
          <p>
            {report.employee.fullName} has no attendance records for this month.
          </p>
          {report.month !== currentMonth && (
            <Button type="button" variant="outline" onClick={viewCurrentMonth}>
              View current month
            </Button>
          )}
        </section>
      )}

      {days.length > 0 && (
        <DailyBreakdown>
          {days.map((day) => (
            <DayDetails day={day} key={day.date}>
              <SessionTable
                sessions={day.sessions}
                timeZone={timeZone}
                date={day.date}
              />
            </DayDetails>
          ))}
        </DailyBreakdown>
      )}
    </section>
  );
}

export function ReportsPage() {
  const [filters, setFilters] = useSearchParams();
  const employeeId = filters.get("employeeId") ?? "";
  const currentMonth = currentReportingMonth();
  const requestedMonth = filters.get("month");
  const month = resolveReportingMonth(requestedMonth, currentMonth);
  const validEmployee = reportingEmployeeId.test(employeeId);
  const [changing, setChanging] = useState<string | null>(null);
  const [focusSearch, setFocusSearch] = useState(false);

  const changeButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const showSelector = !employeeId || changing === employeeId;
  const report = useQuery(
    attendanceReport(showSelector ? "" : employeeId, month),
  );
  const preview = useQuery({
    ...employeeProfile(employeeId),
    enabled: !showSelector && validEmployee && !report.isSuccess,
  });
  const employee = report.data?.employee ?? preview.data;
  const error = report.error;
  const missing = missingReportEmployee(
    employeeId,
    error instanceof ApiError ? error.status : undefined,
  );

  useEffect(() => {
    if (requestedMonth === null) {
      setFilters(
        (current) => withReportFilter(current, "month", currentMonth),
        {
          replace: true,
        },
      );
    }
  }, [currentMonth, requestedMonth, setFilters]);

  useEffect(() => {
    if (!showSelector && restoreFocus.current) {
      changeButton.current?.focus();
      restoreFocus.current = false;
    }
  }, [employeeId, showSelector]);

  function setFilter(key: "employeeId" | "month", value: string) {
    const next = withReportFilter(filters, key, value);
    if (key === "month" && !value) next.set("month", "");
    setFilters(next);
  }

  function closeSelector() {
    restoreFocus.current = true;
    setFocusSearch(false);
    setChanging(null);
  }

  const monthControl = (
    <label className="attendance-month">
      Reporting month
      <input
        type="month"
        min="1000-01"
        max="9999-12"
        value={month}
        onChange={(event) => setFilter("month", event.target.value)}
      />
      {requestedMonth !== null && requestedMonth !== month && (
        <span role="status">
          Month missing or invalid. Using the current month.
        </span>
      )}
    </label>
  );
  return (
    <section aria-labelledby="reports-title">
      <h1 id="reports-title">Attendance reports</h1>
      <p className="attendance-zone">Sri Lanka time</p>
      {showSelector ? (
        <ReportEmployeeSelector
          monthControl={monthControl}
          employeeId={employeeId}
          focusSearch={focusSearch}
          cancel={employeeId ? closeSelector : undefined}
          select={(id) => {
            closeSelector();
            setFilter("employeeId", id);
          }}
        />
      ) : (
        <div className="report-filters">
          <div className="report-selection">
            {employee && <Avatar employee={employee} />}
            <div className="employee-identity">
              <strong>{employee?.fullName ?? "Selected employee"}</strong>
              {employee && (
                <small>
                  {employee.employeeCode} ·{" "}
                  {employee.active ? "Active" : "Inactive"}
                </small>
              )}
            </div>
            <Button
              ref={changeButton}
              type="button"
              variant="outline"
              onClick={() => {
                setFocusSearch(true);
                setChanging(employeeId);
              }}
            >
              Change employee
            </Button>
          </div>
          {monthControl}
        </div>
      )}
      {!showSelector && report.isEnabled && report.isPending && (
        <p role="status">Loading report…</p>
      )}
      {!showSelector && (missing || error) && (
        <div className="empty-state">
          <h2 role="alert" className="auth-error">
            {missing
              ? "Employee not found."
              : error instanceof ApiError && error.status >= 500
                ? "We couldn’t load attendance. Your selection is saved."
                : error?.message}
          </h2>
          <Button
            type="button"
            variant="default"
            disabled={!missing && (report.isFetching || preview.isFetching)}
            onClick={() => {
              if (missing) {
                setFocusSearch(true);
                setChanging(null);
                setFilter("employeeId", "");
              } else {
                void report.refetch();
              }
            }}
          >
            {missing ? "Choose another employee" : "Retry"}
          </Button>
        </div>
      )}
      {!showSelector && report.isSuccess && report.isFetching && (
        <p role="status">Refreshing attendance…</p>
      )}
      {!showSelector && report.isSuccess && (
        <AttendanceReportResult
          key={`${employeeId}/${month}`}
          report={report.data}
          currentMonth={currentMonth}
          viewCurrentMonth={() => setFilter("month", currentMonth)}
        />
      )}
    </section>
  );
}
