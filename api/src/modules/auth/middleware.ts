import type { Request, RequestHandler, Response } from "express";
import type { Role, SessionUser, UserStore } from "../users/user.js";
import { cookieName, type createSessions } from "./session.js";

declare module "express-serve-static-core" {
  interface Request {
    currentUser?: SessionUser;
  }
}

export function sendError(
  response: Response,
  status: number,
  code: string,
  message: string,
) {
  response.status(status).json({ error: { code, message } });
}

export function currentUser(request: Request): SessionUser {
  if (!request.currentUser)
    throw new Error("Authentication middleware required.");
  return request.currentUser;
}

export function authenticate(
  store: UserStore,
  sessions: ReturnType<typeof createSessions>,
  available: () => boolean,
  { allowPasswordChangeRequired = false } = {},
): RequestHandler {
  return async (request, response, next) => {
    response.set("Cache-Control", "no-store");
    const claims = sessions.verify(request.cookies?.[cookieName]);
    if (!claims) {
      sendError(response, 401, "UNAUTHENTICATED", "Sign in to continue.");
      return;
    }
    if (!available()) {
      sendError(
        response,
        503,
        "UNAVAILABLE",
        "The database is unavailable. Try again.",
      );
      return;
    }
    const user = await store.byId(claims.id);
    if (!user?.active || user.sessionVersion !== claims.version) {
      sendError(response, 401, "UNAUTHENTICATED", "Sign in to continue.");
      return;
    }
    if (user.mustChangePassword && !allowPasswordChangeRequired) {
      sendError(
        response,
        403,
        "PASSWORD_CHANGE_REQUIRED",
        "Change your password to continue.",
      );
      return;
    }
    request.currentUser = user;
    next();
  };
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (request, response, next) => {
    const user = request.currentUser;
    if (!user) {
      sendError(response, 401, "UNAUTHENTICATED", "Sign in to continue.");
      return;
    }
    if (user.mustChangePassword) {
      sendError(
        response,
        403,
        "PASSWORD_CHANGE_REQUIRED",
        "Change your password to continue.",
      );
      return;
    }
    if (!roles.includes(user.role)) {
      sendError(response, 403, "FORBIDDEN", "You do not have access.");
      return;
    }
    next();
  };
}

export function protectWrites(origin: string): RequestHandler {
  return (request, response, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      next();
      return;
    }
    if (
      request.get("Origin") !== origin ||
      request.get("X-Hours-CSRF") !== "1"
    ) {
      sendError(
        response,
        403,
        "CSRF_REJECTED",
        "The request origin could not be verified.",
      );
      return;
    }
    if (!request.is("application/json")) {
      sendError(
        response,
        415,
        "INVALID_REQUEST",
        "Send an application/json request.",
      );
      return;
    }
    next();
  };
}
