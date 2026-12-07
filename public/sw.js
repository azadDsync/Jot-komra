const CACHE_NAME = "komra-offline-v1";

const CORE_ASSETS = [
  "/",
  "/manifest.webmanifest",
  "/komra-icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
  "/favicon.ico",
  "/sql-wasm/sql-wasm.wasm",
  "/sql-wasm/sql-wasm-browser.wasm",
];

async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  let assetSet = new Set(CORE_ASSETS);

  try {
    const res = await fetch("/sw-precache.json", { cache: "no-store" });
    if (res.ok) {
      const manifest = await res.json();
      if (Array.isArray(manifest.assets)) {
        for (const asset of manifest.assets) {
          if (typeof asset === "string" && asset.startsWith("/")) {
            assetSet.add(asset);
          }
        }
      }
    }
  } catch {
    // Fallback to CORE_ASSETS when manifest isn't available (e.g. dev mode)
  }

  const urls = Array.from(assetSet);
  const batchSize = 24;
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);
    await Promise.allSettled(
      batch.map(async (url) => {
        try {
          const existing = await cache.match(url);
          if (existing && (url.startsWith("/_next/static/") || url.startsWith("/excalidraw-assets/"))) {
            return;
          }
          const response = await fetch(url, { cache: "reload" });
          if (response.ok) {
            await cache.put(url, response);
          }
        } catch {
          // Ignore individual fetch errors so offline install never fails
        }
      }),
    );
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    precacheAppShell().then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith("komra-offline-") && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js" || url.pathname === "/sw-precache.json") return;

  // Navigation requests (e.g. / or /?id=...) -> network-first with cached / fallback
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const networkResponse = await fetch(request);
          if (networkResponse.ok) {
            void cache.put("/", networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cached =
            (await cache.match("/")) || (await cache.match(request));
          if (cached) return cached;
          return new Response("Offline — Komra shell not yet cached.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }

  // Immutable hashed chunks & self-hosted fonts -> cache-first
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/excalidraw-assets/")
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;
        const networkResponse = await fetch(request);
        if (networkResponse.ok) {
          void cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      })(),
    );
    return;
  }

  // Other same-origin assets -> stale-while-revalidate
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const networkFetch = fetch(request)
        .then((res) => {
          if (res.ok) {
            void cache.put(request, res.clone());
          }
          return res;
        })
        .catch(() => cached);
      return cached || (await networkFetch);
    })(),
  );
});
