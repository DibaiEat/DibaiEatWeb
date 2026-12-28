import { HydrationBoundary } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SITE_URL } from "@/core/site";
import Restaurant from "@/customer/screens/restaurant";
import { coverOf } from "@/customer/lib/food-images";
import { readRestaurant, restaurantData } from "@/customer/server";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const r = (await readRestaurant(id))?.restaurant;
  if (!r) return { title: "Restaurant" };
  const cuisines = (r.cuisines ?? []).slice(0, 4).join(", ");
  const description = `Order online from ${r.name}${r.city ? ` in ${r.city}` : ""}${cuisines ? `: ${cuisines}` : ""}. See the menu and prices, and track your order live.`;
  const image = coverOf(r);
  return {
    title: `${r.name}: menu and online order`,
    description,
    alternates: { canonical: `/restaurant/${id}` },
    openGraph: { title: r.name, description, images: image ? [image] : ["/icon.png"] },
  };
}

/** What search engines read. "<" is escaped so no name or description can end the script element. */
const forSearch = (r) =>
  JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: r.name,
    url: `${SITE_URL}/restaurant/${r.id}`,
    image: coverOf(r) ?? undefined,
    servesCuisine: r.cuisines ?? undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: r.addressLine,
      addressLocality: r.city,
      addressCountry: "IN",
    },
    ...(r.ratingCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: r.rating,
            ratingCount: r.ratingCount,
          },
        }
      : {}),
  }).replace(/</g, "\\u003c");

export default async function Page({ params }) {
  const { id } = await params;
  const found = await readRestaurant(id);
  if (found?.missing) notFound();
  return (
    <HydrationBoundary state={await restaurantData(id)}>
      {found ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: forSearch(found.restaurant) }}
        />
      ) : null}
      <Suspense>
        <Restaurant />
      </Suspense>
    </HydrationBoundary>
  );
}
