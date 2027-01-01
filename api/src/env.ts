import { isIP } from "node:net";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { z } from "zod";

config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true,
});

const envSchema = z
  .object({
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
        (uri) =>
          uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://"),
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
    JWT_SECRET: z
      .string()
      .regex(
        /^[a-f0-9]{64}$/i,
        "JWT_SECRET must be a 32-byte random hex value.",
      )
      .refine(
        (secret) => new Set(secret.toLowerCase()).size >= 8,
        "Generate a random JWT_SECRET.",
      ),
    JWT_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(3600),
    APP_ORIGIN: z
      .url()
      .refine((value) => {
        if (!URL.canParse(value)) return false;
        const url = new URL(value);
        return (
          ["http:", "https:"].includes(url.protocol) && url.origin === value
        );
      }, "APP_ORIGIN must be an HTTP(S) origin without a trailing slash.")
      .default("http://127.0.0.1:5173"),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
  })
  .refine(
    (value) =>
      value.NODE_ENV !== "production" ||
      value.APP_ORIGIN.startsWith("https://"),
    {
      path: ["APP_ORIGIN"],
      message: "Production requires an HTTPS application origin.",
    },
  );

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

export const env = result.data;
