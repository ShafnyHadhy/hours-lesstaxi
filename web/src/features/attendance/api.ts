import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { apiRequest } from "@/features/auth/api";
import { refreshSessionOnAccessError } from "@/features/auth/session";

type Session = {
  sessionId: string;
  checkInAt: string;
  checkOutAt: string | null;
};

export type DaySession = {
  sessionId: string;
  start: string;
  end: string | null;
  status: "CLOSED" | "OPEN";
};

type Day = { date: string; sessions: DaySession[]; completedMs: number };

export type Today = Day & {
  timeZone: string;
  serverTime: string;
  activeSession: Session | null;
};
type History = {
  month: string;
  timeZone: string;
  days: Day[];
  completedMs: number;
  activeSession: Session | null;
};

const attendanceKey = ["attendance"] as const;
const privateOptions = {
  retry: false,
  networkMode: "always",
  refetchOnWindowFocus: "always",
  meta: { private: true },
} as const;

export const todayQuery = queryOptions({
  ...privateOptions,
  queryKey: [...attendanceKey, "today"],
  refetchInterval: 60_000,
  queryFn: async ({ client, signal }) => {
    try {
      const today = await apiRequest<Today>(
        "me/attendance/today",
        undefined,
        signal,
      );
      return { ...today, receivedAt: performance.now() };
    } catch (error) {
      refreshSessionOnAccessError(client, error);
      throw error;
    }
  },
});

export function historyQuery(month: string) {
  const params = month ? `?month=${encodeURIComponent(month)}` : "";
  return queryOptions({
    ...privateOptions,
    queryKey: [...attendanceKey, "history", month],
    queryFn: async ({ client, signal }) => {
      try {
        return await apiRequest<History>(
          `me/attendance${params}`,
          undefined,
          signal,
        );
      } catch (error) {
        refreshSessionOnAccessError(client, error);
        throw error;
      }
    },
  });
}

type AttendanceAction =
  { type: "check-in" } | { type: "check-out"; sessionId: string };

export function useAttendanceAction() {
  const client = useQueryClient();
  return useMutation({
    networkMode: "always",
    onMutate: () => client.cancelQueries({ queryKey: attendanceKey }),
    mutationFn: async (action: AttendanceAction) => {
      const body: Record<string, string> =
        action.type === "check-out" ? { sessionId: action.sessionId } : {};
      await apiRequest(`me/${action.type}`, { method: "POST", body });
    },
    onError: (error: Error) => refreshSessionOnAccessError(client, error),
    // A conflict or lost response can also mean that the server state changed.
    onSettled: () => client.invalidateQueries({ queryKey: attendanceKey }),
  });
}
