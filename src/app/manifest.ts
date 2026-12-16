import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION_EN, SITE_NAME } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — AI sales assistant`,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION_EN,
    start_url: "/",
    display: "standalone",
    lang: "bn",
    background_color: "#050608",
    theme_color: "#1f5bff",
    icons: [
      { src: "/icon.png", type: "image/png", sizes: "256x256" },
      { src: "/apple-icon.png", type: "image/png", sizes: "180x180" },
    ],
  };
}
