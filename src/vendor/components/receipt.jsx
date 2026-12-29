"use client";

import { createPortal } from "react-dom";
import { useT } from "@/core/i18n";
import { useMounted } from "@/native";
import { formatDateTime, formatMoney } from "@/vendor/lib/format";
import { paymentLine } from "@/vendor/lib/receipt";

/**
 * Black on white and as wide as the paper, up to a 80 mm roll: fits the small receipt printers (58 and
 * 80 mm) and a normal A4 one. On paper there is only the receipt, on the screen it is not there at all.
 */
const CSS = `
.receipt { display: none; }
@media print {
  @page { margin: 3mm; }
  html, body { background: #fff !important; }
  body > *:not(.receipt) { display: none !important; }
  .receipt { display: block; width: 100%; max-width: 74mm; margin: 0 auto; color: #000; font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; }
  .receipt h1 { font-size: 17px; font-weight: 800; }
  .receipt h1, .receipt .mid { text-align: center; }
  .receipt .row { display: flex; justify-content: space-between; gap: 8px; }
  .receipt .row > :last-child { white-space: nowrap; }
  .receipt .cut { border-top: 1px dashed #000; margin: 6px 0; }
  .receipt .big { font-size: 15px; font-weight: 800; }
  .receipt .box { border: 2px solid #000; padding: 4px; text-align: center; font-size: 14px; font-weight: 800; margin-top: 6px; }
  .receipt .item { break-inside: avoid; margin-bottom: 3px; }
  .receipt .small { font-size: 11px; }
}`;

/** The paper that goes into the bag. It is printed by `window.print()` on the page that shows it. */
export function Receipt({ order: o, restaurant }) {
  const t = useT();
  const mounted = useMounted();
  if (!mounted || !o) return null;
  const a = o.deliveryAddress;
  const pay = paymentLine(o);
  const line = (label, paise) => (
    <div className="row">
      <span>{label}</span>
      <span>{formatMoney(paise)}</span>
    </div>
  );
  return createPortal(
    <section className="receipt" aria-hidden="true">
      <style>{CSS}</style>
      <h1>{restaurant?.name}</h1>
      <div className="mid small">
        {[restaurant?.addressLine, restaurant?.phone].filter(Boolean).join(" · ")}
      </div>
      <div className="cut" />
      <div className="row big">
        <span>#{o.orderNumber}</span>
      </div>
      <div>{formatDateTime(o.placedAt)}</div>
      {a ? (
        <>
          <div className="cut" />
          {a.line1 ? <strong>{t("partner.receiptDeliverTo")}</strong> : null}
          <div>{[a.contactName, a.contactPhone].filter(Boolean).join(" · ")}</div>
          <div>{[a.line2, a.line1, a.city, a.pincode].filter(Boolean).join(", ")}</div>
        </>
      ) : null}
      <div className="cut" />
      {(o.items ?? []).map((i) => (
        <div key={i.id} className="item">
          <div className="row">
            <strong>
              {i.quantity} × {i.name}
              {i.variantName ? ` (${i.variantName})` : ""}
            </strong>
            <span>{formatMoney(i.lineTotalPaise)}</span>
          </div>
          {i.addons?.length ? (
            <div className="small">+ {i.addons.map((x) => `${x.name} ×${x.qty}`).join(", ")}</div>
          ) : null}
          {i.note ? <div className="small">“{i.note}”</div> : null}
        </div>
      ))}
      <div className="cut" />
      {line(t("customer.items"), o.subtotalPaise)}
      {o.discountPaise > 0
        ? line(
            o.couponCode
              ? t("partner.discount", { couponCode: o.couponCode })
              : t("partner.discount2"),
            -o.discountPaise,
          )
        : null}
      {o.taxPaise > 0 ? line(t("partner.tax"), o.taxPaise) : null}
      {o.deliveryFeePaise > 0 ? line(t("customer.deliveryFee"), o.deliveryFeePaise) : null}
      <div className="cut" />
      <div className="row big">
        <span>{t("partner.totalAmount")}</span>
        <span>{formatMoney(o.totalPaise)}</span>
      </div>
      {pay ? <div className="box">{t(pay, { amount: formatMoney(o.totalPaise) })}</div> : null}
      {o.customerNote ? (
        <p>
          <strong>{t("partner.customerNote")}:</strong> “{o.customerNote}”
        </p>
      ) : null}
      <div className="cut" />
      <div className="mid small">{t("partner.receiptThanks")}</div>
      <div className="mid small">DEat · DibaiEat</div>
    </section>,
    document.body,
  );
}
