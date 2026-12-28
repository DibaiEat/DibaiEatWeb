import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api.js";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // The panel stays open all day: every page keeps itself up to date (only while it is on screen).
      refetchInterval: 30_000,
      refetchOnWindowFocus: true,
      // Never retry client errors (400/401/403/404/409): they will not fix themselves.
      retry: (count, error) =>
        count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});
