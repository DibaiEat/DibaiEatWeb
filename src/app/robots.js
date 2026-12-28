import { SITE_URL } from "@/core/site";

export const dynamic = "force-dynamic";

/**
 * Private pages are not listed here: they answer "noindex" (src/proxy.js and the layouts), which a
 * search engine can only read when it may open them.
 */
export default function robots() {
  return {
    rules: { userAgent: "*", allow: ["/", "/api/v1/public/"], disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
