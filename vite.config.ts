import { defineConfig } from "vite";
import path from "node:path";

export default defineConfig({
  build: {
    target: "node22",
    ssr: true,
    outDir: "dist",
    rollupOptions: {
      input: {
        index: "src/index.ts",
        plugin: "src/plugin.ts",
      },
      output: {
        entryFileNames: "[name].js",
      },
    },
  },
});
