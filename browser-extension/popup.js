const api = typeof browser !== "undefined" ? browser : chrome;
const KEY = "mtzx_records_v1";
async function load() {
  const data = await api.storage.local.get(KEY);
  const rows = Array.isArray(data[KEY]) ? data[KEY] : [];
  document.getElementById("count").textContent = rows.length;
  return rows;
}
document.getElementById("export").addEventListener("click", async () => {
  const rows = await load();
  const cols = ["store","name","spec","price","monthly_sales","page_url","captured_at","source"];
  const csv = "\uFEFF" + [cols, ...rows.map(r => cols.map(k => r[k] ?? ""))]
    .map(row => row.map(v => '"' + String(v).replace(/"/g,'""') + '"').join(",")).join("\r\n");
  const blob = new Blob([csv], {type:"text/csv;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href=url; a.download="MTZX_visible_products.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.getElementById("clear").addEventListener("click", async () => {
  if (!confirm("确定清空本机全部采集记录？")) return;
  await api.storage.local.set({[KEY]:[]}); await load();
});
load();