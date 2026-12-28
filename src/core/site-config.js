import { useQuery } from "@tanstack/react-query";

/** What the server can do right now (sign-in by SMS, nutrition, payment methods). Empty while loading. */
export function useSiteConfig() {
  const { data } = useQuery({
    queryKey: ["site-config"],
    queryFn: async () => {
      const res = await fetch("/api/v1/public/config");
      if (!res.ok) throw new Error("Settings could not be loaded");
      return res.json();
    },
    staleTime: 5 * 60_000,
  });
  return data ?? {};
}
