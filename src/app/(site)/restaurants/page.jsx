import { HydrationBoundary } from "@tanstack/react-query";
import { Suspense } from "react";
import { JsonLd } from "@/core/json-ld";
import { pageMeta, SITE_URL } from "@/core/site";
import Restaurants from "@/customer/screens/restaurants";
import { readNearby, restaurantsData } from "@/customer/server";

export const metadata = pageMeta({
  title: "Restaurants in Dibai: menus and online order",
  description:
    "All restaurants, sweet shops, bakeries and cafes in Dibai, Bulandshahr that you can find on DEat. See menus and prices and order food online.",
  path: "/restaurants",
});

export default async function Page() {
  const restaurants = (await readNearby())?.restaurants ?? [];
  return (
    <HydrationBoundary state={await restaurantsData()}>
      {restaurants.length > 0 ? (
        <JsonLd
          data={{
            "@type": "ItemList",
            name: "Restaurants in Dibai",
            itemListElement: restaurants.map((r, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: r.name,
              url: `${SITE_URL}/restaurant/${r.id}`,
            })),
          }}
        />
      ) : null}
      <Suspense>
        <Restaurants />
      </Suspense>
    </HydrationBoundary>
  );
}
