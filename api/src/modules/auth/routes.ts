import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { publicUser, type UserStore } from "../users/user.js";
import { authenticate, currentUser, sendError } from "./middleware.js";
import { createSessions, type AuthConfig } from "./session.js";
import {
  bcryptCost,
  changePasswordInput,
  loginInput,
  logoutInput,
} from "./validation.js";

export const loginAttemptLimit = 10;
const timingHash = bcrypt.hash(randomBytes(32).toString("hex"), bcryptCost);

export function createAuthRouter(
  config: AuthConfig,
  store: UserStore,
  available: () => boolean,
) {
  const router = Router();
  const sessions = createSessions(config);
  const allowRestricted = authenticate(store, sessions, available, {
    allowPasswordChangeRequired: true,
  });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginAttemptLimit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_request, response) => {
      sendError(
        response,
        429,
        "RATE_LIMITED",
        "Too many sign-in attempts. Try again later.",
      );
    },
  });

  router.post("/login", loginLimiter, async (request, response) => {
    const input = loginInput.safeParse(request.body);
    if (!input.success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Enter a valid email and password.",
      );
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

    const user = await store.byEmail(input.data.email);
    const matches = await bcrypt.compare(
      input.data.password,
      user?.passwordHash ?? (await timingHash),
    );
    if (!user?.active || !matches) {
      sendError(
        response,
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password.",
      );
      return;
    }

    sessions.issue(response, user);
    response.json(publicUser(user));
  });

  router.get("/me", allowRestricted, (request, response) => {
    response.json(publicUser(currentUser(request)));
  });

  router.post("/logout", allowRestricted, async (request, response) => {
    if (!logoutInput.safeParse(request.body).success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Send an empty JSON object to sign out.",
      );
      return;
    }
    await store.revoke(currentUser(request));
    sessions.clear(response);
    response.sendStatus(204);
  });

  router.post(
    "/change-password",
    allowRestricted,
    async (request, response) => {
      const input = changePasswordInput.safeParse(request.body);
      if (!input.success) {
        sendError(
          response,
          400,
          "INVALID_REQUEST",
          "Use a new password with at least 15 characters and at most 72 UTF-8 bytes.",
        );
        return;
      }
      const user = currentUser(request);
      const account = await store.passwordById(user.id);
      if (!account?.active || account.sessionVersion !== user.sessionVersion) {
        sendError(response, 401, "UNAUTHENTICATED", "Sign in to continue.");
        return;
      }
      if (
        !(await bcrypt.compare(
          input.data.currentPassword,
          account.passwordHash,
        ))
      ) {
        sendError(
          response,
          400,
          "INVALID_CURRENT_PASSWORD",
          "The current password is incorrect.",
        );
        return;
      }
      if (await bcrypt.compare(input.data.newPassword, account.passwordHash)) {
        sendError(
          response,
          400,
          "PASSWORD_REUSED",
          "Choose a different password.",
        );
        return;
      }

      const passwordHash = await bcrypt.hash(
        input.data.newPassword,
        bcryptCost,
      );
      const updated = await store.changePassword(user, passwordHash);
      if (!updated) {
        sendError(
          response,
          409,
          "SESSION_CHANGED",
          "Your session changed. Sign in again.",
        );
        return;
      }

      sessions.issue(response, updated);
      response.json(publicUser(updated));
    },
  );

  return router;
}
