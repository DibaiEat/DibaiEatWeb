if (typeof window !== "undefined") throw new Error("Server code only");
import { createHash } from "node:crypto";
import { BUNDLED_TRANSLATIONS, EN_STRINGS } from "#shared";
import { createApp } from "./app.js";
import { withTokenCache } from "./common/middleware/token-cache.js";
import { getEnv } from "./config/env.js";
import { createBrevo } from "./infra/brevo/brevo.js";
import { createExpoPush } from "./infra/expo/expo-push.js";
import { createGoogleVerifier } from "./infra/google/id-token.js";
import { createImageKit } from "./infra/imagekit/imagekit.js";
import { createMonitoring } from "./infra/monitoring/monitoring.js";
import { createRazorpay } from "./infra/razorpay/razorpay.js";
import { createPhoneSignInCheck } from "./infra/supabase/sign-in-methods.js";
import {
  createAdminClient,
  createAuthClientFactory,
  createSupabaseTokenVerifier,
  createUserClientFactory,
} from "./infra/supabase/supabase.js";

// Next.js loads this file separately for pages, API routes and instrumentation (and again after every
// edit in development). The app keeps rate-limit counters and background jobs in memory, so there
// must be exactly one per process.
// In development an edited text starts a new one, otherwise the old words stay until a restart.
const texts =
  process.env.NODE_ENV === "development"
    ? createHash("sha1")
        .update(JSON.stringify([EN_STRINGS, BUNDLED_TRANSLATIONS]))
        .digest("hex")
    : "";
const KEY = Symbol.for(`dibaieat.api${texts}`);

async function build() {
  const env = getEnv();
  const monitor = await createMonitoring({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    release: env.APP_VERSION,
    log: console,
  });
  const admin = createAdminClient(env);
  return createApp({
    env,
    monitor,
    cookiePath: "/api/v1/auth",
    verifyToken: withTokenCache(createSupabaseTokenVerifier(admin)),
    razorpay: env.RAZORPAY_KEY_ID
      ? createRazorpay({
          keyId: env.RAZORPAY_KEY_ID,
          keySecret: env.RAZORPAY_KEY_SECRET,
          webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
          siteUrl: env.SITE_URL,
        })
      : undefined,
    verifyGoogle: env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
      ? createGoogleVerifier({ clientId: env.NEXT_PUBLIC_GOOGLE_CLIENT_ID })
      : undefined,
    mailer: env.BREVO_API_KEY
      ? createBrevo({
          apiKey: env.BREVO_API_KEY,
          senderEmail: env.BREVO_SENDER_EMAIL,
          senderName: env.BREVO_SENDER_NAME,
        })
      : undefined,
    phoneSignIn: createPhoneSignInCheck({
      url: env.SUPABASE_URL,
      key: env.SUPABASE_PUBLISHABLE_KEY,
    }),
    expoPush: createExpoPush({ accessToken: env.EXPO_ACCESS_TOKEN }),
    imagekit: createImageKit({
      urlEndpoint: env.IMAGEKIT_URL_ENDPOINT,
      publicKey: env.IMAGEKIT_PUBLIC_KEY,
      privateKey: env.IMAGEKIT_PRIVATE_KEY,
    }),
    supabase: {
      admin,
      getAuthClient: createAuthClientFactory(env),
      getUserClient: createUserClientFactory(env),
    },
  });
}

/** The one Express app of this process. A failed start is not remembered, so the next call retries. */
export function getApi() {
  globalThis[KEY] ??= build().catch((err) => {
    globalThis[KEY] = undefined;
    throw err;
  });
  return globalThis[KEY];
}
