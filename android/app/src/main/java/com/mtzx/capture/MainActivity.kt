package com.mtzx.capture

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var status: TextView
    private lateinit var details: TextView
    private lateinit var exportButton: Button
    private var reportCsv = ""
    private var lockedShop = ""
    private var complete = false

    private fun allowed(url: String): Boolean {
        val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return false
        val host = uri.host?.lowercase(Locale.ROOT) ?: return false
        return uri.scheme == "https" && (host == "meituan.com" || host.endsWith(".meituan.com"))
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(12, 12, 12, 8) }
        val title = TextView(this).apply { text = "MTZX V3｜单店采集"; textSize = 20f; setPadding(4, 8, 4, 12) }
        val open = Button(this).apply { text = "打开美团官方页面" }
        val lock = Button(this).apply { text = "我已进入目标店铺｜锁定并开始采集" }
        val stop = Button(this).apply { text = "停止采集" }
        val export = Button(this).apply { text = "导出当前店铺CSV报告"; isEnabled = false }
        status = TextView(this).apply {
            text = "请先打开美团并人工进入一家超市/便利店。登录由你在官方页面内完成。"
            textSize = 14f; setPadding(4, 8, 4, 8)
        }
        details = TextView(this).apply { textSize = 13f; setPadding(4, 4, 4, 8) }
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            webChromeClient = WebChromeClient()
            addJavascriptInterface(Bridge(), "MTZXBridge")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (allowed(request.url.toString())) return false
                    Toast.makeText(this@MainActivity, "为保护账号安全，仅允许美团官方HTTPS域名", Toast.LENGTH_LONG).show()
                    return true
                }
                @Suppress("DEPRECATION")
                override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                    if (allowed(url)) return false
                    Toast.makeText(this@MainActivity, "为保护账号安全，仅允许美团官方HTTPS域名", Toast.LENGTH_LONG).show()
                    return true
                }
                override fun onPageFinished(view: WebView, url: String) {
                    super.onPageFinished(view, url)
                    if (!allowed(url)) return
                    val js = assets.open("mtzx_capture.js").bufferedReader(Charsets.UTF_8).use { it.readText() }
                    view.evaluateJavascript(js, null)
                    runOnUiThread { status.text = "页面已打开。请人工进入目标店铺，再点击“锁定并开始采集”。" }
                }
            }
        }
        open.setOnClickListener {
            web.loadUrl("https://h5.waimai.meituan.com/")
            status.text = "正在打开美团官方页面…"
        }
        lock.setOnClickListener {
            if (web.url.isNullOrBlank() || !allowed(web.url!!)) {
                status.text = "请先打开美团官方页面并人工进入目标店铺。"
            } else {
                complete = false; reportCsv = ""; export.isEnabled = false
                web.evaluateJavascript("window.MTZX ? window.MTZX.start() : null", null)
                status.text = "已发送锁定指令，正在识别店铺并等待页面稳定4秒…"
            }
        }
        stop.setOnClickListener {
            web.evaluateJavascript("window.MTZX && window.MTZX.stop()", null)
            status.text = "已请求停止采集。"
        }
        export.setOnClickListener { saveCsv() }
        root.addView(title); root.addView(open); root.addView(lock); root.addView(stop)
        root.addView(export); root.addView(status)
        root.addView(ScrollView(this).apply { addView(details) }, LinearLayout.LayoutParams(-1, 150))
        root.addView(web, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
        exportButton = export
    }

    inner class Bridge {
        @JavascriptInterface
        fun onCapture(payload: String) {
            runOnUiThread {
                val obj = runCatching { JSONObject(payload) }.getOrNull() ?: return@runOnUiThread
                when (obj.optString("type")) {
                    "ready" -> status.text = obj.optString("message")
                    "locked" -> {
                        lockedShop = obj.optString("shop")
                        status.text = "已锁定店铺：$lockedShop；等待页面连续稳定4秒。"
                        val cats = obj.optJSONArray("categoryCandidates") ?: JSONArray()
                        details.text = "识别到类目候选：${cats.length()} 个\n" +
                            (0 until cats.length()).joinToString("、") { cats.optString(it) }
                    }
                    "status" -> status.text = obj.optString("message")
                    "progress" -> {
                        status.text = "店铺：${obj.optString("shop")}｜类目：${obj.optString("category")}\n" +
                            "已采集商品：${obj.optInt("productCount")}｜本页新增：${obj.optInt("added")}｜" +
                            "排除零销量：${obj.optInt("excludedZero")}｜销量待核实：${obj.optInt("unknown")}"
                    }
                    "error", "stopped" -> status.text = obj.optString("message")
                    "complete" -> {
                        lockedShop = obj.optString("shop", lockedShop)
                        reportCsv = buildCsv(obj)
                        exportButton.isEnabled = reportCsv.isNotBlank()
                        val products = obj.optJSONArray("products") ?: JSONArray()
                        val cats = obj.optJSONArray("completedCategories") ?: JSONArray()
                        status.text = "采集流程结束：$lockedShop"
                        details.text = "商品记录：${products.length()} 条\n完成类目：${cats.length()} 个\n" +
                            "浏览页面：${obj.optInt("pageCount")} 屏\n${obj.optString("note")}"
                    }
                }
            }
        }
    }

    private fun csv(value: String): String = "\"" + value.replace("\"", "\"\"") + "\""

    private fun buildCsv(result: JSONObject): String {
        val products = result.optJSONArray("products") ?: JSONArray()
        val salesTop = result.optJSONArray("salesTop50") ?: JSONArray()
        val revenueTop = result.optJSONArray("estimatedRevenueTop50") ?: JSONArray()
        val salesRank = mutableMapOf<String, Int>()
        val revenueRank = mutableMapOf<String, Int>()
        fun key(o: JSONObject) = listOf(o.optString("shop"), o.optString("name"), o.optString("category")).joinToString("|")
        for (i in 0 until salesTop.length()) salesRank[key(salesTop.optJSONObject(i) ?: JSONObject())] = i + 1
        for (i in 0 until revenueTop.length()) revenueRank[key(revenueTop.optJSONObject(i) ?: JSONObject())] = i + 1
        val out = StringBuilder()
        out.append("店铺,商品名称,规格,类目,页面显示价格,价格类型,页面销量,销量状态,销量TOP50名次,估算销售额,销售额TOP50名次,采集时间,证据文本\r\n")
        for (i in 0 until products.length()) {
            val p = products.optJSONObject(i) ?: continue
            val k = key(p)
            val sales = if (p.isNull("salesValue")) "" else p.optString("salesValue")
            val revenue = if (p.isNull("salesValue")) "" else {
                val price = p.optDouble("visiblePrice", Double.NaN)
                val count = p.optDouble("salesValue", Double.NaN)
                if (price.isNaN() || count.isNaN()) "" else String.format(Locale.US, "%.2f", price * count)
            }
            val fields = listOf(p.optString("shop"), p.optString("name"), p.optString("spec"),
                p.optString("category"), p.optString("visiblePrice"), p.optString("priceType"),
                sales, p.optString("salesStatus"), salesRank[k]?.toString() ?: "",
                revenue, revenueRank[k]?.toString() ?: "", p.optString("capturedAt"), p.optString("evidenceText"))
            out.append(fields.joinToString(",") { csv(it) }).append("\r\n")
        }
        out.append("\r\n说明：估算销售额=页面显示价格×页面显示销量；价格未核验且不代表实际成交额。销量缺失记录标记待核实，不参与排名。\r\n")
        return out.toString()
    }

    private fun saveCsv() {
        if (reportCsv.isBlank()) {
            Toast.makeText(this, "采集尚未完成，暂时不能导出最终报告。", Toast.LENGTH_LONG).show()
            return
        }
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.getDefault()).format(Date())
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE); type = "text/csv"
            putExtra(Intent.EXTRA_TITLE, "MTZX_${lockedShop}_商品采集_$stamp.csv")
        }
        startActivityForResult(intent, 3021)
    }

    @Deprecated("Deprecated")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 3021 && resultCode == RESULT_OK) {
            val uri = data?.data ?: return
            runCatching {
                contentResolver.openOutputStream(uri)?.bufferedWriter(Charsets.UTF_8)?.use { it.write("\uFEFF$reportCsv") }
            }.onSuccess { Toast.makeText(this, "CSV报告已保存", Toast.LENGTH_LONG).show() }
                .onFailure { Toast.makeText(this, "保存失败：${it.message}", Toast.LENGTH_LONG).show() }
        }
    }
}