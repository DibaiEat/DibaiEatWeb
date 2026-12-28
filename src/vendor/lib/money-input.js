/** Rupees typed by a person -> integer paise, or NaN when it is not a valid amount. */
export const toPaise = (rupees) => {
  const text = String(rupees ?? "").trim();
  const n = Number(text);
  return text !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

/** Integer paise -> the rupees shown in a text field ("" when there is no amount). */
export const toRupees = (paise) => (Number.isInteger(paise) ? String(paise / 100) : "");

/**
 * The "stock" field: empty means unlimited (null), otherwise a whole number the API accepts.
 * Returns undefined when the text is not valid.
 */
export function parseStock(text) {
  const t = String(text ?? "").trim();
  if (t === "") return null;
  if (!/^\d{1,6}$/.test(t)) return undefined;
  const n = Number(t);
  return n <= 100_000 ? n : undefined;
}
