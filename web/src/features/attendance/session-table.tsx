import type { DaySession } from "./api";
import { completedTime, formatTime, formatDate } from "./format";
type Row = Omit<DaySession, "status"> & {
  status: DaySession["status"] | "UNCLOSED";
  checkInAt?: string;
  checkOutAt?: string | null;
  completedMs?: number;
};

export function SessionTable({
  sessions,
  timeZone,
  date,
}: {
  sessions: Row[];
  timeZone: string;
  date: string;
}) {
  const localDay = new Intl.DateTimeFormat("sv-SE", { timeZone });
  return (
    <div className="session-list">
      <table aria-label={`Sessions on ${formatDate(date)}`}>
        <thead>
          <tr>
            <th scope="col">Check-in</th>
            <th scope="col">Check-out</th>
            <th scope="col">Duration</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((row) => {
            const start = row.checkInAt ?? row.start,
              end = row.checkOutAt ?? row.end;
            const crossing =
              localDay.format(new Date(start)) !== date ||
              Boolean(end && localDay.format(new Date(end)) !== date);
            const allocated =
              end && row.end && (start !== row.start || end !== row.end);
            return (
              <tr key={row.sessionId}>
                <td>
                  <time dateTime={start}>
                    {formatTime(start, timeZone, crossing)}
                  </time>
                  {allocated && (
                    <small>From {formatTime(row.start, timeZone, true)}</small>
                  )}
                </td>
                <td>
                  {end ? (
                    <time dateTime={end}>
                      {formatTime(end, timeZone, crossing)}
                    </time>
                  ) : (
                    "—"
                  )}
                  {allocated && row.end && (
                    <small>Until {formatTime(row.end, timeZone, true)}</small>
                  )}
                </td>
                <td>
                  {row.end ? (
                    <>
                      <strong>
                        {completedTime(
                          row.completedMs ??
                            Date.parse(row.end) - Date.parse(row.start),
                        )}
                      </strong>
                      {allocated && <small>Allocated to this day</small>}
                    </>
                  ) : (
                    <strong className="session-open">
                      {row.status === "UNCLOSED" ? "Unclosed" : "In progress"}
                    </strong>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
