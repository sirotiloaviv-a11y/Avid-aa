import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "פלוס במדים",
    short_name: "פלוס במדים",
    description: "ליווי כלכלי ופיתוח מיומנויות לחיילים",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    dir: "rtl",
    lang: "he",
    background_color: "#111713",
    theme_color: "#34452F",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
