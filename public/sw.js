/* Chessly offline worker — compatible with current Android System WebView. */
const VERSION = "chessly-webview-v3";
const SHELL_CACHE = `${VERSION}-shell`;
const RUNTIME_CACHE = `${VERSION}-runtime`;
const OFFLINE_URL = "/offline.html";

function isCacheableAsset(request, url) {
  if (request.destination && ["script", "style", "image", "font", "worker", "manifest"].includes(request.destination)) return true;
  return /\.(?:js|mjs|css|wasm|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|json)(?:$|\?)/i.test(url.pathname + url.search);
}

async function putIfOk(cache, request, response) {
  if (response && response.ok && response.type === "basic") {
    try { await cache.put(request, response.clone()); } catch (_) { /* quota or opaque response */ }
  }
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // Cache the rendered app shell and all same-origin script/style/image references
    // found in its HTML. Dynamic chunks and engine/WASM files are cached as requested.
    try {
      const response = await fetch("/", { cache: "reload", credentials: "same-origin" });
      if (response.ok) {
        await cache.put("/", response.clone());
        const html = await response.text();
        const refs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/gi)].map((m) => m[1]);
        const urls = new Set([OFFLINE_URL, "/manifest.webmanifest", ...refs]);
        await Promise.all([...urls].map(async (ref) => {
          try {
            const url = new URL(ref, self.location.origin);
            if (url.origin !== self.location.origin) return;
            const asset = await fetch(url.href, { credentials: "same-origin" });
            if (asset.ok && asset.type === "basic") await cache.put(url.href, asset.clone());
          } catch (_) { /* optional asset */ }
        }));
      }
    } catch (_) { /* first visit still installs; online load will populate runtime cache */ }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("chessly-webview-") && ![SHELL_CACHE, RUNTIME_CACHE].includes(key)).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(SHELL_CACHE);
          await putIfOk(cache, "/", response);
          // Also retain the exact route response for reloads of deep links.
          await putIfOk(cache, request, response);
        }
        return response;
      } catch (_) {
        return (await caches.match(request)) || (await caches.match("/")) || (await caches.match(OFFLINE_URL)) || Response.error();
      }
    })());
    return;
  }

  if (isCacheableAsset(request, url)) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        const cache = await caches.open(RUNTIME_CACHE);
        return await putIfOk(cache, request, response);
      } catch (_) {
        return (await caches.match(request)) || Response.error();
      }
    })());
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "CHESSLY_SKIP_WAITING") self.skipWaiting();
});
