package app.vercel.allrounderhelper

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import java.io.ByteArrayInputStream
import java.net.URLEncoder

/**
 * Lightweight native Android shell for ALLROUNDER HELPER.
 *
 * Registers ACTION_VIEW + ACTION_SEND for `application/pdf` so Android lists
 * ALLROUNDER HELPER directly next to Adobe Acrobat when tapping a PDF in WhatsApp.
 * Streams the WhatsApp `content://` PDF directly into the web app's zero-chrome
 * PDF Reader via a same-origin in-memory interceptor (`/__native_pdf__`), with
 * zero uploads and zero base64 overhead.
 */
class MainActivity : AppCompatActivity() {

    companion object {
        private const val BASE_URL = "https://allrounderhelper.vercel.app"
        private const val NATIVE_PDF_PATH = "/__native_pdf__"
    }

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    @Volatile
    private var pendingPdfBytes: ByteArray? = null

    @Volatile
    private var pendingPdfName: String = "document.pdf"

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult
        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        callback.onReceiveValue(uris)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.mediaPlaybackRequiresUserGesture = false

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val uri = request?.url ?: return null
                if (uri.host == "allrounderhelper.vercel.app" && uri.path == NATIVE_PDF_PATH) {
                    val bytes = pendingPdfBytes ?: return WebResourceResponse(
                        "text/plain",
                        "utf-8",
                        404,
                        "Not Found",
                        emptyMap(),
                        ByteArrayInputStream(ByteArray(0))
                    )
                    val encodedName = URLEncoder.encode(pendingPdfName, "UTF-8").replace("+", "%20")
                    val headers = mapOf(
                        "X-Native-Filename" to encodedName,
                        "Cache-Control" to "no-store"
                    )
                    return WebResourceResponse(
                        "application/pdf",
                        null,
                        200,
                        "OK",
                        headers,
                        ByteArrayInputStream(bytes)
                    )
                }
                return super.shouldInterceptRequest(view, request)
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: return false
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    this@MainActivity.filePathCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        if (!handleIncomingPdfIntent(intent)) {
            webView.loadUrl(BASE_URL)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingPdfIntent(intent)
    }

    private fun handleIncomingPdfIntent(intent: Intent?): Boolean {
        if (intent == null) return false
        val pdfUri: Uri? = when (intent.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            else -> null
        }

        if (pdfUri == null) return false

        return try {
            val bytes = contentResolver.openInputStream(pdfUri)?.use { it.readBytes() } ?: return false
            val displayName = resolveDisplayName(pdfUri)
            pendingPdfBytes = bytes
            pendingPdfName = displayName
            val ts = System.currentTimeMillis()
            webView.loadUrl("$BASE_URL/document-tools/pdf-reader?native=1&ts=$ts")
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun resolveDisplayName(uri: Uri): String {
        try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val name = cursor.getString(0)
                    if (!name.isNullOrBlank()) return name
                }
            }
        } catch (_: Exception) {
            // Fall through to path segment fallback.
        }
        return uri.lastPathSegment?.substringAfterLast('/')?.ifBlank { "document.pdf" } ?: "document.pdf"
    }
}
