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
    const out = { jsonParsed:false, objectCount:0, productCandidateCount:0, candidateKeys:[] };
    if (!text || text.length > state.maxBody) return out;
    const looksJson = /json/i.test(contentType || "") || /^[\s]*[\[{]/.test(text);
    if (!looksJson) return out;
    let root; try { root = JSON.parse(text); out.jsonParsed = true; } catch (_) { return out; }
    const keySet = new Set(), stack = [root]; let visited = 0;
    while (stack.length && visited < 12000) {
      const v = stack.pop(); visited++;
      if (!v || typeof v !== "object") continue;
      if (Array.isArray(v)) { for (let i=0;i<Math.min(v.length,1000);i++) stack.push(v[i]); continue; }
      out.objectCount++;
      const keys = Object.keys(v); keys.forEach(k => { if (keySet.size < 80) keySet.add(k); });
      const lower = keys.map(k=>k.toLowerCase());
      const hasName = lower.some(k=>/(name|title|goodsname|productname)/.test(k));
      const hasPrice = lower.some(k=>/(price|saleprice|originprice)/.test(k));
      const hasSales = lower.some(k=>/(sales|monthlysales|monthlysale|sold|sellcount)/.test(k));
      if (hasName && (hasPrice || hasSales)) out.productCandidateCount++;
      for (const k of keys) { const x=v[k]; if (x && typeof x==="object" && stack.length<12000) stack.push(x); }
    }
    out.candidateKeys = Array.from(keySet).filter(k=>/(goods|product|sku|name|title|price|sales|sold|category|spu)/i.test(k)).slice(0,40);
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
    const meta = inspect(body || "", type || "");
    emit({ path:cleanUrl(url), status:Number(status)||0, resourceType:type||"",
      responseBytes:Number(size)||0, jsonParsed:meta.jsonParsed, objectCount:meta.objectCount,
      productCandidateCount:meta.productCandidateCount, candidateKeys:meta.candidateKeys,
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
    XHR.prototype.open = function(method, url) { this.__mtzxUrl = url; return originalOpen.apply(this, arguments); };
    XHR.prototype.send = function() {
      this.addEventListener("load", function() {
        try {
          if (!firstParty(this.__mtzxUrl || this.responseURL)) return;
          let body = "";
          if (typeof this.responseText === "string") body = this.responseText;
          const type = this.getResponseHeader("content-type") || "";
          record(this.__mtzxUrl || this.responseURL, this.status, type, body, body.length);
        } catch (_) { record(this.__mtzxUrl || this.responseURL,this.status,"", "",0); }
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
  window.MTZX.stopDiagnostic = function() { state.active=false; };
  try { window.MTZXBridge.onNetworkEvent(JSON.stringify({kind:"ready",message:"网页网络诊断已在文档脚本阶段安装。"})); } catch (_) {}
})();