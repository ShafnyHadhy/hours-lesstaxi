import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { WorkSession } from "../attendance/work-session.js";
import { User } from "../users/user.js";

const origin = "http://127.0.0.1:5173";
const fixturePassword = "isolated report fixture password";
const client = request(
  createApp(
    undefined,
    {
      config: {
        secret: randomBytes(32).toString("hex"),
        origin,
        secure: false,
        ttlSeconds: 3600,
      },
    },
    () => indexesReady,
  ),
);

let mongo: MongoMemoryServer | undefined;
let indexesReady = false;
let passwordHash: string;
let adminId: string;
let adminCookie: string;
let employeeCookie: string;
let inactiveAdminCookie: string;
let restrictedCookie: string;
let fixtureSequence = 0;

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

const { cases } = JSON.parse(
  readFileSync(
    new URL("../../../../docs/attendance-cases.json", import.meta.url),
    "utf8",
  ),
) as { cases: Fixture[] };

async function employee() {
  fixtureSequence += 1;
  const employeeCode = `REPORT-${fixtureSequence}`;
  return User.create({
    fullName: "Report Employee",
    role: "EMPLOYEE",
    email: `${employeeCode.toLowerCase()}@example.test`,
    employeeCode,
    phone: "000",
    department: "Operations",
    designation: "Dispatcher",
    passwordHash,
  });
}

async function login(email: string) {
  const result = await client
    .post("/api/auth/login")
    .set("Origin", origin)
    .set("X-Hours-CSRF", "1")
    .send({ email, password: fixturePassword });
  expect(result.status).toBe(200);
  return result.headers["set-cookie"][0].split(";")[0] as string;
}

function report(employeeId: string, month: string, cookie = adminCookie) {
  return client
    .get("/api/reports/attendance")
    .query({ employeeId, month })
    .set("Cookie", cookie);
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { version: "8.0.12" },
    instance: { dbName: "hours_report_tests" },
  });
  const uri = mongo.getUri();
  if (!uri.startsWith("mongodb://127.0.0.1:"))
    throw new Error("Test MongoDB must be local.");
  await mongoose.connect(uri);
  await Promise.all([User.init(), WorkSession.init()]);
  indexesReady = true;
  passwordHash = await bcrypt.hash(fixturePassword, 4);
  const [admin, inactiveAdmin, restricted] = await User.create([
    {
      email: "admin@example.test",
      fullName: "Report Admin",
      role: "ADMIN",
      passwordHash,
    },
    {
      email: "inactive-admin@example.test",
      fullName: "Inactive Admin",
      role: "ADMIN",
      passwordHash,
    },
    {
      email: "restricted@example.test",
      fullName: "Restricted Admin",
      role: "ADMIN",
      passwordHash,
      mustChangePassword: true,
    },
  ]);
  const worker = await employee();
  adminId = admin.id;
  [adminCookie, inactiveAdminCookie, restrictedCookie, employeeCookie] =
    await Promise.all([
      login(admin.email),
      login(inactiveAdmin.email),
      login(restricted.email),
      login(worker.email),
    ]);
  await User.updateOne(
    { _id: inactiveAdmin.id },
    { $set: { active: false } },
  ).exec();
}, 600_000);

afterAll(async () => {
  try {
    await mongoose.disconnect();
  } finally {
    await mongo?.stop();
  }
});

describe("monthly admin attendance report", () => {
  it("requires an active admin with completed password replacement and attendance readiness", async () => {
    expect((await client.get("/api/reports/attendance")).status).toBe(401);
    expect(
      (await report(adminId, "2026-12", employeeCookie)).body.error.code,
    ).toBe("FORBIDDEN");
    expect((await report(adminId, "2026-12", inactiveAdminCookie)).status).toBe(
      401,
    );
    expect(
      (await report(adminId, "2026-12", restrictedCookie)).body.error.code,
    ).toBe("PASSWORD_CHANGE_REQUIRED");
    indexesReady = false;
    try {
      expect((await report(adminId, "2026-12")).status).toBe(503);
    } finally {
      indexesReady = true;
    }
  });

  it("validates both filters and hides admin accounts from the employee lookup", async () => {
    const id = new mongoose.Types.ObjectId().toString();
    for (const [employeeId, month] of [
      ["invalid", "2026-12"],
      [id, "2026-00"],
      [id, "2027-13"],
      [id, "0999-12"],
      [id, "10000-01"],
      [id, "2026-2"],
      [id, ""],
    ]) {
      expect((await report(employeeId, month)).status).toBe(400);
    }
    expect(
      (
        await client
          .get("/api/reports/attendance")
          .query({ employeeId: id })
          .set("Cookie", adminCookie)
      ).status,
    ).toBe(400);
    expect(
      (
        await client
          .get("/api/reports/attendance")
          .query({ employeeId: id, month: ["2026-12", "2027-01"] })
          .set("Cookie", adminCookie)
      ).status,
    ).toBe(400);
    expect((await report(id, "2026-12")).body.error.code).toBe(
      "EMPLOYEE_NOT_FOUND",
    );
    expect((await report(adminId, "2026-12")).status).toBe(404);
  });

  it("returns a safe empty report and supports the maximum calendar year", async () => {
    const worker = await employee();
    const result = await report(worker.id, "9999-12");
    expect(result.status).toBe(200);
    expect(result.headers["cache-control"]).toBe("no-store");
    expect(result.body).toEqual({
      employee: {
        id: worker.id,
        fullName: worker.fullName,
        employeeCode: worker.employeeCode,
        department: worker.department,
        designation: worker.designation,
        active: true,
      },
      month: "9999-12",
      timeZone: "Asia/Colombo",
      completedMs: 0,
      days: [],
      incompleteSessions: [],
      summary: { daysWorked: 0, completedSessions: 0, incompleteSessions: 0 },
    });
  });

  it.each(
    cases.filter(
      ({ name }) =>
        name.startsWith("Design example") ||
        name.startsWith("New Year") ||
        name.startsWith("Ends at month") ||
        name.startsWith("Overnight"),
    ),
  )(
    "applies the approved database report fixture $name",
    async ({ employee: owner, month, workSessions, expected }) => {
      const selected = await employee();
      const other = await employee();
      const rows = await WorkSession.insertMany(
        workSessions.map((row) => ({
          employeeId: row.employee === owner ? selected.id : other.id,
          checkInAt: new Date(row.checkInAt),
          checkOutAt: row.checkOutAt ? new Date(row.checkOutAt) : null,
        })),
      );
      const result = await report(selected.id, month);
      expect(result.status).toBe(200);
      const { days, summary, completedMs, incompleteSessions } = result.body;
      expect(
        Object.fromEntries(
          days.map((day: { date: string; completedMs: number }) => [
            day.date,
            day.completedMs,
          ]),
        ),
      ).toEqual(expected.dailyCompletedMs);
      expect(completedMs).toBe(expected.monthCompletedMs);
      expect(
        days.reduce(
          (sum: number, day: { completedMs: number }) => sum + day.completedMs,
          0,
        ),
      ).toBe(completedMs);
      expect(summary.daysWorked).toBe(
        Object.values(expected.dailyCompletedMs).filter((ms) => ms > 0).length,
      );
      expect(summary.incompleteSessions).toBe(
        expected.openSessionsStartedInMonth,
      );
      expect(incompleteSessions).toHaveLength(
        expected.openSessionsStartedInMonth,
      );
      if (incompleteSessions.length)
        expect(incompleteSessions[0]).toMatchObject({
          status: "OPEN",
          checkOutAt: null,
          startedBeforeMonth: false,
        });

      const segments = days.flatMap(
        (day: { sessions: { sessionId: string; status: string }[] }) =>
          day.sessions,
      );
      const completed = segments.filter(
        (segment: { status: string }) => segment.status === "CLOSED",
      );
      expect(summary.completedSessions).toBe(
        new Set(
          completed.map((segment: { sessionId: string }) => segment.sessionId),
        ).size,
      );
      for (const row of rows.filter(
        (row) => row.employeeId.toString() === other.id,
      )) {
        expect(JSON.stringify(result.body)).not.toContain(row.id);
      }
      if (segments.length) {
        const original = rows.find((row) => row.id === segments[0].sessionId)!;
        expect(segments[0]).toMatchObject({
          checkInAt: original.checkInAt.toISOString(),
          checkOutAt: original.checkOutAt?.toISOString() ?? null,
        });
        expect(segments[0]).not.toHaveProperty("employeeId");
        expect(segments[0]).not.toHaveProperty("createdAt");
      }
    },
  );

  it("counts a 50-hour session once and keeps its original times distinct from allocated day clips", async () => {
    const selected = await employee();
    const original = await WorkSession.create({
      employeeId: selected.id,
      checkInAt: "2026-12-31T20:30:00.000Z",
      checkOutAt: "2027-01-02T22:30:00.000Z",
    });
    const { body } = await report(selected.id, "2027-01");
    expect(body.summary).toEqual({
      daysWorked: 3,
      completedSessions: 1,
      incompleteSessions: 0,
    });
    expect(body.completedMs).toBe(50 * 3_600_000);
    expect(
      body.days.map((day: { completedMs: number }) => day.completedMs),
    ).toEqual([22, 24, 4].map((hours) => hours * 3_600_000));
    expect(body.days[1].sessions[0]).toEqual({
      sessionId: original.id,
      status: "CLOSED",
      checkInAt: "2026-12-31T20:30:00.000Z",
      checkOutAt: "2027-01-02T22:30:00.000Z",
      start: "2027-01-01T18:30:00.000Z",
      end: "2027-01-02T18:30:00.000Z",
      completedMs: 24 * 3_600_000,
    });
  });

  it("keeps historical work and pre-month unclosed sessions visible after real employee deactivation", async () => {
    const selected = await employee();
    await WorkSession.create({
      employeeId: selected.id,
      checkInAt: "2026-12-01T04:00:00Z",
      checkOutAt: "2026-12-01T05:00:00Z",
    });
    const open = await WorkSession.create({
      employeeId: selected.id,
      checkInAt: "2026-12-31T16:00:00Z",
    });
    const deactivated = await client
      .post(`/api/employees/${selected.id}/deactivate`)
      .set("Origin", origin)
      .set("X-Hours-CSRF", "1")
      .set("Cookie", adminCookie)
      .send({});
    expect(deactivated.status).toBe(204);
    const december = (await report(selected.id, "2026-12")).body;
    expect(december.employee.active).toBe(false);
    expect(december.completedMs).toBe(3_600_000);
    expect(december.days.at(-1).sessions[0]).toMatchObject({
      sessionId: open.id,
      status: "UNCLOSED",
      end: null,
      checkOutAt: null,
      completedMs: 0,
    });
    const january = (await report(selected.id, "2027-01")).body;
    expect(january).toMatchObject({
      completedMs: 0,
      days: [],
      incompleteSessions: [
        {
          sessionId: open.id,
          checkOutAt: null,
          status: "UNCLOSED",
          startedBeforeMonth: true,
        },
      ],
      summary: { daysWorked: 0, completedSessions: 0, incompleteSessions: 1 },
    });
    expect(
      (await report(selected.id, "2026-11")).body.incompleteSessions,
    ).toEqual([]);
    expect(
      (await WorkSession.findById(open.id).orFail()).checkOutAt,
    ).toBeNull();
  });

  it("counts a zero-length record at the month start without counting a day worked", async () => {
    const selected = await employee();
    await WorkSession.create({
      employeeId: selected.id,
      checkInAt: "2026-11-30T18:30:00.000Z",
      checkOutAt: "2026-11-30T18:30:00.000Z",
    });
    const result = await report(selected.id, "2026-12");
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      completedMs: 0,
      days: [{ date: "2026-12-01", completedMs: 0 }],
      summary: { daysWorked: 0, completedSessions: 1, incompleteSessions: 0 },
    });
  });
});
