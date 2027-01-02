import express, {
  type ErrorRequestHandler,
  type RequestHandler,
} from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { isDatabaseReady } from "./database.js";
import {
  authenticate,
  protectWrites,
  requireRole,
} from "./modules/auth/middleware.js";
import { createAuthRouter } from "./modules/auth/routes.js";
import { createSessions, type AuthConfig } from "./modules/auth/session.js";
import { createAttendanceRouter } from "./modules/attendance/routes.js";
import { createEmployeeRouter } from "./modules/employees/routes.js";
import { createReportRouter } from "./modules/reports/routes.js";
import { userStore, type UserStore } from "./modules/users/user.js";

const notFound: RequestHandler = (_request, response) => {
  response.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "API route not found.",
    },
  });
};

const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  _next,
) => {
  const status =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
      ? error.status
      : 500;

  response.status(status).json({
    error: {
      code: status === 400 ? "INVALID_REQUEST" : "INTERNAL_ERROR",
      message:
        status === 400
          ? "Invalid JSON request body."
          : "An unexpected error occurred.",
    },
  });
};

export function createApp(
  checkDatabaseReady: () => boolean = isDatabaseReady,
  auth?: { config: AuthConfig; store?: UserStore },
  checkAttendanceReady?: () => boolean,
) {
  const application = express();

  application.use(helmet());
  if (auth) {
    application.use("/api/auth", (_request, response, next) => {
      response.set("Cache-Control", "no-store");
      next();
    });
    application.use("/api", protectWrites(auth.config.origin));
    application.use("/api", cookieParser());
  }
  application.use(express.json({ limit: "16kb", strict: true }));

  application.get("/api/health", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });

  application.get("/api/ready", (_request, response) => {
    if (checkDatabaseReady() && (checkAttendanceReady?.() ?? true)) {
      response.status(200).json({ status: "ready" });
      return;
    }

    response.status(503).json({ status: "not_ready" });
  });

  if (auth) {
    const store = auth.store ?? userStore;
    const sessions = createSessions(auth.config);
    const attendanceReady = () =>
      checkDatabaseReady() && (checkAttendanceReady?.() ?? false);
    application.use(
      "/api/auth",
      createAuthRouter(auth.config, store, checkDatabaseReady),
    );
    application.use(
      "/api/employees",
      createEmployeeRouter(
        authenticate(store, sessions, checkDatabaseReady),
        requireRole("ADMIN"),
      ),
    );
    application.use(
      "/api/me",
      createAttendanceRouter(
        authenticate(store, sessions, attendanceReady),
        requireRole("EMPLOYEE"),
      ),
    );
    application.use(
      "/api/reports",
      createReportRouter(
        authenticate(store, sessions, attendanceReady),
        requireRole("ADMIN"),
      ),
    );
  }
  application.use("/api", notFound);
  application.use(errorHandler);

  return application;
}

export const app = createApp();
