import { createAuthStore } from "@/core/auth-store";
import { client, queryClient } from "@/customer/lib/api";
import { useCart } from "./cart";

export const useAuth = createAuthStore({
  appId: "customer",
  client,
  queryClient,
  onSignOut: () => useCart.getState().reset(), // the next person starts with an empty cart
});

export const useSignedIn = () => useAuth((s) => s.status === "signedIn");
