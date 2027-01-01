import { describe, expect, it } from "vitest";
import request from "supertest";
import { app, createApp } from "./app.js";

describe("API", () => {
  it("returns the health status", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("reports ready when the database is connected", async () => {
    const response = await request(createApp(() => true)).get("/api/ready");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ready" });
  });

  it("reports unavailable when the database is disconnected", async () => {
    const response = await request(createApp(() => false)).get("/api/ready");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "not_ready" });
  });

  it("returns a JSON 404 for unknown API routes", async () => {
    const response = await request(app).get("/api/missing");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "API route not found.",
      },
    });
  });

  it("returns a safe JSON error for malformed request bodies", async () => {
    const response = await request(app)
      .post("/api/health")
      .set("Content-Type", "application/json")
      .send('{"incomplete":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: "INVALID_REQUEST",
        message: "Invalid JSON request body.",
      },
    });
  });
});
