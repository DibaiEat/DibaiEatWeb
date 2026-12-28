import { createAuthStore } from "@/core/auth-store";
import { client, queryClient } from "@/driver/lib/api";

export const useAuth = createAuthStore({ appId: "driver", client, queryClient });
