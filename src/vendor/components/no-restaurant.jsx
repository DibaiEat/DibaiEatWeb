import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "@/native/router";
import { useEffect } from "react";
import { Text, View } from "@/native";
import { getMyApplication } from "@/vendor/api/endpoints";
import { client } from "@/vendor/lib/api";
import { ErrorState, Loading } from "@/vendor/components/ui";
import { BigButton, Panel } from "@/vendor/components/vendor-ui";

/** Shown to a signed-in person who has no restaurant yet: apply, or see how their application is doing. */
export function NoRestaurant() {
  const t = useT();
  const queryClient = useQueryClient();
  const application = useQuery({
    queryKey: ["my-application"],
    queryFn: getMyApplication,
    // Under review: look again now and then, so the approval shows up by itself.
    refetchInterval: (q) => (q.state.data?.application?.status === "pending" ? 20_000 : false),
  });
  const a = application.data?.application;
  const approved = a?.status === "approved";
  // Approved: this sign-in was made before the person became an owner, so renew it first, then load
  // the list of restaurants again.
  useEffect(() => {
    if (!approved) return;
    client
      .renewSession()
      .finally(() => queryClient.invalidateQueries({ queryKey: ["my-restaurants"] }));
  }, [approved, queryClient]);

  if (application.isLoading) return <Loading />;
  // Never offer "register" when we do not know whether an application is already waiting.
  if (application.isError)
    return <ErrorState error={application.error} onRetry={application.refetch} />;

  const pending = a?.status === "pending";
  const rejected = a?.status === "rejected";
  return (
    <View className="flex-1 justify-center">
      <Panel className="items-center !p-6">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-brand-50">
          <Ionicons
            name={pending ? "hourglass-outline" : "storefront-outline"}
            size={40}
            color="#D9430F"
          />
        </View>
        <Text className="mt-4 text-center text-[20px] font-extrabold text-ink-900">
          {pending ? t("partner.applicationUnderReview") : t("partner.registerYourRestaurant2")}
        </Text>
        <Text className="mt-2 text-center text-[14px] text-ink-500">
          {pending
            ? t("partner.weReceivedTheApplicationForThe", { name: a.name })
            : rejected
              ? t("partner.yourLastApplicationForWasNot", {
                  name: a.name,
                  value: a.reviewNote ? `: ${a.reviewNote.replace(/[.\s]+$/, "")}` : "",
                })
              : t("partner.addYourRestaurantDetailsAndThe")}
        </Text>
        {pending ? null : (
          <View className="mt-5 w-full">
            <BigButton
              title={t("partner.registerRestaurant")}
              onPress={() => router.push("/register")}
            />
            <Text className="mt-3 text-center text-[12px] text-ink-500">
              {t("partner.useASeparateEmailForYour")}
            </Text>
          </View>
        )}
      </Panel>
    </View>
  );
}
