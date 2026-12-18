// サッと:オフラインでも開けるように、アプリ本体と部品を端末に取っておく
// ・ページはネット優先(3秒で返事がなければ取っておいた分)
// ・PDFを読む部品(vendor)は取っておいた分を使い、裏で新しくする
const CACHE='satto-app-v1';
const BASE=new URL('./',self.registration.scope).href;
const PAGE=BASE;
const VENDOR=['vendor/pdf.min.js','vendor/pdf.worker.min.js','vendor/cmaps.js'].map(p=>BASE+p);
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll([new Request(PAGE,{cache:'reload'}),...VENDOR])).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('satto-app')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=r.url.split('#')[0].split('?')[0];
  if(r.mode==='navigate'&&(u===PAGE||u===PAGE+'index.html')){
    e.respondWith((async()=>{
      const c=await caches.open(CACHE);
      const net=fetch(PAGE,{cache:'no-store'}).then(res=>{if(res.ok)c.put(PAGE,res.clone());return res;});
      const saved=await c.match(PAGE);
      if(!saved)return net;
      return Promise.race([net.then(res=>res.ok?res:saved).catch(()=>saved),new Promise(ok=>setTimeout(()=>ok(saved),3000))]);
    })());return;
  }
  if(VENDOR.includes(u)){
    e.respondWith((async()=>{
      const c=await caches.open(CACHE),saved=await c.match(u);
      const net=fetch(u).then(res=>{if(res.ok)c.put(u,res.clone());return res;});
      if(saved){net.catch(()=>{});return saved;}
      return net;
    })());
  }
});
