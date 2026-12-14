import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { previewSports } from "./preview-sports.ts";

export default defineConfig({
  // Cache Three's math/geometry independently of WebGL, and the UI runtime independently of routes.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: "three-core", test: /\/three\/build\/three\.core\.js$/ },
            { name: "three-webgl", test: /\/three\/build\/three\.module\.js$/ },
            { name: "ui-runtime", test: /\/node_modules\/(react|react-dom|scheduler)\// },
          ],
        },
      },
    },
  },
  plugins: [react(), {
    name: "marketplace-local-preview-sports",
    apply: "serve",
    configureServer(server) {
      if (process.env.VITE_MARKETPLACE_PREVIEW !== "true") return;
      server.middlewares.use((req, res, next) => {
        if (req.method !== "GET") return next();
        const data = previewSports(req.url ?? "");
        if (data === undefined) return next();
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(data));
      });
    },
  }],
  server: { proxy: { "/api": "http://127.0.0.1:8788" } },
});
