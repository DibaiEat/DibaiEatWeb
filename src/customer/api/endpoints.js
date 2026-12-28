import { api, client, publicRequest } from "@/customer/lib/api";

/** What anybody may see, signed in or not. */
const look = (path, query) => publicRequest(`/v1/public${path}`, { query });
/** Something personal: a visitor simply has none of it yet. */
const mine = (load, none) => async () => ((await client.signedIn()) ? load() : none);

export const getHome = (lat, lng) => look("/home", { lat, lng });
export const getNearby = (params) => look("/restaurants", params);
export const getRestaurant = (id) => look(`/restaurants/${id}`);
/** Whether the restaurant delivers to a point: { delivers, distanceKm, deliveryFeePaise }. */
export const getDelivery = (id, where) => look(`/restaurants/${id}/delivery`, where);
export const getMenu = (id) => look(`/restaurants/${id}/menu`);
export const getRestaurantReviews = (id, params) => look(`/restaurants/${id}/reviews`, params);
/** The categories come with the home answer; only banners that point at a category need them. */
export const getCategories = () => look("/categories");

/** `q` may be empty when a nutrition filter (`diet`) is chosen. */
export const search = (q, where, diet) =>
  look("/search", {
    ...(q ? { q } : {}),
    ...(diet ? { diet } : {}),
    ...(where ? { lat: where.lat, lng: where.lng } : {}),
  });
export const getSearchHistory = mine(() => api.get("/v1/search/history"), { history: [] });
export const addSearchHistory = async (query) =>
  (await client.signedIn()) ? api.post("/v1/search/history", { query }) : null;
export const clearSearchHistory = () => api.delete("/v1/search/history");

export const getFavorites = mine(() => api.get("/v1/favorites"), { restaurants: [], items: [] });
export const setFavorite = (kind, id, on) =>
  on ? api.put(`/v1/favorites/${kind}/${id}`) : api.delete(`/v1/favorites/${kind}/${id}`);

export const getAddresses = mine(() => api.get("/v1/addresses"), { addresses: [] });
export const createAddress = (body) => api.post("/v1/addresses", body);
export const updateAddress = (id, body) => api.patch(`/v1/addresses/${id}`, body);
export const deleteAddress = (id) => api.delete(`/v1/addresses/${id}`);

export const getProfile = () => api.get("/v1/me");
export const exportMyData = () => api.get("/v1/me/export");
export const deleteAccount = (body) => api.post("/v1/me/delete-account", body);
export const updateProfile = (body) => api.patch("/v1/me", body);

export const quoteOrder = (body) => api.post("/v1/orders/quote", body);
export const placeOrder = (body, idempotencyKey) =>
  api.post("/v1/orders", body, { "Idempotency-Key": idempotencyKey });
/** Newest first; `before` (the last order's placedAt) gives the next page. */
export const getOrders = (params) => api.get("/v1/orders", params);
export const getOrder = (id) => api.get(`/v1/orders/${id}`);
export const cancelOrder = (id, reason) =>
  api.post(`/v1/orders/${id}/cancel`, reason ? { reason } : {});

export const getWallet = () => api.get("/v1/wallet");
export const getCoupons = async (restaurantId) => {
  const query = restaurantId ? { restaurantId } : undefined;
  return (await client.signedIn()) ? api.get("/v1/coupons", query) : look("/coupons", query);
};
export const getTopupOptions = () => api.get("/v1/wallet/topup-options");
export const createTopup = (amountPaise) => api.post("/v1/wallet/topups", { amountPaise });
export const getTopup = (id) => api.get(`/v1/wallet/topups/${id}`);
export const payOrder = (id) => api.post(`/v1/orders/${id}/pay`, {});

// Ratings
export const getOrderReviews = (orderId) => api.get(`/v1/orders/${orderId}/reviews`);
export const submitReviews = (orderId, body) => api.post(`/v1/orders/${orderId}/reviews`, body);

// Scheduled orders
export const getSubscriptions = () => api.get("/v1/subscriptions");
export const createSubscription = (body) => api.post("/v1/subscriptions", body);
export const updateSubscription = (id, body) => api.patch(`/v1/subscriptions/${id}`, body);
export const deleteSubscription = (id) => api.delete(`/v1/subscriptions/${id}`);

// Support chat (polling) and notifications
export const getChat = () => api.get("/v1/chat", { limit: 50 });
export const sendChat = (body) => api.post("/v1/chat", { body });
export const markChatRead = () => api.post("/v1/chat/read", {});
export const getNotifications = mine(() => api.get("/v1/notifications"), {
  notifications: [],
  unreadCount: 0,
});
export const markNotificationsRead = (body) => api.post("/v1/notifications/read", body);
