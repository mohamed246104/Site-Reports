package com.mohamed246104.sitereports

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader

class MainActivity : Activity() {
    private lateinit var reportView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null
    private var pendingGeoOrigin: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        assetLoader = WebViewAssetLoader.Builder()
            .setDomain(SITE_HOST)
            .addPathHandler(SITE_PATH, WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        reportView = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.setGeolocationEnabled(true)
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            addJavascriptInterface(NativeBridge(), "SiteReportAndroid")
            webViewClient = ReportWebViewClient()
            webChromeClient = ReportWebChromeClient()
        }

        setContentView(reportView)
        reportView.loadUrl("${APP_ASSET_ORIGIN}${SITE_PATH}index.html")
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != FILE_CHOOSER_REQUEST) return

        val selectedUris = if (resultCode == RESULT_OK) {
            val clipData = data?.clipData
            when {
                clipData != null -> Array(clipData.itemCount) { index -> clipData.getItemAt(index).uri }
                data?.data != null -> arrayOf(data.data!!)
                else -> null
            }
        } else {
            null
        }

        filePathCallback?.onReceiveValue(selectedUris)
        filePathCallback = null
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray,
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != LOCATION_PERMISSION_REQUEST) return

        val granted = grantResults.any { it == PackageManager.PERMISSION_GRANTED }
        pendingGeoCallback?.invoke(pendingGeoOrigin, granted, false)
        pendingGeoCallback = null
        pendingGeoOrigin = null
    }

    override fun onBackPressed() {
        if (::reportView.isInitialized && reportView.canGoBack()) {
            reportView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        if (::reportView.isInitialized) {
            reportView.stopLoading()
            reportView.removeJavascriptInterface("SiteReportAndroid")
            reportView.destroy()
        }
        super.onDestroy()
    }

    private inner class ReportWebViewClient : WebViewClient() {
        override fun shouldInterceptRequest(
            view: WebView,
            request: WebResourceRequest,
        ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            if (uri.scheme == "https" &&
                uri.host == SITE_HOST &&
                uri.path?.startsWith(SITE_PATH) == true
            ) {
                return false
            }

            if (uri.scheme !in setOf("https", "http", "mailto", "tel", "geo")) return true

            return try {
                startActivity(Intent(Intent.ACTION_VIEW, uri))
                true
            } catch (_: ActivityNotFoundException) {
                Toast.makeText(this@MainActivity, "لا يوجد تطبيق لفتح هذا الرابط", Toast.LENGTH_SHORT).show()
                true
            }
        }

        override fun onPageFinished(view: WebView, url: String) {
            view.evaluateJavascript(
                "window.print = function () { window.SiteReportAndroid.printReport(); };",
                null,
            )
        }
    }

    private inner class ReportWebChromeClient : WebChromeClient() {
        override fun onShowFileChooser(
            webView: WebView?,
            callback: ValueCallback<Array<Uri>>?,
            fileChooserParams: FileChooserParams?,
        ): Boolean {
            filePathCallback?.onReceiveValue(null)
            filePathCallback = callback

            return try {
                val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "image/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
                startActivityForResult(intent, FILE_CHOOSER_REQUEST)
                true
            } catch (_: ActivityNotFoundException) {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = null
                false
            }
        }

        override fun onGeolocationPermissionsShowPrompt(
            origin: String,
            callback: GeolocationPermissions.Callback,
        ) {
            val fineGranted = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED
            val coarseGranted = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED

            if (fineGranted || coarseGranted) {
                callback.invoke(origin, true, false)
                return
            }

            pendingGeoOrigin = origin
            pendingGeoCallback = callback
            requestPermissions(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                ),
                LOCATION_PERMISSION_REQUEST,
            )
        }
    }

    private inner class NativeBridge {
        @JavascriptInterface
        fun printReport() {
            runOnUiThread {
                val printManager = getSystemService(Context.PRINT_SERVICE) as PrintManager
                printManager.print(
                    "تقرير الموقع",
                    reportView.createPrintDocumentAdapter("تقرير الموقع"),
                    PrintAttributes.Builder().build(),
                )
            }
        }
    }

    companion object {
        private const val SITE_HOST = "mohamed246104.github.io"
        private const val SITE_PATH = "/Site-Reports/"
        private const val APP_ASSET_ORIGIN = "https://$SITE_HOST"
        private const val FILE_CHOOSER_REQUEST = 1001
        private const val LOCATION_PERMISSION_REQUEST = 1002
    }
}
