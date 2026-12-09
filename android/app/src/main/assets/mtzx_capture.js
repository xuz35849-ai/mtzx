(function () {
  if (!/(^|\.)meituan\.com$/i.test(location.hostname)) return;
  const seen = new Set();
  let total = 0, lastGesture = 0, timer = null;
  const norm = s => (s || "").replace(/\s+/g, " ").trim();

  function scan(reason) {
    const bodyText = norm(document.body?.innerText || "");
    const nodes = Array.from(document.querySelectorAll("div,li,article,section"));
    const matches = [];
    for (const el of nodes) {
      const r = el.getBoundingClientRect();
      if (r.width < 70 || r.height < 18 || r.height > 520 ||
          r.bottom <= 0 || r.top >= innerHeight) continue;
      const text = norm(el.innerText);
      if (text.length < 5 || text.length > 500) continue;
      if (/(¥|￥|\d+元)/.test(text) && /(月售|已售|销量)/.test(text)) {
        matches.push({el, text, area:r.width*r.height});
      }
    }
    // Prefer compact matching containers; discard an ancestor when a matching
    // descendant has the same complete text.
    const chosen = matches.filter(x => !matches.some(y =>
      y.el !== x.el && x.el.contains(y.el) && y.text === x.text
    ));
    let added = 0;
    for (const x of chosen) {
      if (!seen.has(x.text)) { seen.add(x.text); added++; }
    }
    total += added;
    window.MTZXBridge?.onCapture(JSON.stringify({
      type:"diagnostic", total, added, reason,
      bodyLength:bodyText.length, nodes:nodes.length,
      matchCount:matches.length, chosenCount:chosen.length,
      sample:bodyText.slice(0,900)
    }));
  }

  function schedule(reason) {
    clearTimeout(timer);
    timer = setTimeout(() => scan(reason), 650);
  }
  document.addEventListener("touchstart", () => { lastGesture=Date.now(); }, {passive:true,capture:true});
  document.addEventListener("touchend", () => {
    lastGesture=Date.now();
    schedule("手指滑动结束");
  }, {passive:true,capture:true});
  document.addEventListener("wheel", () => { lastGesture=Date.now(); schedule("人工滚轮"); }, {passive:true,capture:true});
  document.addEventListener("scroll", () => {
    if (Date.now()-lastGesture < 4000) schedule("人工滑动");
  }, {passive:true,capture:true});

  window.MTZX = {active:true, getCount:()=>total, scan:()=>scan("手动诊断")};
  // Recheck after the SPA has had time to render its product list.
  setTimeout(()=>scan("页面初始读取"),1500);
  setTimeout(()=>scan("页面延迟读取"),4500);
})();