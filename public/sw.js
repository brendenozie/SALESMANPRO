/**
 * public/sw.js
 *
 * SalesmanPro Unified Offline-First Service Worker & Web Push Handler (V5)
 * - Guarantees that Android WebView, Windows Desktop WebView2, and web browsers
 *   can cold-boot, refresh, and navigate supported application workspaces without internet.
 * - Handles Next.js 15 React Server Component (RSC) streaming requests (_rsc query & RSC headers)
 *   in a dedicated RSC_CACHE to completely prevent flight-stream leakage into HTML navigations.
 * - Prevents Next.js flight parser crash ("Application error: a client-side exception has occurred")
 *   by returning 504 Gateway Timeout for uncached offline RSC requests, prompting the browser
 *   to gracefully fall back to full window navigation.
 * - Ensures HTML navigations strictly receive text/html responses and never expose raw JSON.
 * - Provides graceful fallback to /offline or /offline.html with an interactive "Retry Connection" button.
 */

const SHELL_CACHE = "salesmanpro-shell-v6";
const RSC_CACHE = "salesmanpro-rsc-v6";
const STATIC_CACHE = "salesmanpro-static-v6";
const PRECACHE_URLS = ["/", "/offline", "/offline.html"];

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
  const allowedCaches = [SHELL_CACHE, RSC_CACHE, STATIC_CACHE];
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

  // In local next dev (localhost/127.0.0.1), /_next/static/ chunk URLs are not content-hashed,
  // so Cache-First would serve stale bundles across edits and server restarts.
  const isLocalDev =
    self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";
  if (isLocalDev && url.pathname.startsWith("/_next/static/")) return;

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
              caches
                .open(STATIC_CACHE)
                .then((c) => c.put(request, copy).catch(() => {}))
                .catch(() => {});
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
            caches
              .open(RSC_CACHE)
              .then((c) => {
                c.put(request, clone1).catch(() => {});
                c.put(normalizedKey, clone2).catch(() => {});
              })
              .catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(RSC_CACHE);
          const exact = await cache.match(request);
          if (exact) return exact;
          const normalized = await cache.match(normalizedKey);
          if (normalized) return normalized;

          // Crucial: Return 504 Gateway Timeout instead of a 200 with empty body.
          // In Next.js App Router, an empty 200 payload causes the React Flight client parser to crash
          // with "Application error: a client-side exception has occurred".
          // A 504 prompts the Next.js router to trigger a full browser navigation fallback,
          // allowing the HTML navigation handler below to serve the cached page or /offline launchpad cleanly.
          return new Response("Offline RSC Payload Unavailable", {
            status: 504,
            statusText: "Gateway Timeout (Offline)",
            headers: { "Content-Type": "text/plain" },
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
          if (
            response &&
            response.status === 200 &&
            response.headers.get("content-type")?.includes("text/html")
          ) {
            const clone1 = response.clone();
            const clone2 = response.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => {
                cache.put(request, clone1).catch(() => {});
                cache.put(normalizedKey, clone2).catch(() => {});
              })
              .catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);

          const isHtml = (res) =>
            Boolean(res && res.headers.get("content-type")?.includes("text/html"));

          // Attempt 1: Exact match in SHELL_CACHE (must be text/html)
          const exactMatch = await cache.match(request);
          if (isHtml(exactMatch)) return exactMatch;

          // Attempt 2: Normalized key in SHELL_CACHE (must be text/html)
          const normalizedMatch = await cache.match(normalizedKey);
          if (isHtml(normalizedMatch)) return normalizedMatch;

          // Attempt 3: Strip path slug to match base admin layout if available
          const pathname = url.pathname;
          if (pathname.startsWith("/admin/")) {
            const segments = pathname.split("/").filter(Boolean);
            if (segments.length >= 2) {
              const baseRoute = `/admin/${segments[1]}/storepos`;
              const posMatch = await cache.match(baseRoute);
              if (isHtml(posMatch)) return posMatch;
            }
          }

          // Attempt 4: Offline application shell (/offline)
          const offlineFallback = await cache.match("/offline");
          if (isHtml(offlineFallback)) return offlineFallback;

          // Attempt 5: Static offline fallback (/offline.html)
          const staticOffline = await cache.match("/offline.html");
          if (isHtml(staticOffline)) return staticOffline;

          // Attempt 6: Built-in self-contained offline recovery page with Retry button
          return new Response(
            `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SalesmanPro Offline</title><style>body{font-family:sans-serif;background:#090d16;color:#f8fafc;padding:32px;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center;}.box{background:#0f172a;border:1px solid #1e293b;border-radius:20px;max-width:440px;padding:32px 24px;box-shadow:0 20px 40px rgba(0,0,0,0.5);}h1{font-size:22px;margin:0 0 8px;color:#fff;}p{color:#94a3b8;font-size:14px;line-height:1.5;margin-bottom:20px;}.btn{display:block;width:100%;padding:12px;border-radius:12px;font-weight:700;font-size:14px;cursor:pointer;border:none;margin-bottom:10px;text-decoration:none;}.btn-p{background:#f59e0b;color:#000;}.btn-s{background:#1e293b;color:#fff;border:1px solid #334155;}</style></head><body><div class="box"><h1>No Internet Connection</h1><p>Terminal disconnected. You can retry your connection or open the local offline workspace.</p><button class="btn btn-p" onclick="window.location.reload()">Retry Connection</button><a href="/offline" class="btn btn-s">Open Offline Terminal</a></div><script>window.addEventListener("online",function(){window.location.reload();});</script></body></html>`,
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
