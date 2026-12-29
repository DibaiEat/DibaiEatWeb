import { Image } from "@/native";
import { ShopCover } from "@/customer/components/shop-cover";
import { coverOf } from "@/customer/lib/food-images";

/** The restaurant's own photo, or its drawn shop: the same picture as on its card and page. */
export function RestaurantPhoto({ restaurant, className = "" }) {
  const url = coverOf(restaurant);
  return url ? (
    <Image
      source={{ uri: url }}
      className={`bg-ink-100 ${className}`}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
    />
  ) : (
    <ShopCover restaurant={restaurant} className={className} />
  );
}
