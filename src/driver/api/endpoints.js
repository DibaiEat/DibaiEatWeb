import { api } from "@/driver/lib/api";

export const getMe = () => api.get("/v1/driver/me");
export const setOnline = (body) => api.put("/v1/driver/online", body);
export const sendLocation = (latitude, longitude) =>
  api.post("/v1/driver/location", { latitude, longitude });

export const getOffer = () => api.get("/v1/driver/offer");
export const respondToOffer = (offerId, body) =>
  api.post(`/v1/driver/offers/${offerId}/respond`, body);

export const getActiveOrder = () => api.get("/v1/driver/orders/active");
export const pickUp = (orderId) => api.post(`/v1/driver/orders/${orderId}/picked-up`, {});
export const deliver = (orderId, code) =>
  api.post(`/v1/driver/orders/${orderId}/delivered`, { code });
export const releaseOrder = (orderId, reason) =>
  api.post(`/v1/driver/orders/${orderId}/release`, { reason });
export const getHistory = (params) => api.get("/v1/driver/orders/history", params);

export const getEarnings = () => api.get("/v1/driver/earnings");
export const getProfile = () => api.get("/v1/me");
