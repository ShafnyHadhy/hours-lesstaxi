export type Account = {
  id: string;
  email: string;
  fullName: string;
  role: "ADMIN" | "EMPLOYEE";
  mustChangePassword: boolean;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(
  path: string,
  options?: { method: "POST" | "PATCH"; body: Record<string, string> },
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  const timeout = AbortSignal.timeout(15_000);
  try {
    response = await fetch(`/api/${path}`, {
      credentials: "same-origin",
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      ...(options && {
        method: options.method,
        headers: { "Content-Type": "application/json", "X-Hours-CSRF": "1" },
        body: JSON.stringify(options.body),
      }),
    });
  } catch {
    throw new ApiError(503, "The service is unavailable. Try again.");
  }
  if (response.status === 204) return undefined as T;
  const result = await response.json().catch(() => null);
  if (response.status >= 500 || result === null) {
    throw new ApiError(503, "The service is unavailable. Try again.");
  }
  if (!response.ok) {
    throw new ApiError(
      response.status,
      result.error?.message ?? "Request failed.",
      result.error?.code,
    );
  }
  return result as T;
}

export function authRequest<T>(
  action: "me" | "login" | "logout" | "change-password",
  body?: Record<string, string>,
): Promise<T> {
  return apiRequest<T>(`auth/${action}`, body && { method: "POST", body });
}
