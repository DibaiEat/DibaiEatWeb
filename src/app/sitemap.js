import { SITE_URL } from "@/core/site";
import { readAllRestaurants } from "@/customer/server";

export const dynamic = "force-dynamic";

export default async function sitemap() {
  const restaurants = (await readAllRestaurants())?.restaurants ?? [];
  return [
    ...["", "/restaurants", "/search", "/coupons", "/privacy", "/terms"].map((path) => ({
      url: `${SITE_URL}${path}`,
    })),
    ...restaurants.map((r) => ({ url: `${SITE_URL}/restaurant/${r.id}` })),
  ];
}
