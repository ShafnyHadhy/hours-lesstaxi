import { Temporal } from "@js-temporal/polyfill";

export const timeZone = "Asia/Colombo";

export type TimeRange = { start: Date; end: Date };
export type SessionInterval = { checkInAt: Date; checkOutAt: Date | null };
type IdentifiedSession = SessionInterval & { sessionId: string };

export type DaySession = {
  sessionId: string;
  start: Date;
  end: Date | null;
  status: "OPEN" | "CLOSED";
};

export type AttendanceDay = {
  date: string;
  completedMs: number;
  sessions: DaySession[];
};

export function localDate(instant: Date): string {
  return Temporal.Instant.fromEpochMilliseconds(instant.getTime())
    .toZonedDateTimeISO(timeZone)
    .toPlainDate()
    .toString();
}

function startOfDay(date: Temporal.PlainDate): Date {
  return new Date(date.toZonedDateTime(timeZone).epochMilliseconds);
}

export function dayRange(date: string): TimeRange {
  const day = Temporal.PlainDate.from(date);
  return { start: startOfDay(day), end: startOfDay(day.add({ days: 1 })) };
}

export function monthRange(month: string): TimeRange {
  const first = Temporal.PlainDate.from(`${month}-01`);
  return {
    start: startOfDay(first),
    end: startOfDay(first.add({ months: 1 })),
  };
}

export function completedDuration({
  checkInAt,
  checkOutAt,
}: SessionInterval): number | null {
  if (!checkOutAt) return null;
  const duration = checkOutAt.getTime() - checkInAt.getTime();
  return Number.isFinite(duration) && duration >= 0 ? duration : null;
}

export function sessionOverlap(
  session: SessionInterval,
  range: TimeRange,
): TimeRange | null {
  const duration = completedDuration(session);
  if (duration === null || !session.checkOutAt || !(range.start < range.end))
    return null;
  if (duration === 0) {
    return session.checkInAt >= range.start && session.checkInAt < range.end
      ? { start: session.checkInAt, end: session.checkOutAt }
      : null;
  }

  const start = new Date(
    Math.max(session.checkInAt.getTime(), range.start.getTime()),
  );
  const end = new Date(
    Math.min(session.checkOutAt.getTime(), range.end.getTime()),
  );
  return start < end ? { start, end } : null;
}

export function summarizeAttendance(
  sessions: IdentifiedSession[],
  range: TimeRange,
) {
  const days = new Map<string, AttendanceDay>();
  let completedMs = 0;

  function addSession(date: string, segment: DaySession) {
    const day = days.get(date) ?? { date, completedMs: 0, sessions: [] };
    const duration = segment.end
      ? segment.end.getTime() - segment.start.getTime()
      : 0;
    day.sessions.push(segment);
    day.completedMs += duration;
    completedMs += duration;
    days.set(date, day);
  }

  for (const session of sessions) {
    const { checkInAt, checkOutAt, sessionId } = session;
    if (checkOutAt === null) {
      if (checkInAt >= range.start && checkInAt < range.end) {
        addSession(localDate(checkInAt), {
          sessionId,
          start: checkInAt,
          end: null,
          status: "OPEN",
        });
      }
      continue;
    }

    const overlap = sessionOverlap(session, range);
    if (!overlap) continue;
    let start = overlap.start;
    do {
      const date = localDate(start);
      const end = new Date(
        Math.min(dayRange(date).end.getTime(), overlap.end.getTime()),
      );
      addSession(date, { sessionId, start, end, status: "CLOSED" });
      start = end;
    } while (start < overlap.end);
  }

  return {
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    completedMs,
  };
}
