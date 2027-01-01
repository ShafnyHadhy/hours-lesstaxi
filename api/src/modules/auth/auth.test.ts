import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import request, { type Response } from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import type { UserStore, UserWithPassword } from "../users/user.js";
import { authenticate, requireRole } from "./middleware.js";
import { loginAttemptLimit } from "./routes.js";
import { cookieName, createSessions } from "./session.js";

const config = {
  secret: randomBytes(32).toString("hex"),
  origin: "http://127.0.0.1:5173",
  ttlSeconds: 600,
  secure: true,
};
const password = "Temporary fixture password";
const replacement = "Different fixture password";
let hash: string;

beforeAll(async () => {
  hash = await bcrypt.hash(password, 4);
});

function account(
  id: number,
  overrides: Partial<UserWithPassword>,
): UserWithPassword {
  return {
    id: String(id).padStart(24, "0"),
    email: "employee@example.test",
    fullName: "Example Employee",
    role: "EMPLOYEE",
    active: true,
    passwordHash: hash,
    mustChangePassword: false,
    sessionVersion: 0,
    ...overrides,
  };
}

function fixture() {
  const admin = account(1, {
    role: "ADMIN",
    email: "admin@example.test",
    fullName: "Example Admin",
  });
  const employee = account(2, { mustChangePassword: true });
  const inactive = account(3, {
    email: "inactive@example.test",
    active: false,
  });
  const accounts = [admin, employee, inactive];
  const store: UserStore = {
    async byEmail(email) {
      return accounts.find((user) => user.email === email) ?? null;
    },
    async byId(id) {
      return accounts.find((user) => user.id === id) ?? null;
    },
    async passwordById(id) {
      return this.byId(id) as Promise<UserWithPassword | null>;
    },
    async changePassword(user, passwordHash) {
      const current = accounts.find(({ id }) => id === user.id);
      if (!current?.active || current.sessionVersion !== user.sessionVersion)
        return null;
      current.passwordHash = passwordHash;
      current.mustChangePassword = false;
      current.sessionVersion += 1;
      return { ...current };
    },
    async revoke(user) {
      const current = accounts.find(({ id }) => id === user.id);
      if (current?.active && current.sessionVersion === user.sessionVersion)
        current.sessionVersion += 1;
    },
  };
  // Return snapshots as real Mongoose reads do, including for concurrent requests.
  const snapshotStore: UserStore = {
    ...store,
    async byId(id) {
      const user = await store.byId(id);
      return user && { ...user };
    },
    async passwordById(id) {
      const user = await store.passwordById(id);
      return user && { ...user };
    },
  };
  let available = true;
  const isReady = () => available;
  const app = express();
  const auth = authenticate(snapshotStore, createSessions(config), isReady);
  app.get(
    "/api/test/admin",
    cookieParser(),
    auth,
    requireRole("ADMIN"),
    (_req, res) => res.sendStatus(204),
  );
  app.get(
    "/api/test/employee",
    cookieParser(),
    auth,
    requireRole("EMPLOYEE"),
    (_req, res) => res.sendStatus(204),
  );
  app.use(createApp(isReady, { config, store: snapshotStore }));
  const client = request(app);

  function post(route: string, data: object, cookie?: string) {
    const call = client
      .post(`/api/auth/${route}`)
      .set("Origin", config.origin)
      .set("X-Hours-CSRF", "1")
      .send(data);
    return cookie ? call.set("Cookie", cookie) : call;
  }

  return {
    client,
    admin,
    employee,
    post,
    unavailable() {
      available = false;
    },
    login: (email = employee.email, value = password) =>
      post("login", { email, password: value }),
    change: (
      cookie: string,
      currentPassword = password,
      newPassword = replacement,
    ) => post("change-password", { currentPassword, newPassword }, cookie),
    me: (cookie: string) => client.get("/api/auth/me").set("Cookie", cookie),
  };
}

function cookieOf(response: Response): string {
  expect(response.headers["set-cookie"]).toHaveLength(1);
  return response.headers["set-cookie"][0].split(";")[0];
}

describe("authentication", () => {
  it("signs in an admin with normalized email and exposes only public user fields", async () => {
    const { login, admin, me, client } = fixture();
    const response = await login(" ADMIN@EXAMPLE.TEST ");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
      role: "ADMIN",
      mustChangePassword: false,
    });
    const cookie = cookieOf(response);
    expect(response.headers["set-cookie"][0]).toMatch(
      /Max-Age=600; Path=\/api; Expires=.+; HttpOnly; Secure; SameSite=Lax/,
    );
    expect(response.headers["set-cookie"][0]).not.toContain("Domain=");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect((await me(cookie)).body).toEqual(response.body);
    expect(
      (await client.get("/api/test/admin").set("Cookie", cookie)).status,
    ).toBe(204);
  });

  it("signs in a temporary-password employee and blocks their protected routes", async () => {
    const { login, client, me } = fixture();
    const response = await login();
    expect(response.status).toBe(200);
    const cookie = cookieOf(response);
    expect((await me(cookie)).body).toMatchObject({
      role: "EMPLOYEE",
      mustChangePassword: true,
    });
    const denied = await client.get("/api/test/employee").set("Cookie", cookie);
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
  });

  it("returns the same error for bad passwords, unknown users and inactive accounts", async () => {
    const { login } = fixture();
    const responses = await Promise.all([
      login("employee@example.test", "wrong"),
      login("unknown@example.test"),
      login("inactive@example.test"),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Invalid email or password.",
        },
      });
      expect(response.headers["set-cookie"]).toBeUndefined();
    }
  });

  it("rejects missing, invalid, expired and wrong-algorithm JWTs", async () => {
    const { me, client, employee } = fixture();
    const sign = (algorithm: "HS256" | "HS384", expiresIn: number) =>
      jwt.sign({ version: 0 }, config.secret, {
        subject: employee.id,
        audience: "hours-web",
        issuer: "hours-api",
        algorithm,
        expiresIn,
      });
    expect((await client.get("/api/auth/me")).status).toBe(401);
    expect((await client.get("/api/test/admin")).status).toBe(401);
    for (const token of ["invalid", sign("HS256", -1), sign("HS384", 600)]) {
      expect((await me(`${cookieName}=${token}`)).status).toBe(401);
    }
  });

  it("uses the current database role and active state", async () => {
    const { login, employee, client, me } = fixture();
    employee.mustChangePassword = false;
    const cookie = cookieOf(await login());
    const denied = await client.get("/api/test/admin").set("Cookie", cookie);
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("FORBIDDEN");
    employee.role = "ADMIN";
    expect(
      (await client.get("/api/test/admin").set("Cookie", cookie)).status,
    ).toBe(204);
    employee.active = false;
    expect((await me(cookie)).status).toBe(401);
  });

  it("rejects missing or wrong Origin and CSRF header, and requires JSON", async () => {
    const { client } = fixture();
    const payload = { email: "admin@example.test", password };
    const validOrigin = config.origin;
    expect(
      (
        await client
          .post("/api/auth/login")
          .set("X-Hours-CSRF", "1")
          .send(payload)
      ).status,
    ).toBe(403);
    expect(
      (
        await client
          .post("/api/auth/login")
          .set("Origin", validOrigin)
          .send(payload)
      ).status,
    ).toBe(403);
    expect(
      (
        await client
          .post("/api/auth/login")
          .set("Origin", validOrigin)
          .set("X-Hours-CSRF", "invalid")
          .send(payload)
      ).status,
    ).toBe(403);
    expect(
      (
        await client
          .post("/api/auth/login")
          .set("Origin", "https://other.example.test")
          .set("X-Hours-CSRF", "1")
          .send(payload)
      ).status,
    ).toBe(403);
    expect(
      (
        await client
          .post("/api/auth/login")
          .set("Origin", validOrigin)
          .set("X-Hours-CSRF", "1")
          .type("text")
          .send("invalid")
      ).status,
    ).toBe(415);
  });

  it("validates current password, reuse, minimum length and bcrypt's byte limit", async () => {
    const { login, change } = fixture();
    const cookie = cookieOf(await login());
    expect((await change(cookie, "wrong")).body.error.code).toBe(
      "INVALID_CURRENT_PASSWORD",
    );
    expect((await change(cookie, password, password)).body.error.code).toBe(
      "PASSWORD_REUSED",
    );
    expect((await change(cookie, password, "too short")).status).toBe(400);
    expect((await change(cookie, password, "😀".repeat(19))).status).toBe(400);
  });

  it("changes the password, replaces the current session and invalidates older sessions", async () => {
    const { login, change, me, client, employee } = fixture();
    const old = cookieOf(await login());
    const response = await change(old);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: employee.id,
      email: employee.email,
      fullName: employee.fullName,
      role: "EMPLOYEE",
      mustChangePassword: false,
    });
    const fresh = cookieOf(response);
    expect((await me(old)).status).toBe(401);
    expect(
      (await client.get("/api/test/employee").set("Cookie", fresh)).status,
    ).toBe(204);
    expect((await login()).status).toBe(401);
    expect((await login(employee.email, replacement)).status).toBe(200);
  });

  it("allows only one concurrent password replacement", async () => {
    const { login, change } = fixture();
    const cookie = cookieOf(await login());
    const results = await Promise.all([
      change(cookie),
      change(cookie, password, "Another fixture password"),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it("lets restricted employees sign out, clears the cookie and revokes every session", async () => {
    const { login, post, me } = fixture();
    const cookie = cookieOf(await login());
    const other = cookieOf(await login());
    const response = await post("logout", {}, cookie);
    expect(response.status).toBe(204);
    expect(response.headers["set-cookie"][0]).toMatch(
      /hours_session=; Path=\/api; Expires=.+; HttpOnly; Secure; SameSite=Lax/,
    );
    expect((await me(cookie)).status).toBe(401);
    expect((await me(other)).status).toBe(401);
  });

  it("limits repeated failed logins", async () => {
    const { login } = fixture();
    for (let attempt = 0; attempt < loginAttemptLimit; attempt += 1) {
      expect((await login("employee@example.test", "wrong")).status).toBe(401);
    }
    expect((await login()).status).toBe(429);
  });

  it("reports database unavailability without accepting a session", async () => {
    const { login, unavailable, me } = fixture();
    const cookie = cookieOf(await login());
    unavailable();
    expect((await login()).status).toBe(503);
    expect((await me(cookie)).status).toBe(503);
  });
});
