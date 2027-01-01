import { isIP } from "node:net";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { z } from "zod";

config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true,
});

const envSchema = z.object({
  PORT: z
    .string()
    .regex(/^\d+$/, "PORT must be an integer between 1 and 65535.")
    .transform(Number)
    .pipe(z.number().int().min(1).max(65535))
    .default(3001),
  MONGODB_URI: z
    .string()
    .trim()
    .refine(
      (uri) => uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://"),
      "MONGODB_URI must use mongodb:// or mongodb+srv://.",
    )
    .default("mongodb://127.0.0.1:27017/hours"),
  MONGODB_DNS_SERVERS: z
    .string()
    .transform((value) => value.split(",").map((address) => address.trim()))
    .refine(
      (addresses) => addresses.every((address) => isIP(address) !== 0),
      "MONGODB_DNS_SERVERS must be a comma-separated list of IP addresses.",
    )
    .optional(),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

export const env = result.data;
