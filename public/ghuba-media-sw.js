/**
 * public/ghuba-media-sw.js
 *
 * High-performance Media Cache Service Worker for Ghuba Reels & Short-Form Video.
 * Intercepts media requests, leverages CloudFront CDN edge streaming,
 * supports HTTP 206 Partial Content (range requests) without memory exhaustion,
 * and maintains resilient fallbacks.
 */

const CACHE_NAME = "ghuba-reels-media-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// Helper: Handle range requests from CacheStorage safely
async function handleRangeRequest(request, cachedResponse) {
  const rangeHeader = request.headers.get("Range");
  if (!rangeHeader) {
    return cachedResponse;
  }

  try {
    const arrayBuffer = await cachedResponse.arrayBuffer();
    const bytesMatch = rangeHeader.match(/bytes=(\d+)-(\d+)?/);
    if (!bytesMatch) {
      return cachedResponse;
    }

    const start = parseInt(bytesMatch[1], 10);
    const end = bytesMatch[2] ? parseInt(bytesMatch[2], 10) : arrayBuffer.byteLength - 1;

    if (start >= arrayBuffer.byteLength || end >= arrayBuffer.byteLength) {
      return new Response(null, {
        status: 416,
        statusText: "Range Not Satisfiable",
        headers: {
          "Content-Range": `bytes */${arrayBuffer.byteLength}`,
        },
      });
    }

    const slicedBuffer = arrayBuffer.slice(start, end + 1);
    const contentType = cachedResponse.headers.get("Content-Type") || "video/mp4";

    return new Response(slicedBuffer, {
      status: 206,
      statusText: "Partial Content",
      headers: {
        "Content-Range": `bytes ${start}-${end}/${arrayBuffer.byteLength}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(slicedBuffer.byteLength),
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    // If range processing encounters an issue, fallback directly to network
    return fetch(request);
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = request.url;

  // Intercept video assets or URLs marked for media caching
  const isVideo =
    request.destination === "video" ||
    /\.(mp4|webm|m4v|m3u8|ts)(\?.*)?$/i.test(url) ||
    url.includes("/video/upload/");

  if (request.method !== "GET" || !isVideo) {
    return;
  }

  // Range requests from video elements: If not cached, stream directly from CloudFront CDN
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      // 1. Try cache match (ignore range header for cache key matching)
      const cachedResponse = await cache.match(request, { ignoreSearch: false });
      if (cachedResponse) {
        if (request.headers.has("Range")) {
          return handleRangeRequest(request, cachedResponse);
        }
        return cachedResponse;
      }

      // 2. Fetch directly from CloudFront network edge
      try {
        const networkResponse = await fetch(request);
        // Only cache full 200 responses (browsers throw TypeError if caching 206 partial responses)
        if (networkResponse && networkResponse.status === 200 && !request.headers.has("Range")) {
          cache.put(request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch (err) {
        if (cachedResponse) return cachedResponse;
        throw err;
      }
    })
  );
});

// Message listener to handle programmatic pre-caching from the main thread
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data) return;

  if (data.type === "PRECACHE_MEDIA" && Array.isArray(data.urls)) {
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of data.urls) {
        try {
          const match = await cache.match(url);
          if (!match) {
            const resp = await fetch(url, { mode: "cors", credentials: "omit" });
            if (resp.ok && resp.status === 200) {
              await cache.put(url, resp);
            }
          }
        } catch {}
      }
    });
  }
});
