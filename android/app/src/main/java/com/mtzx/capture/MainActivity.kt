package com.mtzx.capture

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var status: TextView
    private lateinit var urlInput: EditText
    private val allowedHost = Regex("(^|[.])meituan[.]com$", RegexOption.IGNORE_CASE)

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(12, 12, 12, 12)
        }

        urlInput = EditText(this).apply {
            setSingleLine(true)
            setText("https://h5.waimai.meituan.com/waimai/mindex/home")
            hint = "美团官方网页地址"
        }
        val open = Button(this).apply { text = "打开美团官方网页" }
        status = TextView(this).apply {
            text = "已采集 0 条商品"
            textSize = 16f
            setPadding(4, 12, 4, 12)
        }

        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            webChromeClient = WebChromeClient()
            addJavascriptInterface(CaptureBridge(), "MTZXBridge")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                    val host = runCatching {
                        android.net.Uri.parse(url).host.orEmpty()
                    }.getOrDefault("")
                    if (url.startsWith("https://") && allowedHost.containsMatchIn(host)) {
                        return false
                    }
                    Toast.makeText(
                        this@MainActivity,
                        "仅允许美团 HTTPS 页面",
                        Toast.LENGTH_SHORT
                    ).show()
                    return true
                }

                override fun onPageFinished(view: WebView, url: String) {
                    super.onPageFinished(view, url)
                    val host = android.net.Uri.parse(url).host.orEmpty()
                    if (allowedHost.containsMatchIn(host)) {
                        val script = assets.open("mtzx_capture.js")
                            .bufferedReader().use { it.readText() }
                        view.evaluateJavascript(script, null)
                        runOnUiThread {
                            status.text = "已采集 0 条商品"
                        }
                    }
                }
            }
        }

        open.setOnClickListener {
            val url = urlInput.text.toString().trim()
            val host = runCatching {
                android.net.Uri.parse(url).host.orEmpty()
            }.getOrDefault("")
            if (!url.startsWith("https://") || !allowedHost.containsMatchIn(host)) {
                Toast.makeText(
                    this,
                    "请输入美团官方 HTTPS 地址",
                    Toast.LENGTH_SHORT
                ).show()
            } else {
                status.text = "已采集 0 条商品"
                web.loadUrl(url)
            }
        }

        root.addView(urlInput)
        root.addView(open)
        root.addView(status)
        root.addView(web, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    inner class CaptureBridge {
        @JavascriptInterface
        fun onCapture(payload: String) {
            runOnUiThread {
                val obj = runCatching { JSONObject(payload) }.getOrNull()
                    ?: return@runOnUiThread
                if (obj.optString("type") == "count") {
                    status.text = "已采集 ${obj.optInt("total")} 条商品"
                }
            }
        }
    }

    override fun onDestroy() {
        web.removeJavascriptInterface("MTZXBridge")
        web.destroy()
        super.onDestroy()
    }
}