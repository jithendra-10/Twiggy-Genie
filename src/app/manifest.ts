import type { MetadataRoute } from "next";

/** Lets phones add Twiggy to the home screen. There is no offline mode: ordering needs the server. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Twiggy Genie",
    short_name: "Twiggy",
    description: "Order food by chatting. Your diet, allergies and budget are always respected.",
    start_url: "/genie",
    display: "standalone",
    background_color: "#FFC23D",
    theme_color: "#FFC23D",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
