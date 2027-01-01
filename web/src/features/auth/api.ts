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
  ) {
    super(message);
  }
}

export async function authRequest<T>(
  action: "me" | "login" | "logout" | "change-password",
  body?: Record<string, string>,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/auth/${action}`, {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      ...(body && {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Hours-CSRF": "1" },
        body: JSON.stringify(body),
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
    );
  }
  return result as T;
}
