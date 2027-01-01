import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/features/auth/api";
import { sessionQuery } from "@/features/auth/session";

export type Employee = {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  active: boolean;
};

export type EmployeePage = {
  employees: Employee[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type CreatedEmployee = { employee: Employee; temporaryPassword: string };

export const employeeQueries = ["employees"] as const;

function reviewSession(
  client: ReturnType<typeof useQueryClient>,
  error: unknown,
) {
  if (
    error instanceof ApiError &&
    (error.status === 401 ||
      error.code === "PASSWORD_CHANGE_REQUIRED" ||
      error.code === "FORBIDDEN")
  ) {
    void client.invalidateQueries({ queryKey: sessionQuery.queryKey });
  }
}

const privateQuery = {
  retry: false,
  networkMode: "always",
  meta: { private: true },
} as const;

export function listEmployees(search: string, status: string, page: number) {
  const params = new URLSearchParams({
    search,
    page: String(page),
    limit: "10",
  });
  if (status) params.set("status", status);
  return queryOptions({
    ...privateQuery,
    queryKey: [...employeeQueries, "list", { search, status, page }],
    queryFn: async ({ client, signal }) => {
      try {
        return await apiRequest<EmployeePage>(
          `employees?${params}`,
          undefined,
          signal,
        );
      } catch (error) {
        reviewSession(client, error);
        throw error;
      }
    },
  });
}

export function employeeProfile(id: string) {
  return queryOptions({
    ...privateQuery,
    queryKey: [...employeeQueries, "profile", id],
    queryFn: async ({ client, signal }) => {
      try {
        return await apiRequest<Employee>(
          `employees/${encodeURIComponent(id)}`,
          undefined,
          signal,
        );
      } catch (error) {
        reviewSession(client, error);
        throw error;
      }
    },
  });
}

export function useEmployeeWrites() {
  const client = useQueryClient();
  return {
    refresh: () => client.invalidateQueries({ queryKey: employeeQueries }),
    handleError: (error: Error) => reviewSession(client, error),
  };
}
