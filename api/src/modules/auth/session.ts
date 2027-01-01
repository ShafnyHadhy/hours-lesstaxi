import jwt from "jsonwebtoken";
import type { Response } from "express";
import type { SessionUser } from "../users/user.js";

export type AuthConfig = {
  secret: string;
  ttlSeconds: number;
  origin: string;
  secure: boolean;
};

export const cookieName = "hours_session";
const issuer = "hours-api";
const audience = "hours-web";

export function createSessions(config: AuthConfig) {
  const cookie = {
    httpOnly: true,
    secure: config.secure,
    sameSite: "lax" as const,
    path: "/api",
  };

  return {
    issue(response: Response, user: SessionUser) {
      const token = jwt.sign({ version: user.sessionVersion }, config.secret, {
        algorithm: "HS256",
        issuer,
        audience,
        subject: user.id,
        expiresIn: config.ttlSeconds,
      });
      response.cookie(cookieName, token, {
        ...cookie,
        maxAge: config.ttlSeconds * 1000,
      });
    },
    clear(response: Response) {
      response.clearCookie(cookieName, cookie);
    },
    verify(token: unknown) {
      if (typeof token !== "string") return null;
      try {
        const claims = jwt.verify(token, config.secret, {
          algorithms: ["HS256"],
          issuer,
          audience,
        });
        if (
          typeof claims === "string" ||
          typeof claims.sub !== "string" ||
          !/^[a-f0-9]{24}$/.test(claims.sub) ||
          typeof claims.exp !== "number" ||
          !Number.isSafeInteger(claims.version) ||
          claims.version < 0
        )
          return null;
        return { id: claims.sub, version: claims.version as number };
      } catch {
        return null;
      }
    },
  };
}
