import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router, type RequestHandler, type Response } from "express";
import { bcryptCost } from "../auth/validation.js";
import { sendError } from "../auth/middleware.js";
import { User } from "../users/user.js";
import {
  createInput,
  deactivateInput,
  employeeId,
  listInput,
  updateInput,
} from "./validation.js";

const employeeRole = { role: "EMPLOYEE" as const };
const projection =
  "employeeCode fullName email phone department designation active";

function profile(employee: InstanceType<typeof User>) {
  const {
    id,
    employeeCode,
    fullName,
    email,
    phone,
    department,
    designation,
    active,
  } = employee;
  return {
    id,
    employeeCode,
    fullName,
    email,
    phone,
    department,
    designation,
    active,
  };
}

function missing(response: Response) {
  sendError(response, 404, "EMPLOYEE_NOT_FOUND", "Employee not found.");
}

function inactive(response: Response) {
  sendError(
    response,
    409,
    "EMPLOYEE_INACTIVE",
    "Inactive employee profiles are read-only.",
  );
}

function handleDuplicate(error: unknown, response: Response) {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    error.code !== 11000
  ) {
    throw error;
  }
  const keys = "keyPattern" in error ? error.keyPattern : null;
  if (keys && typeof keys === "object") {
    if ("email" in keys) {
      sendError(
        response,
        409,
        "DUPLICATE_EMAIL",
        "That email is already in use.",
      );
      return;
    }
    if ("employeeCode" in keys) {
      sendError(
        response,
        409,
        "DUPLICATE_EMPLOYEE_CODE",
        "That employee code is already in use.",
      );
      return;
    }
  }
  sendError(
    response,
    409,
    "EMPLOYEE_CONFLICT",
    "An employee with those details already exists.",
  );
}

export function createEmployeeRouter(
  authenticateAdmin: RequestHandler,
  authorizeAdmin: RequestHandler,
) {
  const router = Router();
  router.use(authenticateAdmin, authorizeAdmin);

  router.get("/", async (request, response) => {
    const input = listInput.safeParse(request.query);
    if (!input.success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Check the search, status and pagination parameters.",
      );
      return;
    }
    const { search, status, page, limit } = input.data;
    const literal = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filter = {
      ...employeeRole,
      ...(status && { active: status === "active" }),
      ...(search && { fullName: { $regex: literal, $options: "i" } }),
    };
    const [employees, total] = await Promise.all([
      User.find(filter)
        .select(projection)
        .sort({ fullName: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      User.countDocuments(filter).exec(),
    ]);
    response.json({
      employees: employees.map(profile),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  });

  router.post("/", async (request, response) => {
    const input = createInput.safeParse(request.body);
    if (!input.success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Enter valid details for all employee fields.",
      );
      return;
    }
    const temporaryPassword = randomBytes(24).toString("base64url");
    const passwordHash = await bcrypt.hash(temporaryPassword, bcryptCost);

    try {
      const employee = await User.create({
        ...input.data,
        ...employeeRole,
        active: true,
        mustChangePassword: true,
        passwordHash,
      });
      response
        .status(201)
        .json({ employee: profile(employee), temporaryPassword });
    } catch (error) {
      handleDuplicate(error, response);
    }
  });

  router.param("id", (_request, response, next, id: string) => {
    if (!employeeId.safeParse(id).success) {
      sendError(
        response,
        400,
        "INVALID_EMPLOYEE_ID",
        "Enter a valid employee ID.",
      );
      return;
    }
    next();
  });

  router.get("/:id", async (request, response) => {
    const employee = await User.findOne({
      ...employeeRole,
      _id: request.params.id,
    })
      .select(projection)
      .exec();
    if (!employee) {
      missing(response);
      return;
    }
    response.json(profile(employee));
  });

  router.patch("/:id", async (request, response) => {
    const input = updateInput.safeParse(request.body);
    if (!input.success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Provide valid editable profile fields.",
      );
      return;
    }
    const filter = { ...employeeRole, _id: request.params.id };
    try {
      const employee = await User.findOneAndUpdate(
        { ...filter, active: true },
        { $set: input.data },
        { returnDocument: "after", runValidators: true },
      )
        .select(projection)
        .exec();
      if (!employee) {
        if (await User.exists(filter)) inactive(response);
        else missing(response);
        return;
      }
      response.json(profile(employee));
    } catch (error) {
      handleDuplicate(error, response);
    }
  });

  router.post("/:id/deactivate", async (request, response) => {
    if (!deactivateInput.safeParse(request.body).success) {
      sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Send an empty JSON object to deactivate an employee.",
      );
      return;
    }
    const filter = { ...employeeRole, _id: request.params.id };
    const result = await User.updateOne(
      { ...filter, active: true },
      { $set: { active: false }, $inc: { sessionVersion: 1 } },
    ).exec();
    if (result.matchedCount === 0 && !(await User.exists(filter))) {
      missing(response);
      return;
    }
    response.sendStatus(204);
  });

  return router;
}
