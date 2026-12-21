/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** A stylesheet in <head> keeps the whole page blank until it has arrived. Placed after the loading screen
    (index.html), it only holds back the app itself, so visitors on a slow connection see the loading screen at once. */
function stylesAfterLoadingScreen(): Plugin {
  return {
    name: "styles-after-loading-screen",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const links = html.match(/[ \t]*<link rel="stylesheet"[^>]*>\r?\n?/g) ?? [];
        return links.reduce((page, link) => page.replace(link, ""), html).replace("</body>", `${links.join("")}</body>`);
      },
    },
  };
}

// Dev server proxies /api to the FastAPI backend (run `make api` in another terminal).
export default defineConfig({
  plugins: [react(), tailwindcss(), stylesAfterLoadingScreen()],
  server: {
    port: 5173,
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    globals: true,
    css: false,
  },
});
