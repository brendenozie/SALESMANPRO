import React, { useEffect, useState } from "react";

export function useTheme() {
  const [theme, setThemeState] = useState<string>(() => {
    try {
      return localStorage.getItem("smpro_theme") || "dark";
    } catch {
      return "dark";
    }
  });

  const setTheme = (next: string) => {
    setThemeState(next);
    try {
      localStorage.setItem("smpro_theme", next);
    } catch {}
    if (next === "dark") document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
  };

  useEffect(() => {
    if (theme === "dark") document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
  }, [theme]);

  return { theme, resolvedTheme: theme, setTheme, systemTheme: "dark" };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
