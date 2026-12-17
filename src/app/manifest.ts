import type { MetadataRoute } from "next";
import { fa } from "@/messages/fa";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: fa.brand.name,
    short_name: fa.brand.name,
    description: fa.brand.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    dir: "rtl",
    lang: "fa",
    background_color: "#FEFBF6",
    theme_color: "#0A5B42",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
