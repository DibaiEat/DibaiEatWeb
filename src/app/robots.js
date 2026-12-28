import { SITE_URL } from "@/core/site";

export const dynamic = "force-dynamic";

export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/admin",
        "/vendor",
        "/driver",
        "/cart",
        "/checkout",
        "/login",
        "/verify",
        "/profile",
        "/orders",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
