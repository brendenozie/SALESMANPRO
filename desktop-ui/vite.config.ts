import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

const salesManRoot = path.resolve(__dirname, "..");

export default defineConfig({
  base: "/",
  plugins: [react()],
  define: {
    "process.env.NEXT_PUBLIC_API_URL": JSON.stringify("/api"),
    "process.env.NODE_ENV": JSON.stringify("production"),
    "process.env": JSON.stringify({}),
  },
  resolve: {
    alias: {
      "@/lib/auth": path.resolve(__dirname, "src/shims/lib-auth.ts"),
      "@": salesManRoot,
      "next/navigation": path.resolve(__dirname, "src/shims/next-navigation.ts"),
      "next/link": path.resolve(__dirname, "src/shims/next-link.tsx"),
      "next/image": path.resolve(__dirname, "src/shims/next-image.tsx"),
      "next/dynamic": path.resolve(__dirname, "src/shims/next-dynamic.tsx"),
      "next-auth/react": path.resolve(__dirname, "src/shims/next-auth-react.tsx"),
      "next-themes": path.resolve(__dirname, "src/shims/next-themes.tsx"),
      "next/headers": path.resolve(__dirname, "src/shims/next-headers.ts"),
      "next/cache": path.resolve(__dirname, "src/shims/next-cache.ts"),
    },
    dedupe: ["react", "react-dom"],
  },
  server: {
    fs: {
      allow: [salesManRoot, __dirname],
    },
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
    sourcemap: false,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
});
