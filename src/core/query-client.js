import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api-client";

export const createQueryClient = (staleTime) =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime,
        // Never retry client errors (400/401/403/404/409): they will not fix themselves.
        retry: (count, error) =>
          count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  });
