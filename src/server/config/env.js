import { z } from "zod";

/** Without the spaces and quotes that come along when a value is pasted into a hosting dashboard. */
const pasted = (value) =>
  typeof value === "string"
    ? value
        .trim()
        .replace(/^(["'])(.*)\1$/, "$2")
        .trim() || undefined
    : value;

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  /** Reverse-proxy hops in front of the API (0 = none). Needed for correct client IPs. */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  /** Comma-separated browser origins allowed by CORS (admin CMS). Mobile apps send no Origin. */
  CORS_ORIGINS: z
    .string()
    .default("")
    .transform((s) =>
      s
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean),
    ),
  SUPABASE_URL: z.string().url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(10),
  /** Server-only. Bypasses RLS: never log it, never send it to a client. */
  SUPABASE_SECRET_KEY: z.string().min(10),
  IMAGEKIT_URL_ENDPOINT: z.string().url().startsWith("https://"),
  IMAGEKIT_PUBLIC_KEY: z.string().min(5),
  /** Server-only. Signs upload tokens and calls the ImageKit API. */
  IMAGEKIT_PRIVATE_KEY: z.string().min(5),
  // Online payments (Razorpay) are optional: set ALL THREE to enable them. Server-only secrets.
  // `withSafePayments` leaves them out (payments off, website on) when they are not usable.
  RAZORPAY_KEY_ID: z
    .string()
    .regex(/^rzp_(test|live)_\w+$/, "must begin with rzp_test_ or rzp_live_")
    .optional(),
  RAZORPAY_KEY_SECRET: z.string().min(5).optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(16).optional(),
  /** "Continue with Google": the OAuth web client ID (public). Tokens made for another ID are refused. */
  NEXT_PUBLIC_GOOGLE_CLIENT_ID: z
    .string()
    .trim()
    .regex(/^[\w-]+\.apps\.googleusercontent\.com$/, "must end in .apps.googleusercontent.com")
    .optional(),
  /**
   * How people sign in: `password` (no mail needed; the super admin makes the passwords of restaurants and
   * riders) or `code` (a code by email, which also proves the address). Use `code` as soon as Brevo sends
   * mail. The admin website takes a password either way.
   */
  SIGN_IN_WITH: z.preprocess(pasted, z.enum(["password", "code"]).default("password")),
  // Mail (sign-in codes, order news) through Brevo: optional, on as soon as the key and the sender are set.
  // Server-only secret. Without them no code and no order mail is sent.
  BREVO_API_KEY: z.preprocess(pasted, z.string().min(20).optional()),
  /** An address (or one of a domain) that is verified in Brevo. */
  BREVO_SENDER_EMAIL: z.preprocess(pasted, z.email().optional()),
  BREVO_SENDER_NAME: z.string().trim().min(1).max(70).default("DEat"),
  /** This website's own address, e.g. https://www.example.com (links in search results and payments). */
  SITE_URL: z.string().url().optional(),
  // Optional: Expo push 'enhanced security' access token (server-side only).
  EXPO_ACCESS_TOKEN: z.string().min(10).optional(),
  // Optional: error monitoring (Sentry). Without it errors are only written to the log.
  SENTRY_DSN: z.string().url().optional(),
  /** Shown in error reports so a bug can be tied to a release. */
  APP_VERSION: z.string().min(1).max(50).optional(),
  /**
   * DEV ONLY. A fixed sign-in code for the test accounts listed in DEV_FIXED_OTP_EMAILS, so a developer
   * need not wait for an email. Both must be set together, and the API refuses to start in production.
   */
  DEV_FIXED_OTP: z
    .string()
    .regex(/^\d{6,10}$/, "must be 6 to 10 digits")
    .optional(),
  DEV_FIXED_OTP_EMAILS: z
    .string()
    .default("")
    .transform((s) =>
      s
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
});

/**
 * Validates configuration and fails fast. Error output lists variable names only, never values.
 * @param {Record<string, string | undefined>} source
 */
export function parseEnv(source) {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${problems}`);
  }
  const env = result.data;
  if (env.CORS_ORIGINS.includes("*")) {
    throw new Error("CORS_ORIGINS must not contain a wildcard");
  }
  if (env.NODE_ENV === "production") {
    // A production API must never talk to Supabase or accept browsers over plain http.
    if (!env.SUPABASE_URL.startsWith("https://"))
      throw new Error("SUPABASE_URL must be https in production");
    if (env.CORS_ORIGINS.some((o) => !o.startsWith("https://"))) {
      throw new Error("CORS_ORIGINS must be https:// origins in production");
    }
  }
  const devOtp = Boolean(env.DEV_FIXED_OTP) || env.DEV_FIXED_OTP_EMAILS.length > 0;
  if (devOtp && env.NODE_ENV === "production") {
    throw new Error("DEV_FIXED_OTP must not be set in production");
  }
  if (Boolean(env.DEV_FIXED_OTP) !== env.DEV_FIXED_OTP_EMAILS.length > 0) {
    throw new Error("DEV_FIXED_OTP and DEV_FIXED_OTP_EMAILS must be set together");
  }
  const badEmail = env.DEV_FIXED_OTP_EMAILS.find((e) => !z.email().safeParse(e).success);
  if (badEmail !== undefined) {
    throw new Error("DEV_FIXED_OTP_EMAILS must be a comma-separated list of full email addresses");
  }
  const razorpay = [env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET, env.RAZORPAY_WEBHOOK_SECRET];
  if (razorpay.some(Boolean) && !razorpay.every(Boolean)) {
    throw new Error(
      "Razorpay needs RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET together",
    );
  }
  // A sender without a key is only half set up: mail stays off until the key is there.
  if (env.BREVO_API_KEY && !env.BREVO_SENDER_EMAIL) {
    throw new Error("BREVO_API_KEY needs BREVO_SENDER_EMAIL as well");
  }
  return env;
}

/**
 * The .env file is shared with development, so on a live server two development-only leftovers are
 * dropped instead of stopping the whole website:
 *  - the fixed sign-in code (it is then simply OFF: test accounts need a real emailed code);
 *  - http:// origins (this website calls its own API on the same address, so it needs none).
 * @param {Record<string, string | undefined>} source
 */
export function withoutDevSettings(source) {
  if (source.NODE_ENV !== "production") return { source, dropped: [] };
  const clean = { ...source };
  const dropped = [];
  for (const name of ["DEV_FIXED_OTP", "DEV_FIXED_OTP_EMAILS"]) {
    if (clean[name]) dropped.push(name);
    delete clean[name];
  }
  const origins = (clean.CORS_ORIGINS ?? "").split(",").map((o) => o.trim());
  const secure = origins.filter((o) => o.startsWith("https://"));
  if (origins.some((o) => o && !o.startsWith("https://"))) dropped.push("CORS_ORIGINS (http)");
  clean.CORS_ORIGINS = secure.join(",");
  return { source: clean, dropped };
}

const PAYMENT_NAMES = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"];

/**
 * Online payments are switched on only when their settings are complete and safe; otherwise they stay
 * off (cash and wallet go on working) and `problem` says why, by name only.
 *
 * Test keys accept made-up cards, so on a live website everybody could order without paying: there
 * they count only with RAZORPAY_TEST_MODE=on, for trying the webhook before the opening.
 * @param {Record<string, string | undefined>} source
 * @returns {{ source: Record<string, string | undefined>, problem: string | null }}
 */
export function withSafePayments(source) {
  const values = PAYMENT_NAMES.map((name) => source[name]?.trim());
  if (!values.some(Boolean)) return { source, problem: null };
  const clean = { ...source };
  PAYMENT_NAMES.forEach((name, i) => (clean[name] = values[i]));

  const [keyId, , webhookSecret] = values;
  const missing = PAYMENT_NAMES.filter((_, i) => !values[i]);
  let problem = null;
  if (missing.length > 0) problem = `${missing.join(", ")} missing`;
  else if (!/^rzp_(test|live)_\w+$/.test(keyId))
    problem = "RAZORPAY_KEY_ID is not a Razorpay key ID";
  else if (webhookSecret.length < 16)
    problem = "RAZORPAY_WEBHOOK_SECRET needs at least 16 characters";
  else if (
    source.NODE_ENV === "production" &&
    keyId.startsWith("rzp_test_") &&
    source.RAZORPAY_TEST_MODE !== "on"
  )
    problem = "test keys on a live website (RAZORPAY_TEST_MODE=on allows them for a trial)";

  if (problem) for (const name of PAYMENT_NAMES) delete clean[name];
  return { source: clean, problem };
}

let cached;

/** Next.js has already loaded .env into process.env (server only: nothing here is NEXT_PUBLIC_). */
export function getEnv() {
  if (!cached) {
    // An empty line in .env (e.g. "RAZORPAY_KEY_ID=") means "not set".
    const filled = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ""));
    const { source, dropped } = withoutDevSettings(filled);
    if (dropped.length > 0) {
      console.warn(`[config] ignored in production: ${dropped.join(", ")}`);
    }
    const payments = withSafePayments(source);
    if (payments.problem) console.warn(`[config] online payments are OFF: ${payments.problem}`);
    else if (source.NODE_ENV === "production" && source.RAZORPAY_TEST_MODE === "on")
      console.warn("[config] RAZORPAY_TEST_MODE is on: remove it before real customers order");
    cached = parseEnv(payments.source);
  }
  return cached;
}
