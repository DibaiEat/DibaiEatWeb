"use client";

import { Ionicons } from "@/native/icons";
import { useT } from "@/core/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, FlatList, Text, View } from "@/native";
import { deleteSubscription, getSubscriptions, updateSubscription } from "@/customer/api/endpoints";
import { AreaHeader } from "@/customer/components/home-ui";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  Pill,
  Screen,
  errorText,
} from "@/customer/components/ui";
import { formatDateTime } from "@/customer/lib/format";
import { clock12 } from "@/shared/hours";

function Subscription({ s, onChanged }) {
  const t = useT();
  const toggle = useMutation({
    mutationFn: () =>
      updateSubscription(s.id, { status: s.status === "active" ? "paused" : "active" }),
    onSuccess: onChanged,
    onError: (e) => Alert.alert(errorText(e)),
  });
  const remove = useMutation({
    mutationFn: () => deleteSubscription(s.id),
    onSuccess: onChanged,
    onError: (e) => Alert.alert(errorText(e)),
  });
  const days = s.weekdays.map((d) => t(`days.${d}`)).join("\u00A0• ");

  return (
    <Card className="mb-4 !rounded-[28px] !border-0 !p-5 shadow-[0_10px_30px_rgba(120,40,10,.09)] md:!p-7">
      <View className="flex-row items-center justify-between">
        <View className="mr-3 h-12 w-12 items-center justify-center rounded-full bg-[#FFC21A]">
          <Ionicons name="calendar" size={24} color="#7C0909" />
        </View>
        <Text
          className="flex-1 text-[clamp(16px,5vw,18px)] font-extrabold text-ink-900 md:text-[21px]"
          numberOfLines={4}
        >
          {s.restaurantName ?? ""}
        </Text>
        {s.status === "paused" ? <Pill label={t("subs.paused")} tone="neutral" /> : null}
      </View>
      <Text className="mt-3 text-[15px] font-semibold text-ink-900">
        {s.items.map((i) => `${i.quantity} × ${i.name ?? "…"}`).join(", ")}
      </Text>
      <Text className="mt-1 text-sm text-ink-500">{`${days}\u00A0• ${clock12(s.orderTime)}`}</Text>
      {s.nextRunAt ? (
        <Text className="mt-1 text-sm text-ink-500">
          {t("subs.next", { when: formatDateTime(s.nextRunAt) })}
        </Text>
      ) : null}
      {s.lastError ? (
        <Text className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">
          {t("subs.lastFailed", { reason: s.lastError })}
        </Text>
      ) : null}
      <View className="mt-4 flex-row gap-3 md:max-w-[460px]">
        <View className="flex-1">
          <Button
            title={s.status === "active" ? t("subs.pause") : t("subs.resume")}
            variant="secondary"
            loading={toggle.isPending}
            onPress={() => toggle.mutate()}
          />
        </View>
        <View className="flex-1">
          <Button
            title={t("common.delete")}
            variant="danger"
            loading={remove.isPending}
            onPress={() =>
              Alert.alert(t("subs.deleteConfirm"), "", [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("common.delete"), style: "destructive", onPress: () => remove.mutate() },
              ])
            }
          />
        </View>
      </View>
    </Card>
  );
}

export default function Subscriptions() {
  const t = useT();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["subscriptions"], queryFn: getSubscriptions });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["subscriptions"] });

  return (
    <Screen padded={false}>
      <AreaHeader back showArea={false} title={t("subs.title")} art="calendar" />
      <View className="flex-1 px-4 pt-3">
        {query.isLoading ? (
          <Loading />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={query.refetch} />
        ) : (
          <FlatList
            data={query.data.subscriptions}
            keyExtractor={(s) => s.id}
            renderItem={({ item }) => <Subscription s={item} onChanged={refresh} />}
            ListEmptyComponent={
              <EmptyState art="calendar" title={t("subs.title")} message={t("subs.empty")} />
            }
            showsVerticalScrollIndicator={false}
            refreshing={query.isRefetching}
            onRefresh={query.refetch}
          />
        )}
      </View>
    </Screen>
  );
}
