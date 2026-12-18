import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lautstark — Karaoke im Browser",
    short_name: "Lautstark",
    description:
      "Singe deine Songs mit Tonhöhen-Erkennung, Noten-Anzeige und Punktewertung — direkt im Browser.",
    start_url: "/",
    display: "standalone",
    background_color: "#0f172a",
    theme_color: "#6d28d9",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
