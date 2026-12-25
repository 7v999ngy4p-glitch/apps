'use strict';
// 端末どうしで直接つなげないとき(WebRTCが無い古いSafariなど)の中継。
// Supabase Realtime の broadcast を通すだけで、データベースは使わない。中身は端末どうしで決めた鍵で暗号化する
const Relay = (() => {
  const URL_ = window.OTONARI_RELAY || 'wss://rafpvacsjrzulqbvvopu.supabase.co/realtime/v1/websocket?vsn=1.0.0&apikey=sb_publishable_kzJ2XBdaOVH_ycY_sIR4Nw_l-9zpCZ8';
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const un64 = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const enc = s => { const b = unescape(encodeURIComponent(s)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const dec = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return decodeURIComponent(escape(s)); };
  const id = () => b64(nacl.randomBytes(9));

  // 部屋(topic)に入って、切れたら入り直す
  function room(code, onmsg, onstate) {
    const topic = 'realtime:otonari-' + code; let ws = null, joined = false, ref = 1, hb = 0, retry = 0, dead = false, n = 0, last = 0;
    const raw = (event, payload, t) => { try { ws.send(JSON.stringify({ topic: t || topic, event, payload, ref: String(++ref), join_ref: '1' })); return true; } catch (e) { return false; } };
    function open() {
      if (dead) return; clearTimeout(retry);
      const w = ws = new WebSocket(URL_); last = Date.now();
      w.onopen = () => { if (w === ws) raw('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } }); };
      w.onmessage = e => { if (w !== ws) return; last = Date.now(); let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.topic !== topic) return;
        if (m.event === 'phx_reply' && !joined) { if (m.payload && m.payload.status === 'ok') { joined = true; n = 0; onstate(true); } else w.close(); }
        else if (m.event === 'broadcast' && m.payload && m.payload.event === 'm') onmsg(m.payload.payload);
        else if (m.event === 'phx_error' || m.event === 'phx_close') w.close(); };
      w.onerror = () => {}; w.onclose = () => { if (w === ws) down(); };
    }
    function down() { const was = joined; joined = false; const w = ws; ws = null; if (w) try { w.close(); } catch (e) {} if (was) onstate(false); clearTimeout(retry); if (!dead) retry = setTimeout(open, Math.min(15000, 1000 * Math.pow(1.7, n++))); }
    hb = setInterval(() => { if (!ws) return; if (Date.now() - last > 45000) return down(); if (joined) raw('heartbeat', {}, 'phoenix'); }, 15000);
    open();
    return { send: p => joined && raw('broadcast', { type: 'broadcast', event: 'm', payload: p }), get ok() { return joined; }, get buffered() { return ws ? ws.bufferedAmount : 0; },
      kick() { n = 0; if (!ws) open(); else if (Date.now() - last > 20000) down(); }, close() { dead = true; clearInterval(hb); clearTimeout(retry); const w = ws; ws = null; joined = false; if (w) try { w.close(); } catch (e) {} } };
  }
  // PeerJSの接続と同じ形に見せる。me: 0=操作側 1=映す側
  function link(rm, cid, me) {
    const h = { open: [], data: [], close: [], error: [] }; let key = null, tx = 0, rx = 0, closed = false;
    const nonce = (who, n) => { const u = new Uint8Array(24); u[0] = who + 1; for (let i = 1; i < 7; i++) { u[i] = n % 256; n = Math.floor(n / 256); } return u; };
    const c = { relay: true, cid, on(e, f) { if (h[e]) h[e].push(f); return c; }, fire(e, v) { h[e].slice().forEach(f => f(v)); },
      setKey(pub, sec, secret) { const s = nacl.box.before(pub, sec), t = enc(secret || ''), a = new Uint8Array(s.length + t.length); a.set(s); a.set(t, s.length); key = nacl.hash(a).subarray(0, 32); },
      recv(p) { if (closed || !key) return; if (p.n !== rx) return c.close(); // 途中が抜けたら、つなぎ直して送り直す
        let u = null; try { u = nacl.secretbox.open(un64(p.d), nonce(1 - me, rx), key); } catch (e) {} if (!u) return c.close(); rx++;
        c.fire('data', u[0] ? u.slice ? u.slice(1).buffer : new Uint8Array(u.subarray(1)).buffer : dec(u.subarray(1))); },
      close(quiet) { if (closed) return; closed = true; if (!quiet) rm.send({ k: 'fin', c: cid, o: me }); c.fire('close'); },
      dataChannel: { chunk: 90000, get readyState() { return !closed && key && rm.ok ? 'open' : 'closed'; }, get bufferedAmount() { return rm.buffered; },
        send(d) { const txt = typeof d === 'string', b = txt ? enc(d) : new Uint8Array(d), u = new Uint8Array(b.length + 1); u[0] = txt ? 0 : 1; u.set(b, 1); if (!rm.send({ k: 'd', c: cid, o: me, n: tx, d: b64(nacl.secretbox(u, nonce(me, tx), key)) })) throw Error('relay'); tx++; } } };
    return c;
  }
  return {
    // 映す側:つなぎに来るのを待つ
    host(code, secret, onconn) {
      const cs = {}; const rm = room(code, p => { if (!p || p.o !== 0) return; const c = cs[p.c];
        if (p.k === 'syn' && !c) { try { const kp = nacl.box.keyPair(), l = link(rm, p.c, 1); l.setKey(un64(p.p), kp.secretKey, p.s ? secret : ''); cs[p.c] = l; l.on('close', () => { delete cs[p.c]; }); onconn(l); rm.send({ k: 'ack', c: p.c, o: 1, p: b64(kp.publicKey) }); } catch (e) {} }
        else if (c && p.k === 'd') c.recv(p); else if (c && p.k === 'fin') c.close(true); },
      up => { if (up) rm.send({ k: 'up', o: 1 }); else Object.keys(cs).forEach(k => cs[k].close(true)); });
      return rm;
    },
    // 操作側:つなぎに行く
    connect(code, secret) {
      const kp = nacl.box.keyPair(), cid = id(); let l, t = 0;
      const syn = () => rm.send({ k: 'syn', c: cid, o: 0, p: b64(kp.publicKey), s: secret ? 1 : 0 });
      const rm = room(code, p => { if (!p || p.o !== 1) return;
        if (p.k === 'up') return l.up ? l.close(true) : syn(); // 映す側が開き直した
        if (p.c !== cid) return;
        if (p.k === 'ack' && !l.up) { l.up = true; clearInterval(t); try { l.setKey(un64(p.p), kp.secretKey, secret); } catch (e) { return l.close(); } l.fire('open'); }
        else if (p.k === 'd') l.recv(p); else if (p.k === 'fin') l.close(true); },
      up => { if (up) { syn(); if (!l.up) t = setInterval(syn, 3000); } else l.close(true); });
      l = link(rm, cid, 0); l.on('close', () => { clearInterval(t); setTimeout(() => rm.close(), 200); }); return l;
    }
  };
})();
