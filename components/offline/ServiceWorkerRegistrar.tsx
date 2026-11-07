"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function ServiceWorkerRegistrar() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Automatically register Service Worker for all clients, Android WebView, and Windows WebView2
    if ("serviceWorker" in navigator) {
      const isSecure =
        window.location.protocol === "https:" ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";

      if (isSecure) {
        navigator.serviceWorker
          .register("/sw.js", { scope: "/" })
          .then((registration) => {
            // Check for updates periodically
            registration.onupdatefound = () => {
              const installingWorker = registration.installing;
              if (installingWorker) {
                installingWorker.onstatechange = () => {
                  if (
                    installingWorker.state === "installed" &&
                    navigator.serviceWorker.controller
                  ) {
                    console.log(
                      "[ServiceWorker] New offline-first update available."
                    );
                  }
                };
              }
            };
          })
          .catch((err) => {
            console.warn("[ServiceWorker] Registration warning:", err.message);
          });
      }
    }

    // 2. Track last online timestamp
    if (navigator.onLine) {
      localStorage.setItem("salesmanpro_last_sync_at", new Date().toISOString());
    }

    const handleOnline = () => {
      localStorage.setItem("salesmanpro_last_sync_at", new Date().toISOString());
      console.log("[Connectivity] Device reconnected to internet.");
    };

    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  // 3. Keep the last active tenant slug in local storage so offline launchpads can route properly
  useEffect(() => {
    if (!pathname || typeof window === "undefined") return;
    const parts = pathname.split("/").filter(Boolean);
    if (parts[0] === "admin" && parts[1] && parts[1] !== "storepos") {
      localStorage.setItem("salesmanpro_last_store_slug", parts[1]);
    } else if (parts[0] === "school" && parts[1]) {
      localStorage.setItem("salesmanpro_last_school_slug", parts[1]);
    }
  }, [pathname]);

  return null;
}

