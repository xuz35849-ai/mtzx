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
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var status: TextView
    private lateinit var ranking: TextView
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
        status = TextView(this).apply {
            text = "等待店铺列表"
            textSize = 14f
            setPadding(4, 8, 4, 8)
        }
        ranking = TextView(this).apply {
            text = "店铺月售 TOP 10\n请进入店铺列表并手动滑动页面"
            textSize = 14f
            setPadding(4, 4, 4, 8)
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
                    val host = runCatching { android.net.Uri.parse(url).host.orEmpty() }.getOrDefault("")
                    if (url.startsWith("https://") && allowedHost.containsMatchIn(host)) return false
                    Toast.makeText(this@MainActivity, "仅允许美团 HTTPS 页面", Toast.LENGTH_SHORT).show()
                    return true
                }
                override fun onPageFinished(view: WebView, url: String) {
                    super.onPageFinished(view, url)
                    val host = android.net.Uri.parse(url).host.orEmpty()
                    if (allowedHost.containsMatchIn(host)) {
                        val script = assets.open("mtzx_capture.js").bufferedReader().use { it.readText() }
                        view.evaluateJavascript(script, null)
                        runOnUiThread { status.text = "页面已打开，正在读取店铺月售" }
                    }
                }
            }
        }
        open.setOnClickListener {
            val url = urlInput.text.toString().trim()
            val host = runCatching { android.net.Uri.parse(url).host.orEmpty() }.getOrDefault("")
            if (!url.startsWith("https://") || !allowedHost.containsMatchIn(host)) {
                Toast.makeText(this, "请输入美团官方 HTTPS 地址", Toast.LENGTH_SHORT).show()
            } else {
                status.text = "正在打开页面"
                web.loadUrl(url)
            }
        }
        root.addView(urlInput)
        root.addView(open)
        root.addView(status)
        root.addView(ranking, LinearLayout.LayoutParams(-1, 230))
        root.addView(web, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    inner class CaptureBridge {
        @JavascriptInterface
        fun onCapture(payload: String) {
            runOnUiThread {
                val obj = runCatching { JSONObject(payload) }.getOrNull() ?: return@runOnUiThread
                if (obj.optString("type") != "storeResults") return@runOnUiThread
                val total = obj.optInt("total")
                val added = obj.optInt("added")
                val bodyLength = obj.optInt("bodyLength")
                val matches = obj.optInt("matchCount")
                status.text = "已采集店铺：$total 家｜本次新增：$added 家｜识别候选：$matches"
                val arr = obj.optJSONArray("top10")
                if (arr == null || arr.length() == 0) {
                    ranking.text = "店铺月售 TOP 10\n暂未识别到店铺。请进入美团店铺列表页，再手动滑动。\n页面文字长度：$bodyLength"
                } else {
                    val lines = StringBuilder("店铺月售 TOP 10（按月售从高到低）\n")
                    for (i in 0 until arr.length()) {
                        val item = arr.optJSONObject(i) ?: continue
                        val name = item.optString("name", "未识别店名")
                        val sales = item.optString("monthlySales", "月售未显示")
                        lines.append(i + 1).append(". ").append(name)
                            .append("｜").append(sales).append("\n")
                    }
                    ranking.text = lines.toString()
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