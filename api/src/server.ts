import { createApp } from "./app.js";
import {
  connectToDatabase,
  databaseStartupHint,
  disconnectFromDatabase,
  isDatabaseReady,
} from "./database.js";
import { env } from "./env.js";
import { User } from "./modules/users/user.js";
import { WorkSession } from "./modules/attendance/work-session.js";

let userIndexesReady = false;
let attendanceIndexesReady = false;
const app = createApp(
  () => userIndexesReady && isDatabaseReady(),
  {
    config: {
      secret: env.JWT_SECRET,
      ttlSeconds: env.JWT_TTL_SECONDS,
      origin: env.APP_ORIGIN,
      secure: env.NODE_ENV === "production",
    },
  },
  () => attendanceIndexesReady,
);

const server = app.listen(env.PORT, "127.0.0.1", () => {
  console.log(`API listening at http://127.0.0.1:${env.PORT}`);

  void connectToDatabase(env.MONGODB_URI, env.MONGODB_DNS_SERVERS).then(
    () => {
      void User.init().then(
        () => {
          userIndexesReady = true;
          console.log("MongoDB connected and user indexes ready.");
        },
        () =>
          console.error(
            "Could not initialize user indexes. Check database permissions and duplicate accounts.",
          ),
      );
      void WorkSession.init().then(
        () => {
          attendanceIndexesReady = true;
        },
        () =>
          console.error(
            "Could not initialize attendance indexes. Attendance is unavailable.",
          ),
      );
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
