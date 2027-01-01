import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { ApiError, authRequest, type Account } from "./api";

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  networkMode: "always",
  queryFn: async () => {
    try {
      return await authRequest<Account>("me");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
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
