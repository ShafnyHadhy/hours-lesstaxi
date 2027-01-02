import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { readWorkSessions } from "../attendance/read-sessions.js";
import { monthRange, timeZone } from "../attendance/time.js";
import { attendanceMonth } from "../attendance/validation.js";
import { sendError } from "../auth/middleware.js";
import { employeeId } from "../employees/validation.js";
import { User } from "../users/user.js";
import { monthlyReport } from "./monthly-report.js";

const reportInput = z.strictObject({ employeeId, month: attendanceMonth });

export function createReportRouter(
  authenticateAdmin: RequestHandler,
  authorizeAdmin: RequestHandler,
) {
  const router = Router();
  router.use(authenticateAdmin, authorizeAdmin);

  router.get("/attendance", async (request, response) => {
    const input = reportInput.safeParse(request.query);
    if (!input.success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Select a valid employee ID and a month in YYYY-MM format (years 1000–9999).",
      );
      return;
    }

    const { employeeId, month } = input.data;
    const employee = await User.findOne({ _id: employeeId, role: "EMPLOYEE" })
      .select("fullName employeeCode department designation active")
      .lean()
      .exec();
    if (!employee) {
      sendError(response, 404, "EMPLOYEE_NOT_FOUND", "Employee not found.");
      return;
    }

    const range = monthRange(month);
    const sessions = await readWorkSessions(employeeId, range, {
      openBeforeEnd: true,
    });
    const { fullName, employeeCode, department, designation, active } =
      employee;

    response.json({
      employee: {
        id: employee._id.toString(),
        fullName,
        employeeCode,
        department,
        designation,
        active,
      },
      month,
      timeZone,
      ...monthlyReport(sessions, range, active),
    });
  });

  return router;
}
