(function () {
  if (!/(^|\.)meituan\.com$/i.test(location.hostname)) return;

  const products = new Map();
  let enabled = false;
  let lockedShop = "";
  let stableTimer = null;
  let lastMutationAt = Date.now();
  let lastReportAt = 0;

  const norm = s => (s || "").replace(/\s+/g, " ").trim();
  const visible = el => {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" &&
      r.width > 70 && r.height > 24 && r.height < 520 &&
      r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };

  function currentShop() {
    const candidates = [
      document.querySelector("h1")?.innerText,
      document.querySelector("[class*=shop-name]")?.innerText,
      document.querySelector("[class*=store-name]")?.innerText,
      document.title
    ];
    for (const c of candidates) {
      const v = norm(c).replace(/[-_|｜].*$/, "")
        .replace(/美团外卖|美团闪购/g, "").trim();
      if (v && v.length <= 70 && !/首页|搜索|超市便利|分类/.test(v)) return v;
    }
    return "";
  }

  function numberOf(s) {
    const m = (s || "").match(/(\d+(?:\.\d+)?)\s*(万|千)?/);
    if (!m) return -1;
    const n = Number(m[1]);
    return m[2] === "万" ? n * 10000 : m[2] === "千" ? n * 1000 : n;
  }

  function parseProduct(raw, shop) {
    const text = (raw || "").replace(/\r/g, "\n");
    const priceMatches = [...text.matchAll(/[¥￥]\s*(\d+(?:\.\d{1,2})?)/g)];
    const sale = text.match(/(?:月售|已售|销量)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(万|千)?/);
    if (!priceMatches.length || !sale) return null;
    const salesValue = numberOf(sale[0]);
    if (!(salesValue > 0)) return null;

    const lines = text.split(/\n+/).map(norm).filter(Boolean);
    let name = "";
    for (const line of lines) {
      if (/[¥￥]\s*\d/.test(line) || /(?:月售|已售|销量)\s*[:：]?\s*\d/.test(line)) {
        const cleaned = line
          .replace(/[¥￥]\s*\d+(?:\.\d{1,2})?/g, " ")
          .replace(/(?:月售|已售|销量)\s*[:：]?\s*\d+(?:\.\d+)?\s*(?:万|千)?/g, " ")
          .replace(/\s+/g, " ").trim();
        if (cleaned.length >= 2) { name = cleaned; break; }
      } else if (line.length >= 2 && line.length <= 90 &&
        !/^(加入购物车|选规格|起送|配送|预计|评价|收藏|满减|优惠|广告|已抢|库存)/.test(line)) {
        name = line.replace(/^[\d、.·|｜]+/, "").trim();
        if (name.length >= 2) break;
      }
    }
    if (!name) name = norm(text.slice(0, priceMatches[0].index)).slice(0, 90);
    name = name.replace(/(?:月售|已售|销量).*$/, "").trim().slice(0, 90);
    if (name.length < 2 || /^(商品|推荐|热销|搜索结果)$/.test(name)) return null;

    const prices = priceMatches.map(m => Number(m[1])).filter(n => Number.isFinite(n) && n > 0);
    if (!prices.length) return null;
    return {
      shop, name, price: Math.min(...prices), priceType: "页面可见价格中的最低价（待核实原价/活动价）",
      salesText: sale[0], salesValue, raw: norm(text).slice(0, 240)
    };
  }

  function send(type, extra) {
    try { window.MTZXBridge?.onCapture(JSON.stringify(Object.assign({ type }, extra || {}))); } catch (e) {}
  }

  function visibleCategories() {
    const nodes = Array.from(document.querySelectorAll("a,button,[role=button],[class*=category],[class*=cate]"));
    const out = [];
    for (const el of nodes) {
      if (!visible(el)) continue;
      const label = norm(el.innerText || el.getAttribute("aria-label") || "");
      if (!label || label.length > 18 || label.length < 2) continue;
      if (/加入购物车|去结算|搜索|登录|首页|返回|客服|购物车/.test(label)) continue;
      if (!out.includes(label)) out.push(label);
    }
    return out.slice(0, 60);
  }

  function globalDataCandidates() {
    return Object.keys(window)
      .filter(k => /(product|goods|sku|item|category|cate|store|shop|list)/i.test(k))
      .slice(0, 80)
      .map(k => {
        const v = window[k];
        return {
          key: k,
          type: Array.isArray(v) ? "array" : (v === null ? "null" : typeof v),
          length: Array.isArray(v) ? v.length : undefined
        };
      });
  }

  function resourceSummary() {
    return performance.getEntriesByType("resource")
      .map(x => {
        try {
          const u = new URL(x.name, location.href);
          return u.origin + u.pathname;
        } catch (_) { return ""; }
      })
      .filter(Boolean)
      .filter((x, i, a) => a.indexOf(x) === i)
      .slice(-40);
  }

  function scan(reason) {
    if (!enabled || !lockedShop) return;
    const shopNow = currentShop();
    if (!shopNow || shopNow !== lockedShop) {
      enabled = false;
      clearTimeout(stableTimer);
      send("diagnostic", { status: "STOP_SHOP_CHANGED", lockedShop, currentShop: shopNow });
      return;
    }

    const nodes = Array.from(document.querySelectorAll("div,li,article,section"));
    const candidates = [];
    for (const el of nodes) {
      if (!visible(el)) continue;
      const raw = el.innerText || "";
      const text = norm(raw);
      if (text.length < 3 || text.length > 420) continue;
      if (!/[¥￥]\s*\d/.test(text) || !/(?:月售|已售|销量)/.test(text)) continue;
      const rec = parseProduct(raw, lockedShop);
      if (rec) candidates.push({ el, rec });
    }

    const compact = candidates.filter(x =>
      !candidates.some(y => y.el !== x.el && x.el.contains(y.el) &&
        y.rec.name === x.rec.name && y.rec.price === x.rec.price));
    let added = 0;
    for (const x of compact) {
      const key = lockedShop + "|" + x.rec.name;
      if (!products.has(key)) added++;
      products.set(key, x.rec);
    }

    const list = Array.from(products.values()).filter(p => p.salesValue > 0);
    const now = Date.now();
    if (now - lastReportAt > 500) {
      lastReportAt = now;
      send("productResults", {
        shop: lockedShop, total: list.length, added,
        products: list,
        diagnostic: {
          pageTitle: document.title,
          pageUrl: location.origin + location.pathname,
          categoryCandidates: visibleCategories(),
          globalDataCandidates: globalDataCandidates(),
          resourcePaths: resourceSummary(),
          note: "仅诊断当前手动锁定店铺的可见页面；未执行自动品类点击。"
        },
        reason
      });
    }
  }

  function scheduleStableScan(reason) {
    if (!enabled) return;
    clearTimeout(stableTimer);
    stableTimer = setTimeout(() => {
      if (!enabled) return;
      if (Date.now() - lastMutationAt < 3900) {
        scheduleStableScan(reason);
        return;
      }
      scan(reason + "（页面稳定4秒）");
    }, 4000);
  }

  function lockCurrentShop() {
    const shop = currentShop();
    if (!shop) {
      send("diagnostic", { status: "LOCK_FAILED", message: "未识别到店铺名称，请先进入店铺主页或商品页。" });
      return false;
    }
    lockedShop = shop;
    enabled = true;
    lastMutationAt = Date.now();
    scheduleStableScan("锁定店铺后自动诊断");
    send("diagnostic", { status: "LOCKED", lockedShop, message: "已锁定当前店铺；页面稳定4秒后读取可见商品。" });
    return true;
  }

  const observer = new MutationObserver(() => {
    lastMutationAt = Date.now();
    if (enabled) scheduleStableScan("页面变化后稳定扫描");
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });

  window.MTZX = {
    active: true,
    scan: () => scan("手动诊断"),
    lockCurrentShop,
    setEnabled: value => {
      if (!value) {
        enabled = false;
        clearTimeout(stableTimer);
        return false;
      }
      return lockCurrentShop();
    },
    isEnabled: () => enabled,
    getLockedShop: () => lockedShop,
    getProductCount: () => products.size
  };
})();