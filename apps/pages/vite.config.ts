import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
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
  plugins: [react()],
  server: {
    proxy: {
      "/api/space/ws": { target: "http://127.0.0.1:8787", ws: true },
      "/api": "http://127.0.0.1:8787",
    },
  },
});
