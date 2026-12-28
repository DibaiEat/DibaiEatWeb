/**
 * Error monitoring (Sentry), optional and privacy-first.
 *
 * Without a DSN this does nothing (errors still go to the structured log). With one, only
 * UNEXPECTED server errors (HTTP 500 and crashes) are reported, never the request: headers (bearer
 * token, cookies), bodies, query strings, IP and user identity are all removed before sending.
 *
 * `loadSentry` is injectable so the scrubbing can be tested without the network.
 */

/**
 * Removes credentials and personal data from a piece of text (an error message or a log line):
 * query strings, bearer tokens, JWTs, email addresses and long hex/base64 secrets.
 */
export function scrubText(text) {
  return String(text)
    .replace(/\?[^\s"']*/g, "?[removed]")
    .replace(/Bearer\s+\S+/gi, "Bearer [removed]")
    .replace(
      /\b(token|key|secret|password|passwd|apikey|api_key|authorization|code)=\S+/gi,
      "$1=[removed]",
    )
    .replace(/eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{4,}/g, "[jwt]")
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+/g, "[email]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[secret]");
}

/** Removes everything that could identify a person or carry a credential from a Sentry event. */
export function scrubEvent(event) {
  if (!event) return event;
  if (event.request) {
    // keep method + path (no query string) so the failing route is still visible
    const { method, url } = event.request;
    event.request = { method, url: typeof url === "string" ? url.split("?")[0] : undefined };
  }
  delete event.user;
  delete event.server_name;
  if (event.contexts) delete event.contexts.device;
  event.extra = undefined;
  for (const crumb of event.breadcrumbs ?? []) {
    // log lines and HTTP breadcrumbs can contain URLs with tokens or emails in them
    crumb.data = undefined;
    if (typeof crumb.message === "string") crumb.message = scrubText(crumb.message).slice(0, 120);
  }
  // error messages from our dependencies sometimes quote the value that was wrong
  if (typeof event.message === "string") event.message = scrubText(event.message);
  for (const e of event.exception?.values ?? []) {
    if (typeof e.value === "string") e.value = scrubText(e.value);
  }
  return event;
}

const disabled = Object.freeze({
  enabled: false,
  capture() {},
  async flush() {},
});

/**
 * @param {{ dsn?: string, environment?: string, release?: string,
 *           log?: { warn: Function }, loadSentry?: () => Promise<any> }} cfg
 */
export async function createMonitoring({
  dsn,
  environment,
  release,
  log,
  // Optional package: `npm i @sentry/node` when SENTRY_DSN is used.
  loadSentry = () => import(/* turbopackIgnore: true */ /* webpackIgnore: true */ "@sentry/node"),
}) {
  if (!dsn) return disabled;
  try {
    const Sentry = await loadSentry();
    Sentry.init({
      dsn,
      environment,
      release,
      sendDefaultPii: false,
      tracesSampleRate: 0, // errors only: no performance traces, no request payloads
      beforeSend: scrubEvent,
    });
    return {
      enabled: true,
      /** @param {unknown} err @param {{ requestId?: string, route?: string }} [context] */
      capture(err, context = {}) {
        Sentry.withScope((scope) => {
          if (context.requestId) scope.setTag("request_id", String(context.requestId));
          if (context.route) scope.setTag("route", String(context.route));
          Sentry.captureException(err);
        });
      },
      async flush(timeoutMs = 2000) {
        await Sentry.flush(timeoutMs);
      },
    };
  } catch (err) {
    // Monitoring must never stop the API from starting.
    log?.warn({ err: err?.message }, "error monitoring could not start; continuing without it");
    return disabled;
  }
}
