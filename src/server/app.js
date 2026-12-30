import { randomUUID } from "node:crypto";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pino } from "pino";
import { pinoHttp } from "pino-http";
import rateLimit from "express-rate-limit";
import { requireAuth } from "./common/middleware/authenticate.js";
import { errorHandler, notFoundHandler } from "./common/middleware/error-handler.js";
import { failureLimiter, globalLimiter, strictLimiter } from "./common/middleware/rate-limit.js";
import { requireStaff, requireSuperAdmin } from "./common/middleware/roles.js";
import { createRestaurantAccess } from "./common/services/restaurant-access.js";
import { createAddressesRouter } from "./modules/addresses/addresses.routes.js";
import { createAddressesService } from "./modules/addresses/addresses.service.js";
import { createAdminRouter } from "./modules/admin/admin.routes.js";
import { createAdminService } from "./modules/admin/admin.service.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createAuthService } from "./modules/auth/auth.service.js";
import { createAdminBannersRouter, createBannersRouter } from "./modules/banners/banners.routes.js";
import { createBannersService } from "./modules/banners/banners.service.js";
import {
  createAdminCategoriesRouter,
  createCategoriesRouter,
} from "./modules/categories/categories.routes.js";
import { createCategoriesService } from "./modules/categories/categories.service.js";
import {
  createDiscoveryRouter,
  createDiscoveryService,
  createHomeRouter,
} from "./modules/discovery/discovery.module.js";
import {
  createFavoritesRouter,
  createFavoritesService,
} from "./modules/favorites/favorites.module.js";
import { createGuestClient } from "./infra/supabase/guest-client.js";
import { createPublicRouter } from "./modules/public/public.module.js";
import { createOrderMails } from "./modules/mail/order-mails.js";
import { createHealthRouter } from "./modules/health/health.routes.js";
import { createMaintenance } from "./modules/maintenance/maintenance.js";
import { createMenuRouter } from "./modules/menu/menu.routes.js";
import {
  createVendorOrdersRouter,
  createVendorOrdersService,
} from "./modules/vendor-orders/vendor-orders.module.js";
import { createNutritionSupport } from "./modules/menu/nutrition.js";
import { createMenuService } from "./modules/menu/menu.service.js";
import { createOrdersRouter } from "./modules/orders/orders.routes.js";
import { createOrdersService } from "./modules/orders/orders.service.js";
import { createSearchRouter, createSearchService } from "./modules/search/search.module.js";
import { createSettingsService } from "./modules/settings/settings.service.js";
import {
  createAdminRestaurantsRouter,
  createRestaurantsRouter,
} from "./modules/restaurants/restaurants.routes.js";
import { createRestaurantsService } from "./modules/restaurants/restaurants.service.js";
import {
  createAdminCouponsRouter,
  createCouponsService,
  createCustomerCouponsRouter,
} from "./modules/coupons/coupons.module.js";
import { createExpoPush } from "./infra/expo/expo-push.js";
import { requireRole } from "./common/middleware/authenticate.js";
import {
  createAdminChatRouter,
  createChatRouter,
  createChatService,
} from "./modules/chat/chat.module.js";
import {
  createAdminI18nRouter,
  createI18nRouter,
  createI18nService,
} from "./modules/i18n/i18n.module.js";
import {
  createNotificationsRouter,
  createNotificationsService,
} from "./modules/notifications/notifications.module.js";
import {
  createAdminReviewsRouter,
  createOrderReviewsRouter,
  createRestaurantReviewsRouter,
  createReviewsService,
} from "./modules/reviews/reviews.module.js";
import {
  createSubscriptionsRouter,
  createSubscriptionsService,
} from "./modules/subscriptions/subscriptions.module.js";
import {
  createAdminOrdersRouter,
  createAdminOrdersService,
} from "./modules/admin-orders/admin-orders.module.js";
import { createDispatcher } from "./modules/dispatch/dispatch.js";
import {
  createAdminPushRouter,
  createPushRouter,
  createPushService,
} from "./modules/push/push.module.js";
import { createPosRouter, createPosService } from "./modules/pos/pos.module.js";
import {
  createAdminAttentionRouter,
  createAttentionService,
  createRestaurantAttentionRouter,
} from "./modules/attention/attention.module.js";
import {
  createAdminCustomersRouter,
  createCustomersService,
} from "./modules/customers/customers.module.js";
import {
  createAdminReportsRouter,
  createReportsService,
  createRestaurantReportsRouter,
} from "./modules/reports/reports.module.js";
import {
  createAdminStockRouter,
  createRestaurantStockRouter,
  createStockService,
} from "./modules/stock/stock.module.js";
import { createPaymentsService, createWebhookRouter } from "./modules/payments/payments.module.js";
import {
  createAdminSettingsRouter,
  createConfigRouter,
} from "./modules/settings/settings.service.js";
import {
  createAdminApplicationsRouter,
  createApplicationsRouter,
  createApplicationsService,
} from "./modules/applications/applications.module.js";
import { createWalletRouter, createWalletService } from "./modules/wallet/wallet.module.js";
import {
  createAdminSettlementsRouter,
  createRestaurantSettlementRouter,
  createSettlementsService,
} from "./modules/settlements/settlements.module.js";
import { createAdminDriversRouter, createDriverRouter } from "./modules/driver/driver.routes.js";
import { createDriverService } from "./modules/driver/driver.service.js";
import { createUploadsRouter } from "./modules/uploads/uploads.routes.js";
import { createUsersRouter } from "./modules/users/users.routes.js";
import { createUsersService } from "./modules/users/users.service.js";

/**
 * App factory (no side effects) so tests can build the app with fake dependencies.
 * @param {{
 *   env: { NODE_ENV: string, TRUST_PROXY: number, CORS_ORIGINS: string[] },
 *   verifyToken: import("./common/middleware/authenticate.js").TokenVerifier,
 *   imagekit: ReturnType<typeof import("./infra/imagekit/imagekit.js").createImageKit>,
 *   razorpay?: ReturnType<typeof import("./infra/razorpay/razorpay.js").createRazorpay>,
 *   expoPush?: ReturnType<typeof import("./infra/expo/expo-push.js").createExpoPush>,
 *   monitor?: { capture: (err: unknown, context?: object) => void },
 *   verifyGoogle?: ReturnType<typeof import("./infra/google/id-token.js").createGoogleVerifier>,
 *   mailer?: ReturnType<typeof import("./infra/brevo/brevo.js").createBrevo>,
 *   phoneSignIn?: () => Promise<boolean>,
 *   supabase: {
 *     admin: import("@supabase/supabase-js").SupabaseClient,
 *     getAuthClient: () => import("@supabase/supabase-js").SupabaseClient,
 *     getUserClient: (token: string) => import("@supabase/supabase-js").SupabaseClient
 *   }
 * }} deps
 */
export function createApp({
  env,
  verifyToken,
  supabase,
  imagekit,
  razorpay,
  expoPush,
  monitor,
  verifyGoogle, // checks Google's ID tokens; without it "Continue with Google" is off
  mailer, // Brevo; without it nobody can sign in with an emailed code, and orders send no mail
  phoneSignIn = async () => false, // whether Supabase can send sign-in codes by SMS
  cookiePath = "/v1/auth", // the website mounts this API under /api
}) {
  const app = express();
  app.locals.monitor = monitor; // the error handler reports unexpected failures through it

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);

  const logger = pino({
    level: env.NODE_ENV === "test" ? "silent" : "info",
    redact: ["req.headers.authorization", "req.headers.cookie", "res.headers['set-cookie']"],
  });
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader("x-request-id", id);
        return id;
      },
      // Keep logs free of bodies/PII: only id, method, path (no query string).
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url.split("?")[0] }),
      },
    }),
  );

  app.use(
    helmet({
      // JSON-only API: lock everything down.
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      referrerPolicy: { policy: "no-referrer" },
      strictTransportSecurity: { maxAge: 31_536_000, includeSubDomains: true },
    }),
  );

  // Strict allowlist. Native apps send no Origin header and are unaffected by CORS.
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || env.CORS_ORIGINS.includes(origin)),
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Authorization", "Content-Type", "Idempotency-Key", "X-Client"],
      // Needed for the admin app’s httpOnly refresh cookie. Safe because the origin list above is an
      // exact allowlist (never a wildcard), and the cookie itself is SameSite=Strict.
      credentials: true,
      maxAge: 600,
    }),
  );

  // Nothing this API returns may be stored by a browser or a proxy (the language files opt back in).
  app.use((req, res, next) => {
    if (!req.path.startsWith("/v1/i18n")) res.set("Cache-Control", "no-store");
    next();
  });
  app.use(globalLimiter());
  app.use(failureLimiter());
  const authenticate = requireAuth(verifyToken);

  // Bulk menu import carries more rows, so it gets a larger body limit, but ONLY after the
  // caller is authenticated, authorized and rate-limited (no big uploads for anonymous users).
  app.use(
    "/v1/restaurants/:restaurantId/menu/import",
    authenticate,
    requireStaff,
    strictLimiter(10),
    express.json({ limit: "1mb", strict: true }),
  );
  const access = createRestaurantAccess(supabase.admin);
  const settings = createSettingsService(supabase);
  const payments = createPaymentsService({
    admin: supabase.admin,
    razorpay,
    settings,
    log: logger,
  });
  app.locals.payments = payments; // server.js starts its periodic loop

  // Razorpay webhook: needs the RAW body to verify the signature, so it is mounted BEFORE the JSON
  // parser. Anyone can call it, so the signature check is the only thing that lets a request in.
  app.use(
    "/v1/webhooks",
    createWebhookRouter({
      payments,
      limiter: rateLimit({
        windowMs: 60_000,
        limit: 300,
        standardHeaders: "draft-7",
        legacyHeaders: false,
      }),
      rawBody: express.raw({ type: "application/json", limit: "100kb" }),
    }),
  );
  app.use(express.json({ limit: "100kb", strict: true }));

  const dispatcher = createDispatcher({ admin: supabase.admin, settings, log: logger });
  app.locals.dispatcher = dispatcher; // server.js starts its periodic loop
  const nutrition = createNutritionSupport(supabase);
  const services = { ...supabase, access, imagekit, dispatcher, nutrition };
  const devOtp = env.DEV_FIXED_OTP
    ? { code: env.DEV_FIXED_OTP, emails: env.DEV_FIXED_OTP_EMAILS }
    : null;
  if (devOtp) {
    logger.warn(
      { accounts: devOtp.emails.length },
      "DEV fixed sign-in code is ON for test accounts: never use this setup in production",
    );
  }
  if (!mailer && env.NODE_ENV === "production") {
    logger.warn(
      "Brevo is OFF (BREVO_API_KEY is not set): no sign-in codes and no order mails are sent",
    );
  }
  const customerPasswords = env.CUSTOMER_SIGN_IN !== "code";
  const auth = createAuthService({
    ...supabase,
    devOtp,
    phoneSignIn,
    mailer,
    verifyGoogle,
    customerPasswords,
  });
  const users = createUsersService(supabase);
  const admins = createAdminService(supabase);
  const restaurants = createRestaurantsService(services);
  const applications = createApplicationsService({ admin: supabase.admin, restaurants });
  const categories = createCategoriesService(services);
  const banners = createBannersService(services);
  const menu = createMenuService(services);
  const coupons = createCouponsService(supabase);
  const settlements = createSettlementsService({ admin: supabase.admin, access, settings });
  const adminOrders = createAdminOrdersService({ ...supabase, dispatcher, settlements });
  const reports = createReportsService({ admin: supabase.admin, settings, access });
  const attention = createAttentionService({ admin: supabase.admin, access });
  const customers = createCustomersService({ admin: supabase.admin });
  const expoClient = expoPush ?? createExpoPush();
  const push = createPushService({ admin: supabase.admin, expoPush: expoClient });
  // Pushes what the database queued (order updates, offers, chat replies, scheduled orders).
  const notifications = createNotificationsService({
    admin: supabase.admin,
    getUserClient: supabase.getUserClient,
    expoPush: expoClient,
    orderMails: mailer
      ? createOrderMails({ admin: supabase.admin, mailer, siteUrl: env.SITE_URL, log: logger })
      : undefined,
    log: logger,
  });
  app.locals.notifier = notifications; // server.js starts its periodic loop
  const maintenance = createMaintenance({ admin: supabase.admin, settings, log: logger });
  app.locals.maintenance = maintenance; // server.js starts its periodic loop
  const reviews = createReviewsService(supabase);
  const chat = createChatService(supabase);
  const i18n = createI18nService(supabase);
  const pos = createPosService({ admin: supabase.admin, settings, access });
  const stock = createStockService(supabase);
  const wallet = createWalletService(supabase);
  const customerServices = { ...services, settings, coupons, payments };
  const addresses = createAddressesService(supabase);
  const favorites = createFavoritesService(supabase);
  const search = createSearchService(customerServices);
  const discovery = createDiscoveryService({ ...customerServices, banners, categories });
  const orders = createOrdersService(customerServices);
  const subscriptions = createSubscriptionsService({ ...supabase, settings, orders, log: logger });
  app.locals.subscriptionRunner = subscriptions; // server.js starts its periodic loop
  const vendorOrders = createVendorOrdersService({ ...services, settlements });
  const drivers = createDriverService({ ...services, settings, settlements });

  app.use("/health", createHealthRouter({ admin: supabase.admin }));
  // UI text only, no user data: public because the sign-in screen needs it before anyone is signed in.
  app.use("/v1/i18n", createI18nRouter({ i18n }));
  app.use(
    "/v1/auth",
    createAuthRouter({
      auth,
      authenticate,
      cookies: {
        secure: env.NODE_ENV === "production",
        origins: env.CORS_ORIGINS,
        path: cookiePath,
      },
      evictToken: verifyToken.evict,
    }),
  );

  // What anybody may look at before signing in: the same services, but reading through a client that
  // can only select active restaurants, active dishes, live banners and visible dish reviews.
  const guestClient = createGuestClient(supabase.admin);
  const asGuest = { ...customerServices, getUserClient: () => guestClient };
  const guestCategories = createCategoriesService(asGuest);
  const guest = {
    categories: guestCategories,
    discovery: createDiscoveryService({
      ...asGuest,
      banners: createBannersService(asGuest),
      categories: guestCategories,
    }),
    search: createSearchService(asGuest),
    restaurants: createRestaurantsService(asGuest),
    menu: createMenuService(asGuest),
    reviews: createReviewsService(asGuest),
    coupons,
    settings,
    payments,
    nutrition,
    phoneSignIn,
    customerPasswords,
  };
  app.locals.guest = guest; // server-rendered pages (titles, sitemap) use it directly
  app.use("/v1/public", createPublicRouter(guest));

  app.use("/v1/me", authenticate, createUsersRouter({ users }));

  app.use("/v1/uploads", authenticate, createUploadsRouter({ imagekit, access }));
  app.use("/v1/categories", authenticate, createCategoriesRouter({ categories }));
  app.use("/v1/banners", authenticate, createBannersRouter({ banners }));
  app.use("/v1/home", authenticate, createHomeRouter({ discovery }));
  app.use("/v1/addresses", authenticate, createAddressesRouter({ addresses }));
  app.use("/v1/favorites", authenticate, createFavoritesRouter({ favorites }));
  app.use("/v1/search", authenticate, createSearchRouter({ search }));
  app.use(
    "/v1/orders/:orderId/reviews",
    authenticate,
    requireRole("customer"),
    createOrderReviewsRouter({ reviews }),
  );
  app.use("/v1/orders", authenticate, createOrdersRouter({ orders }));
  app.use("/v1/subscriptions", authenticate, createSubscriptionsRouter({ subscriptions }));
  app.use("/v1/chat", authenticate, createChatRouter({ chat }));
  app.use("/v1/notifications", authenticate, createNotificationsRouter({ notifications }));
  app.use("/v1/driver", authenticate, createDriverRouter({ drivers }));
  app.use("/v1/coupons", authenticate, createCustomerCouponsRouter({ coupons }));
  app.use("/v1/restaurant-applications", authenticate, createApplicationsRouter({ applications }));
  app.use("/v1/wallet", authenticate, createWalletRouter({ wallet, payments, settings }));
  app.use("/v1/push", authenticate, createPushRouter({ push }));
  app.use("/v1/config", authenticate, createConfigRouter({ settings, payments }));
  app.use(
    "/v1/restaurants",
    authenticate,
    createDiscoveryRouter({ discovery }), // GET / = restaurants near me (before /:restaurantId)
    createRestaurantsRouter({ restaurants }),
    createMenuRouter({ menu }),
    createRestaurantReviewsRouter({ reviews }), // dish reviews are public to any signed-in user
    createVendorOrdersRouter({ vendorOrders }),
    createPosRouter({ pos }),
    createRestaurantReportsRouter({ reports }),
    createRestaurantAttentionRouter({ attention }),
    createRestaurantSettlementRouter({ settlements }),
    createRestaurantStockRouter({ stock }),
  );

  app.use("/v1/admin", authenticate, requireSuperAdmin);
  app.use("/v1/admin", createAdminRouter({ admins }));
  app.use("/v1/admin/restaurants", createAdminRestaurantsRouter({ restaurants }));
  app.use("/v1/admin/restaurant-applications", createAdminApplicationsRouter({ applications }));
  app.use("/v1/admin/categories", createAdminCategoriesRouter({ categories }));
  app.use("/v1/admin/banners", createAdminBannersRouter({ banners }));
  app.use("/v1/admin/drivers", createAdminDriversRouter({ drivers }));
  app.use("/v1/admin/coupons", createAdminCouponsRouter({ coupons }));
  app.use("/v1/admin/orders", createAdminOrdersRouter({ adminOrders }));
  app.use("/v1/admin/reports", createAdminReportsRouter({ reports }));
  app.use("/v1/admin/attention", createAdminAttentionRouter({ attention }));
  app.use("/v1/admin/settlements", createAdminSettlementsRouter({ settlements }));
  app.use("/v1/admin/customers", createAdminCustomersRouter({ customers }));
  app.use("/v1/admin/push", createAdminPushRouter({ push }));
  app.use("/v1/admin/stock-alerts", createAdminStockRouter({ stock }));
  app.use("/v1/admin/settings", createAdminSettingsRouter({ settings }));
  app.use("/v1/admin/reviews", createAdminReviewsRouter({ reviews }));
  app.use("/v1/admin/chat", createAdminChatRouter({ chat }));
  app.use("/v1/admin/i18n", createAdminI18nRouter({ i18n }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
