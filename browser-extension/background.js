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
  const seen = new Set(oldRecords.map(r => r.key));
  const additions = [];
  for (const item of message.records) {
    if (!item || !item.key || seen.has(item.key)) continue;
    seen.add(item.key);
    additions.push(item);
  }
  const merged = oldRecords.concat(additions);
  await api.storage.local.set({ [KEY]: merged });
  return { saved: additions.length, total: merged.length };
});