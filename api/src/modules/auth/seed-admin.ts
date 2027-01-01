import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectToDatabase, disconnectFromDatabase } from "../../database.js";
import { env } from "../../env.js";
import { User } from "../users/user.js";
import { bcryptCost, email, newPassword } from "./validation.js";

const input = z
  .object({
    ADMIN_SEED_EMAIL: email,
    ADMIN_SEED_FULL_NAME: z.string().trim().min(1).max(120),
    ADMIN_SEED_PASSWORD: newPassword,
  })
  .safeParse(process.env);

async function seedAdmin() {
  if (!input.success) {
    console.error(
      "Set a valid ADMIN_SEED_EMAIL, ADMIN_SEED_FULL_NAME and ADMIN_SEED_PASSWORD in api/.env.",
    );
    process.exitCode = 1;
    return;
  }

  const {
    ADMIN_SEED_EMAIL: email,
    ADMIN_SEED_FULL_NAME: fullName,
    ADMIN_SEED_PASSWORD: password,
  } = input.data;
  try {
    await connectToDatabase(env.MONGODB_URI, env.MONGODB_DNS_SERVERS);
    await User.init();
    const existing = await User.findOne({ email }).exec();
    if (existing) {
      if (existing.role !== "ADMIN") {
        console.error("That email already belongs to an employee.");
        process.exitCode = 1;
      } else {
        console.log("Admin already exists. No account changes were made.");
      }
      return;
    }

    try {
      await User.create({
        email,
        fullName,
        role: "ADMIN",
        passwordHash: await bcrypt.hash(password, bcryptCost),
      });
      console.log("Admin created.");
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000 &&
        (await User.exists({ email, role: "ADMIN" }))
      ) {
        console.log("Admin already exists. No account changes were made.");
        return;
      }
      throw error;
    }
  } catch {
    console.error(
      "Admin seed failed. Check database access and the seed configuration.",
    );
    process.exitCode = 1;
  } finally {
    await disconnectFromDatabase();
  }
}

void seedAdmin().catch(() => {
  console.error("Unable to close the database connection.");
  process.exitCode = 1;
});
