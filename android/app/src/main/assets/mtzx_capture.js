(function () {
  if (!/(^|\\.)meituan\\.com$/i.test(location.hostname)) return;
  const stores = new Map();
  let lastGesture = 0, timer = null;
  const norm = s => (s || "").replace(/\\s+/g, " ").trim();

  function salesValue(s) {
    const m = (s || "").match(/(?:月售|月销量)\\s*[:：]?\\s*(\\d+(?:\\.\\d+)?)\\s*(万|千)?/);
    if (!m) return -1;
    const n = Number(m[1]);
    return m[2] === "万" ? n * 10000 : m[2] === "千" ? n * 1000 : n;
  }
  function parseStore(text) {
    const salesMatch = text.match(/(?:月售|月销量)\\s*[:：]?\\s*\\d+(?:\\.\\d+)?\\s*(?:万|千)?/);
    if (!salesMatch) return null;
    const before = text.slice(0, salesMatch.index).trim();
    const name = (before.split(/[|｜·•]/)[0] || "").trim().slice(0,70);
    if (!name || /^(商品|搜索|筛选|排序|推荐)$/.test(name)) return null;
    return {name, monthlySales:salesMatch[0], salesValue:salesValue(salesMatch[0]), raw:text.slice(0,220)};
  }
  function scan(reason) {
    const bodyText = norm(document.body?.innerText || "");
    const nodes = Array.from(document.querySelectorAll("div,li,article,section"));
    const matches = [];
    for (const el of nodes) {
      const r = el.getBoundingClientRect();
      if (r.width < 100 || r.height < 24 || r.height > 420 || r.bottom <= 0 || r.top >= innerHeight) continue;
      const text = norm(el.innerText);
      if (text.length < 8 || text.length > 320 || !/(月售|月销量)/.test(text)) continue;
      if (!/(起送|配送|分钟|评分|距离|超市|便利店|店)/.test(text)) continue;
      const rec = parseStore(text);
      if (rec) matches.push({el,text,rec});
    }
    // Keep the smallest matching visible card for each exact text.
    const chosen = matches.filter(x => !matches.some(y =>
      y.el !== x.el && x.el.contains(y.el) && y.text === x.text
    ));
    let added = 0;
    for (const x of chosen) {
      const key = x.rec.name;
      if (!stores.has(key)) added++;
      stores.set(key, x.rec);
    }
    const list = Array.from(stores.values()).sort((a,b)=>b.salesValue-a.salesValue);
    window.MTZXBridge?.onCapture(JSON.stringify({
      type:"storeResults", total:list.length, added, reason,
      bodyLength:bodyText.length, matchCount:matches.length,
      top10:list.slice(0,10), sample:bodyText.slice(0,700)
    }));
  }
  function schedule(reason) {
    clearTimeout(timer);
    timer = setTimeout(()=>scan(reason),700);
  }
  document.addEventListener("touchstart",()=>{lastGesture=Date.now();},{passive:true,capture:true});
  document.addEventListener("touchend",()=>{lastGesture=Date.now();schedule("手动滑动结束");},{passive:true,capture:true});
  document.addEventListener("wheel",()=>{lastGesture=Date.now();schedule("人工滚轮");},{passive:true,capture:true});
  document.addEventListener("scroll",()=>{if(Date.now()-lastGesture<4000)schedule("手动滑动");},{passive:true,capture:true});
  window.MTZX={active:true,getCount:()=>stores.size,scan:()=>scan("页面读取")};
  setTimeout(()=>scan("初始页面"),1800);
  setTimeout(()=>scan("延迟页面"),5000);
})();