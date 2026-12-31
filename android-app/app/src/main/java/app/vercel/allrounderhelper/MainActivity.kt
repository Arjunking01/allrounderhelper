package app.vercel.allrounderhelper

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.DownloadManager
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.ServiceWorkerClientCompat
import androidx.webkit.ServiceWorkerControllerCompat
import androidx.webkit.WebViewFeature
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Production-hardened live-updating native Android shell for ALLROUNDER HELPER.
 *
 * - Always loads live https://allrounderhelper.vercel.app so every Vercel deploy
 *   updates the app automatically (zero APK reinstall needed).
 * - Appends `AllrounderHelperAndroid/<versionName> (vc:<versionCode>)` to the
 *   User-Agent so the web app hides install banners inside the APK and can notify
 *   users if a newer native APK is available.
 * - Registers ACTION_VIEW + ACTION_SEND for `application/pdf` so Android lists
 *   ALLROUNDER HELPER directly next to Adobe Acrobat from WhatsApp, Files, and Gmail.
 * - Streams incoming `content://` PDFs via private app cache (`incoming.pdf`) through
 *   a same-origin interceptor (`/__native_pdf__`) hooked into BOTH WebViewClient and
 *   ServiceWorkerControllerCompat, then cleans up temp cache on exit.
 * - Bridges `blob:` / `data:` / `https:` downloads directly into Android Downloads
 *   so Passport Photo, Merge PDF, Compress PDF, and CGPA exports save cleanly.
 * - Shows a branded dark offline retry screen instead of raw WebView error pages.
 * - Applies Android 15 (targetSdk 35) safe system-bar + keyboard insets.
 */
class MainActivity : AppCompatActivity() {

    companion object {
        private const val HOST = "allrounderhelper.vercel.app"
        private val ALLOWED_HOSTS = setOf(
            "allrounderhelper.vercel.app",
            "allrounderhelper.com",
            "www.allrounderhelper.com"
        )
        private const val BASE_URL = "https://$HOST"
        private const val NATIVE_PDF_PATH = "/__native_pdf__"
        private const val CACHE_PDF_FILENAME = "incoming.pdf"

        private val BLOB_DOWNLOAD_HOOK_JS = """
            (function() {
              if (window.__arDownloadHooked) return;
              window.__arDownloadHooked = true;
              document.addEventListener('click', function(ev) {
                var a = ev.target && ev.target.closest ? ev.target.closest('a[download]') : null;
                if (!a || !a.href) return;
                var href = a.href;
                if (href.indexOf('blob:') === 0 || href.indexOf('data:') === 0) {
                  ev.preventDefault();
                  var filename = a.getAttribute('download') || 'allrounder-download';
                  fetch(href).then(function(r) { return r.blob(); }).then(function(blob) {
                    var reader = new FileReader();
                    reader.onloadend = function() {
                      if (window.AndroidDownloadBridge && typeof reader.result === 'string') {
                        window.AndroidDownloadBridge.saveDataUrl(reader.result, filename, blob.type || 'application/octet-stream');
                      }
                    };
                    reader.readAsDataURL(blob);
                  }).catch(function() {});
                }
              }, true);
            })();
        """.trimIndent()
    }

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingPermissionRequest: PermissionRequest? = null
    @Volatile
    private var pendingUpdateApkFile: File? = null
    @Volatile
    private var updateInFlight: Boolean = false

    @Volatile
    private var pendingPdfFile: File? = null

    @Volatile
    private var pendingPdfName: String = "document.pdf"

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult
        if (result.resultCode != RESULT_OK) {
            callback.onReceiveValue(null)
            return@registerForActivityResult
        }
        val data = result.data
        val clip = data?.clipData
        val uris: Array<Uri>? = when {
            clip != null && clip.itemCount > 0 -> Array(clip.itemCount) { idx -> clip.getItemAt(idx).uri }
            data?.data != null -> arrayOf(data.data!!)
            else -> WebChromeClient.FileChooserParams.parseResult(result.resultCode, data)
        }
        callback.onReceiveValue(uris)
    }

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val req = pendingPermissionRequest
        pendingPermissionRequest = null
        if (req == null) return@registerForActivityResult
        if (granted) {
            req.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
        } else {
            req.deny()
        }
    }

    private val unknownSourcesLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        val apkFile = pendingUpdateApkFile
        if (apkFile != null && apkFile.exists()) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()) {
                pendingUpdateApkFile = null
                launchApkInstaller(apkFile)
            } else {
                notifyUpdateStatus("error", 0)
            }
        }
    }

    private fun notifyUpdateStatus(status: String, progress: Int) {
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.__arOnApkUpdateStatus && window.__arOnApkUpdateStatus('$status', $progress);",
                    null
                )
            }
        }
    }

    private fun launchApkInstaller(apkFile: File) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
                pendingUpdateApkFile = apkFile
                notifyUpdateStatus("permission", 100)
                val settingsIntent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:$packageName")
                )
                runOnUiThread {
                    Toast.makeText(
                        this,
                        "Allow ALLROUNDER HELPER once to install in-app updates",
                        Toast.LENGTH_LONG
                    ).show()
                    unknownSourcesLauncher.launch(settingsIntent)
                }
                return
            }

            val contentUri = FileProvider.getUriForFile(
                this,
                "$packageName.fileprovider",
                apkFile
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            notifyUpdateStatus("installing", 100)
            runOnUiThread {
                startActivity(installIntent)
            }
        } catch (_: Exception) {
            notifyUpdateStatus("error", 0)
            runOnUiThread {
                Toast.makeText(this, "Could not launch update installer", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private inner class AndroidUpdateBridge {
        @JavascriptInterface
        fun downloadAndInstallUpdate(rawUrl: String) {
            if (updateInFlight) return
            val fullUrl = when {
                rawUrl.startsWith("/") -> "$BASE_URL$rawUrl"
                rawUrl.startsWith("https://") -> {
                    val host = Uri.parse(rawUrl).host
                    if (host in ALLOWED_HOSTS) rawUrl else return
                }
                else -> return
            }
            updateInFlight = true
            notifyUpdateStatus("downloading", 2)

            Thread {
                try {
                    val updatesDir = File(cacheDir, "updates").apply { if (!exists()) mkdirs() }
                    val targetFile = File(updatesDir, "ALLROUNDER-HELPER-update.apk")
                    val conn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = true
                        connectTimeout = 20_000
                        readTimeout = 30_000
                        setRequestProperty("Cache-Control", "no-cache")
                    }
                    val code = conn.responseCode
                    if (code !in 200..299) {
                        conn.disconnect()
                        updateInFlight = false
                        notifyUpdateStatus("error", 0)
                        return@Thread
                    }
                    val total = conn.contentLengthLong
                    var downloaded = 0L
                    var lastPct = 2
                    conn.inputStream.use { input ->
                        FileOutputStream(targetFile).use { output ->
                            val buf = ByteArray(16 * 1024)
                            while (true) {
                                val read = input.read(buf)
                                if (read <= 0) break
                                output.write(buf, 0, read)
                                downloaded += read
                                if (total > 0) {
                                    val pct = ((downloaded * 100L) / total).toInt().coerceIn(2, 99)
                                    if (pct >= lastPct + 3 || pct == 99) {
                                        lastPct = pct
                                        notifyUpdateStatus("downloading", pct)
                                    }
                                }
                            }
                        }
                    }
                    conn.disconnect()
                    updateInFlight = false
                    if (targetFile.exists() && targetFile.length() > 100_000) {
                        launchApkInstaller(targetFile)
                    } else {
                        notifyUpdateStatus("error", 0)
                    }
                } catch (_: Exception) {
                    updateInFlight = false
                    notifyUpdateStatus("error", 0)
                }
            }.start()
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val state = if (granted) "granted" else "denied"
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__arOnNativeNotificationPermission && window.__arOnNativeNotificationPermission('$state');",
                null
            )
        }
    }

    private inner class AndroidNotificationBridge {
        @JavascriptInterface
        fun getPermission(): String {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return "granted"
            val granted = ContextCompat.checkSelfPermission(
                this@MainActivity,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            return if (granted) "granted" else "default"
        }

        @JavascriptInterface
        fun requestPermission() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                runOnUiThread {
                    webView.evaluateJavascript(
                        "window.__arOnNativeNotificationPermission && window.__arOnNativeNotificationPermission('granted');",
                        null
                    )
                }
                return
            }
            if (getPermission() == "granted") {
                runOnUiThread {
                    webView.evaluateJavascript(
                        "window.__arOnNativeNotificationPermission && window.__arOnNativeNotificationPermission('granted');",
                        null
                    )
                }
                return
            }
            runOnUiThread {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        @JavascriptInterface
        fun showNotification(title: String, body: String, url: String, tag: String): Boolean {
            return NotificationAlarmReceiver.postNativeNotification(
                this@MainActivity,
                title,
                body,
                url,
                tag
            )
        }

        @JavascriptInterface
        fun showPeriodNotification(title: String, body: String, url: String, tag: String, subjectId: String, subjectName: String): Boolean {
            return NotificationAlarmReceiver.postNativeNotification(
                this@MainActivity,
                title,
                body,
                url,
                tag,
                subjectId,
                subjectName
            )
        }

        @JavascriptInterface
        fun scheduleNotification(id: String, delayMs: Long, title: String, body: String, url: String, tag: String) {
            schedulePeriodNotification(id, delayMs, title, body, url, tag, "", "")
        }

        @JavascriptInterface
        fun schedulePeriodNotification(id: String, delayMs: Long, title: String, body: String, url: String, tag: String, subjectId: String, subjectName: String) {
            if (delayMs <= 0L) {
                showPeriodNotification(title, body, url, tag, subjectId, subjectName)
                return
            }
            try {
                val alarmIntent = Intent(this@MainActivity, NotificationAlarmReceiver::class.java).apply {
                    putExtra(NotificationAlarmReceiver.EXTRA_TITLE, title)
                    putExtra(NotificationAlarmReceiver.EXTRA_BODY, body)
                    putExtra(NotificationAlarmReceiver.EXTRA_URL, url)
                    putExtra(NotificationAlarmReceiver.EXTRA_TAG, tag.ifBlank { id })
                    putExtra(NotificationAlarmReceiver.EXTRA_SUBJECT_ID, subjectId)
                    putExtra(NotificationAlarmReceiver.EXTRA_SUBJECT_NAME, subjectName)
                }
                val requestCode = (id.hashCode() and 0x7fffffff)
                val pendingIntent = PendingIntent.getBroadcast(
                    this@MainActivity,
                    requestCode,
                    alarmIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                val triggerAt = System.currentTimeMillis() + delayMs
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
                }
            } catch (_: Exception) {
                // Non-fatal
            }
        }

        @JavascriptInterface
        fun cancelNotification(id: String) {
            try {
                val alarmIntent = Intent(this@MainActivity, NotificationAlarmReceiver::class.java)
                val requestCode = (id.hashCode() and 0x7fffffff)
                val pendingIntent = PendingIntent.getBroadcast(
                    this@MainActivity,
                    requestCode,
                    alarmIntent,
                    PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
                )
                if (pendingIntent != null) {
                    val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                    am.cancel(pendingIntent)
                }
            } catch (_: Exception) {
                // Non-fatal
            }
        }
    }

    private inner class AndroidDownloadBridge {
        @JavascriptInterface
        fun saveDataUrl(dataUrl: String, rawFilename: String, mimeType: String) {
            try {
                val commaIdx = dataUrl.indexOf(',')
                if (commaIdx < 0) return
                val base64Data = dataUrl.substring(commaIdx + 1)
                val bytes = Base64.decode(base64Data, Base64.DEFAULT)
                val safeName = rawFilename
                    .replace(Regex("[^a-zA-Z0-9._\\- ]"), "_")
                    .ifBlank { "allrounder-file" }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                        put(MediaStore.Downloads.MIME_TYPE, mimeType.ifBlank { "application/octet-stream" })
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return
                    contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                    values.clear()
                    values.put(MediaStore.Downloads.IS_PENDING, 0)
                    contentResolver.update(uri, values, null, null)
                } else {
                    @Suppress("DEPRECATION")
                    val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    if (!dir.exists()) dir.mkdirs()
                    File(dir, safeName).writeBytes(bytes)
                }

                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Saved $safeName to Downloads", Toast.LENGTH_SHORT).show()
                }
            } catch (_: Exception) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Could not save file to Downloads", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    private fun interceptNativePdf(request: WebResourceRequest?): WebResourceResponse? {
        val uri = request?.url ?: return null
        if (uri.host !in ALLOWED_HOSTS || uri.path != NATIVE_PDF_PATH) return null

        val file = pendingPdfFile
        if (file == null || !file.exists()) {
            return WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                mapOf("Cache-Control" to "no-store"),
                ByteArrayInputStream(ByteArray(0))
            )
        }

        val encodedName = URLEncoder.encode(pendingPdfName, "UTF-8").replace("+", "%20")
        val headers = mapOf(
            "X-Native-Filename" to encodedName,
            "Cache-Control" to "no-store"
        )
        return try {
            WebResourceResponse(
                "application/pdf",
                null,
                200,
                "OK",
                headers,
                FileInputStream(file)
            )
        } catch (_: Exception) {
            WebResourceResponse(
                "text/plain",
                "utf-8",
                500,
                "Read Error",
                mapOf("Cache-Control" to "no-store"),
                ByteArrayInputStream(ByteArray(0))
            )
        }
    }

    private fun showBrandedOfflinePage(failedUrl: String) {
        val safeUrl = failedUrl.replace("\"", "")
        val html = """
            <!doctype html>
            <html>
            <head>
              <meta name="viewport" content="width=device-width,initial-scale=1">
              <style>
                body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0e1a;color:#f5f6fa;font-family:system-ui,-apple-system,sans-serif;padding:24px;box-sizing:border-box}
                .card{max-width:340px;width:100%;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);border-radius:20px;padding:24px;text-align:center}
                h2{margin:0 0 8px;font-size:18px}
                p{margin:0 0 18px;font-size:13px;color:#9aa3b8;line-height:1.5}
                button{background:linear-gradient(135deg,#2699ff,#0878ed);color:#fff;border:0;border-radius:12px;padding:10px 20px;font-size:14px;font-weight:600;cursor:pointer}
              </style>
            </head>
            <body>
              <div class="card">
                <h2>You're offline</h2>
                <p>Reconnect to the internet to load ALLROUNDER HELPER. Once loaded, your cached tools and recent PDFs work offline.</p>
                <button onclick="window.location.href='$safeUrl'">Try again</button>
              </div>
            </body>
            </html>
        """.trimIndent()
        webView.loadDataWithBaseURL(BASE_URL, html, "text/html", "utf-8", null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Safe edge-to-edge handling for Android 15 (targetSdk 35) + older Android versions.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.parseColor("#0a0e1a")
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.parseColor("#0a0e1a")
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        CookieManager.getInstance().setAcceptCookie(true)

        val rootContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0a0e1a"))
        }
        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0a0e1a"))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        rootContainer.addView(webView)
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime()
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        setContentView(rootContainer)

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.allowFileAccess = false
        settings.allowContentAccess = true
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.mediaPlaybackRequiresUserGesture = false
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.textZoom = 100
        settings.userAgentString =
            "${settings.userAgentString} AllrounderHelperAndroid/${BuildConfig.VERSION_NAME} (vc:${BuildConfig.VERSION_CODE})"

        NotificationAlarmReceiver.ensureChannel(this)
        webView.addJavascriptInterface(AndroidDownloadBridge(), "AndroidDownloadBridge")
        webView.addJavascriptInterface(AndroidNotificationBridge(), "AndroidNotificationBridge")
        webView.addJavascriptInterface(AndroidUpdateBridge(), "AndroidUpdateBridge")

        webView.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            if (url.startsWith("http://") || url.startsWith("https://")) {
                try {
                    val filename = URLUtil.guessFileName(url, contentDisposition, mimetype)
                    val request = DownloadManager.Request(Uri.parse(url)).apply {
                        setMimeType(mimetype)
                        addRequestHeader("User-Agent", userAgent)
                        setTitle(filename)
                        setDescription("Downloading $filename")
                        setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
                    }
                    val dm = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
                    dm.enqueue(request)
                    Toast.makeText(this, "Downloading $filename...", Toast.LENGTH_SHORT).show()
                } catch (_: Exception) {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                    } catch (_: Exception) {
                        // ignore
                    }
                }
            }
        }

        // Hook ServiceWorkerClientCompat so /__native_pdf__ still resolves after PWA SW activates.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE)) {
            ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(
                object : ServiceWorkerClientCompat() {
                    override fun shouldInterceptRequest(
                        request: WebResourceRequest
                    ): WebResourceResponse? {
                        return interceptNativePdf(request)
                    }
                }
            )
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: return false
                if ((scheme == "http" || scheme == "https") && uri.host in ALLOWED_HOSTS) {
                    return false
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: Exception) {
                    true
                }
            }

            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                return interceptNativePdf(request) ?: super.shouldInterceptRequest(view, request)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                val parsedHost = url?.let { Uri.parse(it).host }
                if (parsedHost in ALLOWED_HOSTS) {
                    view?.evaluateJavascript(BLOB_DOWNLOAD_HOOK_JS, null)
                    flushPendingNativeAttendanceMarks()
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    showBrandedOfflinePage(request.url?.toString() ?: BASE_URL)
                }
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
                    if (fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    this@MainActivity.filePathCallback = null
                    false
                }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val host = request.origin?.host
                if (host !in ALLOWED_HOSTS) {
                    request.deny()
                    return
                }
                val wantsCamera = request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                if (!wantsCamera) {
                    request.deny()
                    return
                }
                runOnUiThread {
                    val granted = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.CAMERA
                    ) == PackageManager.PERMISSION_GRANTED
                    if (granted) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                    } else {
                        pendingPermissionRequest?.deny()
                        pendingPermissionRequest = request
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                    }
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        if (!handleIncomingPdfIntent(intent) && !handleNotificationNavIntent(intent)) {
            webView.loadUrl(BASE_URL)
        }
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            flushPendingNativeAttendanceMarks()
        }
    }

    private fun flushPendingNativeAttendanceMarks() {
        val pending = NotificationAlarmReceiver.drainPendingAttendanceMarks(this)
        if (pending.isEmpty()) return
        for ((sid, st) in pending) {
            val safeSid = sid.replace("'", "")
            val safeSt = if (st == "present") "present" else "absent"
            webView.evaluateJavascript(
                "window.__arApplyNativeAttendanceMark && window.__arApplyNativeAttendanceMark('$safeSid','$safeSt');",
                null
            )
        }
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        pendingPermissionRequest?.deny()
        pendingPermissionRequest = null
        try {
            File(cacheDir, CACHE_PDF_FILENAME).delete()
        } catch (_: Exception) {
            // ignore
        }
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (!handleIncomingPdfIntent(intent)) {
            handleNotificationNavIntent(intent)
        }
    }

    private fun handleNotificationNavIntent(intent: Intent?): Boolean {
        val navUrl = intent?.getStringExtra(NotificationAlarmReceiver.EXTRA_NAV_URL)
        if (navUrl.isNullOrBlank() || !navUrl.startsWith("/")) return false
        webView.loadUrl("$BASE_URL$navUrl")
        return true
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
            val outFile = File(cacheDir, CACHE_PDF_FILENAME)
            contentResolver.openInputStream(pdfUri)?.use { input ->
                FileOutputStream(outFile).use { output ->
                    input.copyTo(output)
                }
            } ?: return false
            val displayName = resolveDisplayName(pdfUri)
            pendingPdfFile = outFile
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
