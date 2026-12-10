(function () {
  "use strict";
  if (window.__MTZX_NET_PROBE__) return;
  window.__MTZX_NET_PROBE__ = true;
  const state = { active:false, events:[], sent:0, startedAt:0, maxEvents:300, maxBody:1500000 };
  const cleanUrl = raw => {
    try { const u = new URL(raw, location.href); return u.origin + u.pathname; }
    catch (_) { return ""; }
  };
  const firstParty = raw => {
    try { const h = new URL(raw, location.href).hostname.toLowerCase();
      return h === "meituan.com" || h.endsWith(".meituan.com") || h === "meituan.net" || h.endsWith(".meituan.net");
    } catch (_) { return false; }
  };
  const inspect = (text, contentType) => {
    const out = { jsonParsed:false, objectCount:0, productCandidateCount:0, candidateKeys:[], products:[] };
    if (!text || text.length > state.maxBody) return out;
    const looksJson = /json/i.test(contentType || "") || /^[\s]*[\[{]/.test(text);
    if (!looksJson) return out;
    let root; try { root = JSON.parse(text); out.jsonParsed = true; } catch (_) { return out; }
    const keySet = new Set(), stack = [root], visitedObjects = new Set(); let visited = 0;
    const safePrimitive = v => (typeof v === "string" || typeof v === "number" || typeof v === "boolean") && String(v).length <= 180;
    const pick = (obj, re) => {
      const result = {};
      for (const [k,v] of Object.entries(obj || {})) {
        if (re.test(k) && safePrimitive(v)) result[k] = v;
      }
      return result;
    };
    while (stack.length && visited < 16000) {
      const v = stack.pop(); visited++;
      if (!v || typeof v !== "object" || visitedObjects.has(v)) continue;
      visitedObjects.add(v);
      if (Array.isArray(v)) { for (let i=0;i<Math.min(v.length,1500);i++) stack.push(v[i]); continue; }
      out.objectCount++;
      const keys = Object.keys(v); keys.forEach(k => { if (keySet.size < 120) keySet.add(k); });
      const lower = keys.map(k=>k.toLowerCase());
      const hasName = lower.some(k=>/(^name$|title|goodsname|productname)/.test(k));
      const hasPrice = lower.some(k=>/(price|min_price|saleprice|originprice)/.test(k));
      const hasId = lower.some(k=>/(cspu_id|spu_id|product_id|goods_id)/.test(k));
      if (hasName && (hasPrice || hasId)) {
        out.productCandidateCount++;
        if (out.products.length < 300) {
          const product = pick(v, /^(cspu_id|spu_id|product_id|goods_id|name|title|min_price|member_price|unify_price|cspu_sold_out|cspu_type|sku_label|standardCategorys|category_name|category_id)$/i);
          const sales = pick(v, /(sale|sold|sales|sell|volume|month|monthly|销量|月售|已售|售出)/i);
          if (Object.keys(sales).length) product.salesFieldCandidates = sales;
          const skuArray = Object.entries(v).find(([k,val]) => /^(skus|sku_list|skuList)$/i.test(k) && Array.isArray(val));
          if (skuArray) {
            product.skuCount = skuArray[1].length;
            product.skus = skuArray[1].slice(0,80).map(sku => {
              if (!sku || typeof sku !== "object" || Array.isArray(sku)) return null;
              const item = pick(sku, /(sku.?id|spec|name|title|price|stock|sold|sale|sales|sell|volume|month|数量|销量|月售|已售)/i);
              const sf = pick(sku, /(sale|sold|sales|sell|volume|month|销量|月售|已售|售出)/i);
              if (Object.keys(sf).length) item.salesFieldCandidates = sf;
              return item;
            }).filter(Boolean);
          }
          out.products.push(product);
        }
      }
      for (const k of keys) {
        const x=v[k];
        if (x && typeof x === "object" && stack.length < 16000) stack.push(x);
      }
    }
    out.candidateKeys = Array.from(keySet).filter(k=>/(goods|product|sku|name|title|price|sales|sold|category|spu|volume|month)/i.test(k)).slice(0,80);
    return out;
  };
  const emit = e => {
    state.events.push(e);
    if (state.events.length > state.maxEvents) state.events.shift();
    if (state.active) send(e);
  };
  const send = e => {
    try { window.MTZXBridge && window.MTZXBridge.onNetworkEvent(JSON.stringify(e)); } catch (_) {}
  };
  const record = (url, status, type, body, size) => {
    if (!firstParty(url)) return;
    const isProductRender = cleanUrl(url).toLowerCase().includes("/quickbuy/v1/poi/product/smooth/render");
    const meta = isProductRender ? inspect(body || "", type || "") :
      { jsonParsed:false, objectCount:0, productCandidateCount:0, candidateKeys:[], products:[] };
    emit({ path:cleanUrl(url), status:Number(status)||0, resourceType:type||"",
      responseBytes:Number(size)||0, jsonParsed:meta.jsonParsed, objectCount:meta.objectCount,
      productCandidateCount:meta.productCandidateCount, candidateKeys:meta.candidateKeys,
      extractedProducts: isProductRender ? meta.products : undefined,
      extractedProductCount: isProductRender ? meta.products.length : 0,
      salesFieldInspection: isProductRender ? meta.products.filter(p=>p.salesFieldCandidates || (p.skus||[]).some(s=>s.salesFieldCandidates)).length : 0,
      capturedAt:new Date().toISOString() });
  };
  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function () {
      const args = arguments, url = args[0] && (args[0].url || args[0]);
      const promise = originalFetch.apply(this, args);
      return promise.then(response => {
        try {
          if (firstParty(url || response.url)) {
            const clone = response.clone();
            clone.text().then(body => record(url || response.url, response.status,
              response.headers.get("content-type") || "", body, body.length)).catch(()=>record(url||response.url,response.status,"", "",0));
          }
        } catch (_) {}
        return response;
      });
    };
  }
  const XHR = window.XMLHttpRequest;
  if (XHR && XHR.prototype) {
    const originalOpen = XHR.prototype.open, originalSend = XHR.prototype.send;
    XHR.prototype.open = function(method, url) {
      this.__mtzxUrl = url;
      this.__mtzxMethod = method;
      return originalOpen.apply(this, arguments);
    };
    XHR.prototype.send = function() {
      const xhr = this;
      const target = cleanUrl(xhr.__mtzxUrl || "").toLowerCase().includes("/quickbuy/v1/poi/product/smooth/render");
      if (target) emit({kind:"xhrProbe",stage:"send",path:cleanUrl(xhr.__mtzxUrl),
        responseType:xhr.responseType||"",message:"已观察到商品接口XHR发送。",capturedAt:new Date().toISOString()});
      xhr.addEventListener("loadend", function() {
        const url = xhr.__mtzxUrl || xhr.responseURL;
        if (!firstParty(url)) return;
        const type = (()=>{try{return xhr.getResponseHeader("content-type")||"";}catch(_){return "";}})();
        const responseType = xhr.responseType || "";
        const finish = (body, method) => {
          if (target) emit({kind:"xhrProbe",stage:"loadend",path:cleanUrl(url),
            httpStatus:Number(xhr.status)||0,responseType,contentType:type,
            bodyLength:(body||"").length,extractionMethod:method,
            message:"商品接口XHR已结束，正在解析可读取的响应内容。",capturedAt:new Date().toISOString()});
          record(url, xhr.status, type, body || "", (body||"").length);
        };
        try {
          if (responseType === "json") {
            const value = xhr.response;
            const body = value == null ? "" : JSON.stringify(value);
            finish(body, "json-response");
          } else if (responseType === "blob") {
            const blob = xhr.response;
            if (blob && blob.size <= state.maxBody && typeof blob.text === "function") {
              blob.text().then(body=>finish(body,"blob-text")).catch(()=>finish("","blob-read-failed"));
            } else finish("","blob-too-large-or-unavailable");
          } else if (responseType === "arraybuffer") {
            const value = xhr.response;
            if (value && value.byteLength <= state.maxBody) {
              finish(new TextDecoder("utf-8").decode(value),"arraybuffer-utf8");
            } else finish("","arraybuffer-too-large-or-unavailable");
          } else {
            let body = "";
            try { body = typeof xhr.responseText === "string" ? xhr.responseText : ""; } catch (_) {}
            if (!body && typeof xhr.response === "string") body = xhr.response;
            finish(body, body ? "response-text" : "empty-or-inaccessible");
          }
        } catch (error) {
          if (target) emit({kind:"xhrProbe",stage:"read-error",path:cleanUrl(url),
            responseType,message:"读取商品接口响应失败："+String(error&&error.name||"unknown"),
            capturedAt:new Date().toISOString()});
          record(url, xhr.status, type, "", 0);
        }
      }, { once:true });
      return originalSend.apply(this, arguments);
    };
  }
  window.MTZX = window.MTZX || {};
  window.MTZX.startDiagnostic = function() {
    if (state.active) return;
    state.active = true; state.startedAt = Date.now();
    try { window.MTZXBridge.onNetworkEvent(JSON.stringify({kind:"start",message:"已锁定页面，固定等待4秒后汇总网络诊断。"})); } catch (_) {}
    setTimeout(function() {
      try {
        window.MTZXBridge.onNetworkEvent(JSON.stringify({kind:"summary",total:state.events.length,
          events:state.events.slice(-100),message:"4秒诊断窗口已开始。请在美团页面正常浏览/切换类目，诊断会继续记录后续响应。"}));
      } catch (_) {}
    }, 4000);
  };
  // V5.2: independent Resource Timing fallback for requests missed by fetch/XHR hooks.
  const timingSeen = new Set();
  let timingPoll = null;
  const scanResourceTiming = () => {
    if (!state.active) return;
    let entries = [];
    try { entries = performance.getEntriesByType("resource"); } catch (_) {}
    for (const entry of entries.slice(-800)) {
      if (!/\/quickbuy\/v1\/poi\/product\/smooth\/render/i.test(cleanUrl(entry.name))) continue;
      const key = entry.name + "|" + entry.startTime;
      if (timingSeen.has(key)) continue;
      timingSeen.add(key);
      emit({kind:"resourceTiming", path:cleanUrl(entry.name), status:0,
        resourceType:"performance-resource", responseBytes:Number(entry.transferSize)||0,
        durationMs:Math.round(entry.duration||0), initiatorType:entry.initiatorType||"",
        note:"浏览器资源计时命中商品接口；此记录不含响应正文和HTTP状态。",
        capturedAt:new Date().toISOString()});
    }
  };
  const hookStatus = {
    kind:"probeStatus", fetchHookInstalled:typeof window.fetch==="function",
    xhrHookInstalled:!!(window.XMLHttpRequest && window.XMLHttpRequest.prototype),
    resourceTimingAvailable:!!(window.performance && performance.getEntriesByType),
    pageHost:location.hostname, pagePath:location.pathname,
    message:"网络监听已安装；等待用户手动浏览店内商品以触发商品接口。"
  };
  try { window.MTZXBridge && window.MTZXBridge.onNetworkEvent(JSON.stringify(hookStatus)); } catch (_) {}
  if (typeof PerformanceObserver === "function") {
    try {
      const observer = new PerformanceObserver(() => scanResourceTiming());
      observer.observe({type:"resource", buffered:true});
    } catch (_) {}
  }
  timingPoll = setInterval(scanResourceTiming, 1200);
  window.MTZX.stopDiagnostic = function() {
    state.active=false;
    if (timingPoll) clearInterval(timingPoll);
    timingPoll=null;
  };
  try { window.MTZXBridge.onNetworkEvent(JSON.stringify({kind:"ready",message:"网页网络诊断已在文档脚本阶段安装。"})); } catch (_) {}
})();