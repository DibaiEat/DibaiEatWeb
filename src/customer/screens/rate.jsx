"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "@/native/router";
import { useMemo, useState } from "react";
import { ScrollView, Text, TextInput, View, toast } from "@/native";
import { getOrder, getOrderReviews, submitReviews } from "@/customer/api/endpoints";
import { AreaHeader } from "@/customer/components/home-ui";
import { useT } from "@/core/i18n";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  Stars,
  errorText,
} from "@/customer/components/ui";
import { goBack } from "@/customer/lib/nav";

/** One block: stars plus an optional comment. */
function RatingBox({ title, value, onChange, comment, onComment, placeholder }) {
  return (
    <Card className="mb-3">
      <Text className="mb-2 font-semibold text-ink-900">{title}</Text>
      <Stars value={value} onChange={onChange} />
      {value > 0 ? (
        <TextInput
          value={comment}
          onChangeText={onComment}
          placeholder={placeholder}
          placeholderTextColor="#B8B8C0"
          maxLength={500}
          multiline
          className="mt-3 min-h-[44px] rounded-xl border border-ink-100 bg-white px-3 py-2 text-ink-900"
        />
      ) : null}
    </Card>
  );
}

export default function RateOrder() {
  const t = useT();
  const { orderId } = useLocalSearchParams();
  const queryClient = useQueryClient();
  const order = useQuery({ queryKey: ["order", orderId], queryFn: () => getOrder(orderId) });
  const mine = useQuery({
    queryKey: ["reviews", orderId],
    queryFn: () => getOrderReviews(orderId),
  });
  const [stars, setStars] = useState({});
  const [comments, setComments] = useState({});

  const o = order.data?.order;
  const done = mine.data?.reviews ?? [];
  const ratedItems = new Set(done.filter((r) => r.targetType === "item").map((r) => r.itemId));
  const driverRated = done.some((r) => r.targetType === "driver");

  // One row per dish (the same dish ordered in two sizes is rated once).
  const dishes = useMemo(() => {
    const seen = new Map();
    for (const i of o?.items ?? []) if (i.itemId && !seen.has(i.itemId)) seen.set(i.itemId, i.name);
    return [...seen].map(([itemId, name]) => ({ itemId, name }));
  }, [o]);

  const submit = useMutation({
    mutationFn: () => {
      const items = dishes
        .filter((d) => !ratedItems.has(d.itemId) && stars[d.itemId] > 0)
        .map((d) => ({
          itemId: d.itemId,
          rating: stars[d.itemId],
          ...(comments[d.itemId]?.trim() ? { comment: comments[d.itemId].trim() } : {}),
        }));
      const driver =
        o?.hasDriver && !driverRated && stars.driver > 0
          ? {
              rating: stars.driver,
              ...(comments.driver?.trim() ? { comment: comments.driver.trim() } : {}),
            }
          : undefined;
      return submitReviews(orderId, { items, ...(driver ? { driver } : {}) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reviews", orderId] });
      queryClient.invalidateQueries({ queryKey: ["restaurant"] });
      queryClient.invalidateQueries({ queryKey: ["menu"] });
      toast.success(t("rating.thanks"));
      goBack();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  if (order.isLoading || mine.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (order.isError || mine.isError)
    return (
      <Screen>
        <ErrorState
          error={order.error ?? mine.error}
          onRetry={() => {
            order.refetch();
            mine.refetch();
          }}
        />
      </Screen>
    );

  const anyNew =
    dishes.some((d) => !ratedItems.has(d.itemId) && stars[d.itemId] > 0) ||
    (o.hasDriver && !driverRated && stars.driver > 0);
  const nothingLeft =
    dishes.every((d) => ratedItems.has(d.itemId)) && (!o.hasDriver || driverRated);

  return (
    <Screen padded={false}>
      <AreaHeader back showArea={false} title={t("rating.title")} art="heart" />
      <View className="flex-1 px-4 pt-3">
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {nothingLeft ? (
            <EmptyState art="bag" title={t("rating.alreadyRated")} />
          ) : (
            <>
              <Text className="mb-2 text-ink-500">{t("rating.pick")}</Text>
              <Text className="mb-2 mt-2 text-lg font-bold text-ink-900">{t("rating.dishes")}</Text>
              {dishes
                .filter((d) => !ratedItems.has(d.itemId))
                .map((d) => (
                  <RatingBox
                    key={d.itemId}
                    title={d.name}
                    value={stars[d.itemId] ?? 0}
                    onChange={(n) => setStars((s) => ({ ...s, [d.itemId]: n }))}
                    comment={comments[d.itemId] ?? ""}
                    onComment={(v) => setComments((c) => ({ ...c, [d.itemId]: v }))}
                    placeholder={`${t("rating.comment")} ${t("common.optional")}`}
                  />
                ))}
              {o.hasDriver && !driverRated ? (
                <>
                  <Text className="mb-2 mt-2 text-lg font-bold text-ink-900">
                    {t("rating.driver")}
                  </Text>
                  <RatingBox
                    title={t("rating.driver")}
                    value={stars.driver ?? 0}
                    onChange={(n) => setStars((s) => ({ ...s, driver: n }))}
                    comment={comments.driver ?? ""}
                    onComment={(v) => setComments((c) => ({ ...c, driver: v }))}
                    placeholder={`${t("rating.comment")} ${t("common.optional")}`}
                  />
                </>
              ) : null}
              <View className="pb-8">
                <Button
                  title={t("rating.submit")}
                  loading={submit.isPending}
                  disabled={!anyNew}
                  onPress={() => {
                    submit.mutate();
                  }}
                />
              </View>
            </>
          )}
        </ScrollView>
      </View>
    </Screen>
  );
}
