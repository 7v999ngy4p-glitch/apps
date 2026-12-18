// ひょいっと:受け取ったファイルを端末の保存領域(OPFS)に少しずつ書く
// 大きい動画でもメモリにためずに済むようにするための裏方
const open = new Map(); // id -> {h, pos}
let dirP = null;
const dir = () => dirP || (dirP = navigator.storage.getDirectory().then(r => r.getDirectoryHandle('hyoitto-recv', { create: true })));
let chain = Promise.resolve();
self.onmessage = e => {
  const m = e.data;
  chain = chain.then(() => handle(m)).catch(err => self.postMessage({ op: 'error', id: m.id, msg: String(err && err.message || err) }));
};
async function handle(m) {
  if (m.op === 'open') {
    const d = await dir();
    const fh = await d.getFileHandle(m.fname, { create: true });
    const h = await fh.createSyncAccessHandle();
    h.truncate(0);
    open.set(m.id, { h, pos: 0 });
    self.postMessage({ op: 'opened', id: m.id });
  } else if (m.op === 'write') {
    const o = open.get(m.id); if (!o) return;
    const n = o.h.write(new Uint8Array(m.buf), { at: o.pos });
    o.pos += n;
  } else if (m.op === 'close') {
    const o = open.get(m.id); if (!o) return;
    o.h.flush(); o.h.close(); open.delete(m.id);
    self.postMessage({ op: 'closed', id: m.id, size: o.pos });
  } else if (m.op === 'abort') {
    const o = open.get(m.id);
    if (o) { try { o.h.close(); } catch (_) {} open.delete(m.id); }
    try { const d = await dir(); await d.removeEntry(m.fname); } catch (_) {}
  } else if (m.op === 'clear') {
    for (const o of open.values()) { try { o.h.close(); } catch (_) {} }
    open.clear();
    const r = await navigator.storage.getDirectory();
    try { await r.removeEntry('hyoitto-recv', { recursive: true }); } catch (_) {}
    dirP = null;
    self.postMessage({ op: 'cleared' });
  } else if (m.op === 'ping') {
    await dir();
    self.postMessage({ op: 'pong', ok: typeof FileSystemSyncAccessHandle !== 'undefined' });
  }
}
