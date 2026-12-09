(function () {
  if (!/(^|\\.)meituan\\.com$/i.test(location.hostname)) return;
  const stores = new Map();
  const products = new Map();
  let enabled = true, timer = null, userGestureAt = 0, lastScrollAt = 0;
  const norm = s => (s || "").replace(/\\s+/g, " ").trim();
  const visible = el => {
    const r = el.getBoundingClientRect();
    return r.width > 70 && r.height > 24 && r.height < 520 &&
      r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  function numberOf(s) {
    const m = (s || "").match(/(\\d+(?:\\.\\d+)?)\\s*(万|千)?/);
    if (!m) return -1;
    const n = Number(m[1]);
    return m[2] === "万" ? n * 10000 : m[2] === "千" ? n * 1000 : n;
  }
  function isTargetStore(text, name) {
    const v = (text + " " + name).replace(/\\s+/g, "");
    if (/(水果店|蔬菜店|药店|餐饮|奶茶|咖啡|烟酒|鲜花|蛋糕|小吃|快餐|面馆|烘焙|服装|手机店)/.test(v)) return false;
    return /(超市|便利店|便利超市)/.test(v);
  }
  function parseStore(text) {
    const m = text.match(/(?:月售|月销量)\\s*[:：]?\\s*\\d+(?:\\.\\d+)?\\s*(?:万|千)?/);
    if (!m) return null;
    const before = text.slice(0, m.index).trim();
    const name = (before.split(/[|｜·•\\n]/)[0] || "").trim().slice(0,70);
    if (!name || !isTargetStore(text,name)) return null;
    return {name,category:"超市/便利店",monthlySales:m[0],salesValue:numberOf(m[0])};
  }
  function currentShop() {
    const candidates = [
      document.querySelector("h1")?.innerText,
      document.querySelector("main h2")?.innerText,
      document.querySelector("[class*=shop-name]")?.innerText,
      document.title
    ];
    for (const c of candidates) {
      const v=norm(c).replace(/[-_|｜].*$/,"").replace(/美团外卖|美团闪购/g,"").trim();
      if (v && v.length<=70 && !/首页|搜索|超市便利/.test(v)) return v;
    }
    return "未识别店铺";
  }
  function parseProduct(raw, shop) {
    const text=(raw||"").replace(/\\r/g,"\\n");
    const price=text.match(/[¥￥]\\s*(\\d+(?:\\.\\d{1,2})?)/);
    if (!price) return null;
    const sale=text.match(/(?:月售|已售|销量)\\s*[:：]?\\s*(\\d+(?:\\.\\d+)?)\\s*(万|千)?/);
    const lines=text.split(/\\n+/).map(norm).filter(Boolean);
    let name="";
    for (const line of lines) {
      if (/[¥￥]\\s*\\d/.test(line) || /(?:月售|已售|销量)\\s*[:：]?\\s*\\d/.test(line)) {
        const cleaned=line.replace(/[¥￥]\\s*\\d+(?:\\.\\d{1,2})?/g," ")
          .replace(/(?:月售|已售|销量)\\s*[:：]?\\s*\\d+(?:\\.\\d+)?\\s*(?:万|千)?/g," ")
          .replace(/\\s+/g," ").trim();
        if(cleaned.length>=2){name=cleaned;break;}
      } else if(line.length>=2 && line.length<=90 &&
        !/^(加入购物车|选规格|起送|配送|预计|评价|收藏|满减|优惠|广告|已抢|库存)/.test(line)) {
        name=line.replace(/^[\\d、.·|｜]+/,"").trim();
        if(name.length>=2) break;
      }
    }
    if(!name) name=norm(text.slice(0,price.index)).slice(0,90);
    name=name.replace(/(?:月售|已售|销量).*$/,"").trim().slice(0,90);
    if(name.length<2 || /^(商品|推荐|热销|搜索结果)$/.test(name)) return null;
    return {shop,name,price:Number(price[1]),salesText:sale?sale[0]:"页面未显示销量",
      salesValue:sale?numberOf(sale[0]):-1,raw:norm(text).slice(0,240)};
  }
  function send(type, extra) {
    try { window.MTZXBridge?.onCapture(JSON.stringify(Object.assign({type},extra||{}))); } catch(e) {}
  }
  function scan(reason) {
    if(!enabled) return;
    const nodes=Array.from(document.querySelectorAll("div,li,article,section"));
    const storeCandidates=[];
    const productCandidates=[];
    for(const el of nodes) {
      if(!visible(el)) continue;
      const raw=el.innerText||"", text=norm(raw);
      if(text.length<3 || text.length>420) continue;
      if(/(?:月售|月销量)/.test(text)) {
        const rec=parseStore(text);
        if(rec) storeCandidates.push({el,rec,text});
      }
      if(/[¥￥]\\s*\\d/.test(text) && /(?:月售|已售|销量)/.test(text)) {
        const rec=parseProduct(raw,currentShop());
        if(rec) productCandidates.push({el,rec,text});
      }
    }
    const compactStores=storeCandidates.filter(x =>
      !storeCandidates.some(y=>y.el!==x.el && x.el.contains(y.el) && y.rec.name===x.rec.name));
    const compactProducts=productCandidates.filter(x =>
      !productCandidates.some(y=>y.el!==x.el && x.el.contains(y.el) &&
        y.rec.name===x.rec.name && y.rec.price===x.rec.price));
    for(const x of compactStores) stores.set(x.rec.name,x.rec);
    let added=0;
    for(const x of compactProducts) {
      const key=x.rec.shop+"|"+x.rec.name+"|"+x.rec.price.toFixed(2);
      if(!products.has(key)) added++;
      products.set(key,x.rec);
    }
    const list=Array.from(products.values());
    const known=list.filter(p=>p.salesValue>=0);
    send("storeResults",{total:stores.size,top10:Array.from(stores.values()).sort((a,b)=>b.salesValue-a.salesValue).slice(0,10)});
    send("productResults",{shop:currentShop(),total:list.length,added,knownSales:known.length,
      estimatedRevenue:known.reduce((s,p)=>s+p.price*p.salesValue,0),
      products:list,reason});
  }
  function schedule(reason) { clearTimeout(timer); timer=setTimeout(()=>scan(reason),650); }
  function markGesture() { userGestureAt=Date.now(); }
  document.addEventListener("touchstart",markGesture,{passive:true,capture:true});
  document.addEventListener("touchmove",markGesture,{passive:true,capture:true});
  document.addEventListener("wheel",markGesture,{passive:true,capture:true});
  document.addEventListener("scroll",()=>{
    if(!enabled || Date.now()-userGestureAt>5000) return;
    const now=Date.now();
    if(now-lastScrollAt<180) return;
    lastScrollAt=now;
    schedule("人工滑动");
  },{passive:true,capture:true});
  document.addEventListener("touchend",()=>{if(enabled){markGesture();schedule("人工滑动结束");}},{passive:true,capture:true});
  window.MTZX={
    active:true,
    scan:()=>scan("手动读取"),
    setEnabled:value=>{enabled=!!value;return enabled;},
    isEnabled:()=>enabled,
    getStoreCount:()=>stores.size,
    getProductCount:()=>products.size
  };
  schedule("页面初始读取");
})();