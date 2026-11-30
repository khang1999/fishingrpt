import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fishing Report",
    short_name: "Fishing Report",
    description: "Tide predictions, solunar fishing times, wind and weather for coastal fishing locations.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/generated/apple-touch-icon.png", type: "image/png", sizes: "180x180" },
    ],
  };
}
