/** Where to go after signing in. Only ever a page of this website, whatever the address says. */
export const safeNext = (next) =>
  typeof next === "string" && /^\/(?![/\\])/.test(next) && !/[\r\n\t]/.test(next) ? next : "/";
