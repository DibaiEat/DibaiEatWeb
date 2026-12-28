import { Suspense } from "react";
import { pageMeta } from "@/core/site";
import Screen from "@/customer/screens/search";

export const metadata = pageMeta({
  title: "Explore food in Dibai: pizza, burger, biryani and more",
  description:
    "Search dishes and restaurants in Dibai: pizza, burgers, biryani, paneer, sweets and more, with prices, delivered to your home.",
  path: "/search",
});

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
