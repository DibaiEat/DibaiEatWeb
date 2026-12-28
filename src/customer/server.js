import "server-only";
import { dehydrate, QueryClient } from "@tanstack/react-query";
import { cache } from "react";
import { HOME_TOWN } from "@/customer/lib/town";
import { getApi } from "@/server/bootstrap";
import { createTtlCache } from "@/server/modules/public/ttl-cache";

// What visitors may see, read on the server for the first page: search engines find it and a phone
// shows it at once. The same few seconds of cache as /api/v1/public.
const answers = createTtlCache({ ttlMs: 20_000, max: 500 });
const near = { lat: Number(HOME_TOWN.lat.toFixed(3)), lng: Number(HOME_TOWN.lng.toFixed(3)) };

const read = (key, load) =>
  cache(async (id) => {
    try {
      return await answers.get(`${key}:${id}`, async () =>
        JSON.parse(JSON.stringify(await load((await getApi()).locals.guest, id))),
      );
    } catch (err) {
      if (err?.status === 404) return { missing: true };
      console.error(`first page (${key}):`, err?.message); // the page still opens and asks again itself
      return null;
    }
  });

const readHome = read("home", (g) => g.discovery.home(null, near));
export const readNearby = read("nearby", async (g) => ({
  restaurants: await g.discovery.listNearby(null, { ...near, limit: 50, offset: 0 }),
}));
/** For the sitemap: not only the first fifty. */
export const readAllRestaurants = read("all", async (g) => ({
  restaurants: await g.discovery.listNearby(null, { ...near, limit: 300, offset: 0 }),
}));
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const oneRestaurant = read("one", async (g, id) => ({
  restaurant: await g.restaurants.get(null, id),
}));
export const readRestaurant = async (id) => (UUID.test(id) ? oneRestaurant(id) : { missing: true });
const readMenu = read("menu", async (g, id) => ({
  items: (await g.menu.listMenu(null, id)).map(({ lowStockThreshold: _hidden, ...item }) => item),
}));
const readCategories = read("categories", async (g) => ({
  categories: await g.categories.tree(null),
}));

/** Data for <HydrationBoundary>, under the keys the screens use. Failed reads are left out. */
async function filled(entries) {
  const store = new QueryClient();
  await Promise.all(
    entries.map(async ([key, reading]) => {
      const data = await reading;
      if (data && !data.missing) store.setQueryData(key, data);
    }),
  );
  return dehydrate(store);
}

const at = [HOME_TOWN.lat.toFixed(3), HOME_TOWN.lng.toFixed(3)];
export const homeData = () => filled([[["home", ...at], readHome()]]);
export const restaurantsData = () =>
  filled([
    [["nearby", ...at], readNearby()],
    [["home", ...at], readHome()],
  ]);
export const restaurantData = (id) =>
  filled([
    [["restaurant", id], readRestaurant(id)],
    [["menu", id], readMenu(id)],
    [["categories"], readCategories()],
  ]);
