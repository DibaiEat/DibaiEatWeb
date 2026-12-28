import { SITE_URL } from "@/core/site";
import { readNearby } from "@/customer/server";

export const dynamic = "force-dynamic";

export default async function sitemap() {
  const restaurants = (await readNearby())?.restaurants ?? [];
  return [
    ...["", "/restaurants", "/coupons", "/privacy", "/terms"].map((path) => ({
      url: `${SITE_URL}${path}`,
    })),
    ...restaurants.map((r) => ({ url: `${SITE_URL}/restaurant/${r.id}` })),
  ];
}
