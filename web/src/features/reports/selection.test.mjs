import { deepStrictEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import {
  currentReportingMonth,
  resolveReportingMonth,
  missingReportEmployee,
  withReportFilter,
} from "./selection.ts";

const employeeId = "0123456789abcdef01234567";

test("missing employee recovery clears only the employee and retains the reporting month", () => {
  const filters = new URLSearchParams({ employeeId, month: "2027-01" });
  equal(missingReportEmployee(employeeId, 404), true);
  deepStrictEqual(
    [...withReportFilter(filters, "employeeId", "")],
    [["month", "2027-01"]],
  );
  equal(filters.get("employeeId"), employeeId);
});

test("only missing or malformed employee selections need replacement", () => {
  equal(missingReportEmployee(employeeId, 503), false);
  equal(missingReportEmployee("invalid"), true);
  equal(missingReportEmployee(""), false);
});

test("report month uses the current Asia/Colombo month, including its UTC boundary", () => {
  equal(currentReportingMonth(new Date("2026-12-31T18:29:59.000Z")), "2026-12");
  equal(currentReportingMonth(new Date("2026-12-31T18:30:00.000Z")), "2027-01");
});

test("missing, cleared or invalid month uses the Colombo month before selecting an employee", () => {
  const current = currentReportingMonth(new Date("2026-12-31T18:30:00Z"));
  for (const input of [null, "", "2026-13", "2026-1", "0000-01"])
    equal(resolveReportingMonth(input, current), "2027-01");
});
test("switching employees preserves an explicit historical month across reload", () => {
  const initial = new URLSearchParams({ employeeId, month: "2026-09" });
  const next = withReportFilter(
    initial,
    "employeeId",
    "0123456789abcdef12345678",
  );
  equal(
    resolveReportingMonth(
      new URLSearchParams(next.toString()).get("month"),
      "2027-01",
    ),
    "2026-09",
  );
});
