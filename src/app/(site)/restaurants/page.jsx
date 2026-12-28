import { HydrationBoundary } from "@tanstack/react-query";
import { Suspense } from "react";
import Restaurants from "@/customer/screens/restaurants";
import { restaurantsData } from "@/customer/server";

export const metadata = {
  title: "Restaurants near you",
  alternates: { canonical: "/restaurants" },
};

export default async function Page() {
  return (
    <HydrationBoundary state={await restaurantsData()}>
      <Suspense>
        <Restaurants />
      </Suspense>
    </HydrationBoundary>
  );
}
