import { NextResponse } from "next/server";

const dev = process.env.NODE_ENV !== "production";
const google = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);
const tiles = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_MAP_TILE_URL.replace(/[{}]/g, "")).origin;
  } catch {
    return "https://tile.openstreetmap.org";
  }
})();

/**
 * What a page may load and run. Only scripts carrying this answer's own nonce run, so text that
 * somebody managed to smuggle into a page stays text.
 */
const policy = (nonce) =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'" + (google ? " https://accounts.google.com/gsi/style" : ""),
    `img-src 'self' data: blob: https://ik.imagekit.io ${tiles}`,
    "font-src 'self'",
    `connect-src 'self' https://upload.imagekit.io${google ? " https://accounts.google.com/gsi/" : ""}${dev ? " ws:" : ""}`,
    google ? "frame-src https://accounts.google.com/gsi/" : "frame-src 'none'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

/** Pages about one person or one visit: nothing for search engines. */
export const PRIVATE =
  /^\/(addresses|cart|checkout|delete-account|favorites|language|login|notifications|orders?|payment-methods|profile|rate|schedule|subscriptions|support|verify|wallet(-add|-success)?)(\/|$)/;

export function proxy(request) {
  const nonce = btoa(crypto.randomUUID());
  const csp = policy(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp); // Next.js puts the nonce on its own scripts
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  if (PRIVATE.test(request.nextUrl.pathname)) response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

// Pages only: not the API, not files.
export const config = { matcher: ["/((?!api/|_next/|.*\\.[a-z0-9]+$).*)"] };
