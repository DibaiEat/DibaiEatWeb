import { canSignIn } from "#shared";
import { AppError, forbidden } from "../../common/errors/app-error.js";
import { codeMail } from "../mail/templates.js";
import { GoogleUnavailable } from "../../infra/google/id-token.js";
import { roleFromAppMetadata } from "../../common/middleware/authenticate.js";

/** Supabase keeps numbers without the plus sign. */
const withPlus = (phone) => (phone.startsWith("+") ? phone : `+${phone}`);

const smsUnavailable = () =>
  new AppError(
    503,
    "sms_unavailable",
    "We could not send an SMS right now. Please use your email instead.",
  );
const invalidCode = () => new AppError(401, "invalid_credentials", "Invalid or expired code");

/** True when Supabase itself failed (unreachable or 5xx): it says nothing about the credentials. */
const isOutage = (error) => error?.name === "AuthRetryableFetchError" || error?.status >= 500;
const authUnavailable = () =>
  new AppError(
    503,
    "auth_unavailable",
    "Sign-in is temporarily unavailable. Please try again in a few minutes.",
  );

/**
 * Passwordless auth (email OTP + Google) proxied through our API so we control rate limits,
 * per-app role checks and audit. Apps never talk to Supabase Auth directly for sign-in.
 *
 * With a `mailer` (Brevo) we send the emailed code ourselves; Supabase still makes and checks it.
 * `verifyGoogle` checks Google's ID tokens here, so Google need not be set up in Supabase.
 * `phoneSignIn` tells whether Supabase can send codes by SMS right now.
 *
 * @param {{
 *   admin: import("@supabase/supabase-js").SupabaseClient,
 *   getAuthClient: () => import("@supabase/supabase-js").SupabaseClient
 * }} deps
 */
export function createAuthService({
  admin,
  getAuthClient,
  devOtp = null,
  phoneSignIn = async () => false,
  mailer = null,
  verifyGoogle = null,
}) {
  /** Ensures the account's role may use this app; otherwise kills the fresh session. */
  async function toSession(app, session, user) {
    const role = roleFromAppMetadata(user.app_metadata);
    if (!role || !canSignIn(app, role)) {
      await admin.auth.admin.signOut(session.access_token, "local").catch(() => {});
      throw forbidden("This account cannot sign in to this app");
    }
    return {
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresAt: session.expires_at,
      user: {
        id: user.id,
        email: user.email || null,
        ...(user.phone ? { phone: withPlus(user.phone) } : {}),
        role,
      },
    };
  }

  /**
   * A real Supabase session for an address that was just proven in another way. Supabase makes a one-time
   * code (and the account, for somebody new) and we hand it straight back; nobody else ever sees it.
   */
  async function sessionForProvenEmail(app, email, refused, fullName) {
    const link = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
      ...(fullName ? { options: { data: { full_name: fullName } } } : {}),
    });
    if (isOutage(link.error)) throw authUnavailable();
    const token = link.data?.properties?.email_otp;
    if (link.error || !token) throw refused();
    const { data, error } = await getAuthClient().auth.verifyOtp({ email, token, type: "email" });
    if (isOutage(error)) throw authUnavailable();
    if (error || !data?.session || !data?.user) throw refused();
    return toSession(app, data.session, data.user);
  }

  /**
   * Sends the code with our own mailer. Supabase makes the code (and the account, for somebody new).
   * @returns {Promise<boolean>} false when it did not go out and Supabase should try itself
   */
  async function mailCode(email, mayCreate, log) {
    if (!mayCreate) {
      // generateLink would open an account for an unknown address: drivers and admins never get one here.
      const found = await admin.rpc("find_user_by_email", { p_email: email });
      if (found.error) return false;
      if (!found.data?.length) return true; // nobody to write to, and nobody is told
    }
    const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    const code = data?.properties?.email_otp;
    if (error || !code) {
      log?.warn({ status: error?.status, code: error?.code }, "could not make a sign-in code");
      return false;
    }
    const sent = await mailer.send({ to: email, ...codeMail(code) });
    if (!sent.ok) log?.warn({ reason: sent.reason }, "sign-in code not sent by our mailer");
    return sent.ok;
  }

  /** Nothing here says whether the number has an account: every number may sign up. */
  async function requestSms(phone, log) {
    if (!(await phoneSignIn())) throw smsUnavailable();
    const { error } = await getAuthClient().auth.signInWithOtp({
      phone,
      options: { shouldCreateUser: true },
    });
    if (!error) return;
    if (error.status === 429) {
      throw new AppError(429, "rate_limited", "Too many requests, try again later");
    }
    log?.warn({ status: error.status, code: error.code }, "sms code request failed");
    throw smsUnavailable();
  }

  /** The number that was just proven becomes the contact number, unless the person already set one. */
  async function rememberPhone(userId, phone, log) {
    try {
      const { error } = await admin
        .from("profiles")
        .update({ phone })
        .eq("id", userId)
        .is("phone", null);
      if (error) log?.warn({ code: error.code }, "could not save the sign-in number");
    } catch {
      log?.warn("could not save the sign-in number"); // signing in matters more
    }
  }

  return {
    /**
     * Always resolves the same way whether or not the account exists (no user enumeration).
     * People can create a plain account themselves in the customer app, and in the vendor app to
     * register a restaurant. Such an account has no rights over any restaurant until a super admin
     * approves the application. Driver and admin accounts must be provisioned.
     */
    async requestOtp({ email, phone, app }, log) {
      if (phone) return requestSms(phone, log);
      // DEV ONLY: a listed test account signs in with the fixed code, so no email is sent at all
      // (Supabase limits how many emails it sends per hour). Same answer as always.
      if (devOtp && app !== "admin" && devOtp.emails.includes(email)) {
        log?.warn({ app }, "dev fixed sign-in code: email not sent");
        return;
      }
      const mayCreate = app === "customer" || app === "vendor";
      if (mailer && (await mailCode(email, mayCreate, log))) return;
      const { error } = await getAuthClient().auth.signInWithOtp({
        email,
        options: { shouldCreateUser: mayCreate },
      });
      if (error) {
        if (error.status === 429) {
          // Our mailer failed and Supabase has no mails left: that is our fault, not "too many attempts".
          if (mailer) {
            throw new AppError(
              503,
              "mail_unavailable",
              "We could not send the email right now. Please try again in a while.",
            );
          }
          throw new AppError(429, "rate_limited", "Too many requests, try again later");
        }
        log?.warn({ status: error.status, code: error.code }, "otp request failed");
        // Only when Supabase cannot be reached at all. Other failures stay silent: a mail error can
        // happen for existing accounts only, and reporting it would reveal which emails exist.
        if (error.name === "AuthRetryableFetchError") throw authUnavailable();
      }
    },

    async verifyOtp({ email, phone, token, app }, log) {
      if (phone) {
        const { data, error } = await getAuthClient().auth.verifyOtp({ phone, token, type: "sms" });
        if (isOutage(error)) throw authUnavailable();
        if (error || !data?.session || !data?.user) throw invalidCode();
        const session = await toSession(app, data.session, data.user);
        await rememberPhone(session.user.id, phone, log);
        return session;
      }
      // DEV ONLY (off unless configured, refused in production): a fixed code for listed test accounts.
      // Never for the admin website. We still ask Supabase for a REAL session by making it issue a
      // real one-time code and verifying that, and the role check below still applies.
      if (devOtp && app !== "admin" && token === devOtp.code && devOtp.emails.includes(email)) {
        log?.warn({ app }, "dev fixed sign-in code used");
        return sessionForProvenEmail(app, email, invalidCode);
      }
      const { data, error } = await getAuthClient().auth.verifyOtp({ email, token, type: "email" });
      if (isOutage(error)) throw authUnavailable();
      if (error || !data?.session || !data?.user) throw invalidCode();
      return toSession(app, data.session, data.user);
    },

    /** Admin web app only. The same answer for a wrong password and an unknown email. */
    async signInWithPassword({ email, password, app }) {
      const { data, error } = await getAuthClient().auth.signInWithPassword({ email, password });
      if (isOutage(error)) throw authUnavailable();
      if (error || !data?.session || !data?.user) {
        throw new AppError(401, "invalid_credentials", "Invalid email or password");
      }
      return toSession(app, data.session, data.user);
    },

    async signInWithGoogle({ idToken, nonce, app }) {
      const refused = () => new AppError(401, "invalid_credentials", "Google sign-in failed");
      if (!verifyGoogle) throw authUnavailable();
      let person;
      try {
        person = await verifyGoogle(idToken, nonce);
      } catch (err) {
        if (err instanceof GoogleUnavailable) throw authUnavailable();
        throw err;
      }
      if (!person) throw refused();
      if (!person.vouched) {
        throw new AppError(
          403,
          "google_use_email",
          "Please sign in with a code to this email address",
        );
      }
      return sessionForProvenEmail(app, person.email, refused, person.name);
    },

    async refresh({ refreshToken, app }) {
      const { data, error } = await getAuthClient().auth.refreshSession({
        refresh_token: refreshToken,
      });
      // a 401 here would sign everyone out, so an outage must not look like a dead session
      if (isOutage(error)) throw authUnavailable();
      if (error || !data?.session || !data?.user) {
        throw new AppError(401, "invalid_credentials", "Session expired, sign in again");
      }
      return toSession(app, data.session, data.user);
    },

    /** Revokes the caller's session (this device, or every device when `everywhere`). */
    async logout(token, { everywhere }) {
      const { error } = await admin.auth.admin.signOut(token, everywhere ? "global" : "local");
      if (error) throw new Error(`signOut failed: ${error.status ?? "unknown"}`);
    },
  };
}
