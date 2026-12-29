import { describe, expect, it } from "vitest";
import { addressLine, isUnanswered, orderEta } from "@/customer/lib/orders";
import { cityName, tidyPlace } from "@/customer/lib/town";

const NOW = Date.parse("2026-12-29T12:00:00Z");
const order = (status, minutesAgo, more = {}) => ({
  status,
  paymentMethod: "cod",
  paymentStatus: "pending",
  placedAt: new Date(NOW - minutesAgo * 60_000).toISOString(),
  distanceM: 1400,
  restaurant: { avgPrepMinutes: 20 },
  ...more,
});

describe("the delivery time of an order the restaurant has not answered", () => {
  it("is shown at first, and not any more after ten minutes", () => {
    expect(orderEta(order("placed", 2), NOW)).toBeTruthy();
    expect(isUnanswered(order("placed", 2), NOW)).toBe(false);
    expect(orderEta(order("placed", 900), NOW)).toBeNull();
    expect(isUnanswered(order("placed", 900), NOW)).toBe(true);
  });

  it("comes back once the restaurant accepts", () => {
    expect(isUnanswered(order("accepted", 900), NOW)).toBe(false);
    expect(orderEta(order("accepted", 900), NOW)).toBeTruthy();
  });

  it("an order that is not paid yet waits for the customer, not for the restaurant", () => {
    expect(isUnanswered(order("placed", 900, { paymentMethod: "razorpay" }), NOW)).toBe(false);
  });
});

describe("place names typed in small letters", () => {
  it("get their capitals, others stay as typed", () => {
    expect(tidyPlace("dibai")).toBe("Dibai");
    expect(tidyPlace("new delhi")).toBe("New Delhi");
    expect(tidyPlace("McLeod ganj")).toBe("McLeod ganj");
    expect(tidyPlace("डिबाई")).toBe("डिबाई");
    expect(tidyPlace(null)).toBeNull();
    expect(cityName("dibai", "en")).toBe("Dibai");
    expect(cityName("dibai", "hi")).toBe("डिबाई");
    expect(addressLine({ label: "home", city: "dibai", pincode: "203393" }, () => "Home")).toBe(
      "Home, Dibai – 203393",
    );
  });
});
