import { isUnproven } from "../../common/services/unproven-email.js";
import { hasOrderMail, orderMail } from "./templates.js";

/** Mails kept back for sign-in codes: without them nobody could sign in for the rest of the day. */
const KEEP_FOR_CODES = 60;
const COLUMNS =
  "id, order_number, customer_id, restaurant_id, subtotal_paise, discount_paise, delivery_fee_paise, tax_paise, total_paise, restaurants(name), order_items(name, variant_name, quantity, line_total_paise)";

/**
 * Mails about orders, made from the same queued notifications that go to phones. The database hands out
 * each notification once, so no mail is sent twice. Failing here never holds up the notifications.
 */
export function createOrderMails({ admin, mailer, siteUrl, log }) {
  async function sendOne(row) {
    const status = row.data?.status;
    const { data: order, error } = await admin
      .from("orders")
      .select(COLUMNS)
      .eq("id", row.data.orderId)
      .maybeSingle();
    if (error || !order) return;
    // A customer's mail shows the bill: only ever to the person who ordered.
    if (row.target_app === "customer" && order.customer_id !== row.user_id) return;

    const { data } = await admin.auth.admin.getUserById(row.user_id);
    const email = data?.user?.email;
    if (!email || email.endsWith("@deleted.invalid")) return; // signed in with a number, or gone
    if (isUnproven(data.user)) return; // perhaps a stranger's address: no bill and no home address there

    const path = row.target_app === "vendor" ? `/vendor/order/${order.id}` : `/order/${order.id}`;
    const link = siteUrl ? new URL(path, siteUrl).href : undefined;
    const sent = await mailer.send({
      to: email,
      ...orderMail(row.target_app, status, order, link),
      keep: KEEP_FOR_CODES,
    });
    if (!sent.ok) log?.warn({ reason: sent.reason, status }, "order mail not sent");
  }

  return {
    /** @param {{ user_id: string, target_app: string | null, data?: object }[]} rows */
    async send(rows) {
      const wanted = rows.filter(
        (r) => r.data?.orderId && hasOrderMail(r.target_app, r.data.status),
      );
      const results = await Promise.allSettled(wanted.map(sendOne));
      const failed = results.filter((r) => r.status === "rejected").length;
      if (failed > 0) log?.warn({ failed }, "order mails failed");
    },
  };
}
