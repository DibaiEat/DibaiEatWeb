import { useQuery } from "@tanstack/react-query";
import { useMounted } from "@/native";
import { useI18n, useT } from "@/core/i18n";
import { getAddresses } from "@/customer/api/endpoints";
import { activeAddress, defaultAddress, labelInfo } from "@/customer/lib/addresses";
import { useCart } from "@/customer/state/cart";
import { cityName } from "@/customer/lib/town";
import { HOME_TOWN, inHomeTown, useLocation } from "@/customer/state/location";

const TOWN = { lat: HOME_TOWN.lat, lng: HOME_TOWN.lng };

/** The name of our own town, for texts that are about the service and not about one address. */
export const useTown = () =>
  cityName(
    HOME_TOWN.city,
    useI18n((s) => s.code),
  );

/**
 * Where we deliver to: the saved address the person picked (or is at), else the location they shared,
 * else their default address, else our own town, so a first visitor sees restaurants at once.
 * Returns the coordinates to search around plus the place name for the header.
 */
export function useDeliveryArea() {
  const t = useT();
  const code = useI18n((s) => s.code);
  const { coords, status, locate } = useLocation();
  const addresses = useQuery({ queryKey: ["addresses"], queryFn: getAddresses });
  // the server does not know the addresses: the first drawing in the browser must match what it sent
  const mounted = useMounted();
  const list = (mounted && addresses.data?.addresses) || [];
  const pickedId = useCart((s) => s.addressId);
  const address = activeAddress(list, pickedId, coords) ?? (coords ? null : defaultAddress(list));
  const where = address ? { lat: address.latitude, lng: address.longitude } : (coords ?? TOWN);

  const town = !address && inHomeTown(where) ? HOME_TOWN : null;
  const city = cityName(address?.city ?? town?.city ?? null, code);
  const pincode = address?.pincode ?? town?.pincode ?? null;
  // "Home, Dibai" for a saved address, "Current location, Dibai" once shared, "Dibai" to begin with.
  const areaLabel = [
    address ? t(labelInfo(address.label).title) : coords ? t("customer.currentLocation") : null,
    city,
  ]
    .filter(Boolean)
    .join(", ");

  return { coords, status, locate, addresses, address, where, city, pincode, areaLabel };
}
