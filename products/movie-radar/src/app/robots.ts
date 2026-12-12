import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/owner", "/dashboard", "/watchlist", "/dna", "/api/", "/auth/", "/unsubscribe"] }],
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
