/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  agentRules: false,
  // one build worker: pages are made per request, so more would only use memory
  // and no copy of the development build on the disk: it grew to several hundred MB
  experimental: { cpus: 1, turbopackFileSystemCacheForDev: false },
  serverExternalPackages: [
    "express",
    "pino",
    "pino-http",
    "sharp",
    "express-rate-limit",
    "helmet",
    "cors",
  ],
  // people type it from habit; the sign-in is on /admin itself
  async redirects() {
    return [{ source: "/admin/login", destination: "/admin", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "geolocation=(self), screen-wake-lock=(self), camera=(), microphone=(), payment=(), usb=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
            : []),
        ],
      },
      ...[
        "/icons.svg",
        "/food/:path*",
        "/art/:path*",
        "/shops/:path*",
        "/:file(offer-art|login-hero).webp",
      ].map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      })),
    ];
  },
};
