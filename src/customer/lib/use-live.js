import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "@/native/router";
import { useCallback, useState } from "react";

/**
 * Keeps an open screen up to date, so what a restaurant or the DEat team changes (open/closed, prices,
 * sold out, banners) shows up without leaving the page. Returns the `refetchInterval` for a query: only
 * the screen in front asks, and coming back to it refreshes at once whatever got old meanwhile.
 */
export function useLive(ms) {
  const queryClient = useQueryClient();
  const [inFront, setInFront] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setInFront(true);
      queryClient.refetchQueries({ type: "active", stale: true });
      return () => setInFront(false);
    }, [queryClient]),
  );
  return inFront ? ms : false;
}
