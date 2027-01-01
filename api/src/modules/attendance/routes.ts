import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { currentUser, sendError } from "../auth/middleware.js";
import {
  dayRange,
  localDate,
  monthRange,
  summarizeAttendance,
  timeZone,
  type TimeRange,
} from "./time.js";
import { WorkSession } from "./work-session.js";

const todayInput = z.strictObject({});
const historyInput = z.strictObject({
  month: z
    .string()
    .regex(/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/)
    .optional(),
});
const checkoutInput = z.strictObject({
  sessionId: z.string().regex(/^[a-f0-9]{24}$/i),
});

function publicSession(
  session: Pick<
    InstanceType<typeof WorkSession>,
    "_id" | "checkInAt" | "checkOutAt"
  >,
) {
  return {
    sessionId: session._id.toString(),
    checkInAt: session.checkInAt,
    checkOutAt: session.checkOutAt ?? null,
  };
}

async function readAttendance(employeeId: string, range: TimeRange) {
  const rows = await WorkSession.find({
    employeeId,
    $or: [
      { checkOutAt: null },
      { checkInAt: { $lt: range.end }, checkOutAt: { $gt: range.start } },
      { checkInAt: range.start, checkOutAt: range.start },
    ],
  })
    .sort({ checkInAt: 1, _id: 1 })
    .select("checkInAt checkOutAt")
    .lean()
    .exec();
  const sessions = rows.map(publicSession);
  return {
    ...summarizeAttendance(sessions, range),
    activeSession:
      sessions.find((session) => session.checkOutAt === null) ?? null,
  };
}

export function createAttendanceRouter(
  authenticateEmployee: RequestHandler,
  authorizeEmployee: RequestHandler,
) {
  const router = Router();
  router.use(authenticateEmployee, authorizeEmployee);

  router.get("/attendance/today", async (request, response) => {
    if (!todayInput.safeParse(request.query).success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Today does not accept filters.",
      );
      return;
    }
    const now = new Date();
    const date = localDate(now);
    const range = dayRange(date);
    const { days, completedMs, activeSession } = await readAttendance(
      currentUser(request).id,
      range,
    );
    const sessions = days[0]?.sessions ?? [];

    if (activeSession && activeSession.checkInAt < range.start) {
      sessions.unshift({
        sessionId: activeSession.sessionId,
        start: range.start,
        end: null,
        status: "OPEN",
      });
    }

    response.json({
      date,
      timeZone,
      serverTime: now,
      activeSession,
      completedMs,
      sessions,
    });
  });

  router.get("/attendance", async (request, response) => {
    const input = historyInput.safeParse(request.query);
    if (!input.success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Use a month in YYYY-MM format.",
      );
      return;
    }
    const month = input.data.month ?? localDate(new Date()).slice(0, 7);
    const attendance = await readAttendance(
      currentUser(request).id,
      monthRange(month),
    );
    response.json({ month, timeZone, ...attendance });
  });

  router.post("/check-in", async (request, response) => {
    if (!todayInput.safeParse(request.body).success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Send an empty JSON object to check in.",
      );
      return;
    }
    try {
      const session = publicSession(
        await WorkSession.create({
          employeeId: currentUser(request).id,
          checkInAt: new Date(),
          checkOutAt: null,
        }),
      );
      response.status(201).json({ session, activeSession: session });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000 &&
        "keyPattern" in error &&
        typeof error.keyPattern === "object" &&
        error.keyPattern !== null &&
        "employeeId" in error.keyPattern
      ) {
        sendError(
          response,
          409,
          "ALREADY_CHECKED_IN",
          "You are already checked in.",
        );
        return;
      }
      throw error;
    }
  });

  router.post("/check-out", async (request, response) => {
    const input = checkoutInput.safeParse(request.body);
    if (!input.success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Send a valid session ID to check out.",
      );
      return;
    }
    const now = new Date();
    const session = await WorkSession.findOneAndUpdate(
      {
        _id: input.data.sessionId,
        employeeId: currentUser(request).id,
        checkOutAt: null,
        checkInAt: { $lte: now },
      },
      { $set: { checkOutAt: now } },
      { returnDocument: "after" },
    )
      .select("checkInAt checkOutAt")
      .exec();

    if (!session) {
      sendError(
        response,
        409,
        "NO_MATCHING_SESSION",
        "No matching open session can be checked out.",
      );
      return;
    }
    response.json({ session: publicSession(session), activeSession: null });
  });

  return router;
}
