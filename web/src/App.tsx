import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type ConnectionState =
  "checking" | "connected" | "database-unavailable" | "failed";

function isHealthyResponse(value: unknown): value is { status: "ok" } {
  return (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    value.status === "ok"
  );
}

export default function App() {
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function checkApi() {
      setConnectionState("checking");

      try {
        const response = await fetch("/api/health", {
          signal: controller.signal,
        });

        if (!response.ok || !isHealthyResponse(await response.json())) {
          throw new Error("API health check failed.");
        }

        const readiness = await fetch("/api/ready", {
          signal: controller.signal,
        });
        const body: unknown = await readiness.json();
        if (controller.signal.aborted) return;

        setConnectionState(
          readiness.ok &&
            typeof body === "object" &&
            body !== null &&
            "status" in body &&
            body.status === "ready"
            ? "connected"
            : "database-unavailable",
        );
      } catch {
        if (!controller.signal.aborted) {
          setConnectionState("failed");
        }
      }
    }

    void checkApi();
    return () => controller.abort();
  }, [attempt]);

  return (
    <main className="page">
      <section className="status-card" aria-labelledby="app-title">
        <p className="eyebrow">LessTaxi · Mini HR</p>
        <h1 id="app-title">Hours</h1>
        <p className="description">Your workday, clearly accounted for.</p>
        <p className="connection-status" role="status" aria-live="polite">
          {connectionState === "checking" && "Checking API connection…"}
          {connectionState === "connected" &&
            "Connected to the API and MongoDB."}
          {connectionState === "database-unavailable" &&
            "The API is reachable. MongoDB is unavailable. Check the API logs and try again."}
          {connectionState === "failed" &&
            "Could not reach the API. Check that it is running and try again."}
        </p>
        {(connectionState === "failed" ||
          connectionState === "database-unavailable") && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Retry connection
          </Button>
        )}
      </section>
    </main>
  );
}
