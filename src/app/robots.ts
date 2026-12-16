import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

/** Only the public marketing/legal/auth-entry pages are crawlable; panels, APIs and one-time links are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/dashboard",
          "/api/",
          "/auth/",
          "/invite/",
          "/welcome",
          "/account-deleted",
          "/reset-password",
          "/verify-email",
          "/forgot-password",
        ],
      },
    ],
    sitemap: `${env.appUrl}/sitemap.xml`,
    host: env.appUrl,
  };
}
