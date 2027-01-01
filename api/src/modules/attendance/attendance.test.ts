import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { User } from "../users/user.js";
import { dayRange, localDate } from "./time.js";
import { WorkSession } from "./work-session.js";

const origin = "http://127.0.0.1:5173";
const password = "isolated test fixture password";
let indexesReady = false;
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
let employeeId: string;
let otherId: string;
let adminCookie: string;
let employeeCookie: string;
let otherCookie: string;
let restrictedCookie: string;

function write(path: string, body: object, session: string) {
  return client
    .post(path)
    .set("Origin", origin)
    .set("X-Hours-CSRF", "1")
    .set("Cookie", session)
    .send(body);
}

function get(path = "/api/me/attendance/today", session = employeeCookie) {
  return client.get(path).set("Cookie", session);
}

function checkIn(session = employeeCookie) {
  return write("/api/me/check-in", {}, session);
}

function checkOut(sessionId: string, session = employeeCookie) {
  return write("/api/me/check-out", { sessionId }, session);
}

async function login(email: string) {
  const result = await client
    .post("/api/auth/login")
    .set("Origin", origin)
    .set("X-Hours-CSRF", "1")
    .send({ email, password });
  expect(result.status).toBe(200);
  return result.headers["set-cookie"][0].split(";")[0] as string;
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { version: "8.0.12" },
    instance: { dbName: "hours_attendance_tests" },
  });
  const uri = mongo.getUri();
  if (!uri.startsWith("mongodb://127.0.0.1:"))
    throw new Error("Test MongoDB must be local.");
  await mongoose.connect(uri);
  await Promise.all([User.init(), WorkSession.init()]);
  const passwordHash = await bcrypt.hash(password, 4);
  const profile = {
    fullName: "Test Employee",
    role: "EMPLOYEE" as const,
    phone: "000",
    department: "Test",
    designation: "Test",
    passwordHash,
  };
  const [employee, other] = await User.create([
    { ...profile, email: "employee@example.test", employeeCode: "E-01" },
    { ...profile, email: "other@example.test", employeeCode: "E-02" },
    {
      ...profile,
      email: "restricted@example.test",
      employeeCode: "E-03",
      mustChangePassword: true,
    },
    {
      fullName: "Test Admin",
      role: "ADMIN",
      email: "admin@example.test",
      passwordHash,
    },
  ]);
  employeeId = employee.id;
  otherId = other.id;
  [employeeCookie, otherCookie, restrictedCookie, adminCookie] =
    await Promise.all([
      login("employee@example.test"),
      login("other@example.test"),
      login("restricted@example.test"),
      login("admin@example.test"),
    ]);
  indexesReady = true;
}, 600_000);

beforeEach(async () => {
  await WorkSession.deleteMany({});
});

afterAll(async () => {
  try {
    await mongoose.disconnect();
  } finally {
    await mongo?.stop();
  }
});

describe("employee attendance", () => {
  it("enforces roles, first-login restrictions, CSRF, and attendance index readiness", async () => {
    expect((await client.get("/api/me/attendance")).status).toBe(401);
    expect((await get(undefined, adminCookie)).body.error.code).toBe(
      "FORBIDDEN",
    );
    expect((await checkIn(adminCookie)).status).toBe(403);
    expect((await get(undefined, restrictedCookie)).body.error.code).toBe(
      "PASSWORD_CHANGE_REQUIRED",
    );
    expect(
      (
        await client
          .post("/api/me/check-in")
          .set("Cookie", employeeCookie)
          .set("Origin", origin)
          .send({})
      ).body.error.code,
    ).toBe("CSRF_REJECTED");
    expect(
      (
        await client
          .post("/api/me/check-out")
          .set("Cookie", employeeCookie)
          .set("Origin", "https://wrong.example.test")
          .set("X-Hours-CSRF", "1")
          .send({ sessionId: otherId })
      ).status,
    ).toBe(403);
    indexesReady = false;
    try {
      expect((await checkIn()).status).toBe(503);
      expect((await client.get("/api/ready")).status).toBe(503);
      expect(
        (await client.get("/api/auth/me").set("Cookie", employeeCookie)).status,
      ).toBe(200);
      expect(await WorkSession.countDocuments()).toBe(0);
    } finally {
      indexesReady = true;
    }
  });

  it("rejects caller-supplied times, owners, invalid IDs and invalid or extra filters", async () => {
    for (const body of [{ employeeId: otherId }, { checkInAt: new Date() }]) {
      expect(
        (await write("/api/me/check-in", body, employeeCookie)).status,
      ).toBe(400);
    }
    for (const body of [
      { sessionId: otherId, checkOutAt: new Date() },
      { sessionId: otherId, employeeId },
      { sessionId: "bad" },
    ]) {
      expect(
        (await write("/api/me/check-out", body, employeeCookie)).status,
      ).toBe(400);
    }
    for (const path of [
      "/api/me/attendance?month=2027-13",
      "/api/me/attendance?month=2027-01&month=2027-02",
      `/api/me/attendance?employeeId=${otherId}`,
      "/api/me/attendance/today?month=2027-01",
    ]) {
      expect((await get(path)).status).toBe(400);
    }
    expect(await WorkSession.countDocuments()).toBe(0);
  });

  it("records two sessions with server timestamps and excludes breaks and open time", async () => {
    expect(
      (await checkOut(new mongoose.Types.ObjectId().toString())).body.error
        .code,
    ).toBe("NO_MATCHING_SESSION");
    const first = await checkIn();
    expect(first.status).toBe(201);
    expect(first.body.activeSession).toEqual(first.body.session);
    expect(Object.keys(first.body.session).sort()).toEqual([
      "checkInAt",
      "checkOutAt",
      "sessionId",
    ]);
    expect(first.body.session.checkOutAt).toBeNull();
    const duplicate = await checkIn();
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("ALREADY_CHECKED_IN");
    expect((await get()).body).toMatchObject({
      completedMs: 0,
      activeSession: first.body.session,
      timeZone: "Asia/Colombo",
    });

    const firstClosed = await checkOut(first.body.session.sessionId);
    expect(firstClosed.status).toBe(200);
    expect(firstClosed.body.activeSession).toBeNull();
    const second = await checkIn();
    expect(second.status).toBe(201);
    const secondClosed = await checkOut(second.body.session.sessionId);
    expect(secondClosed.status).toBe(200);

    const today = await get();
    expect(today.status).toBe(200);
    expect(
      today.body.sessions.map(
        ({ sessionId }: { sessionId: string }) => sessionId,
      ),
    ).toEqual([first.body.session.sessionId, second.body.session.sessionId]);
    const expectedMs = [firstClosed, secondClosed].reduce(
      (sum, { body: { session } }) =>
        sum + Date.parse(session.checkOutAt) - Date.parse(session.checkInAt),
      0,
    );
    expect(today.body).toMatchObject({
      completedMs: expectedMs,
      activeSession: null,
      serverTime: expect.any(String),
    });
    expect((await get("/api/me/attendance")).body.completedMs).toBe(expectedMs);
  });

  it("enforces one open session with a real partial index and one checkout with a conditional write", async () => {
    expect(WorkSession.collection.collectionName).toBe("workSessions");
    expect(await WorkSession.collection.indexes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { employeeId: 1, checkInAt: 1 } }),
        expect.objectContaining({
          name: "one_open_per_employee",
          unique: true,
          partialFilterExpression: { checkOutAt: null },
        }),
      ]),
    );
    const starts = await Promise.all([checkIn(), checkIn()]);
    expect(starts.map(({ status }) => status).sort()).toEqual([201, 409]);
    const oldId = starts.find(({ status }) => status === 201)?.body.session
      .sessionId;
    expect(
      await WorkSession.countDocuments({ employeeId, checkOutAt: null }),
    ).toBe(1);
    expect((await checkIn(otherCookie)).status).toBe(201);
    const finishes = await Promise.all([checkOut(oldId), checkOut(oldId)]);
    expect(finishes.map(({ status }) => status).sort()).toEqual([200, 409]);
    const newer = await checkIn();
    expect(newer.status).toBe(201);
    expect((await checkOut(oldId)).status).toBe(409);
    expect((await get()).body.activeSession.sessionId).toBe(
      newer.body.session.sessionId,
    );
  });

  it("isolates reads and checkouts, clips overlapping completed history, and keeps overnight sessions available", async () => {
    const earlier = await WorkSession.create({
      employeeId,
      checkInAt: new Date("2020-12-31T18:00:00Z"),
      checkOutAt: new Date("2020-12-31T19:00:00Z"),
    });
    const yesterday = new Date(
      dayRange(localDate(new Date())).start.getTime() - 60_000,
    );
    const open = await WorkSession.create({ employeeId, checkInAt: yesterday });
    const future = await WorkSession.create({
      employeeId: otherId,
      checkInAt: new Date(Date.now() + 86_400_000),
    });
    expect((await checkOut(open.id, otherCookie)).body.error.code).toBe(
      "NO_MATCHING_SESSION",
    );
    expect((await checkOut(future.id, otherCookie)).body.error.code).toBe(
      "NO_MATCHING_SESSION",
    );
    const otherHistory = await get(
      "/api/me/attendance?month=2021-01",
      otherCookie,
    );
    expect(JSON.stringify(otherHistory.body)).not.toContain(earlier.id);
    expect(otherHistory.body.activeSession.sessionId).toBe(future.id);

    const january = await get("/api/me/attendance?month=2021-01");
    expect(january.body.days).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ date: "2021-01-01", completedMs: 1_800_000 }),
      ]),
    );
    const today = await get();
    expect(today.body.activeSession).toMatchObject({
      sessionId: open.id,
      checkInAt: yesterday.toISOString(),
    });
    expect(today.body.sessions).toContainEqual({
      sessionId: open.id,
      start: dayRange(today.body.date).start.toISOString(),
      end: null,
      status: "OPEN",
    });
    expect(today.body.completedMs).toBe(0);
    expect((await checkOut(open.id)).status).toBe(200);
    const empty = await get("/api/me/attendance?month=1990-01");
    expect(empty.body).toMatchObject({ days: [], completedMs: 0 });
  });

  it("rejects a deactivated employee and preserves both completed and unfinished sessions", async () => {
    const employee = await User.create({
      fullName: "Test Deactivation",
      role: "EMPLOYEE",
      email: "deactivate@example.test",
      employeeCode: "E-04",
      phone: "000",
      department: "Test",
      designation: "Test",
      passwordHash: await bcrypt.hash(password, 4),
    });
    const session = await login(employee.email);
    const first = await checkIn(session);
    expect((await checkOut(first.body.session.sessionId, session)).status).toBe(
      200,
    );
    const open = await checkIn(session);
    expect(
      (await write(`/api/employees/${employee.id}/deactivate`, {}, adminCookie))
        .status,
    ).toBe(204);
    expect((await get(undefined, session)).status).toBe(401);
    expect((await checkOut(open.body.session.sessionId, session)).status).toBe(
      401,
    );
    const saved = await WorkSession.find({ employeeId: employee.id })
      .sort({ checkInAt: 1, _id: 1 })
      .exec();
    expect(saved.map(({ id }) => id)).toEqual([
      first.body.session.sessionId,
      open.body.session.sessionId,
    ]);
    expect(saved[0].checkOutAt).toBeInstanceOf(Date);
    expect(saved[1].checkOutAt).toBeNull();
  });
});
