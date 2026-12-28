"use client";

import { useT } from "@/core/i18n";
import { useInfiniteQuery } from "@tanstack/react-query";
import { FlatList, Text, View } from "@/native";
import { getReviews } from "@/vendor/api/endpoints";
import { Button, EmptyState, ErrorState, Loading, Screen, Stars } from "@/vendor/components/ui";
import { PageHeader, Panel } from "@/vendor/components/vendor-ui";
import { formatDateTime } from "@/vendor/lib/format";
import { restaurantGate } from "@/vendor/components/gate";
import { useRestaurant } from "@/vendor/state/restaurant";

const PAGE = 20;

/** Dish reviews from customers (first name and initial only; the server hides the rest). */
export default function Reviews() {
  const t = useT();
  const mine = useRestaurant();
  const { restaurant } = mine;
  const restaurantId = restaurant?.id;
  const reviews = useInfiniteQuery({
    queryKey: ["reviews", restaurantId],
    enabled: Boolean(restaurantId),
    initialPageParam: undefined,
    queryFn: ({ pageParam }) => getReviews(restaurantId, { limit: PAGE, before: pageParam }),
    getNextPageParam: (last) =>
      last.reviews.length === PAGE ? last.reviews[last.reviews.length - 1].createdAt : undefined,
  });

  const hasRating = restaurant && restaurant.rating !== null && restaurant.ratingCount > 0;

  const gate = restaurantGate(mine, t("customer.reviews"));
  if (gate) return gate;

  return (
    <Screen wide>
      <PageHeader title={t("customer.reviews")} />
      {reviews.isLoading ? (
        <Loading />
      ) : reviews.isError ? (
        <ErrorState error={reviews.error} onRetry={reviews.refetch} />
      ) : (
        <FlatList
          data={reviews.data.pages.flatMap((p) => p.reviews)}
          keyExtractor={(r) => r.id}
          refreshing={reviews.isRefetching && !reviews.isFetchingNextPage}
          onRefresh={reviews.refetch}
          showsVerticalScrollIndicator={false}
          listClassName="lg:grid lg:grid-cols-2 lg:gap-x-5 lg:gap-y-1 2xl:grid-cols-3"
          contentContainerStyle={{ paddingBottom: 24 }}
          ListHeaderComponent={
            hasRating ? (
              <Panel className="mb-3 flex-row items-center">
                <Text className="mr-4 text-[40px] font-extrabold text-ink-900">
                  {restaurant.rating.toFixed(1)}
                </Text>
                <View>
                  <Stars value={Math.round(restaurant.rating)} size={22} />
                  <Text className="mt-0.5 text-[13px] text-ink-500">
                    {restaurant.ratingCount === 1
                      ? t("customer.countRatings2One")
                      : t("customer.countRatings2", { count: restaurant.ratingCount })}
                  </Text>
                </View>
              </Panel>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              title={t("customer.noReviewsYet")}
              message={t("partner.customersCanRateTheirDishesAfter")}
            />
          }
          ListFooterComponent={
            reviews.hasNextPage ? (
              <Button
                title={t("partner.loadMore")}
                variant="secondary"
                loading={reviews.isFetchingNextPage}
                onPress={() => reviews.fetchNextPage()}
              />
            ) : null
          }
          renderItem={({ item: r }) => (
            <Panel className="mb-2.5 lg:mb-3 lg:flex-1">
              <View className="flex-row items-center justify-between">
                <Text className="flex-1 pr-2 text-[15px] font-extrabold text-ink-900">
                  {r.itemName ?? t("partner.dish")}
                </Text>
                <Stars value={r.rating} size={16} />
              </View>
              {r.comment ? (
                <Text className="mt-1.5 text-[14px] text-ink-700">“{r.comment}”</Text>
              ) : null}
              <Text className="mt-1.5 text-[12px] text-ink-500">
                {r.reviewer} · {formatDateTime(r.createdAt)}
              </Text>
            </Panel>
          )}
        />
      )}
    </Screen>
  );
}
