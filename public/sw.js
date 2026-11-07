/**
 * public/sw.js
 *
 * SalesmanPro Unified Offline-First Service Worker & Web Push Handler (V4)
 * - Guarantees that Android WebView, Windows Desktop WebView2, and web browsers
 *   can cold-boot, refresh, and navigate supported application workspaces without internet.
 * - Handles Next.js 15 React Server Component (RSC) streaming requests (_rsc query & RSC headers).
 * - Implements resilient precaching with graceful single-asset degradation.
 * - Normalized caching strips ephemeral tokens (?token=, ?auth_token=, ?_rsc=) so previously
 *   visited pages resolve instantly on refresh.
 * - Graceful fallback to /offline application shell when an uncached route is refreshed offline.
 */

const SHELL_CACHE = "salesmanpro-shell-v4";
const STATIC_CACHE = "salesmanpro-static-v4";
const PRECACHE_URLS = ["/", "/offline"];

// Install: Precache essential shell routes with per-item fault tolerance
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then(async (cache) => {
        for (const url of PRECACHE_URLS) {
          try {
            await cache.add(url);
          } catch (err) {
            console.warn(`[SW] Precache item failed (${url}):`, err.message);
          }
        }
      })
      .then(() => self.skipWaiting())
  );
});

// Activate: Prune legacy cache namespaces and take immediate control
self.addEventListener("activate", (event) => {
  const allowedCaches = [SHELL_CACHE, STATIC_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !allowedCaches.includes(k))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Normalize request URL by stripping ephemeral query parameters
function getNormalizedUrl(rawUrl) {
  const url = new URL(rawUrl);
  url.searchParams.delete("token");
  url.searchParams.delete("auth_token");
  url.searchParams.delete("_rsc");
  url.searchParams.delete("timestamp");
  url.searchParams.delete("platform");
  return url.toString();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return;

  // Ignore webpack HMR / live reload sockets
  if (url.pathname.includes("webpack-hmr")) return;

  // 1. Static Immutable Assets (/_next/static/*, /icons/*, /favicons/*, fonts, CSS): Cache-First
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/favicons/") ||
    url.pathname.match(/\.(woff2?|ttf|otf|eot|svg|png|jpg|jpeg|gif|webp|ico|css|js)$/i);

  if (request.method === "GET" && isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && response.status === 200) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(request, copy));
            }
            return response;
          })
          .catch(() => cached || new Response("", { status: 408 }));
      })
    );
    return;
  }

  // 2. Next.js React Server Component (RSC) Requests (_rsc parameter or RSC: 1 header)
  const isRscRequest =
    url.searchParams.has("_rsc") ||
    request.headers.get("RSC") === "1" ||
    request.headers.has("Next-Router-State-Tree");

  if (request.method === "GET" && isRscRequest) {
    const normalizedKey = getNormalizedUrl(request.url);
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone1 = response.clone();
            const clone2 = response.clone();
            caches.open(SHELL_CACHE).then((c) => {
              c.put(request, clone1);
              c.put(normalizedKey, clone2);
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          const exact = await cache.match(request);
          if (exact) return exact;
          const normalized = await cache.match(normalizedKey);
          if (normalized) return normalized;

          // If offline and RSC is not in cache, return an empty text/x-component payload so router does not crash
          return new Response("", {
            status: 200,
            headers: { "Content-Type": "text/x-component" },
          });
        })
    );
    return;
  }

  // 3. HTML Navigation Requests (Page reloads, deep links, initial cold boots)
  if (request.method === "GET" && request.mode === "navigate") {
    const normalizedKey = getNormalizedUrl(request.url);

    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone1 = response.clone();
            const clone2 = response.clone();
            caches.open(SHELL_CACHE).then((cache) => {
              cache.put(request, clone1);
              cache.put(normalizedKey, clone2);
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);

          // Attempt 1: Exact match
          const exactMatch = await cache.match(request);
          if (exactMatch) return exactMatch;

          // Attempt 2: Normalized key (without token, query parameters)
          const normalizedMatch = await cache.match(normalizedKey);
          if (normalizedMatch) return normalizedMatch;

          // Attempt 3: Strip path slug to match base admin layout if available
          const pathname = url.pathname;
          if (pathname.startsWith("/admin/")) {
            const segments = pathname.split("/").filter(Boolean);
            if (segments.length >= 2) {
              const baseRoute = `/admin/${segments[1]}/storepos`;
              const posMatch = await cache.match(baseRoute);
              if (posMatch) return posMatch;
            }
          }

          // Attempt 4: Resilient fallback to local offline workspace shell
          const offlineFallback = await cache.match("/offline");
          if (offlineFallback) return offlineFallback;

          return new Response(
            `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Offline Workspace</title></head><body style="font-family:sans-serif;background:#090d16;color:#fff;padding:40px;text-align:center;"><h1>SalesmanPro Offline</h1><p>Terminal disconnected. Please reopen a previously loaded workspace.</p><a href="/offline" style="color:#f59e0b;font-weight:bold;">Open Offline Launchpad</a></body></html>`,
            {
              status: 200,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          );
        })
    );
    return;
  }

  // 4. API Requests (/api/*): Network-First, with structured offline fallback for GET requests
  if (url.pathname.startsWith("/api/")) {
    if (request.method === "GET") {
      event.respondWith(
        fetch(request).catch(async () => {
          return new Response(
            JSON.stringify({
              success: false,
              isOffline: true,
              error: "OFFLINE_MODE",
              message: "Network unreachable. Terminal is operating on local persistent storage.",
            }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            }
          );
        })
      );
    }
    // POST / PUT / DELETE operations intentionally pass through to network so that client
    // repositories can catch the error and route mutations to the durable Outbox Queue.
    return;
  }
});

// Web Push Event Handler
self.addEventListener("push", (event) => {
  let data = {
    title: "SalesmanPro Notification",
    body: "You have a new store update.",
    icon: "/favicons/icon-192x192.png",
    badge: "/favicons/icon-192x192.png",
    data: { url: "/admin" },
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = {
        title: parsed.title || data.title,
        body: parsed.body || parsed.message || data.body,
        icon: parsed.icon || data.icon,
        badge: parsed.badge || data.badge,
        data: parsed.data || { url: parsed.actionUrl || "/admin" },
      };
    } catch {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: data.icon,
    badge: data.badge,
    data: data.data,
    vibrate: [100, 50, 100],
    requireInteraction: data.data?.severity === "CRITICAL",
    actions: [
      { action: "open", title: "View Details" },
      { action: "dismiss", title: "Dismiss" },
    ],
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

// Notification Click Handler
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  if (event.action === "dismiss") {
    return;
  }

  const targetUrl = event.notification.data?.url || "/admin";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            if (client.url.includes(self.location.origin)) {
              client.navigate(targetUrl);
              return client.focus();
            }
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
