/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "../components/AdminLayout.tsx",
    "../components/admin/**/*.{ts,tsx}",
    "../components/pos/**/*.{ts,tsx}",
    "../components/documents/**/*.{ts,tsx}",
    "../app/admin/[slug]/**/*.{ts,tsx}",
    "../app/pos/**/*.{ts,tsx}",
    "../constant/CATEGORY_MENUS.ts",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: "#060911",
          900: "#090d16",
          800: "#0f172a",
          700: "#162033",
        },
      },
    },
  },
  plugins: [],
};
