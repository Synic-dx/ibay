/**
 * FEATURE: sitemap.xml
 * WHAT: the public pages worth finding from search. Listings are left out because
 *       they show students' names and expire quickly.
 */
import type { MetadataRoute } from "next";

const BASE = "https://www.i-bay.store";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/explore", "/browse", "/map", "/trust"].map((path) => ({ url: `${BASE}${path}` }));
}
