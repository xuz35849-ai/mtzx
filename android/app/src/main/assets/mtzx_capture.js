(function () {
  if (!/(^|\.)meituan\.com$/i.test(location.hostname)) return;
  const stores = new Map();
  const products = new Map();
  let lastGesture = 0, timer = null;
  const norm = s => (s || "").replace(/\s+/g, " ").trim();
  function numberOf(s) {
    const m = (s || "").match(/(\d+(?:\.\d+)?)\s*(万|千)?/);
    if (!m) return -1;
    const n = Number(m[1]);
    return m[2] === "万" ? n * 10000 : m[2] === "千" ? n * 1000 : n;
  }
  function parseStore(text) {
    const m = text.match(/(?:月售|月销量)\s*[:：]?\s*\d+(?:\.\d+)?\s*(?:万|千)?/);
    if (!m) return null;
    const before = text.slice(0, m.index).trim();
    const name = (before.split(/[|｜·•]/)[0] || "").trim().slice(0, 70);
    if (!name || /^(商品|搜索|筛选|排序|推荐)$/.test(name)) return null;
    return {name, monthlySales:m[0], salesValue:numberOf(m[0]), raw:text.slice(0,220)};
  }
  function parseProduct(text, shop) {
    const sale = text.match(/(?:月售|已售|销量)\s*[:：]?\s*\d+(?:\.\d+)?\s*(?:万|千)?/);
    const price = text.match(/[¥￥]\s*(\d+(?:\.\d{1,2})?)/);
    if (!sale || !price) return null;
    let name = text.slice(0, Math.min(sale.index >= 0 ? sale.index : text.length, price.index >= 0 ? price.index : text.length)).trim();
    name = name.replace(/^[\d\s.、|｜·•]+/, "").slice(0,100);
    if (!name || name.length < 2) return null;
    return {shop, name, price:Number(price[1]), salesText:sale[0], salesValue:numberOf(sale[0]), raw:text.slice(0,240)};
  }
  function currentShop() {
    const h = norm(document.querySelector("h1")?.innerText || "");
    const title = norm(document.title || "");
    return (h || title.split(/[-_|｜]/)[0] || "未识别店铺").slice(0,70);
  }
  function emit() {
    const list = Array.from(stores.values()).sort((a,b)=>b.salesValue-a.salesValue);
    window.MTZXBridge?.onCapture(JSON.stringify({type:"storeResults",total:list.length,top10:list.slice(0,10)}));
  }
  function scan(reason) {
    const nodes = Array.from(document.querySelectorAll("div,li,article,section"));
    const storeCandidates = [], productCandidates = [];
    for (const el of nodes) {
      const r = el.getBoundingClientRect();
      if (r.width < 90 || r.height < 20 || r.height > 480 || r.bottom <= 0 || r.top >= innerHeight) continue;
      const text = norm(el.innerText);
      if (text.length < 5 || text.length > 360) continue;
      if (/(月售|月销量)/.test(text) && /(配送|分钟|评分|距离|超市|便利店|店)/.test(text)) {
        const rec = parseStore(text);
        if (rec) storeCandidates.push({el,text,rec});
      }
      if (/[¥￥]\s*\d/.test(text) && /(月售|已售|销量)/.test(text)) {
        const rec = parseProduct(text, currentShop());
        if (rec) productCandidates.push({el,text,rec});
      }
    }
    const compact = arr => arr.filter(x => !arr.some(y => y.el !== x.el && x.el.contains(y.el) && y.text === x.text));
    let storeAdded = 0;
    for (const x of compact(storeCandidates)) {
      if (!stores.has(x.rec.name)) storeAdded++;
      stores.set(x.rec.name, x.rec);
    }
    let productAdded = 0;
    for (const x of compact(productCandidates)) {
      const key = x.rec.shop + "|" + x.rec.name;
      if (!products.has(key)) productAdded++;
      products.set(key, x.rec);
    }
    emit();
    window.MTZXBridge?.onCapture(JSON.stringify({
      type:"productResults", shop:currentShop(), total:products.size, added:productAdded,
      reason, products:Array.from(products.values()).filter(p=>p.shop===currentShop()).slice(-100)
    }));
  }
  function schedule(reason) { clearTimeout(timer); timer = setTimeout(()=>scan(reason),700); }
  document.addEventListener("touchstart",()=>{lastGesture=Date.now();},{passive:true,capture:true});
  document.addEventListener("touchend",()=>{lastGesture=Date.now();schedule("人工滑动结束");},{passive:true,capture:true});
  document.addEventListener("wheel",()=>{lastGesture=Date.now();schedule("人工滚轮");},{passive:true,capture:true});
  document.addEventListener("scroll",()=>{if(Date.now()-lastGesture<4000)schedule("人工滑动");},{passive:true,capture:true});
  window.MTZX={active:true,scan:()=>scan("手动读取"),getStoreCount:()=>stores.size,getProductCount:()=>products.size};
  setTimeout(()=>scan("页面初始读取"),1800);
  setTimeout(()=>scan("页面延迟读取"),5000);
})();