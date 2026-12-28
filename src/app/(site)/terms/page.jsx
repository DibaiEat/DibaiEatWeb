import { pageMeta } from "@/core/site";
import { COMPANY, Contact, LegalPage } from "@/customer/legal";

export const metadata = pageMeta({
  title: "Terms of service",
  description: "The rules for ordering food on DEat (DibaiEat): accounts, orders, payments and refunds.",
  path: "/terms",
});

export default function Terms() {
  return (
    <LegalPage title="Terms of service">
      <h2>1. What DEat is</h2>
      <p>
        DEat (DibaiEat) connects customers with restaurants and delivery partners. Restaurants
        prepare the food and are responsible for it; delivery partners bring it to you. DEat
        provides the website, the apps, payments and support.
      </p>
      <h2>2. Your account</h2>
      <ul>
        <li>
          You sign in with a one-time code sent to your email. Never share that code: what happens
          in your account is treated as done by you.
        </li>
        <li>
          Give your true name, phone number and address. We may block accounts that abuse the
          service.
        </li>
        <li>You can delete your account at any time in your profile.</li>
      </ul>
      <h2>3. Orders and prices</h2>
      <ul>
        <li>
          Our servers work out the price from the restaurant&apos;s current menu, plus delivery fee
          and tax. If a price changes while you order, you are asked to review the cart.
        </li>
        <li>
          A restaurant may reject an order, for example when a dish is finished. You are then not
          charged, or you are refunded.
        </li>
        <li>
          Delivery needs a correct address inside the delivery area. Give the 4-digit code shown on
          your order to the delivery partner only when you receive your food.
        </li>
      </ul>
      <h2>4. Payment, wallet and refunds</h2>
      <ul>
        <li>
          You can pay in cash on delivery, from your DEat wallet, or online through Razorpay where
          that is offered.
        </li>
        <li>
          An online order is confirmed only after the payment is confirmed. An unpaid online order
          is cancelled after 20 minutes.
        </li>
        <li>
          You can cancel an order before the restaurant starts preparing it. Paid orders that are
          cancelled or rejected are refunded to your DEat wallet.
        </li>
        <li>Wallet money is for DEat orders and cannot be withdrawn as cash.</li>
      </ul>
      <h2>5. Scheduled orders</h2>
      <p>
        You can ask us to place an order on chosen days and times, paid in cash or from your wallet.
        Prices are those at the time the order is placed. If an order cannot be placed we tell you,
        and after 3 failures in a row the schedule is paused.
      </p>
      <h2>6. Ratings</h2>
      <p>
        Reviews must be honest and respectful. We may hide reviews that are abusive or not about the
        order.
      </p>
      <h2>7. Fair use</h2>
      <p>
        No fake orders, no abuse of coupons, no attempts to break or overload the service, and no
        harassment of restaurants, delivery partners or staff.
      </p>
      <h2>8. Changes and contact</h2>
      <p>
        We tell you before an important change takes effect.
        {COMPANY.courts
          ? ` These terms follow the laws of India; the courts at ${COMPANY.courts} have jurisdiction.`
          : " These terms follow the laws of India."}
      </p>
      <Contact />
    </LegalPage>
  );
}
