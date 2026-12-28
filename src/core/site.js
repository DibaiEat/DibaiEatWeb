import "server-only";

/** This website's own address, for links in search results and shared messages. */
export const SITE_URL = (() => {
  try {
    return new URL(process.env.SITE_URL).origin;
  } catch {
    return "http://localhost:3000";
  }
})();
