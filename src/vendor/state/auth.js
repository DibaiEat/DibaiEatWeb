import { createAuthStore } from "@/core/auth-store";
import { client, queryClient } from "@/vendor/lib/api";

export const useAuth = createAuthStore({ appId: "vendor", client, queryClient });
