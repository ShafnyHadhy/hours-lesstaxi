import { app } from "./app.js";
import {
  connectToDatabase,
  databaseStartupHint,
  disconnectFromDatabase,
} from "./database.js";
import { env } from "./env.js";

const server = app.listen(env.PORT, "127.0.0.1", () => {
  console.log(`API listening at http://127.0.0.1:${env.PORT}`);

  void connectToDatabase(env.MONGODB_URI, env.MONGODB_DNS_SERVERS)
    .then(() => console.log("MongoDB connected."))
    .catch((error: unknown) => console.error(databaseStartupHint(error)));
});

server.on("error", () => {
  console.error("Unable to start API server.");
  process.exitCode = 1;
});

let shuttingDown = false;

async function shutdown(): Promise<void> {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  try {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });
  } catch {
    console.error("Unable to close API server cleanly.");
    process.exitCode = 1;
  }

  try {
    await disconnectFromDatabase();
  } catch {
    console.error("Unable to close the MongoDB connection cleanly.");
    process.exitCode = 1;
  }
}

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});
