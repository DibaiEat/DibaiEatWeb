import { describe, expect, it } from "vitest";
import { addLine, billTotals, isSellable, saleBody, setQuantity } from "@/vendor/lib/bill";
import { canPrintReceipt, paymentLine } from "@/vendor/lib/receipt";

const fries = { id: "f", name: "Fries", pricePaise: 7900 };
const pizza = { id: "p", name: "Pizza", pricePaise: 10000 };
const large = { id: "l", name: "Large", pricePaise: 30000 };
const cheese = { id: "c", name: "Cheese", pricePaise: 2000 };

describe("the bill of a counter sale", () => {
  it("counts the same dish up, and keeps another size or extra apart", () => {
    let lines = addLine(addLine([], fries), fries);
    lines = addLine(addLine(lines, pizza, large, [cheese]), pizza, large);
    expect(lines.map((l) => [l.name, l.quantity, l.unitPaise])).toEqual([
      ["Fries", 2, 7900],
      ["Pizza", 1, 32000],
      ["Pizza", 1, 30000],
    ]);
    expect(billTotals(lines, 500)).toEqual({ subtotal: 77800, tax: 3890, total: 81690 });
  });

  it("takes a dish off at zero and stops at fifty", () => {
    const one = addLine([], fries);
    expect(setQuantity(one, 0, 0)).toEqual([]);
    expect(addLine(setQuantity(one, 0, 50), fries)[0].quantity).toBe(50);
  });

  it("sends ids and quantities only: the server decides the prices", () => {
    const body = saleBody(addLine([], pizza, large, [cheese]), "upi", "  Asha ");
    expect(body).toEqual({
      paymentMethod: "upi",
      customerName: "Asha",
      items: [
        { itemId: "p", quantity: 1, variantId: "l", addons: [{ addonId: "c", quantity: 1 }] },
      ],
    });
    expect(saleBody(addLine([], fries), "cash")).toEqual({
      paymentMethod: "cash",
      items: [{ itemId: "f", quantity: 1 }],
    });
  });

  it("offers only what can be sold now", () => {
    const on = { isActive: true, isAvailable: true, stockQty: null, variants: [] };
    expect(isSellable(on)).toBe(true);
    expect(isSellable({ ...on, stockQty: 0 })).toBe(false);
    expect(isSellable({ ...on, isAvailable: false })).toBe(false);
    expect(isSellable({ ...on, variants: [{ isAvailable: false }] })).toBe(false);
  });
});

describe("the receipt", () => {
  it("is there from the moment the order is accepted", () => {
    const can = (status) => canPrintReceipt({ status });
    expect(["accepted", "preparing", "ready", "picked_up", "delivered"].every(can)).toBe(true);
    expect(["placed", "rejected", "cancelled"].some(can)).toBe(false);
  });

  it("tells the rider to collect only what is really still to be paid", () => {
    const line = (paymentMethod, paymentStatus) => paymentLine({ paymentMethod, paymentStatus });
    expect(line("cod", "pending")).toBe("partner.receiptCollect");
    expect(line("cod", "paid")).toBe("partner.receiptPaid");
    expect(line("wallet", "paid")).toBe("partner.receiptPaid");
    expect(line("razorpay", "pending")).toBeNull();
    expect(line("wallet", "refunded")).toBeNull();
  });
});
