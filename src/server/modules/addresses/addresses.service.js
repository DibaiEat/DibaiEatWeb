import { notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { compact } from "../../common/schemas.js";

const COLUMNS =
  "id, label, contact_name, contact_phone, line1, line2, landmark, city, pincode, latitude, longitude, is_default";

export const toAddressDto = (a) => ({
  id: a.id,
  label: a.label,
  contactName: a.contact_name,
  contactPhone: a.contact_phone,
  line1: a.line1,
  line2: a.line2,
  landmark: a.landmark,
  city: a.city,
  pincode: a.pincode,
  latitude: a.latitude,
  longitude: a.longitude,
  isDefault: a.is_default,
});

/** Address book. Every query runs as the user (RLS: user_id = auth.uid()). */
export function createAddressesService({ getUserClient }) {
  async function clearDefault(client, userId) {
    const { error } = await client
      .from("addresses")
      .update({ is_default: false })
      .eq("user_id", userId)
      .eq("is_default", true);
    throwDbError(error);
  }

  return {
    async list(token) {
      const { data, error } = await getUserClient(token)
        .from("addresses")
        .select(COLUMNS)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(20);
      throwDbError(error);
      return (data ?? []).map(toAddressDto);
    },

    async create(token, userId, input) {
      const client = getUserClient(token);
      const { data: existing, error: countError } = await client
        .from("addresses")
        .select("id")
        .limit(1);
      throwDbError(countError);
      const makeDefault = input.isDefault === true || (existing ?? []).length === 0;
      if (makeDefault) await clearDefault(client, userId);

      const { data, error } = await client
        .from("addresses")
        .insert({
          user_id: userId, // always the caller; never taken from the body
          label: input.label ?? "home",
          contact_name: input.contactName,
          contact_phone: input.contactPhone,
          line1: input.line1,
          line2: input.line2 ?? null,
          landmark: input.landmark ?? null,
          city: input.city,
          pincode: input.pincode,
          latitude: input.latitude,
          longitude: input.longitude,
          is_default: makeDefault,
        })
        .select(COLUMNS)
        .single();
      throwDbError(error);
      return toAddressDto(data);
    },

    async update(token, userId, addressId, input) {
      const client = getUserClient(token);
      if (input.isDefault === true) await clearDefault(client, userId);
      const { data, error } = await client
        .from("addresses")
        .update(
          compact({
            label: input.label,
            contact_name: input.contactName,
            contact_phone: input.contactPhone,
            line1: input.line1,
            line2: input.line2,
            landmark: input.landmark,
            city: input.city,
            pincode: input.pincode,
            latitude: input.latitude,
            longitude: input.longitude,
            is_default: input.isDefault,
          }),
        )
        .eq("id", addressId)
        .select(COLUMNS)
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Address not found");
      return toAddressDto(data);
    },

    async remove(token, addressId) {
      const { data, error } = await getUserClient(token)
        .from("addresses")
        .delete()
        .eq("id", addressId)
        .select("id")
        .maybeSingle();
      throwDbError(error);
      if (!data) throw notFound("Address not found");
    },
  };
}
