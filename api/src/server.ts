import { createApp } from "./app.js";
import {
  connectToDatabase,
  databaseStartupHint,
  disconnectFromDatabase,
  isDatabaseReady,
} from "./database.js";
import { env } from "./env.js";
import { User } from "./modules/users/user.js";

let indexesReady = false;
const app = createApp(() => indexesReady && isDatabaseReady(), {
  config: {
    secret: env.JWT_SECRET,
    ttlSeconds: env.JWT_TTL_SECONDS,
    origin: env.APP_ORIGIN,
    secure: env.NODE_ENV === "production",
  },
});

const server = app.listen(env.PORT, "127.0.0.1", () => {
  console.log(`API listening at http://127.0.0.1:${env.PORT}`);

  void connectToDatabase(env.MONGODB_URI, env.MONGODB_DNS_SERVERS).then(
    async () => {
      try {
        await User.init();
        indexesReady = true;
        console.log("MongoDB connected and user indexes ready.");
      } catch {
        console.error(
          "Could not initialize user indexes. Check database permissions and duplicate accounts.",
        );
      }
    },
    (error: unknown) => console.error(databaseStartupHint(error)),
  );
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
