/** The mails, in Hindi and English. Inline styles only: mail apps ignore style sheets. */
const RED = "#D9221C";
const P = 'style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3B3B42;"';

export const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const rupees = (paise) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** `body` is HTML that is already safe; the title is escaped here. */
const layout = (title, body) => `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background:#FFF9F5;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="520" cellspacing="0" cellpadding="0" style="max-width:520px;width:100%;background:#FFFFFF;border-radius:16px;overflow:hidden;">
<tr><td style="background:${RED};padding:18px 28px;color:#FFFFFF;font-size:24px;font-weight:bold;">DEat</td></tr>
<tr><td style="padding:28px;"><h1 style="margin:0 0 14px;font-size:21px;color:#1B1B1F;">${escapeHtml(title)}</h1>${body}</td></tr>
<tr><td style="padding:16px 28px;background:#FFF1EA;color:#6B6B76;font-size:12px;">यह mail अपने आप भेजा गया है, इसका जवाब न दें। This is an automatic message, please do not reply.</td></tr>
</table></td></tr></table></body></html>`;

const button = (href, label) =>
  href
    ? `<p style="margin:20px 0 0;"><a href="${escapeHtml(href)}" style="display:inline-block;background:${RED};color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 24px;border-radius:12px;">${escapeHtml(label)}</a></p>`
    : "";

/** The sign-in code. It is not in the subject, which phones show on a locked screen. */
export function codeMail(code) {
  return {
    subject: "DEat: आपका login code / Your sign-in code",
    html: layout(
      "आपका login code",
      `<p ${P}>DEat में login करने के लिए यह code डालें।<br>Enter this code to sign in to DEat.</p>
<p style="margin:0 0 18px;text-align:center;"><span style="display:inline-block;padding:14px 26px;border-radius:12px;background:#FFF1EA;font-size:32px;letter-spacing:8px;font-weight:bold;color:${RED};">${escapeHtml(code)}</span></p>
<p ${P}>यह code किसी को न बताएँ, DEat वाले भी इसे कभी नहीं माँगते। आपने नहीं माँगा था, तो इस mail को छोड़ दें।<br>Never share this code. If you did not ask for it, ignore this mail.</p>`,
    ),
    text: `DEat login code: ${code}\n\nयह code किसी को न बताएँ। Never share this code. If you did not ask for it, ignore this mail.`,
  };
}

const ORDER_NEWS = {
  customer: {
    accepted: [
      "Order पक्का हो गया / Order confirmed",
      "ने आपका order ले लिया है।",
      "accepted your order.",
    ],
    rejected: [
      "Order नहीं लिया गया / Order declined",
      "आपका order नहीं ले पाया।",
      "could not take your order.",
    ],
    cancelled: [
      "Order cancel हो गया / Order cancelled",
      "का आपका order cancel हो गया है।",
      "order was cancelled.",
    ],
  },
  vendor: {
    placed: [
      "नया order आया है / New order",
      "के लिए नया order आया है। जल्दी accept करें।",
      "has a new order. Please accept it soon.",
    ],
    cancelled: [
      "Order cancel हुआ / Order cancelled",
      "का यह order ग्राहक ने cancel कर दिया।",
      "order was cancelled by the customer.",
    ],
  },
};
/** Whether this step of an order is worth a mail (there are only so many a day). */
export const hasOrderMail = (audience, status) => Boolean(ORDER_NEWS[audience]?.[status]);

/**
 * @param {"customer" | "vendor"} audience
 * @param {string} status the step the order just reached
 * @param {object} order a row of `orders` with `restaurants(name)` and `order_items`
 * @param {string | undefined} link where to open it
 */
export function orderMail(audience, status, order, link) {
  const [title, hindi, english] = ORDER_NEWS[audience][status];
  const restaurant = order.restaurants?.name ?? "Restaurant";
  const items = order.order_items ?? [];
  const nameOf = (i) => (i.variant_name ? `${i.name} (${i.variant_name})` : i.name);
  const sums = [
    ["खाना / Food", order.subtotal_paise],
    ["छूट / Discount", -order.discount_paise],
    ["Delivery", order.delivery_fee_paise],
    ["Tax", order.tax_paise],
  ].filter(([, paise]) => paise);
  const line = (label, amount, bold) =>
    `<tr><td style="padding:6px 0;font-size:14px;color:#3B3B42;${bold ? "font-weight:bold;" : ""}">${escapeHtml(label)}</td><td align="right" style="padding:6px 0 6px 12px;font-size:14px;color:#1B1B1F;white-space:nowrap;${bold ? "font-weight:bold;" : ""}">${escapeHtml(amount)}</td></tr>`;
  return {
    subject: `DEat #${order.order_number}: ${title}`,
    html: layout(
      title,
      `<p ${P}><strong>${escapeHtml(restaurant)}</strong> ${hindi}<br><strong>${escapeHtml(restaurant)}</strong> ${english}</p>
<p ${P}>Order: <strong>#${escapeHtml(order.order_number)}</strong></p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #EDEDF0;">
${items.map((i) => line(`${i.quantity} x ${nameOf(i)}`, rupees(i.line_total_paise))).join("")}
</table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #EDEDF0;">
${sums.map(([label, paise]) => line(label, rupees(paise))).join("")}${line("कुल / Total", rupees(order.total_paise), true)}
</table>${button(link, "Order देखें / Open order")}`,
    ),
    text: [
      `${restaurant} ${english}`,
      `Order #${order.order_number}`,
      ...items.map((i) => `${i.quantity} x ${nameOf(i)}: ${rupees(i.line_total_paise)}`),
      `Total: ${rupees(order.total_paise)}`,
      ...(link ? [link] : []),
    ].join("\n"),
  };
}
