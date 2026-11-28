import { execSync } from "node:child_process"
import { defineConfig } from "vitest/config"
import vue from "@vitejs/plugin-vue"
import { VitePWA } from "vite-plugin-pwa"

function buildId() {
  try {
    const read = (command: string) => execSync(command, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim()
    const count = read("git rev-list --count HEAD")
    const sha = read("git rev-parse --short HEAD")
    const dirty = read("git status --porcelain")
    return `b${count}.${sha}${dirty ? "+" : ""}`
  } catch {
    return "b0"
  }
}

export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(buildId()),
  },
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
