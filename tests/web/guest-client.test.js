import { describe, expect, it } from "vitest";
import { createGuestClient } from "../../src/server/infra/supabase/guest-client.js";
import { fakeDb } from "../integration/fake-db.js";

describe("what visitors who are not signed in can read", () => {
  it("adds the visibility filter to every query by itself", async () => {
    const db = fakeDb();
    const guest = createGuestClient(db);
    await guest.from("restaurants").select("*");
    await guest.from("menu_items").select("*");
    await guest.from("reviews").select("*");
    const filters = Object.fromEntries(db.log.map((s) => [s.table, s.filters]));
    expect(filters.restaurants).toContainEqual(["status", "active"]);
    expect(filters.menu_items).toContainEqual(["is_active", true]);
    expect(filters.reviews).toContainEqual(["is_hidden", false]);
  });

  it("refuses every other table, and has no way to write", () => {
    const guest = createGuestClient(fakeDb());
    for (const table of [
      "profiles",
      "orders",
      "addresses",
      "wallets",
      "order_delivery_codes",
      "constructor",
    ]) {
      expect(() => guest.from(table)).toThrow("Guests cannot read");
    }
    expect(Object.keys(guest)).toEqual(["from"]);
    expect(Object.keys(guest.from("restaurants"))).toEqual(["select"]);
  });
});
