(function () {
  const host = location.hostname;
  if (!/(^|\.)meituan\.com$/i.test(host)) {
    window.MTZX = { active: false };
    return;
  }

  const seen = new Set();
  let lastManualGestureAt = 0;
  let lastScanAt = 0;
  let debounceTimer = null;
  let total = 0;

  const normalize = value => (value || "").replace(/\s+/g, " ").trim();

  function isVisible(el) {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 &&
      style.display !== "none" && style.visibility !== "hidden" &&
      Number(style.opacity) !== 0 &&
      rect.bottom > 0 && rect.top < window.innerHeight;
  }

  function collectVisible() {
    const nodes = Array.from(document.querySelectorAll(
      "div,li,article,section,[class*='goods'],[class*='product']"
    ));
    const candidates = [];

    for (const el of nodes) {
      if (!isVisible(el)) continue;
      const text = normalize(el.innerText);
      if (text.length < 8 || text.length > 360) continue;
      if (!/(¥|￥|元)/.test(text) || !/(月售|已售|销量)/.test(text)) continue;

      const rect = el.getBoundingClientRect();
      if (rect.height < 24 || rect.height > 460 || rect.width < 90) continue;
      candidates.push({ el, text, rect });
    }

    const candidateElements = new Set(candidates.map(item => item.el));
    const selected = candidates.filter(item => {
      return !Array.from(item.el.children).some(child =>
        candidateElements.has(child) &&
        normalize(child.innerText) === item.text
      );
    });

    let added = 0;
    for (const item of selected) {
      const key = item.text;
      if (seen.has(key)) continue;
      seen.add(key);
      added++;
    }
    total += added;

    window.MTZXBridge?.onCapture(JSON.stringify({
      type: "count",
      total,
      added,
      pageTextLength: (document.body?.innerText || "").length,
      matchedNodes: candidates.length
    }));
  }

  function scheduleManualScan() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (Date.now() - lastManualGestureAt > 3500) return;
      const now = Date.now();
      if (now - lastScanAt < 450) return;
      lastScanAt = now;
      collectVisible();
    }, 700);
  }

  // Only react to real user gestures; MTzx never scrolls the page itself.
  document.addEventListener("touchstart", () => {
    lastManualGestureAt = Date.now();
  }, { passive: true, capture: true });

  document.addEventListener("wheel", () => {
    lastManualGestureAt = Date.now();
  }, { passive: true, capture: true });

  document.addEventListener("scroll", () => {
    if (Date.now() - lastManualGestureAt <= 3500) {
      scheduleManualScan();
    }
  }, { passive: true, capture: true });

  window.MTZX = {
    active: true,
    getCount: () => total
  };

  // Read the first visible screen once after the store page has rendered.
  setTimeout(collectVisible, 1200);
})();