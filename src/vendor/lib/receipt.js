/** An order that will not be cooked needs no paper for the bag, and a new one must be accepted first. */
export const canPrintReceipt = (order) =>
  !["placed", "rejected", "cancelled"].includes(order?.status);

/** What the rider must know about the money: collect it, or it is paid. Null when neither is certain. */
export function paymentLine(order) {
  if (order.paymentStatus === "paid") return "partner.receiptPaid";
  if (order.paymentMethod === "cod" && order.paymentStatus === "pending")
    return "partner.receiptCollect";
  return null;
}
