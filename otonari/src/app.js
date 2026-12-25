'use strict';
// ここを直したら build.sh で app.js を作り直す(ES5に変換)。サブ画面側は古いSafariで動くので、新しいAPIは使わないこと
const PREFIX = 'otonari-v1-', MAXEDGE = 2560, CHUNK = 16384, MAXPAGES = 60;
const AUTOS = [0, 30, 60, 120, 300];
const FORCE_OLD = /[?&]old\b/.test(location.search); // 動作確認用:古い端末のふりをする
const RTC = !FORCE_OLD && !!(window.RTCPeerConnection && window.Peer);
if (!NodeList.prototype.forEach) NodeList.prototype.forEach = Array.prototype.forEach;
const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
const show = (s, on) => $(s).classList.toggle('hidden', !on);
const store = { get(k) { try { return localStorage.getItem('ot-' + k) || ''; } catch (e) { return ''; } }, set(k, v) { try { localStorage.setItem('ot-' + k, v); } catch (e) {} }, del(k) { try { localStorage.removeItem('ot-' + k); } catch (e) {} } };
const rnd = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a).map(x => ('0' + x.toString(16)).slice(-2)).join(''); };
const visible = () => document.visibilityState === 'visible';
const ua = navigator.userAgent;
const devName = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows PC' : /Mac/.test(ua) ? 'Mac' : '端末';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const autoLabel = s => '自動 ' + (!s ? 'なし' : s < 60 ? s + '秒' : s / 60 + '分');
const newState = () => ({ id: '', n: 1, flip: 0, gray: 0, auto: 0, z: 1, cx: .5, cy: .5 });
function send(c, m) { const d = c && c.dataChannel; if (d && d.readyState === 'open') { try { d.send(JSON.stringify(m)); return true; } catch (e) {} } return false; }
function setLabels(root, st) {
  root.querySelectorAll('[data-a]').forEach(b => {
    const a = b.dataset.a;
    if (a === 'n') b.textContent = st.n + '枚表示';
    if (a === 'auto') { b.textContent = autoLabel(st.auto); b.classList.toggle('on', !!st.auto); }
    if (a === 'flip' || a === 'gray') b.classList.toggle('on', !!st[a]);
  });
}

/* ---------- 映す部分(サブ画面と、操作側のプレビューで共通) ---------- */
class View {
  constructor(el, src) { this.el = el; this.src = src; this.W = this.H = 1; this.tiles = []; this.key = ''; this.st = newState(); }
  size(W, H) { this.W = W; this.H = H; this.key = ''; }
  render(list, st, smooth) {
    this.st = st;
    let i = list.findIndex(x => x.id === st.id); if (i < 0) i = 0;
    const its = list.slice(i, i + st.n), key = st.n + '|' + its.map(x => x.id + (x.url ? 1 : 0)).join();
    if (key !== this.key) {
      this.key = key; const old = this.tiles;
      this.tiles = its.map((it, k) => this.make(it, k, st.n));
      const drop = () => old.forEach(t => { t.node.remove(); if (t.free) t.free(); });
      // 次の絵が読めてから前の絵を消す(切り替えで真っ黒にしない)
      const first = this.tiles[0];
      if (first && first.img && old.length && st.n === 1) {
        let done = false; const f = () => { if (!done) { done = true; drop(); } };
        first.img.onload = f; first.img.onerror = f; setTimeout(f, 1500);
      } else drop();
      smooth = false;
    }
    this.place(smooth);
  }
  make(it, k, n) {
    const { W, H } = this, wide = W >= H;
    const cols = n === 1 ? 1 : n === 4 ? 2 : wide ? 2 : 1, rows = Math.ceil(n / cols), g = n === 1 ? 0 : Math.round(W / 200);
    const w = (W - g * (cols - 1)) / cols, h = (H - g * (rows - 1)) / rows, x = (k % cols) * (w + g), y = Math.floor(k / cols) * (h + g);
    const t = { it, x, y, w, h };
    if (it.kind === 'text') {
      const d = t.node = document.createElement('div'); d.className = 'txt'; d.textContent = it.text;
      Object.assign(d.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); this.el.appendChild(d);
      let fs = Math.min(w, h) / 4; d.style.fontSize = fs + 'px';
      for (let q = 0; q < 24 && (d.scrollHeight > h + 1 || d.scrollWidth > w + 1); q++) { fs *= .85; d.style.fontSize = fs + 'px'; }
    } else {
      const s = Math.min(w / it.w, h / it.h), fw = it.w * s, fh = it.h * s;
      const m = t.node = t.img = document.createElement('img'); m.alt = ''; t.fw = fw; t.fh = fh;
      const r = this.src(it); m.src = r.url; t.free = r.free;
      Object.assign(m.style, { width: fw + 'px', height: fh + 'px', left: x + (w - fw) / 2 + 'px', top: y + (h - fh) / 2 + 'px' });
      this.el.appendChild(m);
    }
    return t;
  }
  place(smooth) {
    const st = this.st;
    this.tiles.forEach(t => {
      if (!t.img) return;
      const f = st.flip ? -1 : 1, z = st.n === 1 ? st.z : 1, one = st.n === 1;
      const tx = one ? (.5 - st.cx) * t.fw * z * f : 0, ty = one ? (.5 - st.cy) * t.fh * z : 0;
      t.img.style.webkitTransition = t.img.style.transition = smooth ? 'transform .12s linear' : 'none';
      t.img.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${z * f},${z})`;
      t.img.style.webkitFilter = t.img.style.filter = st.gray ? 'grayscale(1)' : '';
    });
  }
  fix(st) { // はみ出しすぎないように直す
    const t = this.tiles[0]; if (!t || !t.img || st.n !== 1) { st.z = 1; st.cx = st.cy = .5; return; }
    st.z = clamp(st.z, 1, 8);
    const hx = this.W / (2 * t.fw * st.z), hy = this.H / (2 * t.fh * st.z);
    st.cx = hx >= .5 ? .5 : clamp(st.cx, hx, 1 - hx); st.cy = hy >= .5 ? .5 : clamp(st.cy, hy, 1 - hy);
  }
}

/* つまむ・なぞる・払う。cb: zoom() 倍率や位置が変わった / nav(±1) / tap() */
function gestures(el, view, cb) {
  let g = null, moved = false, lastTap = 0, tapTimer = 0, sx = 0, sy = 0, multi = false;
  const ok = () => view.st.n === 1 && view.tiles[0] && view.tiles[0].img;
  const local = (x, y) => { const r = view.el.getBoundingClientRect(); return [x - r.left, y - r.top]; };
  function begin(x, y, d) { const st = view.st, t = view.tiles[0], f = st.flip ? -1 : 1; if (!ok()) { g = null; return; }
    g = { px: st.cx + (x - view.W / 2) / (t.fw * st.z * f), py: st.cy + (y - view.H / 2) / (t.fh * st.z), d, z: st.z }; }
  function to(x, y, d) { if (!g || !ok()) return; const st = view.st, t = view.tiles[0], f = st.flip ? -1 : 1;
    if (g.d && d) st.z = clamp(g.z * d / g.d, 1, 8);
    st.cx = g.px - (x - view.W / 2) / (t.fw * st.z * f); st.cy = g.py - (y - view.H / 2) / (t.fh * st.z);
    view.fix(st); view.place(false); cb.zoom(); }
  function tap(x, y) { const n = Date.now();
    if (n - lastTap < 300) { lastTap = 0; clearTimeout(tapTimer); if (!ok()) return;
      const st = view.st; if (st.z > 1.01) { st.z = 1; st.cx = st.cy = .5; } else { begin(x, y, 1); to(x, y, 2.5); }
      view.fix(st); view.place(true); cb.zoom(); return; }
    lastTap = n; if (cb.tap) tapTimer = setTimeout(cb.tap, 310); }
  const T = e => { const a = e.touches; if (a.length > 1) { const p = local((a[0].clientX + a[1].clientX) / 2, (a[0].clientY + a[1].clientY) / 2); return [p[0], p[1], Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY)]; } return local(a[0].clientX, a[0].clientY); };
  el.addEventListener('touchstart', e => { e.preventDefault(); const p = T(e); if (e.touches.length === 1) { moved = false; multi = false; sx = p[0]; sy = p[1]; } else { multi = true; moved = true; } begin(p[0], p[1], p[2]); }, { passive: false });
  el.addEventListener('touchmove', e => { e.preventDefault(); const p = T(e); if (!moved && Math.hypot(p[0] - sx, p[1] - sy) < 8) return; moved = true; if (multi || view.st.z > 1.01) to(p[0], p[1], p[2]); }, { passive: false });
  el.addEventListener('touchend', e => { e.preventDefault();
    if (e.touches.length) { const p = T(e); begin(p[0], p[1], p[2]); return; }
    const c = e.changedTouches[0], p = local(c.clientX, c.clientY); g = null;
    if (!moved) tap(p[0], p[1]);
    else if (!multi && view.st.z <= 1.01) { const dx = p[0] - sx; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(p[1] - sy) * 1.3) cb.nav(dx < 0 ? 1 : -1); } }, { passive: false });
  el.addEventListener('touchcancel', () => { g = null; });
  // PCのマウス
  let down = false;
  el.addEventListener('mousedown', e => { down = true; moved = false; const p = local(e.clientX, e.clientY); sx = p[0]; sy = p[1]; begin(p[0], p[1]); e.preventDefault(); });
  window.addEventListener('mousemove', e => { if (!down) return; const p = local(e.clientX, e.clientY); if (!moved && Math.hypot(p[0] - sx, p[1] - sy) < 5) return; moved = true; if (view.st.z > 1.01) to(p[0], p[1]); });
  window.addEventListener('mouseup', e => { if (!down) return; down = false; g = null; if (!moved) { const p = local(e.clientX, e.clientY); tap(p[0], p[1]); } });
  el.addEventListener('wheel', e => { e.preventDefault(); const p = local(e.clientX, e.clientY); begin(p[0], p[1], 1); to(p[0], p[1], Math.exp(-clamp(e.deltaY, -100, 100) / 300)); g = null; }, { passive: false });
}
document.addEventListener('gesturestart', e => e.preventDefault());

/* ---------- サブ画面側 ---------- */
function runMonitor() {
  show('#mon', true); document.body.style.overflow = 'hidden';
  let peer = null, tries = 0, code = store.get('code'), secret = store.get('secret'), pairOpen = false, barTimer = 0, autoTimer = 0, saveTimer = 0, asking = null, ord = 0;
  if (!secret) store.set('secret', secret = rnd(8));
  let allowed = []; try { allowed = JSON.parse(store.get('allowed') || '[]'); } catch (e) {}
  const conns = [], list = []; let st = newState();
  try { Object.assign(st, JSON.parse(store.get('view') || '{}')); } catch (e) {}
  const view = new View($('#stage'), it => { const u = URL.createObjectURL(it.blob); return { url: u, free: () => URL.revokeObjectURL(u) }; });

  /* 保存(ページが読み直されても資料が残るように) */
  let db = null;
  const dbReady = new Promise(ok => { try { const r = indexedDB.open('otonari', 1); r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' }); r.onsuccess = () => { db = r.result; ok(); }; r.onerror = () => ok(); } catch (e) { ok(); } setTimeout(ok, 3000); });
  const tx = f => { if (!db) return; try { f(db.transaction('items', 'readwrite').objectStore('items')); } catch (e) {} };
  const load = () => new Promise(ok => { if (!db) return ok(); try {
    const r = db.transaction('items').objectStore('items').openCursor();
    r.onsuccess = () => { const c = r.result; if (!c) return ok(); const v = c.value; if (v.buf) { v.blob = new Blob([v.buf], { type: 'image/jpeg' }); delete v.buf; } list.push(v); c.continue(); }; r.onerror = () => ok(); } catch (e) { ok(); } });

  const pub = it => ({ t: 'item', id: it.id, kind: it.kind, name: it.name, w: it.w, h: it.h, text: it.text, thumb: it.thumb });
  const stateMsg = () => ({ t: 'st', st, vw: innerWidth, vh: innerHeight });
  const all = (m, not) => conns.forEach(c => { if (c._ok && c !== not) send(c, m); });
  const idx = () => Math.max(0, list.findIndex(x => x.id === st.id));

  function draw(smooth) {
    if (list.length && !list.some(x => x.id === st.id)) st.id = list[0].id;
    view.render(list, st, smooth); view.fix(st); view.place(smooth);
    $('#pos').textContent = list.length ? (idx() + 1) + ' / ' + list.length : '0';
    setLabels($('#bar'), st);
    const on = conns.some(c => c._ok);
    $('#mstate').textContent = on ? conns.filter(c => c._ok).map(c => c._name).join('・') + 'と接続中' : '未接続(資料はこのまま見られる)';
    show('#pair', pairOpen || (!list.length && !on));
    show('#pair-close', pairOpen);
    clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set('view', JSON.stringify(st)), 400);
  }
  function auto() {
    clearTimeout(autoTimer); const bar = $('#timer i'), on = st.auto && list.length > st.n; show('#timer', on);
    bar.style.transition = 'none'; bar.style.transform = 'scaleX(0)'; if (!on) return;
    void bar.offsetWidth; bar.style.transition = `transform ${st.auto}s linear`; bar.style.transform = 'scaleX(1)';
    autoTimer = setTimeout(() => act('next'), st.auto * 1000);
  }
  function goTo(id) { st.id = id; st.z = 1; st.cx = st.cy = .5; }
  function act(a, arg) {
    const L = list.length;
    if (a === 'next' || a === 'prev') { if (!L) return; const pages = Math.ceil(L / st.n), p = Math.floor(idx() / st.n); goTo(list[((p + (a === 'next' ? 1 : -1) + pages) % pages) * st.n].id); }
    else if (a === 'show') goTo(arg);
    else if (a === 'n') { st.n = st.n === 1 ? 2 : st.n === 2 ? 4 : 1; st.z = 1; st.cx = st.cy = .5; }
    else if (a === 'flip' || a === 'gray') st[a] = st[a] ? 0 : 1;
    else if (a === 'auto') st.auto = AUTOS[(AUTOS.indexOf(st.auto) + 1) % AUTOS.length];
    else if (a === 'del') { const i = list.findIndex(x => x.id === arg); if (i < 0) return; list.splice(i, 1); tx(s => s.delete(arg)); if (st.id === arg) goTo(list.length ? list[Math.min(i, list.length - 1)].id : ''); all({ t: 'gone', id: arg }); }
    else if (a === 'clear') { list.length = 0; tx(s => s.clear()); goTo(''); all({ t: 'cleared' }); }
    else if (a === 'qr') { pairOpen = true; bar(false); }
    else if (a === 'role') { if (confirm('この端末の役割を選び直す?(映している資料は残る)')) { store.del('role'); location.reload(); } return; }
    draw(false); if (a !== 'flip' && a !== 'gray') auto(); all(stateMsg());
  }
  function bar(on) { $('#bar').classList.toggle('show', on); clearTimeout(barTimer); if (on) barTimer = setTimeout(() => bar(false), 6000); }
  $('#bar').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { bar(true); act(b.dataset.a); } });
  $('#pair-close').onclick = () => { pairOpen = false; draw(); };
  let zt = 0; const sendZoom = () => { if (!zt) zt = setTimeout(() => { zt = 0; all(stateMsg()); draw(false); }, 60); };
  gestures($('#stage'), view, { zoom: sendZoom, nav: d => act(d > 0 ? 'next' : 'prev'), tap: () => bar(!$('#bar').classList.contains('show')) });
  let rt = 0; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { view.size(innerWidth, innerHeight); draw(false); all(stateMsg()); }, 120); });

  /* つなぐ */
  let relay = null, relayCode = '';
  function makePeer() {
    if (peer) { try { peer.destroy(); } catch (e) {} }
    if (!code) store.set('code', code = String(100000 + parseInt(rnd(4), 16) % 900000));
    if (relayCode !== code) { if (relay) relay.close(); relayCode = code; relay = Relay.host(code, secret, accept); } else relay.kick();
    $('#mycode').textContent = code; qr(location.origin + location.pathname + '#' + code + '.' + secret + (RTC ? '' : '.r'));
    if (!RTC) return;
    const p = peer = new Peer(PREFIX + code, Object.assign({ debug: 0 }, window.OTONARI_PEER || {}));
    p.on('open', () => { if (p !== peer) return; tries = 0; });
    p.on('connection', c => { if (p === peer) accept(c); });
    p.on('error', e => { if (p !== peer) return; if (e.type === 'unavailable-id' && ++tries > 14) { tries = 0; store.del('code'); code = ''; } });
  }
  function qr(t) { const q = qrcode(0, 'M'); q.addData(t); q.make(); const n = q.getModuleCount(); let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 3},${r + 3}h1v1h-1z`; $('#qr').innerHTML = `<svg viewBox="0 0 ${n + 6} ${n + 6}" shape-rendering="crispEdges"><path d="${d}"/></svg>`; }
  function accept(c) {
    c._rx = Date.now(); conns.push(c); let up = null;
    const bye = () => { const i = conns.indexOf(c); if (i >= 0) conns.splice(i, 1); if (asking === c) { asking = null; show('#ask', false); } draw(); };
    c._bye = () => { bye(); try { c.close(); } catch (e) {} };
    c.on('close', bye); c.on('error', c._bye);
    c.on('data', d => { c._rx = Date.now();
      if (typeof d !== 'string') { if (!c._ok || !up) return; up.parts.push(d); up.got += d.byteLength; if (up.got >= up.m.size) { const u = up; up = null; finish(u); } return; }
      let m; try { m = JSON.parse(d); } catch (e) { return; }
      if (m.t === 'ping') return send(c, { t: 'pong' });
      if (m.t === 'hi') { c._name = String(m.name || '端末').slice(0, 20); c._key = String(m.key || '');
        if (allowed.indexOf(c._key) >= 0 || m.sec === secret) return welcome(c);
        if (asking && asking !== c) return c._bye(); asking = c; $('#ask-name').textContent = c._name; show('#ask', true); return send(c, { t: 'ask' }); }
      if (!c._ok) return;
      if (m.t === 'do') act(m.a, m.arg);
      else if (m.t === 'z' && m.id === st.id && st.n === 1) { st.z = +m.z || 1; st.cx = +m.cx; st.cy = +m.cy; view.st = st; view.fix(st); view.place(true); all(stateMsg(), c); clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set('view', JSON.stringify(st)), 400); }
      else if (m.t === 'add') { up = { m, parts: [], got: 0 }; if (!m.size) { const u = up; up = null; finish(u); } }
    });
    function finish(u) { const m = u.m;
      if (!list.some(x => x.id === m.id)) {
        const it = { id: m.id, kind: m.kind, name: m.name, w: m.w, h: m.h, text: m.text, thumb: m.thumb, ord: (ord = Math.max(ord + 1, Date.now())) };
        if (u.parts.length) it.blob = new Blob(u.parts, { type: 'image/jpeg' });
        list.push(it); all(pub(it));
        if (it.blob) { const r = new FileReader(); r.onload = () => { const o = Object.assign({}, it, { buf: r.result }); delete o.blob; tx(s => s.put(o)); }; r.readAsArrayBuffer(it.blob); } else tx(s => s.put(it));
      }
      send(c, { t: 'got', id: m.id }); pairOpen = false;
      if (m.show || list.length === 1) act('show', m.id); else { draw(); if (list.length === st.n + 1) auto(); }
    }
  }
  function welcome(c) {
    c._ok = true; if (c._key && allowed.indexOf(c._key) < 0) { allowed.push(c._key); allowed = allowed.slice(-20); store.set('allowed', JSON.stringify(allowed)); }
    conns.slice().forEach(o => { if (o !== c && o._key === c._key) o._bye(); }); // 同じ端末の古い接続は捨てる
    pairOpen = false; send(c, { t: 'ok', rtc: RTC, sec: secret }); list.forEach(it => send(c, pub(it))); send(c, stateMsg()); send(c, { t: 'end' }); draw();
  }
  $('#ask-ok').onclick = () => { const c = asking; asking = null; show('#ask', false); if (c) welcome(c); };
  $('#ask-no').onclick = () => { const c = asking; asking = null; show('#ask', false); if (c) { send(c, { t: 'no' }); setTimeout(c._bye, 300); } };
  setInterval(() => {
    conns.slice().forEach(c => { if (Date.now() - c._rx > (c.relay ? 90000 : 60000)) c._bye(); });
    if (!visible()) return;
    if (!RTC) return;
    if (!peer || peer.destroyed) makePeer(); else if (peer.disconnected) { try { peer.reconnect(); } catch (e) { makePeer(); } }
  }, 4000);
  let hidAt = 0; document.addEventListener('visibilitychange', () => { if (!visible()) { hidAt = Date.now(); return; } if (relay) relay.kick(); if (Date.now() - hidAt > 20000 && !conns.length) makePeer(); });
  dbReady.then(load).then(() => { list.sort((a, b) => a.ord - b.ord); view.size(innerWidth, innerHeight); draw(false); auto(); makePeer(); });
  window.__ot = { list, conns, get st() { return st; } };
}

/* ---------- 操作側 ---------- */
function runController() {
  show('#ctl', true);
  let key = store.get('key'); if (!key) store.set('key', key = rnd(12));
  let code = store.get('to'), sec = store.get('to-sec'), peer = null, conn = null, ok = false, since = 0, fails = 0, rx = 0, want = !!code, mode = RTC ? store.get('to-mode') || 'rtc' : 'relay', lastPing = 0;
  const swap = () => { if (RTC) mode = mode === 'rtc' ? 'relay' : 'rtc'; };
  let list = [], next = null, st = newState(), vw = 1024, vh = 768; const local = new Map(), jobs = []; let busy = false, wait = null, total = 0, doneN = 0;
  const view = new View($('#pad-in'), it => ({ url: local.get(it.id) || it.thumb }));
  const say = t => { $('#msg').textContent = t || ''; };

  /* 裏に回ってもつないでおく。iOSのSafariは裏のページを止めるが、音を再生中なら止めないので、聞こえない音を流し続ける */
  const mobile = /iPhone|iPad|Android/.test(devName); let bgOn = store.get('bg') !== '0', au = null, playing = false;
  const alive = () => visible() || playing || !mobile;
  function hush() { // ごく小さいノイズ20秒(完全な無音だと、再生していない扱いにされることがある)
    const sr = 8000, n = sr * 20, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, t) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); };
    w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, i % 97 ? 0 : 1, true);
    return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
  }
  function bgLabel() { const b = $('#bg'); show('#bg-box', mobile || FORCE_OLD); b.classList.toggle('on', bgOn); b.textContent = '裏でもつないでおく:' + (bgOn ? 'オン' : 'オフ');
    $('#bg-note').textContent = !bgOn ? '別のアプリに切り替えると切れる。戻ればつながり直す' : playing ? '別のアプリを使っていても切れない。そのかわり、ほかのアプリの音楽は止まる' : '画面のどこかを一度押すと有効になる'; }
  function hold() { // 音の再生は、画面を触ったときにしか始められない
    if (!mobile || !bgOn || !want || !code || playing) return;
    if (!au) { au = document.createElement('audio'); au.src = hush(); au.loop = true; au.setAttribute('playsinline', ''); 
      au.addEventListener('playing', () => { playing = true; bgLabel(); }); au.addEventListener('pause', () => { playing = false; bgLabel(); });
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: 'おとなり', artist: 'サブ画面とつないでいます' }); } catch (e) {} }
    const q = au.play(); if (q && q.catch) q.catch(() => {});
  }
  document.addEventListener('click', hold, true); document.addEventListener('touchend', hold, true);
  document.addEventListener('visibilitychange', () => { if (visible()) hold(); });
  $('#bg').onclick = () => { bgOn = !bgOn; store.set('bg', bgOn ? '1' : '0'); if (bgOn) hold(); else if (au) au.pause(); bgLabel(); };

  function fit() { const b = $('#pad'), W = b.clientWidth, H = b.clientHeight; if (!W) return; const s = Math.min(W / vw, H / vh), w = Math.round(vw * s), h = Math.round(vh * s); Object.assign($('#pad-in').style, { width: w + 'px', height: h + 'px', left: (W - w) / 2 + 'px', top: (H - h) / 2 + 'px' }); if (w !== view.W || h !== view.H) view.size(w, h); }
  function draw() {
    show('#join', !ok && !list.length || !code); show('#panel', ok || list.length); $('#panel').classList.toggle('off', !ok);
    $('#cstate').textContent = ok ? '接続中' : want ? 'つないでいます…' : '未接続'; $('#cstate').classList.toggle('on', ok);
    fit(); view.render(list, st, false); setLabels($('#ctl'), st); show('#pad-empty', !list.length); show('#pad-in', list.length); show('#clear', list.length);
    show('#pad-hint', list.length && st.n === 1);
    $$('#thumbs .th').forEach(n => n.classList.toggle('on', n.dataset.id === st.id));
  }
  function thumbNode(it) {
    const d = document.createElement('div'); d.className = 'th'; d.dataset.id = it.id;
    if (it.kind === 'text') { const p = document.createElement('p'); p.textContent = it.text; d.appendChild(p); } else { const i = new Image(); i.src = it.thumb; i.alt = it.name || ''; d.appendChild(i); }
    const b = document.createElement('button'); b.textContent = '✕'; b.setAttribute('aria-label', '消す'); d.appendChild(b); return d;
  }
  function relist() { const t = $('#thumbs'); t.textContent = ''; list.forEach(it => t.appendChild(thumbNode(it))); }
  $('#thumbs').onclick = e => { const n = e.target.closest('.th'); if (n) cmd(e.target.closest('button') ? 'del' : 'show', n.dataset.id); };
  function cmd(a, arg) { if (!ok) return say('いまはつながっていない。つながったらもう一度押してね'); say(''); send(conn, { t: 'do', a, arg }); }
  $('#ctl').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) cmd(b.dataset.a); });
  let zt = 0; gestures($('#pad'), view, { zoom: () => { if (!zt) zt = setTimeout(() => { zt = 0; send(conn, { t: 'z', id: st.id, z: st.z, cx: st.cx, cy: st.cy }); }, conn && conn.relay ? 80 : 33); }, nav: d => cmd(d > 0 ? 'next' : 'prev') });
  window.addEventListener('resize', draw);

  /* つなぐ */
  function makePeer() { if (peer) { try { peer.destroy(); } catch (e) {} } const p = peer = new Peer(Object.assign({ debug: 0 }, window.OTONARI_PEER || {}));
    p.on('open', () => { if (p === peer) join(); });
    p.on('error', e => { if (p !== peer) return; if (e.type === 'peer-unavailable') { drop(); swap(); join(); } else if (e.type === 'network' && !ok) say('ネットにつながっていないみたい'); }); }
  function join() {
    if (conn || !want || !code || !alive()) return;
    if (mode === 'relay') return hook(Relay.connect(code, sec));
    if (!peer || peer.destroyed) return makePeer();
    if (peer.disconnected) { try { peer.reconnect(); } catch (e) { makePeer(); } return; }
    if (!peer.open) return;
    hook(peer.connect(PREFIX + code, { reliable: true, serialization: 'raw' }));
  }
  function hook(c) {
    conn = c || null; if (!c) return; since = Date.now();
    c.on('open', () => { if (c !== conn) return c.close(); c._open = true; rx = lastPing = Date.now(); send(c, { t: 'hi', key, name: devName, sec }); });
    c.on('data', d => { if (c === conn) { rx = Date.now(); onMsg(d); } });
    c.on('close', () => { if (c !== conn) return; drop(); if (c.relay && c._open) setTimeout(join, 300); }); c.on('error', () => { if (c === conn) drop(); });
  }
  function drop() { const c = conn; conn = null; ok = false; next = null; if (c) try { c.close(); } catch (e) {} if (wait) { const w = wait; wait = null; w.no(); } draw(); }
  function onMsg(d) {
    let m; try { m = JSON.parse(d); } catch (e) { return; }
    if (m.t === 'ask') say('サブ画面に出ている「許可する」を押してね');
    else if (m.t === 'no') { want = false; say('サブ画面で断られた'); drop(); }
    else if (m.t === 'ok') { next = []; if (m.sec) store.set('to-sec', sec = m.sec); store.set('to-mode', m.rtc && RTC ? 'rtc' : 'relay'); }
    else if (m.t === 'item') { if (next) next.push(m); else { list.push(m); $('#thumbs').appendChild(thumbNode(m)); draw(); } }
    else if (m.t === 'st') { st = m.st; vw = m.vw; vh = m.vh; if (!next) draw(); }
    else if (m.t === 'end') { list = next || []; next = null; ok = true; fails = 0; say(''); relist(); draw(); pump(); }
    else if (m.t === 'gone') { list = list.filter(x => x.id !== m.id); free(m.id); const n = $$('#thumbs .th').find(x => x.dataset.id === m.id); if (n) n.remove(); draw(); }
    else if (m.t === 'cleared') { list.forEach(x => free(x.id)); list = []; relist(); draw(); }
    else if (m.t === 'got') { if (wait && wait.id === m.id) { const w = wait; wait = null; w.ok(); } }
  }
  function free(id) { const u = local.get(id); if (u) { URL.revokeObjectURL(u); local.delete(id); } }
  setInterval(() => { if (!alive()) return;
    if (conn) { if (conn._open) { const w = conn.relay ? 9000 : 0; if (Date.now() - lastPing > w) { lastPing = Date.now(); send(conn, { t: 'ping' }); } if (Date.now() - rx > (conn.relay ? 25000 : 13000)) drop(); } else if (Date.now() - since > (conn.relay ? 10000 : 12000)) { const rl = conn.relay; drop(); swap(); if (rl && ++fails > 1) say('サブ画面が見つからない。古いほうで「おとなり」を開いているか、数字が合っているか、ネットにつながっているか確かめてね'); } }
    if (!conn) join(); }, 3000);
  document.addEventListener('visibilitychange', () => { if (!visible()) return; if (conn && conn._open) { const t = Date.now(); send(conn, { t: 'ping' }); const c = conn; setTimeout(() => { if (conn === c && rx < t) { drop(); join(); } }, conn.relay ? 4000 : 2500); } else join(); });
  $('#go').onclick = () => { const v = $('#code-in').value.replace(/[０-９]/g, x => String.fromCharCode(x.charCodeAt(0) - 65248)).replace(/\D/g, ''); if (v.length !== 6) return say('6けたの数字を入れてね'); if (v !== code) { sec = ''; store.del('to-sec'); mode = RTC ? 'rtc' : 'relay'; } code = v; store.set('to', code); want = true; fails = 0; say(''); if (conn) drop(); draw(); join(); };
  $('#code-in').addEventListener('keydown', e => { if (e.key === 'Enter') $('#go').click(); });
  $('#c-role').onclick = () => { ['role', 'to', 'to-sec', 'to-mode'].forEach(store.del); location.hash = ''; location.reload(); };

  /* 送る */
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; return [c, x]; };
  const pack = async cv => { const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .9)); if (!blob) throw 0; const s = Math.min(1, 240 / Math.max(cv.width, cv.height)), a = canvas(Math.max(1, Math.round(cv.width * s)), Math.max(1, Math.round(cv.height * s))); a[1].drawImage(cv, 0, 0, a[0].width, a[0].height); const o = { kind: 'img', blob, w: cv.width, h: cv.height, thumb: a[0].toDataURL('image/jpeg', .65) }; cv.width = cv.height = a[0].width = 0; return o; };
  const fromImage = f => new Promise((ok_, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onerror = () => { URL.revokeObjectURL(u); no(Error('読めない画像')); };
    i.onload = () => { const s = Math.min(1, MAXEDGE / Math.max(i.naturalWidth, i.naturalHeight)), a = canvas(Math.max(1, Math.round(i.naturalWidth * s)), Math.max(1, Math.round(i.naturalHeight * s))); a[1].drawImage(i, 0, 0, a[0].width, a[0].height); URL.revokeObjectURL(u); pack(a[0]).then(ok_, no); }; i.src = u; });
  const script = s => new Promise((r, n) => { const e = document.createElement('script'); e.src = s; e.onload = r; e.onerror = n; document.head.appendChild(e); });
  let pdfLib = null;
  function loadPdf() { return pdfLib || (pdfLib = (async () => { await script('vendor/pdf.min.js'); await script('vendor/cmaps.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', location.href).href; })().catch(e => { pdfLib = null; throw e; })); }
  class CMF { async fetch({ name }) { const b = CMAPS[name]; if (!b) throw Error('cmap ' + name); return { cMapData: Uint8Array.from(atob(b), c => c.charCodeAt(0)), compressionType: 1 }; } }
  let notes = [];
  async function addFiles(files) {
    let first = true; notes = []; files = Array.from(files); if (!files.length) return;
    const put = (name, make) => { jobs.push({ id: rnd(8), name, make, show: first }); first = false; total++; };
    for (const f of files) {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        $('#prog').textContent = 'PDFを開いています…';
        try { await loadPdf(); const doc = await pdfjsLib.getDocument({ data: await f.arrayBuffer(), CMapReaderFactory: CMF, cMapUrl: 'x/', cMapPacked: true, useWorkerFetch: false }).promise, n = Math.min(doc.numPages, MAXPAGES);
          if (doc.numPages > n) notes.push(`${f.name} は${doc.numPages}ページあるので、最初の${n}ページだけ送った`);
          for (let p = 1; p <= n; p++) put(f.name + ' p' + p, async () => { const pg = await doc.getPage(p), v1 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 2200 / Math.max(v1.width, v1.height) }), a = canvas(Math.round(v.width), Math.round(v.height)); await pg.render({ canvasContext: a[1], viewport: v }).promise; pg.cleanup(); if (p === n) setTimeout(() => doc.destroy(), 5000); return pack(a[0]); });
        } catch (e) { notes.push(f.name + (e && e.name === 'PasswordException' ? ' はパスワードつきなので開けない' : ' は開けなかった')); }
      } else if (/^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i.test(f.name)) put(f.name || '画像', () => fromImage(f));
      else notes.push(f.name + ' は映せない種類(画像とPDFだけ)');
    }
    prog(); pump();
  }
  function prog() { $('#prog').textContent = jobs.length ? `送信中 ${doneN + 1} / ${total}` + (ok ? '' : '(つながったら続きを送る)') : notes.join(' / '); }
  async function pump() {
    if (busy) return; busy = true;
    while (jobs.length && ok) { const j = jobs[0]; prog();
      try { if (!j.data) j.data = await j.make(); } catch (e) { jobs.shift(); doneN++; notes.push(j.name + ' は読めなかった'); continue; }
      try { await upload(j); jobs.shift(); doneN++; } catch (e) { break; } }
    busy = false; if (!jobs.length) total = doneN = 0; prog(); if (jobs.length && ok) setTimeout(pump, 500);
  }
  async function upload(j) {
    const d = j.data, c = conn, ch = c && c.dataChannel; if (!ch) throw 0;
    const buf = d.blob ? await new Response(d.blob).arrayBuffer() : new ArrayBuffer(0);
    if (d.blob && !local.has(j.id)) local.set(j.id, URL.createObjectURL(d.blob));
    let gt = 0; const got = new Promise((ok_, no) => { wait = { id: j.id, ok: ok_, no }; }); got.catch(() => {});
    if (!send(c, { t: 'add', id: j.id, kind: d.kind, name: j.name, w: d.w, h: d.h, text: d.text, thumb: d.thumb, size: buf.byteLength, show: !!j.show })) throw 0;
    const CH = ch.chunk || CHUNK; for (let o = 0; o < buf.byteLength; o += CH) { while (ch.bufferedAmount > (c.relay ? 200000 : 1 << 20)) { await new Promise(r => setTimeout(r, 15)); if (c !== conn) throw 0; } if (c !== conn || ch.readyState !== 'open') throw 0; ch.send(buf.slice(o, o + CH)); }
    gt = setTimeout(() => { if (wait && wait.id === j.id && conn === c) drop(); }, 30000); // 届いた返事が来なければつなぎ直して送り直す
    try { await got; } finally { clearTimeout(gt); }
  }
  $('#pick').onclick = () => $('#file').click();
  $('#file').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
  $('#paste').onclick = async () => { try { const fs = []; let text = ''; for (const it of await navigator.clipboard.read()) { const t = it.types.find(x => /^image\/(png|jpe?g|heic)/.test(x)); if (t) fs.push(new File([await it.getType(t)], '貼り付け', { type: t })); else if (it.types.includes('text/plain')) text = await (await it.getType('text/plain')).text(); } if (fs.length) addFiles(fs); else if (text) addText(text); else say('コピーした画像や文字がない'); } catch (e) { say('貼り付けできなかった。先に画像か文字をコピーしてね'); } };
  function addText(t) { t = t.trim().slice(0, 4000); if (!t) return; notes = []; total++; jobs.push({ id: rnd(8), name: '文字', show: true, data: { kind: 'text', text: t, w: 4, h: 3 } }); pump(); }
  $('#memo').onclick = () => { $('#memo-box').classList.toggle('hidden'); $('#memo-t').focus(); };
  $('#memo-ok').onclick = () => { addText($('#memo-t').value); $('#memo-t').value = ''; show('#memo-box', false); };
  $('#clear').onclick = () => { if (confirm('サブ画面の資料を全部消す?')) cmd('clear'); };
  document.addEventListener('paste', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; const f = e.clipboardData && e.clipboardData.files; if (f && f.length) { e.preventDefault(); addFiles(f); } });
  document.addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('over'); });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
  document.addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('over'); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
  window.__ot = { get list() { return list; }, get st() { return st; }, addFiles };
  bgLabel(); draw(); if (mode === 'rtc') makePeer(); else join();
  if (FORCE_OLD) window.__ot.audio = () => au;
}

/* ---------- 起動 ---------- */
(function () {
  const m = /^#(\d{6})\.([0-9a-f]+)(\.r)?$/.exec(location.hash);
  if (m) { store.set('to', m[1]); store.set('to-sec', m[2]); store.set('to-mode', m[3] ? 'relay' : 'rtc'); store.set('role', 'ctl'); try { history.replaceState(null, '', location.pathname); } catch (e) {} }
  const start = r => { store.set('role', r); show('#start', false); if (r === 'mon') { const s = document.createElement('script'); s.src = 'vendor/qrcode.js'; s.onload = runMonitor; document.head.appendChild(s); } else runController(); };
  const r = store.get('role');
  if (r === 'mon' || r === 'ctl') start(r); else { show('#start', true); $('#as-mon').onclick = () => start('mon'); $('#as-ctl').onclick = () => start('ctl'); }
  if (window.__boot) window.__boot();
  if ('serviceWorker' in navigator && !window.OTONARI_PEER && !FORCE_OLD) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
