import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

/**
 * Vite Desktop UI Build Target (Phase 4 Rich React Parity).
 * Aliases Next.js client hooks (next/navigation, next/link, next/image) to lightweight
 * React Router shims so SalesMan/components/* can compile directly into SalesmanProDesktop/wwwroot/.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, ".."),
      "next/navigation": path.resolve(__dirname, "src/shims/next-navigation.ts"),
    },
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
    sourcemap: false,
  },
});
