import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  completedDuration,
  dayRange,
  localDate,
  monthRange,
  sessionOverlap,
  summarizeAttendance,
  timeZone,
} from "./time.js";

type Fixture = {
  name: string;
  employee: string;
  month: string;
  workSessions: {
    employee: string;
    checkInAt: string;
    checkOutAt: string | null;
  }[];
  expected: {
    dailyCompletedMs: Record<string, number>;
    monthCompletedMs: number;
    openSessionsStartedInMonth: number;
  };
};

const fixtures = JSON.parse(
  readFileSync(
    new URL("../../../../docs/attendance-cases.json", import.meta.url),
    "utf8",
  ),
) as { timeZone: string; cases: Fixture[] };

function session(checkInAt: string, checkOutAt: string | null) {
  return {
    sessionId: "test-session",
    checkInAt: new Date(checkInAt),
    checkOutAt: checkOutAt ? new Date(checkOutAt) : null,
  };
}

describe("Colombo attendance calendar", () => {
  it("finds local midnight and New Year boundaries", () => {
    expect(timeZone).toBe(fixtures.timeZone);
    const range = dayRange("2027-01-01");
    expect(range.start.toISOString()).toBe("2026-12-31T18:30:00.000Z");
    expect(range.end.toISOString()).toBe("2027-01-01T18:30:00.000Z");
    expect(localDate(new Date(range.start.getTime() - 1))).toBe("2026-12-31");
    expect(localDate(range.start)).toBe("2027-01-01");
    expect(monthRange("2026-12").end).toEqual(range.start);
    expect(() => monthRange("2027-13")).toThrow(RangeError);
  });

  it("returns millisecond durations and rejects unfinished or invalid intervals", () => {
    expect(
      completedDuration(
        session("2027-01-01T04:00:00.100Z", "2027-01-01T04:00:00.677Z"),
      ),
    ).toBe(577);
    expect(completedDuration(session("2027-01-01T04:00:00Z", null))).toBeNull();
    expect(
      completedDuration(
        session("2027-01-01T04:00:00Z", "2027-01-01T03:59:59Z"),
      ),
    ).toBeNull();
    expect(
      completedDuration(session("invalid", "2027-01-01T04:00:00Z")),
    ).toBeNull();
  });

  it("splits a single 50-hour session over three local days", () => {
    const long = session("2026-12-31T20:30:00Z", "2027-01-02T22:30:00Z");
    const buckets = summarizeAttendance([long], monthRange("2027-01"));
    expect(
      buckets.days.map(({ date, completedMs }) => [
        date,
        completedMs / 3_600_000,
      ]),
    ).toEqual([
      ["2027-01-01", 22],
      ["2027-01-02", 24],
      ["2027-01-03", 4],
    ]);
    expect(buckets.completedMs).toBe(50 * 3_600_000);
    expect(
      buckets.days.every((day) => day.sessions[0].sessionId === long.sessionId),
    ).toBe(true);
  });

  it("excludes an exact previous-day checkout and retains a zero-length session at the day's start", () => {
    const range = dayRange("2027-01-01");
    const previous = session("2026-12-31T17:30:00Z", range.start.toISOString());
    expect(sessionOverlap(previous, range)).toBeNull();
    const zero = session(range.start.toISOString(), range.start.toISOString());
    expect(summarizeAttendance([zero], range)).toMatchObject({
      days: [{ completedMs: 0 }],
      completedMs: 0,
    });
  });

  it.each(fixtures.cases)(
    "matches the approved example $name",
    ({ month, employee, workSessions, expected }) => {
      const sessions = workSessions
        .filter((row) => row.employee === employee)
        .map((row, index) => ({
          ...session(row.checkInAt, row.checkOutAt),
          sessionId: String(index),
        }));
      const result = summarizeAttendance(sessions, monthRange(month));
      expect(
        Object.fromEntries(
          result.days.map((day) => [day.date, day.completedMs]),
        ),
      ).toEqual(expected.dailyCompletedMs);
      expect(result.completedMs).toBe(expected.monthCompletedMs);
      expect(
        result.days
          .flatMap((day) => day.sessions)
          .filter((entry) => entry.status === "OPEN"),
      ).toHaveLength(expected.openSessionsStartedInMonth);
    },
  );
});
