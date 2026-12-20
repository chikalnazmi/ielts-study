import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "English Journal Hub",
    short_name: "Journal Hub",
    description:
      "Active Recall & Daily Learning Journal pendamping Estudyme & Stimuler",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f5f0",
    theme_color: "#46704d",
    orientation: "portrait",
    icons: [
      {
        src: "/logo.jpg",
        sizes: "any",
        type: "image/jpeg",
        purpose: "any",
      },
      {
        src: "/logo.jpg",
        sizes: "512x512",
        type: "image/jpeg",
        purpose: "maskable",
      },
    ],
  };
}
