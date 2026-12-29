// アプリ一覧をオフラインでも開けるようにする(各アプリの中身は、それぞれのアプリが自分で保存する)
const APP = 'applist-v1';
const BASE = new URL('./', self.location).pathname;
// 返事が遅い(つながっているのに通信できない)ときは、待たずに保存分を使う。一度遅かったら、しばらくは最初から保存分
let slow = 0;
const quick = (q, hit) => { if (!hit) return fetch(q); if (Date.now() < slow || self.navigator.onLine === false) return Promise.reject(); let t; return Promise.race([fetch(q), new Promise((_, no) => { t = setTimeout(() => { slow = Date.now() + 60000; no(); }, 2500); })]).finally(() => clearTimeout(t)); };
const mine = (u) => u.origin === location.origin && (u.pathname === BASE || u.pathname === BASE + 'index.html' || u.pathname.startsWith(BASE + 'icons/') || /\.(png|svg|webp|jpg)$/.test(u.pathname));
self.addEventListener('install', (e) => e.waitUntil(caches.open(APP).then(async (c) => { await c.add(new Request('./', {cache:'reload'})); const t = await (await c.match('./')).text(); await Promise.all([...t.matchAll(/<img src="([^"]+)"/g)].map((m) => c.add(m[1]).catch(() => {}))); }).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('applist-') && k !== APP).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const q = e.request; if (q.method !== 'GET' || !mine(new URL(q.url))) return;
  e.respondWith(caches.open(APP).then((c) => (q.mode === 'navigate' ? c.match('./') : c.match(q, {ignoreSearch:true, ignoreVary:true})).then((h) => quick(q, h).then((r) => { if (r.ok) c.put(q.mode === 'navigate' ? './' : q, r.clone()); return r; }).catch(() => h || Response.error()))));
});
