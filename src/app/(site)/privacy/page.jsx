import { pageMeta } from "@/core/site";
import { Contact, LegalPage } from "@/customer/legal";

export const metadata = pageMeta({
  title: "Privacy policy",
  description: "What DEat (DibaiEat) keeps about you, why, and how to delete it.",
  path: "/privacy",
});

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <p className="mt-5">
        This page says what DEat (DibaiEat) does with your data on this website and in our apps. We
        do not sell personal data, we do not use it for advertising, and we do not track you across
        other websites.
      </p>
      <h2>What we keep, and why</h2>
      <ul>
        <li>
          <strong>Email address:</strong> to sign you in and send service messages. Until you delete
          your account.
        </li>
        <li>
          <strong>Password, if you set one:</strong> stored only in scrambled form, so nobody can
          read it, not even us. Until you delete your account.
        </li>
        <li>
          <strong>Name and phone number:</strong> so the restaurant and the delivery partner can
          reach you. Until you delete your account.
        </li>
        <li>
          <strong>Delivery addresses and their place on the map:</strong> to deliver your order and
          show restaurants that deliver to you. Until you delete them or your account.
        </li>
        <li>
          <strong>Your location:</strong> only after you tap “Use my location”, to show restaurants
          near you. It stays in your browser; we store only the addresses you save. For delivery
          partners who are online we keep the latest position, so customers can follow their order.
        </li>
        <li>
          <strong>Orders:</strong> dishes, prices, address, notes and times, to fulfil and support
          your order. Kept as a financial record; when you delete your account your personal details
          are erased from it.
        </li>
        <li>
          <strong>Payments and wallet:</strong> online payments are made on Razorpay&apos;s page,
          and we never see your card or UPI details. We keep the amount, the status and
          Razorpay&apos;s reference as a financial record.
        </li>
        <li>
          <strong>Ratings and comments:</strong> to show dish ratings. After you delete your account
          ratings stay without your name and comments are erased.
        </li>
        <li>
          <strong>Support chat:</strong> to answer you. Kept for 365 days after the conversation is
          closed.
        </li>
      </ul>
      <h2>Cookies and browser storage</h2>
      <p>
        We use one cookie that keeps you signed in; scripts cannot read it. Your cart, language and
        chosen delivery place are kept in your own browser. There are no advertising or analytics
        cookies.
      </p>
      <h2>Who else handles data for us</h2>
      <ul>
        <li>Supabase: database and sign-in</li>
        <li>Razorpay: online payments</li>
        <li>ImageKit: pictures of restaurants and dishes</li>
        <li>OpenStreetMap: the map (your browser loads the map pictures from there)</li>
        <li>Google: only if you choose to sign in with Google or open directions</li>
        <li>Expo: notifications of the phone apps</li>
      </ul>
      <p>
        A restaurant sees what it needs to prepare your order. A delivery partner sees the delivery
        address and your phone number only while delivering your order.
      </p>
      <h2>Your choices</h2>
      <ul>
        <li>
          <strong>See your data:</strong> Profile, About DibaiEat, Export my data.
        </li>
        <li>
          <strong>Correct it:</strong> Profile and Saved addresses.
        </li>
        <li>
          <strong>Delete your account:</strong> Profile, About DibaiEat,{" "}
          <a href="/delete-account">Delete account</a>. Open orders must finish first, and money
          left in your wallet is lost after you confirm it.
        </li>
        <li>
          <strong>Location:</strong> can be turned off in your browser at any time.
        </li>
      </ul>
      <h2>Children</h2>
      <p>DEat is not for people under 18, and we do not knowingly collect their data.</p>
      <h2>Security</h2>
      <p>
        Connections use HTTPS, passwords are never stored in readable form, and access to data is
        limited by role. No system is perfectly secure; if a breach affects your data we will tell
        you and the authorities as the law requires.
      </p>
      <h2>Contact</h2>
      <Contact />
    </LegalPage>
  );
}
