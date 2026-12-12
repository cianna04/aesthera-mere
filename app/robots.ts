import type { MetadataRoute } from "next";
import { SITE_ORIGIN } from "@/lib/site-origin";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/superadmin", "/marketing", "/staff/", "/api/admin/", "/api/superadmin/", "/api/staff/"],
    },
    sitemap: new URL("/sitemap.xml", SITE_ORIGIN).href,
  };
}
