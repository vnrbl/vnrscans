// MommyScans Progressive Web App Service Worker
const CACHE_NAME = "mommyscans-pwa-v5";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          // Delete every stale PWA cache (including old vnrscans-pwa-v1 / ScanForge snapshots)
          // while preserving user-downloaded offline chapters.
          if (key !== CACHE_NAME && !key.startsWith("vnrscans-offline-chapters")) {
            return caches.delete(key);
          }
          return undefined;
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Never intercept local dev/preview requests, APIs, Supabase, or extensions
  if (
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.hostname.includes("supabase.co") ||
    url.pathname.startsWith("/api/") ||
    url.protocol.startsWith("chrome-extension")
  ) {
    return;
  }

  // Always fetch fresh HTML on navigation (never serve stale cached pages)
  if (event.request.mode === "navigate") {
    return;
  }

  // Only serve cached images when explicitly saved in an offline chapter cache
  if (event.request.destination === "image") {
    event.respondWith(
      caches.keys().then(async (keys) => {
        for (const key of keys) {
          if (!key.startsWith("vnrscans-offline-chapters")) continue;
          const cache = await caches.open(key);
          const hit = await cache.match(event.request);
          if (hit) return hit;
        }
        return fetch(event.request);
      })
    );
  }
});
