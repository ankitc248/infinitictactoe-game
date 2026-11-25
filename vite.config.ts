import { defineConfig } from "vitest/config"
import vue from "@vitejs/plugin-vue"
import { VitePWA } from "vite-plugin-pwa"

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("@mlc-ai/web-llm")) return "web-llm"
        },
      },
    },
  },
  plugins: [
    vue(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/icon-192.png", "icons/icon-512.png"],
      manifest: {
        name: "infinitictactoe",
        short_name: "infinitictactoe",
        description: "Infinite tic-tac-toe. Three marks each, then the oldest fades.",
        theme_color: "#000000",
        background_color: "#000000",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        globIgnores: ["**/web-llm-*.js"],
        navigateFallback: "index.html",
        runtimeCaching: [
          {
            urlPattern: /web-llm-.*\.js$/,
            handler: "CacheFirst",
            options: { cacheName: "local-model-runtime" },
          },
          {
            urlPattern: /^https:\/\/.*\.convex\.cloud\/.*/i,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
  test: {
    include: ["shared/**/*.test.ts"],
  },
})
