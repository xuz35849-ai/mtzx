(function () {
  if (!/(^|\\.)meituan\\.com$/i.test(location.hostname)) return;
  const stores = new Map();
  const products = new Map();
  let lastGesture = 0, timer = null;
  const norm = s => (s || "").replace(/\\s+/g, " ").trim();

  function numberOf(s) {
    const m = (s || "").match(/(\\d+(?:\\.\\d+)?)\\s*(万|千)?/);
    if (!m) return -1;
    const n = Number(m[1]);
    return m[2] === "万" ? n * 10000 : m[2] === "千" ? n * 1000 : n;
  }

  function isTargetStore(text, name) {
    const value = (text + " " + name).replace(/\\s+/g, "");
    if (/(水果店|蔬菜店|药店|餐饮|奶茶|咖啡|烟酒|鲜花|蛋糕|小吃|快餐|面馆|烘焙|服装|手机店)/.test(value)) return false;
    return /(超市|便利店|便利超市)/.test(value);
  }

  function parseStore(text) {
    const m = text.match(/(?:月售|月销量)\\s*[:：]?\\s*\\d+(?:\\.\\d+)?\\s*(?:万|千)?/);
    if (!m) return null;
    const before = text.slice(0, m.index).trim();
    const name = (before.split(/[|｜·•\\n]/)[0] || "").trim().slice(0, 70);
    if (!name || /^(商品|搜索|筛选|排序|推荐)$/.test(name)) return null;
    if (!isTargetStore(text, name)) return null;
    return {name, category:"超市/便利店", monthlySales:m[0], salesValue:numberOf(m[0]), raw:text.slice(0,220)};
  }

  function parseProduct(raw, shop) {
    const text = (raw || "").replace(/\\r/g, "\\n");
    const price = text.match(/[¥￥]\\s*(\\d+(?:\\.\\d{1,2})?)/);
    if (!price) return null;
    const sale = text.match(/(?:月售|已售|销量)\\s*[:：]?\\s*(\\d+(?:\\.\\d+)?)\\s*(万|千)?/);
    const lines = text.split(/\\n+/).map(norm).filter(Boolean);
    const ignored = /^(¥|￥|月售|已售|销量|起送|配送|预计|评价|收藏|加入购物车|选规格|已抢|库存|剩余|满减|优惠|广告)/;
    let name = "";
    for (const line of lines) {
      if (ignored.test(line)) continue;
      if (/[¥￥]\\s*\\d/.test(line) || /(?:月售|已售|销量)\\s*[:：]?\\s*\\d/.test(line)) {
        const cleaned = line
          .replace(/[¥￥]\\s*\\d+(?:\\.\\d{1,2})?/g, " ")
          .replace(/(?:月售|已售|销量)\\s*[:：]?\\s*\\d+(?:\\.\\d+)?\\s*(?:万|千)?/g, " ")
          .replace(/\\s+/g, " ").trim();
        if (cleaned.length >= 2) { name = cleaned; break; }
        continue;
      }
      if (line.length >= 2 && line.length <= 100 && !ignored.test(line)) {
        name = line.replace(/^[\\d、.·|｜]+/, "").trim();
        if (name.length >= 2) break;
      }
    }
    if (!name) {
      const end = Math.min(price.index, sale ? sale.index : text.length);
      name = norm(text.slice(0, end)).replace(/^[\\d、.·|｜]+/, "").slice(0,100);
    }
    name = name.replace(/(?:月售|已售|销量).*$/,"").trim().slice(0,100);
    if (!name || name.length < 2 || /^(商品|推荐|热销|搜索结果)$/.test(name)) return null;
    const salesValue = sale ? numberOf(sale[0]) : -1;
    return {
      shop, name, price:Number(price[1]),
      salesText:sale ? sale[0] : "页面未显示销量",
      salesValue, raw:norm(text).slice(0,260)
    };
  }

  function currentShop() {
    const candidates = [
      document.querySelector("h1")?.innerText,
      document.querySelector("main h2")?.innerText,
      document.querySelector("[class*=shop-name]")?.innerText,
      document.title
    ];
    for (const candidate of candidates) {
      const value = norm(candidate).replace(/[-_|｜].*$/, "").replace(/美团外卖|美团闪购/g, "").trim();
      if (value && value.length <= 70 && !/首页|搜索|超市便利/.test(value)) return value;
    }
    return "未识别店铺";
  }

  function emit() {
    const list = Array.from(stores.values()).sort((a,b)=>b.salesValue-a.salesValue);
    window.MTZXBridge?.onCapture(JSON.stringify({type:"storeResults",total:list.length,top10:list}));
  }

  function scan(reason) {
    const nodes = Array.from(document.querySelectorAll("div,li,article,section"));
    const storeCandidates = [], productCandidates = [];
    for (const el of nodes) {
      const r = el.getBoundingClientRect();
      if (r.width < 70 || r.height < 18 || r.height > 560 || r.bottom <= 0 || r.top >= innerHeight) continue;
      const raw = el.innerText || "";
      const text = norm(raw);
      if (text.length < 3 || text.length > 520) continue;
      if (/(月售|月销量)/.test(text)) {
        const rec = parseStore(text);
        if (rec) storeCandidates.push({el,text,rec});
      }
      if (/[¥￥]\\s*\\d/.test(text)) {
        const rec = parseProduct(raw, currentShop());
        if (rec) productCandidates.push({el,text,rec});
      }
    }

    const compactStores = storeCandidates.filter(x =>
      !storeCandidates.some(y => y.el !== x.el && x.el.contains(y.el) && y.rec.name === x.rec.name)
    );
    const compactProducts = productCandidates.filter(x =>
      !productCandidates.some(y => y.el !== x.el && x.el.contains(y.el) &&
        y.rec.name === x.rec.name && y.rec.price === x.rec.price)
    );

    for (const x of compactStores) stores.set(x.rec.name, x.rec);
    let productAdded = 0;
    for (const x of compactProducts) {
      const key = x.rec.shop + "|" + x.rec.name;
      if (!products.has(key)) productAdded++;
      products.set(key, x.rec);
    }

    emit();
    window.MTZXBridge?.onCapture(JSON.stringify({
      type:"productResults", shop:currentShop(), total:products.size, added:productAdded,
      reason, products:Array.from(products.values())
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