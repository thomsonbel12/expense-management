import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ví Hiểu Ý",
    short_name: "Ví Hiểu Ý",
    description: "Sổ thu chi cá nhân",
    lang: "vi",
    start_url: "/",
    display: "standalone",
    background_color: "#F4F6F8",
    theme_color: "#F4F6F8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
