/**
 * FEATURE: robots.txt
 * WHAT: lets search engines read the public pages and keeps them out of private ones.
 * NOTE: item, profile and request pages are NOT blocked here on purpose. They carry a
 *       noindex tag, and a crawler has to be able to open a page to see that tag.
 */
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/account", "/deals", "/messages", "/my-listings", "/notifications", "/saved", "/sell", "/you", "/listings/"],
    },
    sitemap: "https://www.i-bay.store/sitemap.xml",
  };
}
