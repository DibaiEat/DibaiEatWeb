import { api } from "@/vendor/lib/api";

export const getMyRestaurants = () => api.get("/v1/restaurants/mine");
export const updateRestaurant = (id, body) => api.patch(`/v1/restaurants/${id}`, body);

/** Running orders come oldest first, so ask for as many as allowed: a new one must never be cut off. */
export const getOrders = (restaurantId, params) =>
  api.get(
    `/v1/restaurants/${restaurantId}/orders`,
    params?.scope === "active" ? { limit: 50, ...params } : params,
  );
export const getOrder = (restaurantId, orderId) =>
  api.get(`/v1/restaurants/${restaurantId}/orders/${orderId}`);
export const setOrderStatus = (restaurantId, orderId, body) =>
  api.post(`/v1/restaurants/${restaurantId}/orders/${orderId}/status`, body);

/** A sale at the counter or on the phone, paid at once. `key` makes a repeated try the same sale. */
export const createCounterSale = (restaurantId, body, key) =>
  api.post(`/v1/restaurants/${restaurantId}/pos/orders`, body, { "Idempotency-Key": key });
export const getConfig = () => api.get("/v1/config");
export const getStockAlerts = (restaurantId) =>
  api.get(`/v1/restaurants/${restaurantId}/stock-alerts`);

export const getMenu = (restaurantId) => api.get(`/v1/restaurants/${restaurantId}/menu`);
export const updateItem = (restaurantId, itemId, body) =>
  api.patch(`/v1/restaurants/${restaurantId}/items/${itemId}`, body);

export const getSalesReport = (restaurantId, params) =>
  api.get(`/v1/restaurants/${restaurantId}/reports/sales`, params);
export const getOrdersOverview = (restaurantId, params) =>
  api.get(`/v1/restaurants/${restaurantId}/reports/orders-overview`, params);
/** What DEat owes the restaurant (owners only). */
export const getSettlement = (restaurantId) =>
  api.get(`/v1/restaurants/${restaurantId}/settlement`);
/** Delivered orders, newest first, with DEat's commission on each (owners only). */
export const getSettlementOrders = (restaurantId, params) =>
  api.get(`/v1/restaurants/${restaurantId}/settlement/orders`, params);
export const getCategories = () => api.get("/v1/categories");
export const createItem = (restaurantId, body) =>
  api.post(`/v1/restaurants/${restaurantId}/items`, body);
export const deleteItem = (restaurantId, itemId) =>
  api.delete(`/v1/restaurants/${restaurantId}/items/${itemId}`);
export const signUpload = (body) => api.post("/v1/uploads/auth", body);

export const getMyApplication = () => api.get("/v1/restaurant-applications/mine");
export const applyForRestaurant = (body) => api.post("/v1/restaurant-applications", body);

export const getReviews = (restaurantId, params) =>
  api.get(`/v1/restaurants/${restaurantId}/reviews`, params);

export const getStaff = (restaurantId) => api.get(`/v1/restaurants/${restaurantId}/staff`);
export const addStaff = (restaurantId, email) =>
  api.post(`/v1/restaurants/${restaurantId}/staff`, { email });
export const removeStaff = (restaurantId, userId) =>
  api.delete(`/v1/restaurants/${restaurantId}/staff/${userId}`);

// Sizes ("variants") and extras ("addons") of a dish share the same shape of calls.
const optionPath = (restaurantId, itemId, kind) =>
  `/v1/restaurants/${restaurantId}/items/${itemId}/${kind === "size" ? "variants" : "addons"}`;
export const createOption = (restaurantId, itemId, kind, body) =>
  api.post(optionPath(restaurantId, itemId, kind), body);
export const updateOption = (restaurantId, itemId, kind, optionId, body) =>
  api.patch(`${optionPath(restaurantId, itemId, kind)}/${optionId}`, body);
export const deleteOption = (restaurantId, itemId, kind, optionId) =>
  api.delete(`${optionPath(restaurantId, itemId, kind)}/${optionId}`);
