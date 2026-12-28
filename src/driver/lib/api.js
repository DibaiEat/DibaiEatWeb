import { createApiClient } from "@/core/api-client";
import { createQueryClient } from "@/core/query-client";

export { ApiError } from "@/core/api-client";
export const client = createApiClient({ appId: "driver" });
export const queryClient = createQueryClient(3_000);
export const { api } = client;
