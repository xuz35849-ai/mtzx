/* MTZX browser collector background: stores only data sent from visible-page content script. */
const api = typeof browser !== "undefined" ? browser : chrome;
const KEY = "mtzx_records_v1";

async function readRecords() {
  const data = await api.storage.local.get(KEY);
  return Array.isArray(data[KEY]) ? data[KEY] : [];
}

api.runtime.onMessage.addListener(async (message) => {
  if (!message || message.type !== "MTZX_CAPTURE" || !Array.isArray(message.records)) return;
  const oldRecords = await readRecords();
  const byKey = new Map(oldRecords.map(r => [r.key, r]));
  let changed = 0;
  for (const item of message.records) {
    if (!item || !item.key) continue;
    const previous = byKey.get(item.key);
    if (!previous || previous.monthly_sales !== item.monthly_sales) changed++;
    byKey.set(item.key, item);
  }
  const merged = Array.from(byKey.values());
  await api.storage.local.set({ [KEY]: merged });
  return { saved: changed, total: merged.length };
});