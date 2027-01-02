import { queryOptions, skipToken } from "@tanstack/react-query";
import type { DaySession } from "@/features/attendance/api";
import { apiRequest } from "@/features/auth/api";
import { refreshSessionOnAccessError } from "@/features/auth/session";
import type { Employee } from "@/features/employees/api";

type Segment = Omit<DaySession, "status"> & {
  status: "OPEN" | "CLOSED" | "UNCLOSED";
  checkInAt: string;
  checkOutAt: string | null;
  completedMs: number;
};

export type AttendanceReport = {
  employee: Pick<
    Employee,
    "id" | "fullName" | "employeeCode" | "department" | "designation" | "active"
  >;
  month: string;
  timeZone: string;
  completedMs: number;
  days: { date: string; completedMs: number; sessions: Segment[] }[];
  incompleteSessions: {
    sessionId: string;
    checkInAt: string;
    checkOutAt: null;
    status: "OPEN" | "UNCLOSED";
    startedBeforeMonth: boolean;
  }[];
  summary: {
    daysWorked: number;
    completedSessions: number;
    incompleteSessions: number;
  };
};

export const reportingMonth = /^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/;
export const reportingEmployeeId = /^[a-f0-9]{24}$/i;

export function attendanceReport(employeeId: string, month: string) {
  const valid =
    reportingEmployeeId.test(employeeId) && reportingMonth.test(month);
  return queryOptions({
    queryKey: ["attendance-report", employeeId, month],
    queryFn: valid
      ? async ({ client, signal }) => {
          try {
            const filters = new URLSearchParams({ employeeId, month });
            return await apiRequest<AttendanceReport>(
              `reports/attendance?${filters}`,
              undefined,
              signal,
            );
          } catch (error) {
            refreshSessionOnAccessError(client, error);
            throw error;
          }
        }
      : skipToken,
    enabled: valid,
    retry: false,
    networkMode: "always",
    meta: { private: true },
  });
}
