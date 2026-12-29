import { vi } from "vitest";
import { createApp } from "../../src/server/app.js";
import { fakeDb } from "./fake-db.js";

export const IDS = {
  customer: "11111111-1111-4111-8111-111111111111",
  admin: "22222222-2222-4222-8222-222222222222",
  driver: "33333333-3333-4333-8333-333333333333",
  target: "44444444-4444-4444-8444-444444444444",
  owner: "55555555-5555-4555-8555-555555555555",
  manager: "66666666-6666-4666-8666-666666666666",
  restaurant: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  otherRestaurant: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  item: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
};

const TOKENS = {
  "customer-token": { id: IDS.customer, email: "c@example.com", role: "customer" },
  "admin-token": { id: IDS.admin, email: "a@example.com", role: "super_admin" },
  "driver-token": { id: IDS.driver, email: "d@example.com", role: "driver" },
  "owner-token": { id: IDS.owner, email: "o@example.com", role: "vendor_owner" },
  "manager-token": { id: IDS.manager, email: "m@example.com", role: "store_manager" },
};

export const verifyToken = async (token) => TOKENS[token] ?? null;

/** Same defaults as the migration seed. */
export const SETTINGS_ROWS = [
  { key: "tax_rate_bps", value: 500 },
  { key: "currency", value: { code: "INR", symbol: "₹" } },
  {
    key: "delivery",
    value: {
      mode: "distance",
      fixedPaise: 3000,
      basePaise: 2500,
      perKmPaise: 700,
      freeKm: 2,
      maxKm: 10,
      tiers: [{ uptoKm: 10, feePaise: 5000 }],
    },
  },
];
export const as = (token) => ({ Authorization: `Bearer ${token}` });

const session = { access_token: "at", refresh_token: "rt-0123456789", expires_at: 1_900_000_000 };

export const fakeImagekit = () => ({
  authParams: vi.fn(() => ({
    token: "t",
    expire: 1,
    signature: "s",
    publicKey: "pk",
    urlEndpoint: "https://ik.example.com/x",
  })),
  verifyImage: vi.fn(async (fileId) => ({ fileId, url: `https://ik.example.com/x/${fileId}.jpg` })),
  deleteFile: vi.fn(async () => {}),
});

/**
 * Builds the app with in-memory fakes. Override pieces per test.
 *  - staff: map of "<userId>:<restaurantId>" -> staff_role used by the service-role lookups
 *  - userDb / adminDb: custom fakeDb() instances for user-scoped / service-role queries
 */
export function buildTestApp({
  mailer = { send: vi.fn(async () => ({ ok: true })) },
  appMetadata = {},
  authClient,
  targetUser,
  listedUsers = [],
  env: envOverrides = {},
  profile,
  staff = {},
  userDb,
  adminDb,
  rpc,
  imagekit = fakeImagekit(),
  razorpay,
  expoPush,
  monitor,
  verify = verifyToken,
  verifyGoogle,
} = {}) {
  const calls = {
    order: [],
    audit: [],
    updateUser: [],
    signOut: [],
    profileUpdate: [],
    created: [],
  };

  const sessionUser = (email = "c@example.com") => ({
    id: IDS.customer,
    email,
    app_metadata: appMetadata,
  });

  const defaultAuthClient = {
    auth: {
      signInWithOtp: vi.fn(async () => ({ data: {}, error: null })),
      verifyOtp: vi.fn(async ({ email, token }) =>
        token === "123456"
          ? { data: { session, user: sessionUser(email) }, error: null }
          : { data: { session: null, user: null }, error: { status: 403, message: "bad" } },
      ),
      refreshSession: vi.fn(async () => ({ data: { session, user: sessionUser() }, error: null })),
    },
  };

  const target =
    targetUser === undefined
      ? { id: IDS.target, email: "t@example.com", app_metadata: { role: "customer", extra: 1 } }
      : targetUser;

  const baseAdminDb =
    adminDb ??
    fakeDb((s) => {
      if (s.table === "restaurant_staff" && s.op === "select") {
        const uid = s.filters.find(([c]) => c === "user_id")?.[1];
        const rid = s.filters.find(([c]) => c === "restaurant_id")?.[1];
        const role = staff[`${uid}:${rid}`];
        return { data: role ? { staff_role: role } : null, error: null };
      }
      if (s.table === "app_settings") return { data: SETTINGS_ROWS, error: null };
      return { data: null, error: null };
    });

  const admin = {
    auth: {
      admin: {
        signOut: vi.fn(async (token, scope) => {
          calls.signOut.push({ token, scope });
          return { error: null };
        }),
        generateLink: vi.fn(async () => ({
          data: { properties: { email_otp: "123456" } },
          error: null,
        })),
        listUsers: vi.fn(async () => ({ data: { users: listedUsers }, error: null })),
        getUserById: vi.fn(async () =>
          target ? { data: { user: target }, error: null } : { data: { user: null }, error: {} },
        ),
        updateUserById: vi.fn(async (id, attrs) => {
          calls.order.push("updateUser");
          calls.updateUser.push({ id, attrs });
          return { data: {}, error: null };
        }),
        createUser: vi.fn(async (attrs) => {
          calls.created.push(attrs);
          return { data: { user: { id: IDS.owner } }, error: null };
        }),
      },
    },
    rpc: rpc ?? baseAdminDb.rpc,
    from: vi.fn((table) => {
      const builder = baseAdminDb.from(table);
      const insert = builder.insert;
      builder.insert = (payload) => {
        if (table === "audit_log") {
          calls.order.push("audit");
          calls.audit.push(payload);
          return { then: (resolve) => resolve({ error: null }) };
        }
        return insert(payload);
      };
      const update = builder.update;
      builder.update = (patch) => {
        if (table === "profiles") calls.profileUpdate.push({ table, patch });
        return update(patch);
      };
      return builder;
    }),
    adminDb: baseAdminDb,
  };

  const profileRow =
    profile === undefined
      ? { full_name: "Asha", phone: null, avatar_url: null, locale: "en" }
      : profile;

  const defaultUserDb = fakeDb((s) => {
    if (s.table === "profiles" && s.op === "update") {
      calls.profileUpdate.push({ patch: s.payload });
      return { data: { ...profileRow, ...s.payload }, error: null };
    }
    return { data: profileRow, error: null };
  });
  const getUserClient = vi.fn(() => userDb ?? defaultUserDb);

  const app = createApp({
    env: {
      NODE_ENV: "test",
      TRUST_PROXY: 0,
      CORS_ORIGINS: ["https://admin.example.com"],
      ...envOverrides,
    },
    verifyToken: verify,
    monitor,
    imagekit,
    razorpay,
    expoPush,
    verifyGoogle,
    mailer,
    supabase: { admin, getAuthClient: () => authClient ?? defaultAuthClient, getUserClient },
  });

  return {
    app,
    calls,
    admin,
    mailer,
    imagekit,
    authClient: authClient ?? defaultAuthClient,
    getUserClient,
    userDb: userDb ?? defaultUserDb,
    adminDb: baseAdminDb,
  };
}
