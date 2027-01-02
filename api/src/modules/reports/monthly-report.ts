import {
  completedDuration,
  summarizeAttendance,
  type TimeRange,
} from "../attendance/time.js";
import type { publicSession } from "../attendance/read-sessions.js";

type Session = ReturnType<typeof publicSession>;

export function monthlyReport(
  sessions: Session[],
  range: TimeRange,
  active: boolean,
) {
  const attendance = summarizeAttendance(sessions, range);
  const originalById = new Map(
    sessions.map((session) => [session.sessionId, session]),
  );
  const completedIds = new Set<string>();
  const incompleteStatus = active ? "OPEN" : "UNCLOSED";
  const days = attendance.days.map((day) => ({
    ...day,
    sessions: day.sessions.map((segment) => {
      // The calculator creates segments only from the input sessions.
      const original = originalById.get(segment.sessionId)!;
      if (segment.status === "CLOSED") completedIds.add(segment.sessionId);
      return {
        ...segment,
        status: segment.status === "OPEN" ? incompleteStatus : segment.status,
        checkInAt: original.checkInAt,
        checkOutAt: original.checkOutAt,
        completedMs:
          completedDuration({
            checkInAt: segment.start,
            checkOutAt: segment.end,
          }) ?? 0,
      } as const;
    }),
  }));

  const incompleteSessions = sessions
    .filter(
      (session) => session.checkOutAt === null && session.checkInAt < range.end,
    )
    .map(
      ({ sessionId, checkInAt }) =>
        ({
          sessionId,
          checkInAt,
          checkOutAt: null,
          status: incompleteStatus,
          startedBeforeMonth: checkInAt < range.start,
        }) as const,
    );

  return {
    completedMs: attendance.completedMs,
    days,
    incompleteSessions,
    summary: {
      daysWorked: days.filter((day) => day.completedMs > 0).length,
      completedSessions: completedIds.size,
      incompleteSessions: incompleteSessions.length,
    },
  };
}
