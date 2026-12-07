import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// The grounding overlay must render with zero connectivity, including from a
// cold start, so every built asset is precached. Workbox generates the service
// worker against the hashed filenames — that list can't be hand-maintained.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Selfty",
        short_name: "Selfty",
        description:
          "Where self-care meets safety. Instant offline grounding support and a fast path to human help.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#d5e8f9",
        theme_color: "#288fff",
        icons: [
          { src: "icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        ],
      },
      workbox: {
        // SPA fallback: any offline navigation serves the app shell.
        navigateFallback: "index.html",
        globPatterns: ["**/*.{js,css,html,svg,png,ico}"],
        // API traffic is never cached — a stale /trigger or /dashboard is worse
        // than none. Only same-origin assets are precached.
        navigateFallbackDenylist: [/^\/api/],
      },
      devOptions: { enabled: false },
    }),
  ],
});
