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
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(12, 12, 12, 12) }
        urlInput = EditText(this).apply {
            setSingleLine(true)
            setText("https://h5.waimai.meituan.com/waimai/mindex/home")
            hint = "美团官方网页地址"
        }
        val open = Button(this).apply { text = "打开美团官方网页" }
        val scan = Button(this).apply { text = "开始逐屏采集可见商品" }
        status = TextView(this).apply { text = "状态：未打开网页"; textSize = 14f }
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            webChromeClient = WebChromeClient()
            addJavascriptInterface(CaptureBridge(), "MTZXBridge")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                    val host = runCatching { android.net.Uri.parse(url).host.orEmpty() }.getOrDefault("")
                    if (url.startsWith("https://") && allowedHost.containsMatchIn(host)) return false
                    Toast.makeText(this@MainActivity, "仅允许美团 HTTPS 页面", Toast.LENGTH_SHORT).show()
                    return true
                }
                override fun onPageFinished(view: WebView, url: String) {
                    super.onPageFinished(view, url)
                    if (allowedHost.containsMatchIn(android.net.Uri.parse(url).host.orEmpty())) {
                        val script = assets.open("mtzx_capture.js").bufferedReader().use { it.readText() }
                        view.evaluateJavascript(script, null)
                        runOnUiThread { status.text = "美团页面已加载；请本人登录并进入商品列表后采集" }
                    }
                }
            }
        }
        open.setOnClickListener {
            val url = urlInput.text.toString().trim()
            val host = runCatching { android.net.Uri.parse(url).host.orEmpty() }.getOrDefault("")
            if (!url.startsWith("https://") || !allowedHost.containsMatchIn(host)) {
                Toast.makeText(this, "请输入美团官方 HTTPS 地址", Toast.LENGTH_SHORT).show()
            } else web.loadUrl(url)
        }
        scan.setOnClickListener {
            web.evaluateJavascript(
                "window.MTZX && window.MTZX.startScan && window.MTZX.startScan();",
                null
            )
            status.text = "正在逐屏读取页面；请保持商品列表打开"
        }
        root.addView(urlInput)
        root.addView(open)
        root.addView(scan)
        root.addView(status)
        root.addView(web, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    inner class CaptureBridge {
        @JavascriptInterface
        fun onCapture(payload: String) {
            runOnUiThread {
                val obj = runCatching { JSONObject(payload) }.getOrNull() ?: return@runOnUiThread
                when (obj.optString("type")) {
                    "screen" -> {
                        val count = obj.optJSONArray("items")?.length() ?: 0
                        val debug = obj.optJSONObject("debug")
                        val candidates = debug?.optInt("price_sales_candidates", 0) ?: 0
                        status.text = "第 ${obj.optInt("screen")} 屏：新增候选 $count 条；价格+销量匹配节点 $candidates"
                    }
                    "complete" -> {
                        val debug = obj.optJSONObject("debug")
                        val bodyLength = debug?.optInt("body_text_length", 0) ?: 0
                        val candidates = debug?.optInt("price_sales_candidates", 0) ?: 0
                        val sample = debug?.optString("body_text_sample", "").orEmpty()
                        val total = obj.optInt("unique_candidates")
                        status.text = if (total > 0) {
                            "扫描结束：共读 ${obj.optInt("screens")} 屏，去重候选 $total 条。请核对商品明细。"
                        } else {
                            "本次仍未识别商品。页面文字长度：$bodyLength；价格+销量匹配节点：$candidates。页面文字样本：$sample"
                        }
                    }
                    "error" -> status.text = "采集异常：${obj.optString("message")}"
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