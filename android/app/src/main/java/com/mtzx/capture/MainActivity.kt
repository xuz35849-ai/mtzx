package com.mtzx.capture

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Bitmap
import android.content.Intent
import android.net.Uri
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
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var status: TextView
    private lateinit var ranking: TextView
    private lateinit var urlInput: EditText
    private val allowedHost = Regex("(^|[.])meituan[.]com$", RegexOption.IGNORE_CASE)
    private val stores = linkedMapOf<String, JSONObject>()
    private val products = linkedMapOf<String, JSONObject>()
    private var pendingDocument = ""

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(12, 12, 12, 12) }
        urlInput = EditText(this).apply { setSingleLine(true); setText("https://h5.waimai.meituan.com/waimai/mindex/home"); hint = "美团官方网页地址" }
        val open = Button(this).apply { text = "打开美团官方网页" }
        val export = Button(this).apply { text = "生成采集报告文件（HTML）" }
        val ocr = Button(this).apply { text = "OCR识别当前屏幕（与网页文字交叉核对）" }
        val capture = Button(this).apply { text = "立即采集当前屏幕" }
        val autoScroll = Button(this).apply { text = "锁定当前店铺并启动诊断" }
        status = TextView(this).apply { text = "请在下方美团网页中手动进入一家店铺"; textSize = 14f; setPadding(4, 8, 4, 8) }
        ranking = TextView(this).apply { text = "诊断步骤：手动进入店铺后，点击“锁定当前店铺并启动诊断”。页面稳定4秒后读取当前页面。"; textSize = 14f; setPadding(4, 4, 4, 8) }
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            webChromeClient = WebChromeClient()
            addJavascriptInterface(CaptureBridge(), "MTZXBridge")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                    val host = runCatching { Uri.parse(url).host.orEmpty() }.getOrDefault("")
                    if (url.startsWith("https://") && allowedHost.containsMatchIn(host)) return false
                    Toast.makeText(this@MainActivity, "仅允许美团 HTTPS 页面", Toast.LENGTH_SHORT).show()
                    return true
                }
                override fun onPageFinished(view: WebView, url: String) {
                    super.onPageFinished(view, url)
                    val host = Uri.parse(url).host.orEmpty()
                    if (allowedHost.containsMatchIn(host)) {
                        val script = assets.open("mtzx_capture.js").bufferedReader().use { it.readText() }
                        view.evaluateJavascript(script, null)
                        status.text = "页面已打开：可见店铺/商品信息将随人工滑动采集"
                    }
                }
            }
        }
        open.setOnClickListener {
            val url = urlInput.text.toString().trim()
            val host = runCatching { Uri.parse(url).host.orEmpty() }.getOrDefault("")
            if (!url.startsWith("https://") || !allowedHost.containsMatchIn(host)) {
                Toast.makeText(this, "请输入美团官方 HTTPS 地址", Toast.LENGTH_SHORT).show()
            } else { status.text = "正在打开页面"; web.loadUrl(url) }
        }
        export.setOnClickListener { createReportFile() }
        ocr.setOnClickListener { runVisibleOcr() }
        autoScroll.setOnClickListener {
            web.evaluateJavascript("(function(){if(!window.MTZX)return '脚本未就绪';return window.MTZX.setEnabled(!window.MTZX.isEnabled())?'ON':'OFF';})()") { result ->
                val enabled = result?.contains("ON") == true
                runOnUiThread {
                    autoScroll.text = if (enabled) "当前店铺已锁定：诊断运行中" else "锁定当前店铺并启动诊断"
                    status.text = if (enabled) "已锁定当前店铺；页面稳定4秒后读取。切换店铺将自动停止。" else "诊断已暂停"
                }
            }
        }
        capture.setOnClickListener {
            if (!::web.isInitialized || web.url.isNullOrBlank()) {
                status.text = "尚未打开网页，请先打开美团官方网页"
                Toast.makeText(this, "请先打开美团页面", Toast.LENGTH_SHORT).show()
            } else {
                status.text = "正在触发当前页面采集…"
                web.evaluateJavascript("(function(){if(window.MTZX && typeof window.MTZX.scan === 'function'){window.MTZX.scan();return '已触发';}return '采集脚本未就绪，请刷新页面后重试';})()") { result ->
                    val message = result?.trim('"') ?: "无返回"
                    runOnUiThread {
                        if (message == "已触发") status.text = "采集指令已触发；店铺 " + stores.size + " 家，商品 " + products.size + " 条（数据回传后更新）"
                        else status.text = message
                        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
        root.addView(urlInput); root.addView(open); root.addView(autoScroll); root.addView(capture); root.addView(ocr); root.addView(export); root.addView(status)
        root.addView(ranking, LinearLayout.LayoutParams(-1, 210))
        root.addView(web, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    inner class CaptureBridge {
        @JavascriptInterface
        fun onCapture(payload: String) {
            runOnUiThread {
                val obj = runCatching { JSONObject(payload) }.getOrNull() ?: return@runOnUiThread
                when (obj.optString("type")) {
                    "diagnostic" -> {
                        val state = obj.optString("status")
                        if (state == "STOP_SHOP_CHANGED") {
                            status.text = "检测到店铺变化，已自动停止采集。原店铺：" + obj.optString("lockedShop") + "；当前页面：" + obj.optString("currentShop")
                        } else if (state == "LOCK_FAILED") {
                            status.text = obj.optString("message", "未能锁定当前店铺")
                        } else if (state == "LOCKED") {
                            status.text = obj.optString("message", "当前店铺已锁定")
                        }
                    }
                    "storeResults" -> {
                        val arr = obj.optJSONArray("top10") ?: return@runOnUiThread
                        for (i in 0 until arr.length()) {
                            val item = arr.optJSONObject(i) ?: continue
                            val name = item.optString("name").trim()
                            if (name.isNotEmpty()) stores[name] = item
                        }
                        val top = stores.values.sortedByDescending { it.optDouble("salesValue", -1.0) }.take(50)
                        status.text = "已记录店铺 " + stores.size + " 家｜商品 " + products.size + " 条"
                        ranking.text = buildString {
                            append("店铺月售 TOP 10\n")
                            top.forEachIndexed { index, item ->
                                append(index + 1).append(". ").append(item.optString("name"))
                                    .append("｜").append(item.optString("monthlySales")).append("\n")
                            }
                            append("\n进入以上店铺逐个浏览商品页，手动滑动采集。")
                        }
                    }
                    "productResults" -> {
                        val shop = obj.optString("shop", "未识别店铺")
                        val diagnostic = obj.optJSONObject("diagnostic")
                        val categories = diagnostic?.optJSONArray("categoryCandidates")
                        val globals = diagnostic?.optJSONArray("globalDataCandidates")
                        val arr = obj.optJSONArray("products")
                        if (arr != null) for (i in 0 until arr.length()) {
                            val item = arr.optJSONObject(i) ?: continue
                            val name = item.optString("name").trim()
                            if (name.isEmpty()) continue
                            val rawShop = item.optString("shop", shop).trim().ifEmpty { shop }
                            val normalizedRaw = rawShop.replace(Regex("[\\s·•|｜_-]"), "")
                            val matchedShop = stores.keys.firstOrNull { known ->
                                val normalizedKnown = known.replace(Regex("[\\s·•|｜_-]"), "")
                                normalizedRaw.contains(normalizedKnown) || normalizedKnown.contains(normalizedRaw)
                            } ?: rawShop
                            item.put("shop", matchedShop)
                            products[matchedShop + "|" + name] = item
                        }
                        val known = products.values.filter { it.optDouble("salesValue", -1.0) > 0.0 }
                        val revenue = known.sumOf { it.optDouble("price", 0.0) * it.optDouble("salesValue", 0.0) }
                        val topProducts = products.values.filter { it.optString("shop") == shop && it.optDouble("salesValue", -1.0) >= 0.0 }
                            .sortedByDescending { it.optDouble("salesValue", -1.0) }.take(10)
                        status.text = "店铺 " + stores.size + " 家｜商品 " + products.size + " 条｜有销量 " + known.size + " 条｜估算销售额 ¥" + String.format(Locale.US, "%.2f", revenue)
                        ranking.text = buildString {
                            append("当前店铺已识别商品（销量大于0）\n")
                            if (topProducts.isEmpty()) append("当前页面尚未识别到带销量的商品。继续手动滑动页面。\n")
                            topProducts.forEachIndexed { index, item ->
                                append(index + 1).append(". ").append(item.optString("name"))
                                    .append("｜").append(item.optString("salesText"))
                                    .append("｜¥").append(String.format(Locale.US, "%.2f", item.optDouble("price", 0.0))).append("\n")
                            }
                            append("\n仅诊断可见页面；零销量已过滤。切换店铺会停止本轮采集。")
                            if (categories != null) {
                                append("\n候选品类：")
                                for (i in 0 until minOf(categories.length(), 20)) append(categories.optString(i)).append("、")
                            }
                            if (globals != null) {
                                append("\n疑似页面数据对象：")
                                for (i in 0 until minOf(globals.length(), 20)) {
                                    val g = globals.optJSONObject(i) ?: continue
                                    append(g.optString("key")).append("(").append(g.optString("type")).append(") ")
                                }
                            }
                        }
                    }
                }
            }
        }
    }


    private fun runVisibleOcr() {
        if (!::web.isInitialized || web.url.isNullOrBlank()) {
            Toast.makeText(this, "请先打开美团页面", Toast.LENGTH_SHORT).show()
            return
        }
        status.text = "正在识别当前屏幕文字…"
        val bitmap = Bitmap.createBitmap(web.width.coerceAtLeast(1), web.height.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
        web.draw(android.graphics.Canvas(bitmap))
        val recognizer = TextRecognition.getClient(ChineseTextRecognizerOptions.Builder().build())
        recognizer.process(InputImage.fromBitmap(bitmap, 0))
            .addOnSuccessListener { result ->
                val lines = result.textBlocks.flatMap { it.lines }.map { it.text.trim() }.filter { it.isNotEmpty() }
                val ocrText = lines.joinToString("\n")
                runOnUiThread {
                    status.text = "OCR识别完成：${lines.size} 行。请核对OCR文字与网页识别结果；不一致字段不进入正式排名。"
                    ranking.text = "当前屏幕 OCR 原始结果\n" + ocrText.take(5000)
                    Toast.makeText(this, "OCR识别完成，共 ${lines.size} 行", Toast.LENGTH_LONG).show()
                }
            }
            .addOnFailureListener { e ->
                runOnUiThread { status.text = "OCR失败：" + (e.message ?: "未知错误") }
            }
            .addOnCompleteListener {
                recognizer.close()
                bitmap.recycle()
            }
    }

    private fun createReportFile() {
        if (stores.isEmpty() && products.isEmpty()) {
            Toast.makeText(this, "目前没有采集到数据，请先浏览店铺列表和商品页", Toast.LENGTH_LONG).show()
            return
        }
        pendingDocument = buildReportHtml()
        val stamp = SimpleDateFormat("yyyyMMdd_HHmm", Locale.getDefault()).format(Date())
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE); type = "text/html"
            putExtra(Intent.EXTRA_TITLE, "MTzx_美团店铺商品销售报告_" + stamp + ".html")
        }
        startActivityForResult(intent, 7101)
    }

    @Deprecated("Deprecated")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 7101 && resultCode == RESULT_OK) {
            val uri = data?.data ?: return
            try {
                contentResolver.openOutputStream(uri)?.bufferedWriter(Charsets.UTF_8)?.use { it.write(pendingDocument) }
                Toast.makeText(this, "报告文件已保存", Toast.LENGTH_LONG).show()
            } catch (e: Exception) {
                Toast.makeText(this, "保存失败：" + (e.message ?: "未知错误"), Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun esc(s: String): String = s.replace("&", "&amp;").replace("<", "&lt;")
        .replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;")

    private fun buildReportHtml(): String {
        val shopNames = products.values.map { it.optString("shop") }.filter { it.isNotBlank() }.distinct()
        val out = StringBuilder()
        out.append("<!doctype html><html lang='zh-CN'><meta charset='UTF-8'><meta name='viewport' content='width=device-width,initial-scale=1'>")
        out.append("<title>MTzx单店商品诊断报告</title><style>body{font-family:Arial,sans-serif;padding:16px;line-height:1.5}table{border-collapse:collapse;width:100%;margin:8px 0 24px}th,td{border:1px solid #bbb;padding:6px;text-align:left;font-size:13px}h2{margin-top:28px}</style><body>")
        out.append("<h1>MTzx 单店商品诊断报告</h1><p>生成时间：")
        out.append(esc(SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.getDefault()).format(Date())))
        out.append("</p><p>说明：本报告仅包含当前手动锁定店铺页面可识别且销量大于0的商品。销售额按采用页面价格×页面销量估算，不代表平台实际成交金额；价格类型仍需人工核实。</p>")
        shopNames.forEachIndexed { index, shop ->
            val items = products.values.filter { it.optString("shop") == shop && it.optDouble("salesValue", -1.0) > 0.0 }
            val bySales = items.sortedByDescending { it.optDouble("salesValue", 0.0) }.take(50)
            val byRevenue = items.sortedByDescending { it.optDouble("price", 0.0) * it.optDouble("salesValue", 0.0) }.take(50)
            out.append("<h2>").append(index + 1).append("、").append(esc(shop)).append("</h2>")
            out.append("<p>已识别有效商品：").append(items.size).append(" 条</p>")
            appendProductTable(out, "商品销量 TOP 50", bySales, false)
            appendProductTable(out, "商品销售额 TOP 50（估算）", byRevenue, true)
        }
        out.append("<small>诊断阶段只读取当前手动锁定店铺的可见页面，不自动切换店铺，也未执行自动品类点击。</small></body></html>")
        return out.toString()
    }

    private fun appendProductTable(out: StringBuilder, title: String, items: List<JSONObject>, revenue: Boolean) {
        out.append("<h3>").append(title).append("</h3><table><tr><th>排名</th><th>商品名称</th><th>单价</th><th>页面销量</th>")
        if (revenue) out.append("<th>估算销售额</th>")
        out.append("</tr>")
        items.forEachIndexed { i, p ->
            val price = p.optDouble("price", 0.0)
            val sales = p.optDouble("salesValue", 0.0)
            out.append("<tr><td>").append(i + 1).append("</td><td>").append(esc(p.optString("name")))
                .append("</td><td>¥").append(String.format(Locale.US, "%.2f", price))
                .append("</td><td>").append(esc(p.optString("salesText")))
            if (revenue) out.append("</td><td>¥").append(String.format(Locale.US, "%.2f", price * sales))
            out.append("</td></tr>")
        }
        out.append("</table>")
    }

    override fun onDestroy() {
        web.removeJavascriptInterface("MTZXBridge")
        web.destroy()
        super.onDestroy()
    }
}