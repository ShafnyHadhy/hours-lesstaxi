import mongoose from "mongoose";
import { setServers } from "node:dns";

mongoose.connection.on("error", () => {
  console.error("MongoDB connection error.");
});

export async function connectToDatabase(
  uri: string,
  dnsServers?: string[],
): Promise<void> {
  if (uri.startsWith("mongodb+srv://") && dnsServers) {
    setServers(dnsServers);
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
}

export function databaseStartupHint(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "syscall" in error &&
    (error.syscall === "querySrv" || error.syscall === "queryTxt")
  ) {
    return "MongoDB DNS lookup failed. Check the Atlas hostname and DNS resolver. See MONGODB_DNS_SERVERS in README.md.";
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === 18 || error.code === 8000)
  ) {
    return "MongoDB rejected the connection. Check the database user and URL-encoded password.";
  }
  return "MongoDB connection failed. Check MONGODB_URI, whether MongoDB is running, and Atlas Network Access if applicable.";
}

export async function disconnectFromDatabase(): Promise<void> {
  await mongoose.disconnect();
}

export function isDatabaseReady(): boolean {
  return mongoose.connection.readyState === 1;
}
