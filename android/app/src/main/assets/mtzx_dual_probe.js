(function () {
  "use strict";
  if (window.__MTZX_DUAL_PROBE__) return;
  window.__MTZX_DUAL_PROBE__ = true;
  const state = { active:false, timer:null, observer:null, lastSignature:"", lastAt:0, snapshots:0, mutationTimer:null };
  const send = payload => { try { window.MTZXBridge && window.MTZXBridge.onNetworkEvent(JSON.stringify(payload)); } catch (_) {} };
  const visible = el => {
    if (!el || !el.getBoundingClientRect) return false;
    const r=el.getBoundingClientRect(), s=getComputedStyle(el);
    return r.width>0 && r.height>0 && r.bottom>0 && r.right>0 &&
      r.top<innerHeight && r.left<innerWidth && s.display!=="none" &&
      s.visibility!=="hidden" && Number(s.opacity)!==0;
  };
  const norm = s => (s||"").replace(/\\s+/g," ").trim().slice(0,220);
  function scan(reason) {
    if (!state.active || state.snapshots>=100) return;
    const priceRe=/(¥|￥|\\b\\d+(?:\\.\\d{1,2})?\\s*元)/;
    const salesRe=/(月售|已售|销量|售出|人付款|已拼)/;
    const candidates=[];
    const seen=new Set();
    const nodes=document.querySelectorAll("body *");
    for(let i=0;i<nodes.length && i<9000;i++){
      const el=nodes[i]; if(!visible(el)) continue;
      const txt=norm(el.innerText || el.textContent || "");
      if(txt.length<5 || txt.length>220 || !priceRe.test(txt)) continue;
      const r=el.getBoundingClientRect();
      const key=txt+"|"+Math.round(r.top/8);
      if(seen.has(key)) continue;
      seen.add(key);
      candidates.push({text:txt, hasSales:salesRe.test(txt), tag:(el.tagName||"").toLowerCase(),
        classHint:String(el.className||"").slice(0,90), top:Math.round(r.top), left:Math.round(r.left)});
      if(candidates.length>=30) break;
    }
    const resources=[];
    try {
      performance.getEntriesByType("resource").slice(-250).forEach(e=>{
        try {
          const u=new URL(e.name,location.href), h=u.hostname.toLowerCase();
          if(h==="meituan.com"||h.endsWith(".meituan.com")||h==="meituan.net"||h.endsWith(".meituan.net")){
            resources.push({path:u.origin+u.pathname,initiatorType:e.initiatorType||"",
              transferSize:Number(e.transferSize)||0,durationMs:Math.round(e.duration||0)});
          }
        } catch(_){}
      });
    } catch(_){}
    const signature=candidates.map(x=>x.text).join("|")+"#"+resources.length;
    if(signature===state.lastSignature && Date.now()-state.lastAt<5000) return;
    state.lastSignature=signature; state.lastAt=Date.now(); state.snapshots++;
    send({kind:"domSnapshot",reason,at:new Date().toISOString(),
      pageHost:location.hostname, pagePath:location.pathname,
      visibleProductTextCandidateCount:candidates.length,
      candidates:candidates.slice(0,20),resourceCount:resources.length,
      resources:resources.slice(-80),scrollY:Math.round(scrollY),
      documentHeight:Math.round(document.documentElement.scrollHeight||0)});
  }
  function activate(){
    state.active=true;
    scan("start");
    if(state.timer) clearInterval(state.timer);
    state.timer=setInterval(()=>scan("periodic"),2500);
    if(!state.observer && document.documentElement){
      state.observer=new MutationObserver(()=>{ if(state.mutationTimer) clearTimeout(state.mutationTimer); state.mutationTimer=setTimeout(()=>scan("mutation"),450); });
      state.observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true});
    }
    addEventListener("scroll",()=>scan("scroll"),{passive:true});
  }
  function deactivate(){
    state.active=false;
    if(state.timer) clearInterval(state.timer);
    state.timer=null;
  }
  const install=()=>{
    window.MTZX=window.MTZX||{};
    const originalStart=window.MTZX.startDiagnostic;
    if(typeof originalStart==="function" && !window.MTZX.__dualWrapped){
      window.MTZX.__dualWrapped=true;
      window.MTZX.startDiagnostic=function(){ originalStart.apply(this,arguments); setTimeout(activate,4100); };
      const originalStop=window.MTZX.stopDiagnostic;
      window.MTZX.stopDiagnostic=function(){ deactivate(); if(typeof originalStop==="function") originalStop.apply(this,arguments); };
    }
  };
  const timer=setInterval(()=>{install();if(window.MTZX&&window.MTZX.__dualWrapped)clearInterval(timer);},50);
  send({kind:"dualReady",message:"DOM可见内容与资源元数据诊断已安装；不读取响应正文、不读取隐藏节点。"});
})();