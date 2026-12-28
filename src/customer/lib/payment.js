import { isTrustedPaymentUrl } from "@/shared/links";

/**
 * Goes to the online-payment page. The API only hands out Razorpay links, but this checks again: the
 * page must not go somewhere else just because an address arrived in a server answer.
 * `back` is this website's page that the browser's Back button returns to.
 * Returns whether it is going there.
 */
export function openPaymentPage(url, back) {
  if (!isTrustedPaymentUrl(url)) return false;
  if (back) window.history.replaceState(null, "", back);
  // Coming back with the browser's Back button may show this page as it was left: load `back` instead.
  window.addEventListener("pageshow", (e) => e.persisted && window.location.reload(), {
    once: true,
  });
  window.location.assign(url);
  return true;
}
