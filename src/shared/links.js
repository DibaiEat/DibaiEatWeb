/**
 * Checks for links an app is about to open. The API already validates what it returns, but a phone
 * must never open an arbitrary URL just because a server (or a man in the middle) said so.
 */

const PAYMENT_HOST = /(^|\.)rzp\.io$|(^|\.)razorpay\.com$/;
const PHONE = /^\+?[0-9]{6,15}$/;

/**
 * Only an https page on Razorpay's own domains may be opened as a payment page.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isTrustedPaymentUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    // no credentials in the URL ("https://rzp.io@evil.com/" has the host evil.com, but be strict anyway)
    return (
      url.protocol === "https:" && !url.username && !url.password && PAYMENT_HOST.test(url.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * A phone number that is safe to put in a `tel:` link (digits, optional leading +).
 * @param {unknown} value
 * @returns {boolean}
 */
export function isDialablePhone(value) {
  return typeof value === "string" && PHONE.test(value);
}

/**
 * Only https pages may be opened from a configured link (privacy policy, terms).
 * @param {unknown} value
 * @returns {boolean}
 */
export function isHttpsUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
