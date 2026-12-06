#!/usr/bin/env bash
# Add Android WebView + reliable first-visit offline caching to Chessly.
# Run from ~/chessapp or pass the project directory as the first argument.
set -Eeuo pipefail

ROOT="${1:-$PWD}"
if [[ ! -f "$ROOT/package.json" || ! -f "$ROOT/src/routes/__root.tsx" ]]; then
  if [[ -f "$HOME/chessapp/package.json" && -f "$HOME/chessapp/src/routes/__root.tsx" ]]; then
    ROOT="$HOME/chessapp"
  else
    echo "ERROR: Chessly project not found. Run: bash $0 ~/chessapp"
    exit 1
  fi
fi
ROOT="$(cd "$ROOT" && pwd)"
cd "$ROOT"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="$ROOT/.webview-offline-backup-$STAMP"
mkdir -p "$BACKUP"
cp -p src/routes/__root.tsx "$BACKUP/__root.tsx"
[[ ! -f public/sw.js ]] || cp -p public/sw.js "$BACKUP/sw.js"
[[ ! -f public/manifest.webmanifest ]] || cp -p public/manifest.webmanifest "$BACKUP/manifest.webmanifest"

python - <<'PY'
from pathlib import Path
import re

root = Path('.')
root_route = root / 'src/routes/__root.tsx'
s = root_route.read_text()

# Add a manifest link and mobile metadata without disturbing the existing route setup.
if 'rel: "manifest"' not in s:
    icon_line = '      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },'
    manifest_line = '      { rel: "manifest", href: "/manifest.webmanifest" },\n'
    if icon_line in s:
        s = s.replace(icon_line, manifest_line + icon_line, 1)
    else:
        # Insert into the first links array when its icon declaration differs.
        m = re.search(r'(    links:\s*\[)', s)
        if m:
            pos = m.end()
            s = s[:pos] + '\n      { rel: "manifest", href: "/manifest.webmanifest" },' + s[pos:]
        else:
            raise SystemExit('Could not locate root route links array to add manifest.')

if '{ name: "theme-color"' not in s:
    s = s.replace('      { charSet: "utf-8" },',
                  '      { charSet: "utf-8" },\n'
                  '      { name: "theme-color", content: "#10131c" },\n'
                  '      { name: "mobile-web-app-capable", content: "yes" },\n'
                  '      { name: "apple-mobile-web-app-capable", content: "yes" },', 1)

# Register the worker on secure HTTPS origins (including Android WebView's appassets origin).
if 'navigator.serviceWorker.register("/sw.js"' not in s:
    marker = 'function RootComponent() {\n  const { queryClient } = Route.useRouteContext();'
    replacement = marker + '''
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    if (!window.isSecureContext) {
      console.warn("Chessly offline mode requires HTTPS or the Android WebView appassets secure origin.");
      return;
    }
    navigator.serviceWorker.register("/sw.js", { scope: "/" })
      .then((registration) => registration.update().catch(() => undefined))
      .catch((error) => console.warn("Chessly offline worker registration failed:", error));
  }, []);'''
    if marker not in s:
        raise SystemExit('Could not find RootComponent() in src/routes/__root.tsx; no files beyond backup were changed.')
    s = s.replace(marker, replacement, 1)

root_route.write_text(s)

public = root / 'public'
public.mkdir(exist_ok=True)
(public / 'manifest.webmanifest').write_text('''{
  "id": "/",
  "name": "Chessly Offline Chess",
  "short_name": "Chessly",
  "description": "Play chess against bots and engines, even when offline.",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "orientation": "any",
  "background_color": "#10131c",
  "theme_color": "#10131c"
}
''')

(public / 'offline.html').write_text('''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#10131c"><title>Chessly — Offline</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#10131c;color:#fff;font:16px system-ui;text-align:center}.card{max-width:28rem;padding:2rem}p{color:#b8c0d4}</style></head><body><main class="card"><h1>Chessly is offline</h1><p>Connect to the internet once to load Chessly and cache its game files. Then you can play downloaded bots and engines offline.</p><button onclick="location.reload()">Try again</button></main></body></html>''')

(public / 'sw.js').write_text(r'''/* Chessly offline worker — compatible with current Android System WebView. */
const VERSION = "chessly-webview-v2";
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
''')

# Android-native integration sample. A hosted HTTPS origin is the simplest reliable setup.
android = root / 'android-webview'
android.mkdir(exist_ok=True)
(android / 'ChesslyWebViewConfig.kt').write_text(r'''package your.package.name

import android.annotation.SuppressLint
import android.os.Build
import android.webkit.ServiceWorkerController
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

/** Call this with your Activity's WebView. Replace START_URL with your deployed HTTPS URL. */
object ChesslyWebViewConfig {
    private const val START_URL = "https://YOUR-CHESSLY-DOMAIN/"

    @SuppressLint("SetJavaScriptEnabled")
    fun configure(webView: WebView) {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true       // localStorage: guest profile, settings and ratings
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            allowFileAccess = false       // do not load the app from file://
            allowContentAccess = true
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }

        // Service workers are supported by Android System WebView on Android 7.0+.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            ServiceWorkerController.getInstance().serviceWorkerWebSettings.apply {
                cacheMode = WebSettings.LOAD_DEFAULT
                allowFileAccess = false
                allowContentAccess = true
                blockNetworkLoads = false
            }
        }

        webView.webViewClient = WebViewClient()
        webView.loadUrl(START_URL)
    }
}
''')
(android / 'AndroidManifest-permissions.xml').write_text('''<!-- Add this permission inside your app's AndroidManifest.xml, before <application>. -->
<uses-permission android:name="android.permission.INTERNET" />
''')
(android / 'README.md').write_text('''# Chessly Android WebView integration

1. Add `android/ChesslyWebViewConfig.kt` to your Android app (adjust its package declaration).
2. Replace `https://YOUR-CHESSLY-DOMAIN/` with the deployed Chessly HTTPS URL.
3. Add the INTERNET permission from `AndroidManifest-permissions.xml`.
4. In your Activity, call `ChesslyWebViewConfig.configure(binding.webView)` after inflating the WebView.
5. Use a current Android System WebView. Service workers require Android 7.0/API 24 or newer.

Important:
- Load Chessly from HTTPS. Do not use `file:///android_asset/...` or `file://...`: service workers and secure-origin storage will not work reliably there.
- Keep JavaScript and DOM storage enabled; Chessly uses localStorage for its offline guest profile and ratings.
- Open the app online at least once and wait for it to finish loading. The service worker then caches the app shell and requested same-origin assets. Reopen once while still online to confirm the worker controls the page; then test airplane mode.
- Any bot engine/WASM file must be downloaded once while online before that particular engine can work offline. The service worker caches same-origin `.wasm` and JS assets as they are requested.
- Do not clear the WebView app's storage/cache if you want to retain offline files and local progress.
- The service worker cannot cache Firebase or other cross-origin requests. This offline Chessly build should use its local bot mode; online-only features remain unavailable without internet.
''')

print('Patched Android WebView support, PWA manifest, secure-origin service-worker registration, and offline cache.')
print('Created android-webview/ integration examples.')
PY

# Validate generated JSON and shell script without forcing a Termux-native Vite build.
python -m json.tool public/manifest.webmanifest >/dev/null
node --check public/sw.js

echo
echo "SUCCESS: Android WebView/offline support files installed."
echo "Backup: $BACKUP"
echo "Next: open android-webview/README.md and replace YOUR-CHESSLY-DOMAIN in the Kotlin file."
echo "No npm install or build was run by this script."
