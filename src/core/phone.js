/**
 * A phone number the way people type it ("98765 43210", "09876543210", "+91 98765-43210") in the form
 * the server stores ("+919876543210"). Anything else is returned without spaces for the check to refuse.
 */
export function normalizePhone(text) {
  const n = String(text ?? "").replace(/[\s().-]/g, "");
  const local = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(n);
  return local ? `+91${local[1]}` : n;
}
