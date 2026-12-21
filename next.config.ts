import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Production runs on Azure App Service as `node server.js` (.github/workflows/azure-production.yml).
  output: "standalone",
  // Dev-only "N" badge goes bottom-right so it does not cover the landing page's back-to-top button.
  devIndicators: { position: "bottom-right" },
  // Allows a verification build (NEXT_DIST_DIR=.next-verify) without touching a running `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
  // One address for the app: a login cookie belongs to one host, so www.aialap.com and aialap.com
  // looked like two separate logins. /api stays on both, because webhooks (Meta) don't follow redirects.
  async redirects() {
    return [
      {
        source: "/:path((?!api/).*)",
        has: [{ type: "host", value: "www.aialap.com" }],
        destination: "https://aialap.com/:path",
        permanent: true,
      },
    ];
  },
  // The website chat widget runs on merchants' own domains and loads its font from here.
  async headers() {
    return [
      {
        source: "/widget/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
};

export default nextConfig;
