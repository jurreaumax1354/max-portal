import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { previewSports } from "./preview-sports.ts";

export default defineConfig({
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
