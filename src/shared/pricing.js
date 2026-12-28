/**
 * All money is an integer in the smallest currency unit (paise). Never floats.
 * The server recomputes every figure from DB prices; client-sent totals are ignored.
 */

const MAX_QTY = 99;
const MAX_MONEY = 1_000_000_000; // 1 crore rupees in paise: sanity ceiling

function assertMoney(n, label) {
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX_MONEY) {
    throw new RangeError(`Invalid ${label}`);
  }
}

/**
 * @typedef {{ unitPrice: number, quantity: number }} PricedLine
 *   unitPrice = variant + add-ons, in paise, read from the DB (never from the client).
 * @typedef {{
 *   lines: PricedLine[],
 *   deliveryFee: number,
 *   taxRateBps: number,
 *   discount: number
 * }} PriceInput  taxRateBps: basis points (500 = 5%).
 * @typedef {{
 *   subtotal: number, discount: number, taxable: number,
 *   tax: number, deliveryFee: number, total: number
 * }} PriceBreakdown
 */

/**
 * Discount a coupon gives for a subtotal (integer paise). IDENTICAL to the SQL function
 * `coupon_discount` (the database re-computes it when the order is placed).
 *  - percent: floor(subtotal * value / 100), optionally capped by `maxDiscountPaise`
 *  - flat:    `value` paise
 * Never more than the subtotal.
 * @param {{ type: "percent" | "flat", value: number, maxDiscountPaise?: number | null }} coupon
 * @param {number} subtotal
 * @returns {number}
 */
export function couponDiscount(coupon, subtotal) {
  assertMoney(subtotal, "subtotal");
  if (!Number.isInteger(coupon.value) || coupon.value <= 0) throw new RangeError("Invalid coupon");
  let amount;
  if (coupon.type === "percent") {
    if (coupon.value > 100) throw new RangeError("Invalid coupon");
    amount = Math.floor((subtotal * coupon.value) / 100);
    if (Number.isInteger(coupon.maxDiscountPaise)) {
      amount = Math.min(amount, coupon.maxDiscountPaise);
    }
  } else if (coupon.type === "flat") {
    amount = coupon.value;
  } else {
    throw new RangeError("Invalid coupon");
  }
  return Math.min(amount, subtotal);
}

/**
 * @param {PriceInput} input
 * @returns {PriceBreakdown}
 */
export function computePrice(input) {
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new RangeError("Empty order");
  }

  let subtotal = 0;
  for (const line of input.lines) {
    assertMoney(line.unitPrice, "unitPrice");
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QTY) {
      throw new RangeError("Invalid quantity");
    }
    subtotal += line.unitPrice * line.quantity;
  }
  assertMoney(subtotal, "subtotal");
  assertMoney(input.deliveryFee, "deliveryFee");
  assertMoney(input.discount, "discount");
  if (!Number.isInteger(input.taxRateBps) || input.taxRateBps < 0 || input.taxRateBps > 10_000) {
    throw new RangeError("Invalid taxRateBps");
  }

  const discount = Math.min(input.discount, subtotal);
  const taxable = subtotal - discount;
  // Round half up, integer math only.
  const tax = Math.floor((taxable * input.taxRateBps + 5_000) / 10_000);
  const total = taxable + tax + input.deliveryFee;

  return { subtotal, discount, taxable, tax, deliveryFee: input.deliveryFee, total };
}
