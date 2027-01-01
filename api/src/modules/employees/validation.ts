import { z } from "zod";
import { email } from "../auth/validation.js";

const text = (limit: number) => z.string().trim().min(1).max(limit);
const profile = {
  fullName: text(120),
  email,
  phone: text(40),
  department: text(100),
  designation: text(100),
};

export const createInput = z.strictObject({
  employeeCode: z.string().trim().toUpperCase().min(1).max(40),
  ...profile,
});

export const updateInput = z
  .strictObject(profile)
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one profile field.",
  );

const positiveInteger = (max: number) =>
  z
    .string()
    .regex(/^[1-9][0-9]{0,5}$/)
    .transform(Number)
    .pipe(z.number().max(max));

export const listInput = z.strictObject({
  search: z.string().trim().max(120).default(""),
  status: z.enum(["active", "inactive"]).optional(),
  page: positiveInteger(10_000).default(1),
  limit: positiveInteger(100).default(20),
});

export const employeeId = z.string().regex(/^[a-f0-9]{24}$/i);
export const deactivateInput = z.strictObject({});
