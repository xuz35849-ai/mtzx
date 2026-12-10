/* MTZX V1: conservative extraction from visible DOM only; no hidden API or login bypass. */
(() => {
  if (window.__mtzxCollectorLoaded) return;
  window.__mtzxCollectorLoaded = true;

  const clean = s => (s || "").replace(/\\s+/g, " ").trim();
  const visible = el => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.display !== "none" &&
      st.visibility !== "hidden" && r.bottom > 0 && r.top < innerHeight;
  };
  const textOf = el => clean(el.innerText || el.textContent || "");
  const money = text => {
    const m = text.match(/[¥￥]\\s*(\\d+(?:\\.\\d{1,2})?)/);
    return m ? Number(m[1]) : null;
  };
  const sales = text => {
    const m = text.match(/(?:月售|已售|销量)\\s*([\\d,.万千]+)/);
    if (!m) return null;
    let v = m[1].replace(/,/g, "");
    if (v.endsWith("万")) return Number(v.slice(0, -1)) * 10000;
    if (v.endsWith("千")) return Number(v.slice(0, -1)) * 1000;
    return Number(v);
  };
  const looksLikeProduct = text => /[¥￥]\\s*\\d/.test(text) &&
    /(?:月售|已售|销量)\\s*[\\d,.万千]+/.test(text);

  function extract() {
    const out = [];
    const candidates = Array.from(document.querySelectorAll("li, article, [class*=item], [class*=product], [class*=goods], [class*=sku]"))
      .filter(visible)
      .map(el => ({ el, text: textOf(el) }))
      .filter(x => x.text.length >= 5 && x.text.length <= 500 && looksLikeProduct(x.text));

    for (const item of candidates) {
      const text = item.text;
      const price = money(text);
      const quantity = sales(text);
      if (price === null || quantity === null) continue;
      const name = text.split(/(?:¥|￥)\\s*\\d/)[0].replace(/(?:月售|已售|销量).*$/,"").trim();
      if (!name || name.length > 100) continue;
      const spec = "";
      const store = clean(document.title);
      const key = [location.hostname, location.pathname, name, spec, price, quantity].join("|").toLowerCase();
      out.push({
        key, name, spec, price, monthly_sales: quantity,
        store, page_url: location.href, captured_at: new Date().toISOString(),
        source: "visible_dom"
      });
    }
    const unique = new Map(out.map(x => [x.key, x]));
    return Array.from(unique.values());
  }

  let timer = null;
  async function scan() {
    const records = extract();
    if (!records.length) {
      window.dispatchEvent(new CustomEvent("mtzx-scan-result", { detail: { found: 0 } }));
      return;
    }
    try {
      const result = await (typeof browser !== "undefined" ? browser : chrome).runtime.sendMessage({
        type: "MTZX_CAPTURE", records
      });
      window.dispatchEvent(new CustomEvent("mtzx-scan-result", { detail: { found: records.length, saved: result && result.saved || 0 } }));
    } catch (_) {
      window.dispatchEvent(new CustomEvent("mtzx-scan-result", { detail: { found: records.length, error: true } }));
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(scan, 700);
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("pageshow", schedule);
  document.addEventListener("DOMContentLoaded", schedule);
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();