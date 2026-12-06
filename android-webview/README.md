# Chessly Android WebView integration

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
