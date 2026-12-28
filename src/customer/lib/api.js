import { createApiClient } from "@/core/api-client";
import { createQueryClient } from "@/core/query-client";
import { router } from "@/native/router";

export const client = createApiClient({ appId: "customer" });
export const queryClient = createQueryClient(30_000);
export const { api, publicRequest } = client;

/** The sign-in page, coming back to where the person was. */
export const loginHref = (back) => ({ pathname: "/login", params: { next: back } });

// Visitors may look around; saving something (a favourite, an address, an order) needs an account.
client.setSignedOutHandler((method) => {
  if (method !== "GET") router.push(loginHref(window.location.pathname + window.location.search));
});
