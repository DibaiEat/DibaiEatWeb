import { APPS } from "#shared";
import { z } from "zod";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const app = z.enum(APPS);

/**
 * Indian mobile numbers only: every code sent costs money, and foreign premium numbers are how sites
 * that send SMS get robbed.
 */
const phone = z.string().regex(/^\+91[6-9]\d{9}$/, "Enter a valid mobile number");

/**
 * A code goes to an email address or to a mobile number, never both. The number is for customers only:
 * restaurant, driver and admin accounts are made for an email address, and signing in with a number
 * would open a second, empty account.
 */
const emailOrPhone = (value, ctx) => {
  if ((value.email === undefined) === (value.phone === undefined)) {
    ctx.addIssue({ code: "custom", path: ["email"], message: "Send an email or a phone number" });
  } else if (value.phone !== undefined && value.app !== "customer") {
    ctx.addIssue({ code: "custom", path: ["phone"], message: "Sign in with your email" });
  }
};
const recipient = { email: email.optional(), phone: phone.optional(), app };

export const requestOtpSchema = z.strictObject(recipient).superRefine(emailOrPhone);

export const verifyOtpSchema = z
  .strictObject({ ...recipient, token: z.string().regex(/^\d{6,10}$/, "Invalid code") })
  .superRefine(emailOrPhone);

/**
 * Email + password sign-in: the admin website, and customers while CUSTOMER_SIGN_IN is `password`.
 * Restaurants and drivers stay passwordless. The password is never trimmed, logged or returned.
 */
export const passwordLoginSchema = z.strictObject({
  email,
  app: z.enum(["admin", "customer"]),
  password: z.string().min(1).max(200),
});

/** What people try first when they guess. */
const COMMON =
  /^(.)\1+$|^(password|passw0rd|qwerty|abcd|abc|india|welcome|admin|iloveyou)[\d@!#._-]*$/i;
const DIGITS_IN_ORDER = "01234567890123456789";
/** @param {string} password @param {string} address the email of the account */
export const isEasyPassword = (password, address) => {
  const name = address.split("@")[0];
  return (
    COMMON.test(password) ||
    DIGITS_IN_ORDER.includes(password) ||
    [...DIGITS_IN_ORDER].reverse().join("").includes(password) ||
    password.toLowerCase() === address ||
    password.toLowerCase().replace(/[\d@!#._-]+$/, "") === name.replace(/[\d@!#._-]+$/, "")
  );
};

/** Customers only: every other account is made for a person by an admin. */
export const signUpSchema = z
  .strictObject({ email, app: z.literal("customer"), password: z.string().min(8).max(72) })
  .superRefine((value, ctx) => {
    // the password store reads 72 bytes and no more
    if (Buffer.byteLength(value.password) > 72) {
      ctx.addIssue({ code: "custom", path: ["password"], message: "Too long" });
    }
  });

/** Customers only: restaurants, drivers and admins sign in with the email they were given access for. */
export const googleSignInSchema = z.strictObject({
  app: z.literal("customer"),
  idToken: z.string().min(20).max(4096),
  nonce: z.string().min(16).max(200),
});

/**
 * Phone apps send their refresh token in the body. Web pages must NOT: theirs is an httpOnly cookie
 * that scripts cannot read (the route refuses a body token from the web, and a missing one from a phone).
 */
export const refreshSchema = z
  .strictObject({
    app,
    refreshToken: z.string().min(10).max(512).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.app === "admin" && value.refreshToken !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["refreshToken"],
        message: "The admin app refreshes through its cookie",
      });
    }
  });

export const logoutSchema = z
  .strictObject({ everywhere: z.boolean().default(false), app: app.default("admin") })
  .default({ everywhere: false, app: "admin" });
