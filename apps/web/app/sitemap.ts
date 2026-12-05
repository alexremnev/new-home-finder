import type { MetadataRoute } from "next";

import { GUIDES } from "@/lib/guides";
import { SITE } from "@/lib/site";

// Only pages a stranger can open and would want. /upgrade needs a token and
// /admin needs a password, so neither belongs here.
//
// The guides carry their own `lastModified` from the article's `updated` date
// rather than `new Date()`: a sitemap that claims every page changed today is a
// sitemap a crawler learns to stop believing, and then the one page that really
// did change is treated like the rest.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/`, lastModified: new Date(), changeFrequency: "daily", priority: 1 },
    {
      url: `${SITE}/guides`,
      lastModified: new Date(
        Math.max(...GUIDES.map((guide) => new Date(guide.updated).getTime())),
      ),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...GUIDES.map((guide) => ({
      url: `${SITE}/guides/${guide.slug}`,
      lastModified: new Date(guide.updated),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
