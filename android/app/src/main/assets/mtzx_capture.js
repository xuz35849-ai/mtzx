(function () {
  if (!/(^|\\.)meituan\\.com$/i.test(location.hostname)) {
    window.MTZX = { startScan: function () { alert("请先打开美团官方页面"); } };
    return;
  }

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  let running = false;
  let seen = new Set();

  function visible(el) {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 &&
      s.display !== "none" && s.visibility !== "hidden" &&
      Number(s.opacity) !== 0 && r.bottom > 0 && r.top < innerHeight;
  }

  function normalize(value) {
    return (value || "").replace(/\\s+/g, " ").trim();
  }

  function extract() {
    const nodes = Array.from(document.querySelectorAll(
      "div,li,article,section,[class*='goods'],[class*='product']"
    ));
    const candidates = [];

    for (const el of nodes) {
      if (!visible(el)) continue;
      const text = normalize(el.innerText);
      if (text.length < 8 || text.length > 360) continue;
      if (!/(¥|￥|元)/.test(text) || !/(月售|已售|销量)/.test(text)) continue;

      const r = el.getBoundingClientRect();
      if (r.height > 460 || r.height < 24 || r.width < 90) continue;
      candidates.push({ el, text, rect: r });
    }

    // Keep the smallest element that contains both price and sales.
    // The previous logic discarded a child whenever its parent also matched,
    // which could discard every real product card on nested layouts.
    const candidateSet = new Set(candidates.map(x => x.el));
    const smallest = candidates.filter(item => {
      for (const child of Array.from(item.el.children)) {
        if (candidateSet.has(child) && normalize(child.innerText) === item.text) {
          return false;
        }
      }
      return true;
    });

    const found = [];
    for (const item of smallest) {
      const key = item.text;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({
        raw_text: item.text,
        screen_y: Math.round(item.rect.top),
        captured_at: new Date().toISOString()
      });
    }

    return {
      items: found,
      debug: {
        visible_nodes: nodes.filter(visible).length,
        price_sales_candidates: candidates.length,
        selected_candidates: smallest.length,
        body_text_length: (document.body.innerText || "").length,
        body_text_sample: normalize(document.body.innerText).slice(0, 1200)
      }
    };
  }

  window.MTZX = {
    startScan: async function () {
      if (running) return;
      running = true;
      seen = new Set(); // Every button press starts a fresh scan.
      let stable = 0;
      let lastHeight = 0;
      let total = 0;
      let screenCount = 0;
      let lastDebug = {};

      try {
        for (let screen = 1; screen <= 20; screen++) {
          await sleep(900);
          const result = extract();
          total += result.items.length;
          screenCount = screen;
          lastDebug = result.debug;

          window.MTZXBridge && window.MTZXBridge.onCapture(JSON.stringify({
            type: "screen",
            screen,
            url: location.href,
            title: document.title,
            items: result.items,
            debug: result.debug
          }));

          const height = Math.max(
            document.body.scrollHeight,
            document.documentElement.scrollHeight
          );
          if (height === lastHeight) stable++; else stable = 0;
          lastHeight = height;
          if (stable >= 3) break;

          window.scrollBy({
            top: Math.max(450, Math.floor(innerHeight * 0.75)),
            behavior: "smooth"
          });
          await sleep(1100);
        }
      } catch (error) {
        window.MTZXBridge && window.MTZXBridge.onCapture(JSON.stringify({
          type: "error",
          message: String(error)
        }));
      } finally {
        window.MTZXBridge && window.MTZXBridge.onCapture(JSON.stringify({
          type: "complete",
          screens: screenCount,
          extracted_this_run: total,
          unique_candidates: seen.size,
          debug: lastDebug,
          note: "候选来自当前页面可见文字；需核对，未显示字段不作推断。"
        }));
        running = false;
      }
    }
  };
})();