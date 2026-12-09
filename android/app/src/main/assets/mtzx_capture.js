(function () {
  if (!/(\.|^)meituan\.com$/i.test(location.hostname)) {
    window.MTZX = { startScan: function () { alert("请先打开美团官方页面"); } };
    return;
  }
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const seen = new Set();
  let running = false;
  function visible(el) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden" && r.bottom > 0 && r.top < innerHeight;
  }
  function extract() {
    const found = [];
    for (const el of Array.from(document.querySelectorAll("div,li,article,section"))) {
      if (!visible(el)) continue;
      const text = (el.innerText || "").replace(/\s+/g, " ").trim();
      if (text.length < 5 || text.length > 500 || !/(¥|￥|元)/.test(text) || !/(月售|已售|销量)/.test(text)) continue;
      const r = el.getBoundingClientRect();
      if (r.height > 360 || r.width < 100) continue;
      const key = text.slice(0, 240);
      if (seen.has(key)) continue;
      const parent = el.parentElement;
      if (parent) {
        const ptext = (parent.innerText || "").replace(/\s+/g, " ").trim();
        const pr = parent.getBoundingClientRect();
        if (ptext.length <= 500 && /(¥|￥|元)/.test(ptext) && /(月售|已售|销量)/.test(ptext) && pr.height <= 420) continue;
      }
      seen.add(key);
      found.push({ raw_text: text, screen_y: Math.round(r.top), captured_at: new Date().toISOString() });
    }
    return found;
  }
  window.MTZX = { startScan: async function () {
    if (running) return;
    running = true;
    let stable = 0, lastHeight = 0, total = 0;
    try {
      for (let screen = 1; screen <= 20; screen++) {
        await sleep(500);
        const items = extract(); total += items.length;
        window.MTZXBridge && window.MTZXBridge.onCapture(JSON.stringify({
          type: "screen", screen, url: location.href, title: document.title,
          items, visible_text: (document.body.innerText || "").slice(0, 5000)
        }));
        const height = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
        if (height === lastHeight) stable++; else stable = 0;
        lastHeight = height;
        if (stable >= 2) break;
        window.scrollBy({ top: Math.max(400, Math.floor(innerHeight * 0.8)), behavior: "smooth" });
        await sleep(900);
      }
    } finally {
      window.MTZXBridge && window.MTZXBridge.onCapture(JSON.stringify({
        type: "complete", unique_candidates: seen.size, extracted_this_run: total,
        note: "仅为页面可见文本候选；需人工核对，未显示字段保持空白。"
      }));
      running = false;
    }
  }};
})();