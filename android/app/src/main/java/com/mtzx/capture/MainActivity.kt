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
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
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
    private val events = JSONArray()
    private var diagnosticJson = ""
    private var diagnosticStarted = false

    private fun allowed(url: String): Boolean {
        val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return false
        val host = uri.host?.lowercase(Locale.ROOT) ?: return false
        return uri.scheme == "https" && (host == "meituan.com" || host.endsWith(".meituan.com"))
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(12,12,12,8) }
        val title = TextView(this).apply { text="MTZX V5｜双通道诊断"; textSize=20f; setPadding(4,8,4,12) }
        val open = Button(this).apply { text="打开美团官方页面" }
        val lock = Button(this).apply { text="我已进入目标店铺｜锁定诊断" }
        val stop = Button(this).apply { text="停止诊断" }
        val export = Button(this).apply { text="导出诊断报告"; isEnabled=false }
        status = TextView(this).apply { text="请打开美团官方页面，人工登录并进入目标店铺。"; textSize=14f; setPadding(4,8,4,8) }
        details = TextView(this).apply { textSize=12f; setPadding(4,4,4,8) }
        web = WebView(this).apply {
            settings.javaScriptEnabled=true; settings.domStorageEnabled=true
            settings.javaScriptCanOpenWindowsAutomatically=false; settings.setSupportMultipleWindows(false)
            webChromeClient=WebChromeClient(); addJavascriptInterface(Bridge(),"MTZXBridge")
            webViewClient=object:WebViewClient(){
                override fun shouldOverrideUrlLoading(view:WebView,request:WebResourceRequest):Boolean {
                    if(allowed(request.url.toString()))return false
                    Toast.makeText(this@MainActivity,"仅允许美团官方HTTPS页面",Toast.LENGTH_LONG).show();return true
                }
                @Suppress("DEPRECATION")
                override fun shouldOverrideUrlLoading(view:WebView,url:String):Boolean {
                    if(allowed(url))return false
                    Toast.makeText(this@MainActivity,"仅允许美团官方HTTPS页面",Toast.LENGTH_LONG).show();return true
                }
            }
        }
        if(WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)){
            val probe=assets.open("mtzx_network_probe.js").bufferedReader(Charsets.UTF_8).use{it.readText()}
            val dualProbe=assets.open("mtzx_dual_probe.js").bufferedReader(Charsets.UTF_8).use{it.readText()}
            WebViewCompat.addDocumentStartJavaScript(web,probe,setOf("https://*.meituan.com","https://meituan.com"))
            WebViewCompat.addDocumentStartJavaScript(web,dualProbe,setOf("https://*.meituan.com","https://meituan.com"))
        }else status.text="当前Android System WebView不支持文档开始脚本。请更新Android System WebView或Chrome后重试。"
        open.setOnClickListener{web.loadUrl("https://h5.waimai.meituan.com/");status.text="正在打开美团官方页面…"}
        lock.setOnClickListener{
            if(web.url.isNullOrBlank()||!allowed(web.url!!))status.text="请先进入美团官方店铺页面。"
            else{
                diagnosticStarted=true
                web.evaluateJavascript("window.MTZX&&window.MTZX.startDiagnostic&&window.MTZX.startDiagnostic()",null)
                status.text="已锁定当前页面，固定等待4秒。随后请正常浏览商品/切换类目，持续观察响应。"
            }
        }
        stop.setOnClickListener{web.evaluateJavascript("window.MTZX&&window.MTZX.stopDiagnostic&&window.MTZX.stopDiagnostic()",null);status.text="已停止记录。"}
        export.setOnClickListener{saveReport()}
        root.addView(title);root.addView(open);root.addView(lock);root.addView(stop);root.addView(export);root.addView(status)
        root.addView(ScrollView(this).apply{addView(details)},LinearLayout.LayoutParams(-1,170))
        root.addView(web,LinearLayout.LayoutParams(-1,0,1f));setContentView(root);exportButton=export
    }

    inner class Bridge{
        @JavascriptInterface fun onNetworkEvent(payload:String){
            runOnUiThread{
                val obj=runCatching{JSONObject(payload)}.getOrNull()?:return@runOnUiThread
                when(obj.optString("kind")){
                    "ready","start","dualReady","probeStatus"->status.text=obj.optString("message")
                    "summary"->{val arr=obj.optJSONArray("events")?:JSONArray();for(i in 0 until arr.length())events.put(arr.optJSONObject(i)?:JSONObject());diagnosticJson=buildReport();exportButton.isEnabled=true;renderSummary(obj.optString("message"))}
                    "domSnapshot"->{events.put(obj);diagnosticJson=buildReport();exportButton.isEnabled=true;renderSummary("双通道诊断运行中：已记录可见DOM候选和资源元数据。")}
                    else->{if(diagnosticStarted&&obj.has("path")){events.put(obj);diagnosticJson=buildReport();exportButton.isEnabled=true;renderSummary("正在监听页面网络响应与可见DOM变化。")}}
                }
            }
        }
    }
    private fun buildReport():String{
        return JSONObject().put("app","MTZX V5 dual diagnostic")
            .put("createdAt",SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX",Locale.US).format(Date()))
            .put("events",events)
            .put("privacy","网络通道仅记录响应结构元数据；页面通道仅记录视口内可见DOM商品文本候选及美团资源元数据。不会保存响应正文、Cookie、令牌、密码、请求头或输入框内容。分享前请检查商品文本样本。").toString(2)
    }
    private fun renderSummary(message:String){
        var parsed=0;var candidates=0;var bytes=0L;var domSnapshots=0;var domCandidates=0;var resourceHints=0;var extracted=0;var skuCount=0;var salesFieldProducts=0;val paths=linkedSetOf<String>()
        for(i in 0 until events.length()){val e=events.optJSONObject(i)?:continue
            if(e.has("path")){paths.add(e.optString("path"));if(e.optBoolean("jsonParsed"))parsed++;candidates+=e.optInt("productCandidateCount");bytes+=e.optLong("responseBytes")
                extracted+=e.optInt("extractedProductCount");salesFieldProducts+=e.optInt("salesFieldInspection")
                val products=e.optJSONArray("extractedProducts")?:JSONArray()
                for(j in 0 until products.length()){val product=products.optJSONObject(j)?:continue;skuCount+=product.optInt("skuCount")}
            }
            if(e.optString("kind")=="domSnapshot"){domSnapshots++;domCandidates+=e.optInt("visibleProductTextCandidateCount");resourceHints+=e.optInt("resourceCount")}
        }
        status.text=message
        details.text="网络响应路径数：${paths.size}\\nJSON可解析响应：${parsed} 次\\n网络商品对象线索：${candidates} 个\\n已提取商品样本：${extracted} 个\\nSKU样本数：${skuCount}\\n含销量字段候选的商品：${salesFieldProducts} 个\\nDOM快照数：${domSnapshots}\\n可见商品文本候选累计：${domCandidates}\\n资源元数据线索累计：${resourceHints}\\n响应体大小统计：${bytes} 字节\\n\\n"+paths.take(25).joinToString("\\n")
    }
    private fun saveReport(){
        if(diagnosticJson.isBlank()){Toast.makeText(this,"尚无诊断数据。",Toast.LENGTH_LONG).show();return}
        val stamp=SimpleDateFormat("yyyyMMdd_HHmmss",Locale.getDefault()).format(Date())
        val intent=Intent(Intent.ACTION_CREATE_DOCUMENT).apply{addCategory(Intent.CATEGORY_OPENABLE);type="application/json";putExtra(Intent.EXTRA_TITLE,"MTZX_network_diagnostic_$stamp.json")}
        startActivityForResult(intent,3022)
    }
    @Deprecated("Deprecated")
    override fun onActivityResult(requestCode:Int,resultCode:Int,data:Intent?){
        super.onActivityResult(requestCode,resultCode,data)
        if(requestCode==3022&&resultCode==RESULT_OK){val uri=data?.data?:return
            runCatching{contentResolver.openOutputStream(uri)?.bufferedWriter(Charsets.UTF_8)?.use{it.write(diagnosticJson)}}
                .onSuccess{Toast.makeText(this,"诊断报告已保存",Toast.LENGTH_LONG).show()}
                .onFailure{Toast.makeText(this,"保存失败：${it.message}",Toast.LENGTH_LONG).show()}
        }
    }
}