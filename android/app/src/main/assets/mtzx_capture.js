(function () {
  "use strict";
  if (!/(^|\.)meituan\.com$/i.test(location.hostname)) return;

  const state = {
    active: false, lockedShop: "", lockUrl: "", stableTimer: 0,
    categoryIndex: 0, categories: [], seenCategories: new Set(), products: new Map(),
    startedAt: 0, stableSince: 0, phase: "idle", pageCount: 0, errors: []
  };
  const clean = s => String(s || "").replace(/\s+/g, " ").trim();
  const visible = el => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect(), st = getComputedStyle(el);
    return st.display !== "none" && st.visibility !== "hidden" && r.width > 4 &&
      r.height > 4 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  const send = (type, data={}) => {
    try { window.MTZXBridge?.onCapture(JSON.stringify({type, ...data})); } catch (_) {}
  };
  const shopName = () => {
    const candidates = [
      document.querySelector("h1")?.innerText,
      document.querySelector('[class*="shop-name"]')?.innerText,
      document.querySelector('[class*="store-name"]')?.innerText,
      document.querySelector('[class*="merchant-name"]')?.innerText,
      document.title
    ].map(clean).filter(Boolean);
    return candidates.find(x => x.length >= 2 && x.length <= 70 &&
      !/(美团|外卖|闪购|首页|搜索|超市便利|商品分类)/.test(x)) || "";
  };
  const normalizedShop = s => clean(s).replace(/[·•\s_\-]/g, "").toLowerCase();
  const sameShop = () => {
    const current = shopName();
    if (!current) return false;
    const a = normalizedShop(current), b = normalizedShop(state.lockedShop);
    return a === b || (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a)));
  };
  const parseCount = s => {
    const m = String(s || "").match(/(\d+(?:\.\d+)?)\s*(万|千)?/);
    if (!m) return null;
    return Number(m[1]) * (m[2] === "万" ? 10000 : m[2] === "千" ? 1000 : 1);
  };
  const parseSales = text => {
    const m = String(text || "").match(/(?:月售|已售|销量)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(万|千)?/);
    return m ? {value: parseCount(m[0]), label: m[0], status: "visible"} :
      {value: null, label: "", status: "unknown_needs_verification"};
  };
  const parsePrice = text => {
    const m = String(text || "").match(/[¥￥]\s*(\d+(?:\.\d{1,2})?)/);
    return m ? Number(m[1]) : null;
  };
  const categoryElements = () => {
    const selectors = [
      '[role="tab"]', '[role="tablist"] button', '[class*="category"] button',
      '[class*="category"] a', '[class*="catalog"] button', '[class*="catalog"] a',
      'nav button', 'nav a'
    ];
    const all = Array.from(document.querySelectorAll(selectors.join(",")));
    const candidates = all.filter(el => visible(el) && clean(el.innerText || el.getAttribute("aria-label")).length <= 24 &&
      clean(el.innerText || el.getAttribute("aria-label")).length >= 1 &&
      !/(购物车|结算|加入|搜索|返回|首页|店铺|评价|详情|客服|收藏|分享)/.test(clean(el.innerText)));
    const unique = [];
    for (const el of candidates) {
      const label = clean(el.innerText || el.getAttribute("aria-label"));
      if (!unique.some(x => x.label === label && x.el.getBoundingClientRect().top === el.getBoundingClientRect().top)) {
        unique.push({el, label});
      }
    }
    return unique.slice(0, 80);
  };
  const productCardCandidates = () => {
    const selectors = 'li,article,[class*="product"],[class*="goods"],[class*="sku"],[class*="item"]';
    const nodes = Array.from(document.querySelectorAll(selectors));
    return nodes.filter(el => {
      if (!visible(el)) return false;
      const t = clean(el.innerText);
      return t.length >= 3 && t.length <= 500 && /[¥￥]\s*\d/.test(t);
    }).filter(el => !nodes.some(parent => parent !== el && parent.contains(el) &&
      clean(parent.innerText).length <= 500 && /[¥￥]\s*\d/.test(clean(parent.innerText)) &&
      parent.querySelectorAll(selectors).length > 0));
  };
  const parseCard = el => {
    const raw = (el.innerText || "").trim();
    const lines = raw.split(/\n+/).map(clean).filter(Boolean);
    const price = parsePrice(raw);
    const sales = parseSales(raw);
    const nameLine = lines.find(line => !/[¥￥]\s*\d/.test(line) &&
      !/(月售|已售|销量|加入购物车|选规格|配送|起送|优惠|满减|广告)/.test(line) &&
      line.length >= 2 && line.length <= 100);
    const name = nameLine || "";
    if (!name || price === null) return null;
    const zero = sales.status === "visible" && sales.value === 0;
    return {
      shop: state.lockedShop, name, spec: "", visiblePrice: price,
      priceType: "page_displayed_price_unverified",
      salesValue: sales.value, salesLabel: sales.label, salesStatus: sales.status,
      category: state.currentCategory || "未识别类目",
      capturedAt: new Date().toISOString(), evidenceText: clean(raw).slice(0, 400),
      excludedZeroSales: zero
    };
  };
  const snapshot = () => {
    if (!sameShop()) {
      stop("检测到店铺身份变化，已停止，未继续访问其他店铺。");
      return;
    }
    state.pageCount++;
    const cards = productCardCandidates();
    let added = 0, excludedZero = 0, unknown = 0;
    for (const el of cards) {
      const p = parseCard(el);
      if (!p) continue;
      if (p.excludedZeroSales) { excludedZero++; continue; }
      if (p.salesStatus !== "visible") unknown++;
      const key = [p.shop, p.name, p.spec, p.category].join("|");
      if (!state.products.has(key)) added++;
      state.products.set(key, p);
    }
    send("progress", {
      shop: state.lockedShop, category: state.currentCategory || "未识别类目",
      pageCount: state.pageCount, productCount: state.products.size, added,
      excludedZero, unknown, phase: state.phase
    });
  };
  const report = () => {
    const all = Array.from(state.products.values());
    const bySales = all.filter(p => p.salesStatus === "visible" && p.salesValue > 0)
      .sort((a,b) => b.salesValue - a.salesValue).slice(0,50);
    const byRevenue = all.filter(p => p.salesStatus === "visible" && p.salesValue > 0 && p.visiblePrice !== null)
      .map(p => ({...p, estimatedRevenue: p.visiblePrice * p.salesValue}))
      .sort((a,b) => b.estimatedRevenue - a.estimatedRevenue).slice(0,50);
    send("complete", {
      shop: state.lockedShop, startedAt: new Date(state.startedAt).toISOString(),
      completedAt: new Date().toISOString(), categoryCount: state.categories.length,
      completedCategories: Array.from(state.seenCategories), pageCount: state.pageCount,
      products: all, salesTop50: bySales, estimatedRevenueTop50: byRevenue,
      note: "销售额仅为页面显示价格×页面显示销量的估算值；价格类型未经确认，不代表实际成交额。销量缺失商品保留为待核实，不进入排名。"
    });
    state.phase = "complete";
    state.active = false;
  };
  const waitStable = (next, reason, delay=1000) => {
    if (!state.active) return;
    state.phase = "waiting";
    send("status", {message: reason, shop: state.lockedShop});
    clearTimeout(state.stableTimer);
    state.stableTimer = setTimeout(() => {
      if (!state.active) return;
      if (!sameShop()) return stop("店铺身份不匹配，停止采集。");
      state.phase = "scanning";
      next();
    }, delay);
  };
  const scrollTarget = () => {
    const nodes = [document.scrollingElement, ...document.querySelectorAll("div,ul,section,main")].filter(Boolean);
    return nodes.filter(el => {
      const r=el.getBoundingClientRect(), st=getComputedStyle(el);
      return r.width>100 && r.height>120 && r.bottom>0 && r.top<innerHeight &&
        el.scrollHeight>el.clientHeight+80 && /(auto|scroll)/.test(st.overflowY);
    }).sort((a,b)=>(b.clientHeight*b.scrollHeight)-(a.clientHeight*a.scrollHeight))[0] || document.scrollingElement || document.documentElement;
  };
  const scanCurrentCategory = () => {
    if (!state.active) return;
    if (!sameShop()) return stop("检测到店铺身份变化，已停止。");
    const target=scrollTarget();
    let stagnant=0, steps=0, lastTop=-1;
    const tick=()=>{
      if (!state.active) return;
      if (!sameShop()) return stop("检测到店铺身份变化，已停止。");
      snapshot();
      const before=target.scrollTop;
      const max=Math.max(0,target.scrollHeight-target.clientHeight);
      if (before>=max-4 || before===lastTop) stagnant++; else stagnant=0;
      if (stagnant>=2 || steps>=100) {
        send("status",{message:"当前类目滑动采集结束，准备下一个类目。",shop:state.lockedShop});
        return advanceCategory();
      }
      lastTop=before;
      target.scrollTo({top:Math.min(max,before+Math.max(300,Math.floor(target.clientHeight*0.75))),behavior:"auto"});
      steps++;
      setTimeout(tick,650);
    };
    target.scrollTop=0;
    setTimeout(tick,350);
  };
  const advanceCategory = () => {
    if (!state.active) return;
    if (!sameShop()) return stop("检测到店铺身份变化，已停止。");
    const label = state.categories[state.categoryIndex++];
    if (!label) return report();
    if (state.seenCategories.has(label)) return advanceCategory();
    state.currentCategory = label;
    state.seenCategories.add(label);
    const current = categoryElements().find(x => x.label === label);
    if (!current || !document.documentElement.contains(current.el)) {
      state.errors.push("类目控件未能重新定位：" + label);
      send("status", {message: "类目控件未能重新定位，跳过：" + label});
      return advanceCategory();
    }
    state.phase = "switching_category";
    send("status", {message: "切换店内类目：" + label, shop: state.lockedShop});
    try {
      current.el.click();
      waitStable(scanCurrentCategory, "类目已切换，准备扫描并自动滑动商品列表。", 1200);
    } catch (e) {
      state.errors.push("类目点击失败：" + label);
      send("status", {message: "类目点击失败，跳过：" + label});
      advanceCategory();
    }
  };
  const stop = message => {
    state.active = false; state.phase = "stopped";
    clearTimeout(state.stableTimer);
    send("stopped", {message, shop: state.lockedShop, productCount: state.products.size});
  };
  const start = () => {
    if (state.active) return;
    const name = shopName();
    if (!name) return send("error", {message:"无法从当前页面可靠识别店铺名称。请进入店铺首页后再启动。"});
    state.active = true; state.lockedShop = name; state.lockUrl = location.origin;
    state.startedAt = Date.now(); state.products.clear(); state.seenCategories.clear();
    state.pageCount = 0; state.categoryIndex = 0; state.errors = [];
    state.categories = categoryElements().map(x => x.label); state.phase = "locked";
    send("locked", {shop:name, categoryCandidates:state.categories});
    send("status", {message:"店铺已锁定，固定等待4秒后开始自动采集。",shop:name});
    waitStable(() => {
      if (state.categories.length) advanceCategory();
      else scanCurrentCategory();
    }, "等待4秒后启动采集", 4000);
  };
  window.MTZX = {start, stop:()=>stop("用户手动停止"), status:()=>({phase:state.phase,shop:state.lockedShop,products:state.products.size})};
  send("ready", {message:"MTZX V3已就绪。请人工进入目标店铺，再点击锁定并采集。"});
})();