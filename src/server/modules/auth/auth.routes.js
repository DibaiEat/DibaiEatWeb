import { Router } from "express";
import { AppError, badRequest, unauthorized } from "../../common/errors/app-error.js";
import {
  assertAllowedOrigin,
  clearRefreshCookie,
  readCookie,
  refreshCookieName,
  setRefreshCookie,
} from "../../common/http/refresh-cookie.js";
import { keyedLimiter, strictLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import {
  googleSignInSchema,
  logoutSchema,
  passwordLoginSchema,
  refreshSchema,
  requestOtpSchema,
  signUpSchema,
  verifyOtpSchema,
} from "./auth.schemas.js";

/**
 * @param {{
 *   auth: ReturnType<typeof import("./auth.service.js").createAuthService>,
 *   authenticate: import("express").RequestHandler,
 *   cookies?: { secure: boolean, origins: string[], path?: string },
 *   evictToken?: (token: string) => void
 * }} deps
 */
export function createAuthRouter({
  auth,
  authenticate,
  cookies = { secure: false, origins: [] },
  evictToken,
}) {
  const router = Router();
  /** This website marks its calls; the admin panel only exists on the web. */
  const isWeb = (req) => req.body.app === "admin" || req.get("x-client") === "web";

  /**
   * Phone apps get the refresh token in the JSON (they store it in the OS keystore). A web page never
   * does: its refresh token goes into an httpOnly cookie that scripts cannot read.
   */
  function sendSession(req, res, session) {
    if (!isWeb(req)) return res.json(session);
    const { refreshToken, ...rest } = session;
    setRefreshCookie(res, req.body.app, refreshToken, cookies);
    return res.json(rest);
  }

  // Per-IP limit first (cheap), then per-email or per-number limit (defeats IP rotation / email bombing). The per-IP
  // numbers are generous on purpose: mobile operators put thousands of customers behind one address.
  router.post(
    "/otp/request",
    strictLimiter(30),
    validate("body", requestOtpSchema),
    keyedLimiter({ max: 5, key: (req) => `otp-request:${req.body.email ?? req.body.phone}` }),
    async (req, res) => {
      await auth.requestOtp(req.body, req.log);
      // Same response whether or not the account exists.
      res.status(202).json({ ok: true });
    },
  );

  // Failed attempts count toward the per-email lockout; successful logins do not.
  router.post(
    "/otp/verify",
    strictLimiter(100),
    validate("body", verifyOtpSchema),
    keyedLimiter({
      max: 5,
      key: (req) => `otp-verify:${req.body.email ?? req.body.phone}`,
      skipSuccessfulRequests: true,
    }),
    async (req, res) => {
      sendSession(req, res, await auth.verifyOtp(req.body, req.log));
    },
  );

  // Same protection as the code check: 5 wrong passwords per email lock it for 15 minutes.
  router.post(
    "/password",
    strictLimiter(100),
    validate("body", passwordLoginSchema),
    keyedLimiter({
      max: 5,
      key: (req) => `password-login:${req.body.email}`,
      skipSuccessfulRequests: true,
    }),
    async (req, res) => {
      sendSession(req, res, await auth.signInWithPassword(req.body));
    },
  );

  // Creates a customer account. No mail is sent, so the address stays unproven (see unproven-email.js).
  router.post(
    "/sign-up",
    strictLimiter(30),
    validate("body", signUpSchema),
    keyedLimiter({ max: 5, key: (req) => `sign-up:${req.body.email}` }),
    async (req, res) => {
      sendSession(req, res, await auth.signUpWithPassword(req.body, req.log));
    },
  );

  router.post(
    "/google",
    strictLimiter(100),
    validate("body", googleSignInSchema),
    async (req, res) => {
      sendSession(req, res, await auth.signInWithGoogle(req.body));
    },
  );

  router.post("/refresh", strictLimiter(600), validate("body", refreshSchema), async (req, res) => {
    let refreshToken = req.body.refreshToken;
    if (isWeb(req)) {
      if (refreshToken !== undefined) throw badRequest("On the web the refresh token is a cookie");
      // The cookie is sent by the browser on its own, so prove the request came from OUR page.
      assertAllowedOrigin(req, cookies.origins);
      refreshToken = readCookie(req, refreshCookieName(req.body.app));
      if (!refreshToken) throw unauthorized();
    } else if (refreshToken === undefined) {
      throw badRequest("refreshToken: Required");
    }
    try {
      sendSession(req, res, await auth.refresh({ app: req.body.app, refreshToken }));
    } catch (err) {
      // A dead or revoked refresh token: drop the cookie so the browser stops sending it.
      if (isWeb(req) && err instanceof AppError && err.status === 401) {
        clearRefreshCookie(res, req.body.app, cookies);
      }
      throw err;
    }
  });

  router.post("/logout", authenticate, validate("body", logoutSchema), async (req, res) => {
    const { app, everywhere } = req.body;
    await auth.logout(req.token, { everywhere });
    evictToken?.(req.token); // do not keep honouring a token that was just signed out
    clearRefreshCookie(res, app, cookies);
    res.status(204).end();
  });

  return router;
}
