import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import request, { type Response } from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { User } from "../users/user.js";

const origin = "http://127.0.0.1:5173";
const fixturePassword = "isolated test fixture password";
const replacement = "replacement test fixture password";
const client = request(
  createApp(undefined, {
    config: {
      secret: randomBytes(32).toString("hex"),
      origin,
      secure: false,
      ttlSeconds: 3600,
    },
  }),
);

const base = {
  employeeCode: "E-001",
  fullName: "Avery. Morgan",
  email: "avery@example.test",
  phone: "+94 700 000 001",
  department: "Operations",
  designation: "Dispatcher",
};
let mongo: MongoMemoryServer | undefined;
let adminId: string;
let adminCookie: string;
let employeeCookie: string;
let restrictedCookie: string;

function cookie(response: Response) {
  expect(response.headers["set-cookie"]).toHaveLength(1);
  return response.headers["set-cookie"][0].split(";")[0] as string;
}

function login(email: string, password = fixturePassword) {
  return client
    .post("/api/auth/login")
    .set("Origin", origin)
    .set("X-Hours-CSRF", "1")
    .send({ email, password });
}

function write(
  method: "post" | "patch",
  path: string,
  body: object,
  session = adminCookie,
) {
  return client[method](path)
    .set("Cookie", session)
    .set("Origin", origin)
    .set("X-Hours-CSRF", "1")
    .send(body);
}

function create(details: Partial<typeof base> = {}) {
  return write("post", "/api/employees", { ...base, ...details });
}

function read(path = "/api/employees", session = adminCookie) {
  return client.get(path).set("Cookie", session);
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { version: "8.0.12" },
    instance: { dbName: "hours_employee_tests" },
  });
  const uri = mongo.getUri();
  if (!uri.startsWith("mongodb://127.0.0.1:"))
    throw new Error("Test MongoDB must be local.");
  await mongoose.connect(uri);
  await User.init();
  const passwordHash = await bcrypt.hash(fixturePassword, 4);
  const [admin] = await User.create([
    {
      email: "admin@example.test",
      fullName: "Test Admin",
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
    {
      ...base,
      employeeCode: "REG",
      email: "regular@example.test",
      fullName: "Regular Employee",
      role: "EMPLOYEE",
      passwordHash,
    },
  ]);
  adminId = admin.id;
  adminCookie = cookie(await login("admin@example.test"));
  employeeCookie = cookie(await login("regular@example.test"));
  restrictedCookie = cookie(await login("restricted@example.test"));
}, 600_000);

afterAll(async () => {
  try {
    await mongoose.disconnect();
  } finally {
    await mongo?.stop();
  }
});

describe("employee management", () => {
  it("requires an active unrestricted admin and the existing CSRF checks", async () => {
    expect((await client.get("/api/employees")).status).toBe(401);
    expect((await read(undefined, employeeCookie)).body.error.code).toBe(
      "FORBIDDEN",
    );
    expect(
      (await write("post", "/api/employees", base, employeeCookie)).status,
    ).toBe(403);
    expect((await read(undefined, restrictedCookie)).body.error.code).toBe(
      "PASSWORD_CHANGE_REQUIRED",
    );
    expect(
      (
        await client
          .post("/api/employees")
          .set("Cookie", adminCookie)
          .set("Origin", origin)
          .send(base)
      ).body.error.code,
    ).toBe("CSRF_REJECTED");
    expect(
      (
        await client
          .patch(`/api/employees/${adminId}`)
          .set("Cookie", adminCookie)
          .set("Origin", "https://other.example.test")
          .set("X-Hours-CSRF", "1")
          .send({ fullName: "Other" })
      ).status,
    ).toBe(403);
  });

  it("creates an employee, stores a hash, and requires replacement on first login", async () => {
    const response = await create({
      employeeCode: " e-001 ",
      email: " AVERY@EXAMPLE.TEST ",
      fullName: " Avery. Morgan ",
    });
    expect(response.status).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body).toEqual({
      employee: { ...base, id: expect.any(String), active: true },
      temporaryPassword: expect.stringMatching(/^[\w-]{32}$/),
    });

    const { employee, temporaryPassword } = response.body;
    const stored = await User.findById(employee.id)
      .select("+passwordHash")
      .orFail();
    expect(stored).toMatchObject({
      role: "EMPLOYEE",
      active: true,
      mustChangePassword: true,
      sessionVersion: 0,
    });
    expect(stored.passwordHash).not.toBe(temporaryPassword);
    expect(bcrypt.getRounds(stored.passwordHash)).toBe(12);
    expect(await bcrypt.compare(temporaryPassword, stored.passwordHash)).toBe(
      true,
    );
    const firstLogin = await login(base.email, temporaryPassword);
    expect(firstLogin.body.mustChangePassword).toBe(true);
    const firstCookie = cookie(firstLogin);
    expect((await read(undefined, firstCookie)).body.error.code).toBe(
      "PASSWORD_CHANGE_REQUIRED",
    );
    const changed = await write(
      "post",
      "/api/auth/change-password",
      { currentPassword: temporaryPassword, newPassword: replacement },
      firstCookie,
    );
    expect(changed.status).toBe(200);
    expect(changed.body.mustChangePassword).toBe(false);
    expect((await read("/api/auth/me", firstCookie)).status).toBe(401);
    expect((await read("/api/auth/me", cookie(changed))).status).toBe(200);
    expect((await read(`/api/employees/${employee.id}`)).body).toEqual(
      employee,
    );
  }, 20_000);

  it("rejects conflicting normalized email and code with safe errors", async () => {
    const regular = await User.findOne({
      email: "regular@example.test",
    }).orFail();
    const duplicateEmail = await create({
      email: " ADMIN@EXAMPLE.TEST ",
      employeeCode: "SPARE",
    });
    expect(duplicateEmail.status).toBe(409);
    expect(duplicateEmail.body.error.code).toBe("DUPLICATE_EMAIL");
    const duplicateCode = await create({
      email: "other@example.test",
      employeeCode: " reg ",
    });
    expect(duplicateCode.status).toBe(409);
    expect(duplicateCode.body.error.code).toBe("DUPLICATE_EMPLOYEE_CODE");
    expect(regular.employeeCode).toBe("REG");
  }, 20_000);

  it("rejects invalid creation and list input", async () => {
    expect((await create({ email: "bad", designation: " " })).status).toBe(400);
    expect(
      (await write("post", "/api/employees", { ...base, role: "ADMIN" }))
        .status,
    ).toBe(400);
    for (const query of [
      "page=0",
      "limit=101",
      "page=1&page=2",
      "status=unknown",
      `search=${"a".repeat(121)}`,
    ]) {
      expect((await read(`/api/employees?${query}`)).status).toBe(400);
    }
  });

  it("lists employees with literal case-insensitive search, status and stable pagination", async () => {
    const passwordHash = await bcrypt.hash(fixturePassword, 4);
    await User.create([
      {
        ...base,
        email: "list1@example.test",
        employeeCode: "L1",
        fullName: "Search.[ Team",
        role: "EMPLOYEE",
        passwordHash,
      },
      {
        ...base,
        email: "list2@example.test",
        employeeCode: "L2",
        fullName: "Search.[ Team",
        role: "EMPLOYEE",
        passwordHash,
        active: false,
      },
      {
        ...base,
        email: "list3@example.test",
        employeeCode: "L3",
        fullName: "SearchX Team",
        role: "EMPLOYEE",
        passwordHash,
      },
    ]);
    const search = "/api/employees?search=search.%5B&limit=1";
    const first = await read(search);
    const second = await read(search + "&page=2");
    expect(first.body.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
    });
    expect(first.body.employees[0].employeeCode).toBe("L1");
    expect(second.body.employees[0].employeeCode).toBe("L2");
    expect(
      (await read(search + "&status=inactive")).body.employees[0].employeeCode,
    ).toBe("L2");
    const all = await read("/api/employees?limit=100");
    expect(
      all.body.employees.map(({ id }: { id: string }) => id),
    ).not.toContain(adminId);
    expect(
      all.body.employees.every(
        (entry: object) =>
          !("passwordHash" in entry) && !("sessionVersion" in entry),
      ),
    ).toBe(true);
  });

  it("reads and edits an employee without exposing admin records or accepting forbidden fields", async () => {
    const regular = await User.findOne({
      email: "regular@example.test",
    }).orFail();
    const path = `/api/employees/${regular.id}`;
    expect((await read("/api/employees/invalid")).status).toBe(400);
    expect(
      (await read(`/api/employees/${new mongoose.Types.ObjectId()}`)).status,
    ).toBe(404);
    expect((await read(`/api/employees/${adminId}`)).status).toBe(404);
    expect((await read(path)).body).toEqual({
      id: regular.id,
      email: regular.email,
      fullName: regular.fullName,
      active: true,
      employeeCode: "REG",
      department: base.department,
      designation: base.designation,
      phone: base.phone,
    });
    const updated = await write("patch", path, {
      fullName: " Updated Name ",
      department: " Scheduling ",
      email: " NEW@EXAMPLE.TEST ",
    });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      id: regular.id,
      fullName: "Updated Name",
      department: "Scheduling",
      email: "new@example.test",
      employeeCode: "REG",
    });
    expect(
      (await write("patch", path, { email: " ADMIN@EXAMPLE.TEST " })).body.error
        .code,
    ).toBe("DUPLICATE_EMAIL");
    for (const fields of [
      { employeeCode: "OTHER" },
      { role: "ADMIN" },
      { active: false },
      { passwordHash: "hash" },
      { sessionVersion: 1 },
      { mustChangePassword: true },
      {},
    ]) {
      expect((await write("patch", path, fields)).status).toBe(400);
    }
    expect(
      (await write("patch", `/api/employees/${adminId}`, { fullName: "Other" }))
        .status,
    ).toBe(404);
  });

  it("deactivates atomically, preserves the record, and rejects future authentication", async () => {
    const user = await User.create({
      ...base,
      employeeCode: "DEACTIVATE",
      email: "deactivate@example.test",
      role: "EMPLOYEE",
      passwordHash: await bcrypt.hash(fixturePassword, 4),
    });
    const path = `/api/employees/${user.id}`;
    const session = cookie(await login(user.email));
    expect((await read("/api/auth/me", session)).status).toBe(200);

    const results = await Promise.all([
      write("post", path + "/deactivate", {}),
      write("post", path + "/deactivate", {}),
    ]);
    expect(results.map(({ status }) => status)).toEqual([204, 204]);
    const inactive = await User.findById(user.id).orFail();
    expect(inactive).toMatchObject({
      active: false,
      sessionVersion: user.sessionVersion + 1,
    });
    expect((await read(path)).body.active).toBe(false);
    expect(
      (await write("patch", path, { fullName: "Read only" })).body.error.code,
    ).toBe("EMPLOYEE_INACTIVE");
    expect(
      (await write("post", `/api/employees/${adminId}/deactivate`, {})).status,
    ).toBe(404);
    expect((await read("/api/auth/me", session)).status).toBe(401);
    expect((await login(user.email)).body.error.code).toBe(
      "INVALID_CREDENTIALS",
    );
  });
});
