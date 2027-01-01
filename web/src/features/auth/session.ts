import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { ApiError, authRequest, type Account } from "./api";

const sessionKey = ["session"] as const;

export function refreshSessionOnAccessError(
  client: ReturnType<typeof useQueryClient>,
  error: unknown,
) {
  if (
    error instanceof ApiError &&
    (error.status === 401 ||
      error.code === "PASSWORD_CHANGE_REQUIRED" ||
      error.code === "FORBIDDEN")
  ) {
    void client.invalidateQueries({ queryKey: sessionKey });
  }
}

export const sessionQuery = queryOptions({
  queryKey: sessionKey,
  networkMode: "always",
  queryFn: async ({ client }) => {
    try {
      const account = await authRequest<Account>("me");
      const previous = client.getQueryData<Account | null>(sessionKey);
      if (previous && previous.id !== account.id) {
        client.removeQueries({
          predicate: (query) => query.meta?.private === true,
        });
      }
      return account;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        client.removeQueries({
          predicate: (query) => query.meta?.private === true,
        });
        return null;
      }
      throw error;
    }
  },
  retry: false,
});

export function useAccountMutation(
  action: "login" | "change-password" | "logout",
) {
  const client = useQueryClient();

  return useMutation({
    networkMode: "always",
    onMutate: () => client.cancelQueries({ queryKey: sessionQuery.queryKey }),
    mutationFn: async (fields: Record<string, string>) => {
      if (action !== "logout") return authRequest<Account>(action, fields);
      try {
        await authRequest<void>("logout", {});
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) throw error;
      }
      return null;
    },
    onSuccess: async (account) => {
      await client.cancelQueries({ queryKey: sessionQuery.queryKey });
      if (action === "logout" || action === "login") {
        client.removeQueries({
          predicate: (query) => query.meta?.private === true,
        });
      }
      client.setQueryData(sessionQuery.queryKey, account);
    },
    onError: (error) => {
      if (
        action !== "login" &&
        error instanceof ApiError &&
        [401, 409].includes(error.status)
      ) {
        void client.invalidateQueries({ queryKey: sessionQuery.queryKey });
      }
    },
  });
}
