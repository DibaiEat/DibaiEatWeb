"use client";

import { Ionicons } from "@/native/icons";
import { useT } from "@/core/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { FlatList, Pressable, Text, View } from "@/native";
import { getNotifications, markNotificationsRead } from "@/customer/api/endpoints";
import { AreaHeader } from "@/customer/components/home-ui";
import { Button, EmptyState, ErrorState, Loading, Screen } from "@/customer/components/ui";
import { formatDateTime } from "@/customer/lib/format";
import { noticePath } from "@/customer/lib/notices";

/** The picture of a notification, by the page it opens. */
const iconOf = (data) =>
  data?.orderId
    ? "bicycle"
    : data?.chat
      ? "chatbubbles-outline"
      : data?.subscriptionId
        ? "repeat"
        : "notifications";

export default function Notifications() {
  const t = useT();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["notifications"], queryFn: getNotifications });
  const read = useMutation({
    mutationFn: (body) => markNotificationsRead(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  function open(n) {
    if (!n.read) read.mutate({ ids: [n.id] });
    const to = noticePath(n.data);
    if (to) router.push(to);
  }

  const unread = query.data?.unreadCount ?? 0;
  return (
    <Screen padded={false}>
      <AreaHeader back showArea={false} title={t("notifications.title")} art="bell" />
      <View className="flex-1 px-4 pt-3">
        {unread > 0 ? (
          <View className="mb-2">
            <Button
              title={t("notifications.markAll")}
              variant="secondary"
              loading={read.isPending}
              onPress={() => read.mutate({ all: true })}
            />
          </View>
        ) : null}
        {query.isLoading ? (
          <Loading />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={query.refetch} />
        ) : (
          <FlatList
            data={query.data.notifications}
            keyExtractor={(n) => n.id}
            refreshing={query.isRefetching}
            onRefresh={query.refetch}
            ListEmptyComponent={
              <EmptyState
                art="bell"
                title={t("notifications.title")}
                message={t("notifications.empty")}
              />
            }
            renderItem={({ item: n }) => (
              <Pressable
                onPress={() => open(n)}
                className={`mb-3 flex-row items-center rounded-[24px] bg-white p-4 shadow-[0_8px_24px_rgba(120,40,10,.08)] active:opacity-90 md:p-5 ${n.read ? "" : "border-l-[6px] border-brand-600"}`}
              >
                <View
                  className={`h-12 w-12 items-center justify-center rounded-full md:h-14 md:w-14 ${n.read ? "bg-[#FFF0D2]" : "bg-brand-600"}`}
                >
                  <Ionicons name={iconOf(n.data)} size={24} color={n.read ? "#D97706" : "#fff"} />
                </View>
                <View className="ml-4 flex-1">
                  <Text className="text-[16px] font-extrabold text-ink-900 md:text-[18px]">
                    {n.title}
                  </Text>
                  <Text className="mt-0.5 text-[14px] text-ink-700 md:text-[16px]">{n.body}</Text>
                  <Text className="mt-1 text-xs text-ink-500">{formatDateTime(n.createdAt)}</Text>
                </View>
              </Pressable>
            )}
          />
        )}
      </View>
    </Screen>
  );
}
