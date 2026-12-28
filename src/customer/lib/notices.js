import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "@/native";
import { router, usePath } from "@/native/router";
import { getNotifications, markNotificationsRead } from "@/customer/api/endpoints";
import { queryClient } from "@/customer/lib/api";
import { useAuth } from "@/customer/state/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const POLL_MS = 30_000;

/** The page a notification is about, or null. */
export const noticePath = (data) => {
  if (typeof data?.orderId === "string" && UUID.test(data.orderId)) return `/order/${data.orderId}`;
  if (data?.chat) return "/support";
  return data?.subscriptionId ? "/subscriptions" : null;
};

/** The unread ones that were not there before. The first answer (`seen` is null) is never news. */
export const freshNotices = (seen, notifications) =>
  seen ? notifications.filter((n) => !n.read && !seen.has(n.id)) : [];

/** Shows a toast for each new notification, whichever page is open. */
export function useNoticeToasts() {
  const path = usePath();
  const user = useAuth((s) => (s.status === "signedIn" ? (s.user?.id ?? "me") : null));
  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: getNotifications,
    enabled: Boolean(user),
    refetchInterval: POLL_MS, // only while this tab is on the screen
  });

  const seen = useRef({ user: null, ids: null });
  const here = useRef(path);
  useEffect(() => {
    here.current = path;
  }, [path]);
  useEffect(() => {
    if (!user) seen.current = { user: null, ids: null };
    if (!user || !data) return;
    const before = seen.current.user === user ? seen.current.ids : null;
    for (const n of freshNotices(before, data.notifications).slice(0, 2)) {
      const to = noticePath(n.data) ?? "/notifications";
      // Already looking at it.
      if (here.current === to || here.current === "/notifications") continue;
      toast.info(n.title, n.body, () => {
        markNotificationsRead({ ids: [n.id] })
          .then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }))
          .catch(() => {}); // it stays unread in the list
        router.push(to);
      });
    }
    seen.current = { user, ids: new Set(data.notifications.map((n) => n.id)) };
  }, [data, user]);
}
