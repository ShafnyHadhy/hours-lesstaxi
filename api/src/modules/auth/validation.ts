import { z } from "zod";

export const bcryptCost = 12;

export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

const bcryptPassword = z
  .string()
  .min(1)
  .refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Use at most 72 UTF-8 bytes.",
  );

export const newPassword = bcryptPassword.refine(
  (value) => Array.from(value).length >= 15,
  "Use at least 15 characters.",
);

export const loginInput = z.strictObject({ email, password: bcryptPassword });
export const logoutInput = z.strictObject({});
export const changePasswordInput = z.strictObject({
  currentPassword: bcryptPassword,
  newPassword,
});
