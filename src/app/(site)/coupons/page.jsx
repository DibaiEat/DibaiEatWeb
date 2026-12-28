import { Suspense } from "react";
import { pageMeta } from "@/core/site";
import Screen from "@/customer/screens/coupons";

export const metadata = pageMeta({
  title: "Food coupons and offers in Dibai",
  description: "Coupons and offers for food orders from restaurants in Dibai, Bulandshahr on DEat.",
  path: "/coupons",
});

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
