import { HydrationBoundary } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { breadcrumbs, JsonLd } from "@/core/json-ld";
import { pageMeta, SITE_URL } from "@/core/site";
import Restaurant from "@/customer/screens/restaurant";
import { coverOf } from "@/customer/lib/food-images";
import { readRestaurant, restaurantData } from "@/customer/server";
import { DAYS, validHours } from "@/shared/hours";

/** The restaurant's own cover in the shape of a share card (ImageKit cuts it), or our own card. */
function shareImage(r) {
  const cover = coverOf({ coverUrl: r.coverUrl });
  if (!cover?.startsWith("https://ik.imagekit.io/")) return undefined;
  const url = `${cover}${cover.includes("?") ? "&" : "?"}tr=w-1200,h-630,f-jpg`;
  return { url, width: 1200, height: 630, alt: r.name };
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const r = (await readRestaurant(id))?.restaurant;
  if (!r) return { title: "Restaurant" };
  const cuisines = (r.cuisines ?? []).slice(0, 4).join(", ");
  const place = r.city ? `, ${r.city}` : "";
  return pageMeta({
    title: `${r.name}${place}: menu and online order`,
    description: `Order online from ${r.name}${r.city ? ` in ${r.city}` : ""}${cuisines ? `: ${cuisines}` : ""}. See the menu and prices, and track your order live.`,
    path: `/restaurant/${id}`,
    image: shareImage(r),
  });
}

/** The same time twice means open all day. */
const openingHours = (hours) =>
  validHours(hours)
    ? hours.flatMap((slot, day) =>
        slot
          ? {
              "@type": "OpeningHoursSpecification",
              dayOfWeek: DAYS[day],
              opens: slot[0] === slot[1] ? "00:00" : slot[0],
              closes: slot[0] === slot[1] ? "23:59" : slot[1],
            }
          : [],
      )
    : undefined;

function forSearch(r) {
  const url = `${SITE_URL}/restaurant/${r.id}`;
  return {
    "@graph": [
      {
        "@type": "Restaurant",
        "@id": url,
        name: r.name,
        url,
        image: coverOf(r) ?? undefined,
        servesCuisine: r.cuisines ?? undefined,
        address: {
          "@type": "PostalAddress",
          streetAddress: r.addressLine,
          addressLocality: r.city,
          addressCountry: "IN",
        },
        ...(r.latitude != null && r.longitude != null
          ? { geo: { "@type": "GeoCoordinates", latitude: r.latitude, longitude: r.longitude } }
          : {}),
        openingHoursSpecification: openingHours(r.openingHours),
        ...(r.ratingCount > 0
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: r.rating,
                ratingCount: r.ratingCount,
              },
            }
          : {}),
      },
      breadcrumbs([
        ["Home", `${SITE_URL}/`],
        ["Restaurants", `${SITE_URL}/restaurants`],
        [r.name, url],
      ]),
    ],
  };
}

export default async function Page({ params }) {
  const { id } = await params;
  const found = await readRestaurant(id);
  if (found?.missing) notFound();
  return (
    <HydrationBoundary state={await restaurantData(id)}>
      {found ? <JsonLd data={forSearch(found.restaurant)} /> : null}
      <Suspense>
        <Restaurant />
      </Suspense>
    </HydrationBoundary>
  );
}
