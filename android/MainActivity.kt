package ru.igrolab.studio

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.view.Gravity
import android.graphics.Color
import java.io.ByteArrayInputStream
import java.io.IOException
import android.widget.FrameLayout
import android.webkit.*

class MainActivity : Activity() {
    private lateinit var page: WebView
    private lateinit var root: FrameLayout
    private var audio: PermissionRequest? = null
    private var files: ValueCallback<Array<Uri>>? = null
    private var fullscreen: View? = null
    private var fullscreenExit: WebChromeClient.CustomViewCallback? = null
    private val host by lazy { Uri.parse(getString(R.string.origin)) }

    private val offline = "https://offline.igrolab.invalid"
    private lateinit var menu: LinearLayout
    private lateinit var message: TextView

    private fun orientGame(active: Boolean) {
        val mode = if (active) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        if (requestedOrientation != mode) requestedOrientation = mode
    }

    private fun showMenu(failed: Boolean = false) {
        orientGame(false)
        page.stopLoading()
        page.visibility = View.GONE
        menu.visibility = View.VISIBLE
        message.text = if (failed) "Нет связи с сервером. Играй без сети или повтори подключение."
            else "Создай свою игру"
    }

    private fun open(url: String) {
        menu.visibility = View.GONE
        page.visibility = View.VISIBLE
        page.loadUrl(url)
    }

    private fun bundled(uri: Uri): WebResourceResponse {
        fun missing() = WebResourceResponse("text/plain","UTF-8",404,"Not Found",
            emptyMap(), ByteArrayInputStream(byteArrayOf()))
        val path = uri.path?.removePrefix("/") ?: return missing()
        if (!path.matches(Regex("[a-zA-Z0-9_./-]+")) || path.contains("..") || path.startsWith("/")) return missing()
        val type = when(path.substringAfterLast('.')) {
            "html" -> "text/html"
            "css" -> "text/css"
            "js","mjs" -> "text/javascript"
            "glb" -> "model/gltf-binary"
            "woff2" -> "font/woff2"
            else -> return missing()
        }
        return try {
            WebResourceResponse(type, if(type.startsWith("text/")) "UTF-8" else null, assets.open(path))
        } catch (_: IOException) { missing() }
    }

    private fun local(uri: Uri) = uri.scheme == host.scheme && uri.host == host.host && uri.port == host.port

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        root = FrameLayout(this)
        page = WebView(this)
        root.addView(page)
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener { view, insets ->
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                view.setPadding(bars.left,bars.top,bars.right,bars.bottom)
                WindowInsets.CONSUMED
            }
        }
        setContentView(root)
        menu = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(48,24,48,24)
            setBackgroundColor(Color.rgb(246,247,255))
        }
        root.addView(menu)
        menu.addView(TextView(this).apply {
            text = "Игролаб."
            textSize = 36f
            gravity = Gravity.CENTER
            setTextColor(Color.rgb(37,34,81))
        })
        message = TextView(this).apply {
            textSize = 17f
            gravity = Gravity.CENTER
            setPadding(0,12,0,36)
        }
        menu.addView(message)
        menu.addView(Button(this).apply {
            text = "Острова тёплого ветра"
            setOnClickListener { open(offline + "/sky.html") }
        })
        menu.addView(Button(this).apply {
            text = "Играть без сети"
            setOnClickListener { open(offline + "/offline.html") }
        })
        menu.addView(Button(this).apply {
            text = "Онлайн-студия"
            setOnClickListener { open(host.toString()) }
        })
        page.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        page.addJavascriptInterface(object {
            @JavascriptInterface fun game(active: Boolean) {
                page.post {
                    if (isDestroyed || page.visibility != View.VISIBLE) return@post
                    val url = page.url ?: return@post
                    if (url == offline + "/offline.html" || url == offline + "/sky.html" || local(Uri.parse(url))) orientGame(active)
                }
            }
        }, "IgrolabOrientation")
        page.webViewClient = object: WebViewClient() {
            override fun onPageStarted(v: WebView, url: String, icon: android.graphics.Bitmap?) {
                orientGame(false)
            }
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
                if(r.url.scheme=="https" && r.url.authority=="offline.igrolab.invalid") return bundled(r.url)
                return super.shouldInterceptRequest(v,r)
            }
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if(r.isForMainFrame && r.url.toString()==offline+"/connect"){
                    open(host.toString())
                    return true
                }
                return !local(r.url) && r.url.toString() !in listOf(offline+"/credits.html",offline+"/sky.html",offline+"/offline.html")
            }
            override fun onReceivedHttpError(v: WebView,r: WebResourceRequest,response: WebResourceResponse) {
                if(r.isForMainFrame && response.statusCode>=400) showMenu(true)
            }
            override fun onReceivedError(v: WebView, r: WebResourceRequest, error: WebResourceError) {
                if (r.isForMainFrame) showMenu(true)
            }
        }
        page.webChromeClient = object: WebChromeClient() {
            override fun onPermissionRequest(r: PermissionRequest) {
                if (!local(r.origin) || !r.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) || audio != null) {
                    r.deny()
                } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED) {
                    r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                } else {
                    audio=r
                    requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO),1)
                }
            }
            override fun onPermissionRequestCanceled(r: PermissionRequest) { if(audio === r) audio=null }
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                if(!local(Uri.parse(v.url ?: ""))) return false
                files?.onReceiveValue(null)
                files=cb
                val picker=Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type="image/*"
                    putExtra(Intent.EXTRA_MIME_TYPES,arrayOf("image/jpeg","image/png"))
                }
                try { startActivityForResult(picker,2) }
                catch (_: android.content.ActivityNotFoundException) { files=null;return false }
                return true
            }
            override fun onShowCustomView(v: View, cb: CustomViewCallback) {
                if(fullscreen!=null){cb.onCustomViewHidden();return}
                fullscreen=v
                fullscreenExit=cb
                root.addView(v)
                if(android.os.Build.VERSION.SDK_INT>=30) window.insetsController?.hide(WindowInsets.Type.systemBars())
            }
            override fun onHideCustomView() = leaveFullscreen()
        }
        showMenu()
    }

    private fun leaveFullscreen() {
        fullscreen?.let { root.removeView(it) }
        fullscreen=null
        val cb=fullscreenExit
        fullscreenExit=null
        cb?.onCustomViewHidden()
        if(android.os.Build.VERSION.SDK_INT>=30)window.insetsController?.show(WindowInsets.Type.systemBars())
    }
    override fun onRequestPermissionsResult(code: Int,p: Array<out String>,results: IntArray) {
        super.onRequestPermissionsResult(code,p,results)
        if(code==1){
            val req=audio ?: return
            audio=null
            if(results.firstOrNull()==PackageManager.PERMISSION_GRANTED && local(req.origin))
                req.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else req.deny()
        }
    }
    override fun onActivityResult(code: Int,result: Int,data: Intent?) {
        super.onActivityResult(code,result,data)
        if(code==2) {
            val uri=data?.data
            val valid=result==RESULT_OK && uri!=null && uri.scheme=="content"
            files?.onReceiveValue(if(valid) arrayOf(uri) else null)
            files=null
        }
    }
    @Suppress("OVERRIDE_DEPRECATION", "DEPRECATION")
    override fun onBackPressed(){
        if(fullscreen!=null) leaveFullscreen()
        else if(menu.visibility==View.VISIBLE) super.onBackPressed()
        else {
            val bundled = page.url == offline + "/offline.html"
            val game = if (bundled) "game" else "gameModal"
            val close = if (bundled) "back" else "modalCloseBtn"
            page.evaluateJavascript("if(document.getElementById('$game')?.hidden===false){document.getElementById('$close').click();true}else{false}") {
                if (it != "true") {
                    if (!bundled && page.canGoBack()) page.goBack() else showMenu()
                }
            }
        }
    }
    override fun onPause(){page.onPause();super.onPause()}
    override fun onResume(){super.onResume();page.onResume()}
    override fun onDestroy(){
        files?.onReceiveValue(null)
        audio?.deny()
        root.removeAllViews()
        page.destroy()
        super.onDestroy()
    }
}
