import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Badeti Farms", short_name: "Badeti", start_url: "/", display: "standalone",
    background_color: "#ffffff", theme_color: "#2e7850",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
