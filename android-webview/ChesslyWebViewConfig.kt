package your.package.name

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
