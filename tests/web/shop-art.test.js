import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { coverOf } from "@/customer/lib/food-images";
import { shopArt, signLines } from "@/customer/lib/shop-art";

describe("the drawn shop of a restaurant without a photo", () => {
  it.each([
    ["The Pizza Hub", ["Pizza"], "pizza"],
    ["Mr. Halwai", ["Sweets"], "sweets"],
    ["Hotel TR Haveli", ["North Indian"], "haveli"],
    ["Kumkum Bakers", ["Bakery"], "bakery"],
    ["Shivam Tiffin Service", [], "tiffin"],
    ["Skydeep Cafe & Restaurant", ["Chinese"], "cafe"],
    ["Dibai Burger House", ["Fast Food"], "burger"],
    ["Silver Spoon", ["North Indian"], "restaurant"],
  ])("%s", (name, cuisines, kind) => {
    const { image } = shopArt({ name, cuisines });
    expect(image).toBe(`/shops/${kind}.webp`);
    expect(existsSync(`public${image}`)).toBe(true);
  });

  it("writes a long name on two even lines and survives a missing one", () => {
    expect(signLines("Mr. Halwai")).toEqual(["Mr. Halwai"]);
    expect(signLines("Skydeep Cafe & Restaurant")).toEqual(["Skydeep Cafe", "& Restaurant"]);
    expect(shopArt(undefined).lines).toEqual([""]);
  });

  it("gives way to a real photo, but not to the old drawn covers", () => {
    const real = "https://ik.imagekit.io/x/restaurants/1/cover/front.webp";
    expect(coverOf({ coverUrl: real })).toBe(real);
    expect(
      coverOf({ coverUrl: "https://ik.imagekit.io/x/cover/the-pizza-hub_1lfTLH6jY.webp" }),
    ).toBe(null);
  });
});
