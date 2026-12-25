'use strict';
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __values = (this && this.__values) || function(o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
// 端末どうしで直接つなげないとき(WebRTCが無い古いSafariなど)の中継。
// Supabase Realtime の broadcast を通すだけで、データベースは使わない。中身は端末どうしで決めた鍵で暗号化する
var Relay = (function () {
    var URL_ = window.OTONARI_RELAY || 'wss://rafpvacsjrzulqbvvopu.supabase.co/realtime/v1/websocket?vsn=1.0.0&apikey=sb_publishable_kzJ2XBdaOVH_ycY_sIR4Nw_l-9zpCZ8';
    var b64 = function (u) { var s = ''; for (var i = 0; i < u.length; i += 8192)
        s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
    var un64 = function (t) { var s = atob(t), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++)
        u[i] = s.charCodeAt(i); return u; };
    var enc = function (s) { var b = unescape(encodeURIComponent(s)), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++)
        u[i] = b.charCodeAt(i); return u; };
    var dec = function (u) { var s = ''; for (var i = 0; i < u.length; i += 8192)
        s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return decodeURIComponent(escape(s)); };
    var id = function () { return b64(nacl.randomBytes(9)); };
    // 部屋(topic)に入って、切れたら入り直す
    function room(code, onmsg, onstate) {
        var topic = 'realtime:otonari-' + code;
        var ws = null, joined = false, ref = 1, hb = 0, retry = 0, dead = false, n = 0, last = 0;
        var raw = function (event, payload, t) { try {
            ws.send(JSON.stringify({ topic: t || topic, event: event, payload: payload, ref: String(++ref), join_ref: '1' }));
            return true;
        }
        catch (e) {
            return false;
        } };
        function open() {
            if (dead)
                return;
            clearTimeout(retry);
            var w = ws = new WebSocket(URL_);
            last = Date.now();
            w.onopen = function () { if (w === ws)
                raw('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } }); };
            w.onmessage = function (e) {
                if (w !== ws)
                    return;
                last = Date.now();
                var m;
                try {
                    m = JSON.parse(e.data);
                }
                catch (x) {
                    return;
                }
                if (m.topic !== topic)
                    return;
                if (m.event === 'phx_reply' && !joined) {
                    if (m.payload && m.payload.status === 'ok') {
                        joined = true;
                        n = 0;
                        onstate(true);
                    }
                    else
                        w.close();
                }
                else if (m.event === 'broadcast' && m.payload && m.payload.event === 'm')
                    onmsg(m.payload.payload);
                else if (m.event === 'phx_error' || m.event === 'phx_close')
                    w.close();
            };
            w.onerror = function () { };
            w.onclose = function () { if (w === ws)
                down(); };
        }
        function down() { var was = joined; joined = false; var w = ws; ws = null; if (w)
            try {
                w.close();
            }
            catch (e) { } if (was)
            onstate(false); clearTimeout(retry); if (!dead)
            retry = setTimeout(open, Math.min(15000, 1000 * Math.pow(1.7, n++))); }
        hb = setInterval(function () { if (!ws)
            return; if (Date.now() - last > 45000)
            return down(); if (joined)
            raw('heartbeat', {}, 'phoenix'); }, 15000);
        open();
        return { send: function (p) { return joined && raw('broadcast', { type: 'broadcast', event: 'm', payload: p }); }, get ok() { return joined; }, get buffered() { return ws ? ws.bufferedAmount : 0; }, kick: function () { n = 0; if (!ws)
                open();
            else if (Date.now() - last > 20000)
                down(); }, close: function () { dead = true; clearInterval(hb); clearTimeout(retry); var w = ws; ws = null; joined = false; if (w)
                try {
                    w.close();
                }
                catch (e) { } } };
    }
    // PeerJSの接続と同じ形に見せる。me: 0=操作側 1=映す側
    function link(rm, cid, me) {
        var h = { open: [], data: [], close: [], error: [] };
        var key = null, tx = 0, rx = 0, closed = false;
        var nonce = function (who, n) { var u = new Uint8Array(24); u[0] = who + 1; for (var i = 1; i < 7; i++) {
            u[i] = n % 256;
            n = Math.floor(n / 256);
        } return u; };
        var c = { relay: true, cid: cid, on: function (e, f) { if (h[e])
                h[e].push(f); return c; }, fire: function (e, v) { h[e].slice().forEach(function (f) { return f(v); }); }, setKey: function (pub, sec, secret) { var s = nacl.box.before(pub, sec), t = enc(secret || ''), a = new Uint8Array(s.length + t.length); a.set(s); a.set(t, s.length); key = nacl.hash(a).subarray(0, 32); }, recv: function (p) {
                if (closed || !key)
                    return;
                if (p.n !== rx)
                    return c.close(); // 途中が抜けたら、つなぎ直して送り直す
                var u = null;
                try {
                    u = nacl.secretbox.open(un64(p.d), nonce(1 - me, rx), key);
                }
                catch (e) { }
                if (!u)
                    return c.close();
                rx++;
                c.fire('data', u[0] ? u.slice ? u.slice(1).buffer : new Uint8Array(u.subarray(1)).buffer : dec(u.subarray(1)));
            }, close: function (quiet) { if (closed)
                return; closed = true; if (!quiet)
                rm.send({ k: 'fin', c: cid, o: me }); c.fire('close'); }, dataChannel: { chunk: 90000, get readyState() { return !closed && key && rm.ok ? 'open' : 'closed'; }, get bufferedAmount() { return rm.buffered; }, send: function (d) { var txt = typeof d === 'string', b = txt ? enc(d) : new Uint8Array(d), u = new Uint8Array(b.length + 1); u[0] = txt ? 0 : 1; u.set(b, 1); if (!rm.send({ k: 'd', c: cid, o: me, n: tx, d: b64(nacl.secretbox(u, nonce(me, tx), key)) }))
                    throw Error('relay'); tx++; } } };
        return c;
    }
    return {
        // 映す側:つなぎに来るのを待つ
        host: function (code, secret, onconn) {
            var cs = {};
            var rm = room(code, function (p) {
                if (!p || p.o !== 0)
                    return;
                var c = cs[p.c];
                if (p.k === 'syn' && !c) {
                    try {
                        var kp = nacl.box.keyPair(), l = link(rm, p.c, 1);
                        l.setKey(un64(p.p), kp.secretKey, p.s ? secret : '');
                        cs[p.c] = l;
                        l.on('close', function () { delete cs[p.c]; });
                        onconn(l);
                        rm.send({ k: 'ack', c: p.c, o: 1, p: b64(kp.publicKey) });
                    }
                    catch (e) { }
                }
                else if (c && p.k === 'd')
                    c.recv(p);
                else if (c && p.k === 'fin')
                    c.close(true);
            }, function (up) { if (up)
                rm.send({ k: 'up', o: 1 });
            else
                Object.keys(cs).forEach(function (k) { return cs[k].close(true); }); });
            return rm;
        },
        // 操作側:つなぎに行く
        connect: function (code, secret) {
            var kp = nacl.box.keyPair(), cid = id();
            var l, t = 0;
            var syn = function () { return rm.send({ k: 'syn', c: cid, o: 0, p: b64(kp.publicKey), s: secret ? 1 : 0 }); };
            var rm = room(code, function (p) {
                if (!p || p.o !== 1)
                    return;
                if (p.k === 'up')
                    return l.up ? l.close(true) : syn(); // 映す側が開き直した
                if (p.c !== cid)
                    return;
                if (p.k === 'ack' && !l.up) {
                    l.up = true;
                    clearInterval(t);
                    try {
                        l.setKey(un64(p.p), kp.secretKey, secret);
                    }
                    catch (e) {
                        return l.close();
                    }
                    l.fire('open');
                }
                else if (p.k === 'd')
                    l.recv(p);
                else if (p.k === 'fin')
                    l.close(true);
            }, function (up) { if (up) {
                syn();
                if (!l.up)
                    t = setInterval(syn, 3000);
            }
            else
                l.close(true); });
            l = link(rm, cid, 0);
            l.on('close', function () { clearInterval(t); setTimeout(function () { return rm.close(); }, 200); });
            return l;
        }
    };
})();
'use strict';
// ここを直したら build.sh で app.js を作り直す(ES5に変換)。サブ画面側は古いSafariで動くので、新しいAPIは使わないこと
var PREFIX = 'otonari-v1-', MAXEDGE = 2560, CHUNK = 16384, MAXPAGES = 60;
var AUTOS = [0, 30, 60, 120, 300];
var FORCE_OLD = /[?&]old\b/.test(location.search); // 動作確認用:古い端末のふりをする
var RTC = !FORCE_OLD && !!(window.RTCPeerConnection && window.Peer);
if (!NodeList.prototype.forEach)
    NodeList.prototype.forEach = Array.prototype.forEach;
var $ = function (s) { return document.querySelector(s); }, $$ = function (s) { return Array.from(document.querySelectorAll(s)); };
var show = function (s, on) { return $(s).classList.toggle('hidden', !on); };
var store = { get: function (k) { try {
        return localStorage.getItem('ot-' + k) || '';
    }
    catch (e) {
        return '';
    } }, set: function (k, v) { try {
        localStorage.setItem('ot-' + k, v);
    }
    catch (e) { } }, del: function (k) { try {
        localStorage.removeItem('ot-' + k);
    }
    catch (e) { } } };
var rnd = function (n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); };
var visible = function () { return document.visibilityState === 'visible'; };
var ua = navigator.userAgent;
var devName = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows PC' : /Mac/.test(ua) ? 'Mac' : '端末';
var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
var autoLabel = function (s) { return '自動 ' + (!s ? 'なし' : s < 60 ? s + '秒' : s / 60 + '分'); };
var newState = function () { return ({ id: '', n: 1, flip: 0, gray: 0, auto: 0, z: 1, cx: .5, cy: .5 }); };
function send(c, m) { var d = c && c.dataChannel; if (d && d.readyState === 'open') {
    try {
        d.send(JSON.stringify(m));
        return true;
    }
    catch (e) { }
} return false; }
function setLabels(root, st) {
    root.querySelectorAll('[data-a]').forEach(function (b) {
        var a = b.dataset.a;
        if (a === 'n')
            b.textContent = st.n + '枚表示';
        if (a === 'auto') {
            b.textContent = autoLabel(st.auto);
            b.classList.toggle('on', !!st.auto);
        }
        if (a === 'flip' || a === 'gray')
            b.classList.toggle('on', !!st[a]);
    });
}
/* ---------- 映す部分(サブ画面と、操作側のプレビューで共通) ---------- */
var View = /** @class */ (function () {
    function View(el, src) {
        this.el = el;
        this.src = src;
        this.W = this.H = 1;
        this.tiles = [];
        this.key = '';
        this.st = newState();
    }
    View.prototype.size = function (W, H) { this.W = W; this.H = H; this.key = ''; };
    View.prototype.render = function (list, st, smooth) {
        var _this = this;
        this.st = st;
        var i = list.findIndex(function (x) { return x.id === st.id; });
        if (i < 0)
            i = 0;
        var its = list.slice(i, i + st.n), key = st.n + '|' + its.map(function (x) { return x.id + (x.url ? 1 : 0); }).join();
        if (key !== this.key) {
            this.key = key;
            var old_1 = this.tiles;
            this.tiles = its.map(function (it, k) { return _this.make(it, k, st.n); });
            var drop_1 = function () { return old_1.forEach(function (t) { t.node.remove(); if (t.free)
                t.free(); }); };
            // 次の絵が読めてから前の絵を消す(切り替えで真っ黒にしない)
            var first = this.tiles[0];
            if (first && first.img && old_1.length && st.n === 1) {
                var done_1 = false;
                var f = function () { if (!done_1) {
                    done_1 = true;
                    drop_1();
                } };
                first.img.onload = f;
                first.img.onerror = f;
                setTimeout(f, 1500);
            }
            else
                drop_1();
            smooth = false;
        }
        this.place(smooth);
    };
    View.prototype.make = function (it, k, n) {
        var _a = this, W = _a.W, H = _a.H, wide = W >= H;
        var cols = n === 1 ? 1 : n === 4 ? 2 : wide ? 2 : 1, rows = Math.ceil(n / cols), g = n === 1 ? 0 : Math.round(W / 200);
        var w = (W - g * (cols - 1)) / cols, h = (H - g * (rows - 1)) / rows, x = (k % cols) * (w + g), y = Math.floor(k / cols) * (h + g);
        var t = { it: it, x: x, y: y, w: w, h: h };
        if (it.kind === 'text') {
            var d = t.node = document.createElement('div');
            d.className = 'txt';
            d.textContent = it.text;
            Object.assign(d.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
            this.el.appendChild(d);
            var fs = Math.min(w, h) / 4;
            d.style.fontSize = fs + 'px';
            for (var q = 0; q < 24 && (d.scrollHeight > h + 1 || d.scrollWidth > w + 1); q++) {
                fs *= .85;
                d.style.fontSize = fs + 'px';
            }
        }
        else {
            var s = Math.min(w / it.w, h / it.h), fw = it.w * s, fh = it.h * s;
            var m = t.node = t.img = document.createElement('img');
            m.alt = '';
            t.fw = fw;
            t.fh = fh;
            var r = this.src(it);
            m.src = r.url;
            t.free = r.free;
            Object.assign(m.style, { width: fw + 'px', height: fh + 'px', left: x + (w - fw) / 2 + 'px', top: y + (h - fh) / 2 + 'px' });
            this.el.appendChild(m);
        }
        return t;
    };
    View.prototype.place = function (smooth) {
        var st = this.st;
        this.tiles.forEach(function (t) {
            if (!t.img)
                return;
            var f = st.flip ? -1 : 1, z = st.n === 1 ? st.z : 1, one = st.n === 1;
            var tx = one ? (.5 - st.cx) * t.fw * z * f : 0, ty = one ? (.5 - st.cy) * t.fh * z : 0;
            t.img.style.webkitTransition = t.img.style.transition = smooth ? 'transform .12s linear' : 'none';
            t.img.style.transform = "translate3d(".concat(tx, "px,").concat(ty, "px,0) scale(").concat(z * f, ",").concat(z, ")");
            t.img.style.webkitFilter = t.img.style.filter = st.gray ? 'grayscale(1)' : '';
        });
    };
    View.prototype.fix = function (st) {
        var t = this.tiles[0];
        if (!t || !t.img || st.n !== 1) {
            st.z = 1;
            st.cx = st.cy = .5;
            return;
        }
        st.z = clamp(st.z, 1, 8);
        var hx = this.W / (2 * t.fw * st.z), hy = this.H / (2 * t.fh * st.z);
        st.cx = hx >= .5 ? .5 : clamp(st.cx, hx, 1 - hx);
        st.cy = hy >= .5 ? .5 : clamp(st.cy, hy, 1 - hy);
    };
    return View;
}());
/* つまむ・なぞる・払う。cb: zoom() 倍率や位置が変わった / nav(±1) / tap() */
function gestures(el, view, cb) {
    var g = null, moved = false, lastTap = 0, tapTimer = 0, sx = 0, sy = 0, multi = false;
    var ok = function () { return view.st.n === 1 && view.tiles[0] && view.tiles[0].img; };
    var local = function (x, y) { var r = view.el.getBoundingClientRect(); return [x - r.left, y - r.top]; };
    function begin(x, y, d) {
        var st = view.st, t = view.tiles[0], f = st.flip ? -1 : 1;
        if (!ok()) {
            g = null;
            return;
        }
        g = { px: st.cx + (x - view.W / 2) / (t.fw * st.z * f), py: st.cy + (y - view.H / 2) / (t.fh * st.z), d: d, z: st.z };
    }
    function to(x, y, d) {
        if (!g || !ok())
            return;
        var st = view.st, t = view.tiles[0], f = st.flip ? -1 : 1;
        if (g.d && d)
            st.z = clamp(g.z * d / g.d, 1, 8);
        st.cx = g.px - (x - view.W / 2) / (t.fw * st.z * f);
        st.cy = g.py - (y - view.H / 2) / (t.fh * st.z);
        view.fix(st);
        view.place(false);
        cb.zoom();
    }
    function tap(x, y) {
        var n = Date.now();
        if (n - lastTap < 300) {
            lastTap = 0;
            clearTimeout(tapTimer);
            if (!ok())
                return;
            var st = view.st;
            if (st.z > 1.01) {
                st.z = 1;
                st.cx = st.cy = .5;
            }
            else {
                begin(x, y, 1);
                to(x, y, 2.5);
            }
            view.fix(st);
            view.place(true);
            cb.zoom();
            return;
        }
        lastTap = n;
        if (cb.tap)
            tapTimer = setTimeout(cb.tap, 310);
    }
    var T = function (e) { var a = e.touches; if (a.length > 1) {
        var p = local((a[0].clientX + a[1].clientX) / 2, (a[0].clientY + a[1].clientY) / 2);
        return [p[0], p[1], Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY)];
    } return local(a[0].clientX, a[0].clientY); };
    el.addEventListener('touchstart', function (e) { e.preventDefault(); var p = T(e); if (e.touches.length === 1) {
        moved = false;
        multi = false;
        sx = p[0];
        sy = p[1];
    }
    else {
        multi = true;
        moved = true;
    } begin(p[0], p[1], p[2]); }, { passive: false });
    el.addEventListener('touchmove', function (e) { e.preventDefault(); var p = T(e); if (!moved && Math.hypot(p[0] - sx, p[1] - sy) < 8)
        return; moved = true; if (multi || view.st.z > 1.01)
        to(p[0], p[1], p[2]); }, { passive: false });
    el.addEventListener('touchend', function (e) {
        e.preventDefault();
        if (e.touches.length) {
            var p_1 = T(e);
            begin(p_1[0], p_1[1], p_1[2]);
            return;
        }
        var c = e.changedTouches[0], p = local(c.clientX, c.clientY);
        g = null;
        if (!moved)
            tap(p[0], p[1]);
        else if (!multi && view.st.z <= 1.01) {
            var dx = p[0] - sx;
            if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(p[1] - sy) * 1.3)
                cb.nav(dx < 0 ? 1 : -1);
        }
    }, { passive: false });
    el.addEventListener('touchcancel', function () { g = null; });
    // PCのマウス
    var down = false;
    el.addEventListener('mousedown', function (e) { down = true; moved = false; var p = local(e.clientX, e.clientY); sx = p[0]; sy = p[1]; begin(p[0], p[1]); e.preventDefault(); });
    window.addEventListener('mousemove', function (e) { if (!down)
        return; var p = local(e.clientX, e.clientY); if (!moved && Math.hypot(p[0] - sx, p[1] - sy) < 5)
        return; moved = true; if (view.st.z > 1.01)
        to(p[0], p[1]); });
    window.addEventListener('mouseup', function (e) { if (!down)
        return; down = false; g = null; if (!moved) {
        var p = local(e.clientX, e.clientY);
        tap(p[0], p[1]);
    } });
    el.addEventListener('wheel', function (e) { e.preventDefault(); var p = local(e.clientX, e.clientY); begin(p[0], p[1], 1); to(p[0], p[1], Math.exp(-clamp(e.deltaY, -100, 100) / 300)); g = null; }, { passive: false });
}
document.addEventListener('gesturestart', function (e) { return e.preventDefault(); });
/* ---------- サブ画面側 ---------- */
function runMonitor() {
    show('#mon', true);
    document.body.style.overflow = 'hidden';
    var peer = null, tries = 0, code = store.get('code'), secret = store.get('secret'), pairOpen = false, barTimer = 0, autoTimer = 0, saveTimer = 0, asking = null, ord = 0;
    if (!secret)
        store.set('secret', secret = rnd(8));
    var allowed = [];
    try {
        allowed = JSON.parse(store.get('allowed') || '[]');
    }
    catch (e) { }
    var conns = [], list = [];
    var st = newState();
    try {
        Object.assign(st, JSON.parse(store.get('view') || '{}'));
    }
    catch (e) { }
    var view = new View($('#stage'), function (it) { var u = URL.createObjectURL(it.blob); return { url: u, free: function () { return URL.revokeObjectURL(u); } }; });
    /* 保存(ページが読み直されても資料が残るように) */
    var db = null;
    var dbReady = new Promise(function (ok) { try {
        var r_1 = indexedDB.open('otonari', 1);
        r_1.onupgradeneeded = function () { return r_1.result.createObjectStore('items', { keyPath: 'id' }); };
        r_1.onsuccess = function () { db = r_1.result; ok(); };
        r_1.onerror = function () { return ok(); };
    }
    catch (e) {
        ok();
    } setTimeout(ok, 3000); });
    var tx = function (f) { if (!db)
        return; try {
        f(db.transaction('items', 'readwrite').objectStore('items'));
    }
    catch (e) { } };
    var load = function () { return new Promise(function (ok) {
        if (!db)
            return ok();
        try {
            var r_2 = db.transaction('items').objectStore('items').openCursor();
            r_2.onsuccess = function () { var c = r_2.result; if (!c)
                return ok(); var v = c.value; if (v.buf) {
                v.blob = new Blob([v.buf], { type: 'image/jpeg' });
                delete v.buf;
            } list.push(v); c.continue(); };
            r_2.onerror = function () { return ok(); };
        }
        catch (e) {
            ok();
        }
    }); };
    var pub = function (it) { return ({ t: 'item', id: it.id, kind: it.kind, name: it.name, w: it.w, h: it.h, text: it.text, thumb: it.thumb }); };
    var stateMsg = function () { return ({ t: 'st', st: st, vw: innerWidth, vh: innerHeight }); };
    var all = function (m, not) { return conns.forEach(function (c) { if (c._ok && c !== not)
        send(c, m); }); };
    var idx = function () { return Math.max(0, list.findIndex(function (x) { return x.id === st.id; })); };
    function draw(smooth) {
        if (list.length && !list.some(function (x) { return x.id === st.id; }))
            st.id = list[0].id;
        view.render(list, st, smooth);
        view.fix(st);
        view.place(smooth);
        $('#pos').textContent = list.length ? (idx() + 1) + ' / ' + list.length : '0';
        setLabels($('#bar'), st);
        var on = conns.some(function (c) { return c._ok; });
        $('#mstate').textContent = on ? conns.filter(function (c) { return c._ok; }).map(function (c) { return c._name; }).join('・') + 'と接続中' : '未接続(資料はこのまま見られる)';
        show('#pair', pairOpen || (!list.length && !on));
        show('#pair-close', pairOpen);
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () { return store.set('view', JSON.stringify(st)); }, 400);
    }
    function auto() {
        clearTimeout(autoTimer);
        var bar = $('#timer i'), on = st.auto && list.length > st.n;
        show('#timer', on);
        bar.style.transition = 'none';
        bar.style.transform = 'scaleX(0)';
        if (!on)
            return;
        void bar.offsetWidth;
        bar.style.transition = "transform ".concat(st.auto, "s linear");
        bar.style.transform = 'scaleX(1)';
        autoTimer = setTimeout(function () { return act('next'); }, st.auto * 1000);
    }
    function goTo(id) { st.id = id; st.z = 1; st.cx = st.cy = .5; }
    function act(a, arg) {
        var L = list.length;
        if (a === 'next' || a === 'prev') {
            if (!L)
                return;
            var pages = Math.ceil(L / st.n), p = Math.floor(idx() / st.n);
            goTo(list[((p + (a === 'next' ? 1 : -1) + pages) % pages) * st.n].id);
        }
        else if (a === 'show')
            goTo(arg);
        else if (a === 'n') {
            st.n = st.n === 1 ? 2 : st.n === 2 ? 4 : 1;
            st.z = 1;
            st.cx = st.cy = .5;
        }
        else if (a === 'flip' || a === 'gray')
            st[a] = st[a] ? 0 : 1;
        else if (a === 'auto')
            st.auto = AUTOS[(AUTOS.indexOf(st.auto) + 1) % AUTOS.length];
        else if (a === 'del') {
            var i = list.findIndex(function (x) { return x.id === arg; });
            if (i < 0)
                return;
            list.splice(i, 1);
            tx(function (s) { return s.delete(arg); });
            if (st.id === arg)
                goTo(list.length ? list[Math.min(i, list.length - 1)].id : '');
            all({ t: 'gone', id: arg });
        }
        else if (a === 'clear') {
            list.length = 0;
            tx(function (s) { return s.clear(); });
            goTo('');
            all({ t: 'cleared' });
        }
        else if (a === 'qr') {
            pairOpen = true;
            bar(false);
        }
        else if (a === 'role') {
            if (confirm('この端末の役割を選び直す?(映している資料は残る)')) {
                store.del('role');
                location.reload();
            }
            return;
        }
        draw(false);
        if (a !== 'flip' && a !== 'gray')
            auto();
        all(stateMsg());
    }
    function bar(on) { $('#bar').classList.toggle('show', on); clearTimeout(barTimer); if (on)
        barTimer = setTimeout(function () { return bar(false); }, 6000); }
    $('#bar').addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (b) {
        bar(true);
        act(b.dataset.a);
    } });
    $('#pair-close').onclick = function () { pairOpen = false; draw(); };
    var zt = 0;
    var sendZoom = function () { if (!zt)
        zt = setTimeout(function () { zt = 0; all(stateMsg()); draw(false); }, 60); };
    gestures($('#stage'), view, { zoom: sendZoom, nav: function (d) { return act(d > 0 ? 'next' : 'prev'); }, tap: function () { return bar(!$('#bar').classList.contains('show')); } });
    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { view.size(innerWidth, innerHeight); draw(false); all(stateMsg()); }, 120); });
    /* つなぐ */
    var relay = null, relayCode = '';
    function makePeer() {
        if (peer) {
            try {
                peer.destroy();
            }
            catch (e) { }
        }
        if (!code)
            store.set('code', code = String(100000 + parseInt(rnd(4), 16) % 900000));
        if (relayCode !== code) {
            if (relay)
                relay.close();
            relayCode = code;
            relay = Relay.host(code, secret, accept);
        }
        else
            relay.kick();
        $('#mycode').textContent = code;
        qr(location.origin + location.pathname + '#' + code + '.' + secret + (RTC ? '' : '.r'));
        if (!RTC)
            return;
        var p = peer = new Peer(PREFIX + code, Object.assign({ debug: 0 }, window.OTONARI_PEER || {}));
        p.on('open', function () { if (p !== peer)
            return; tries = 0; });
        p.on('connection', function (c) { if (p === peer)
            accept(c); });
        p.on('error', function (e) { if (p !== peer)
            return; if (e.type === 'unavailable-id' && ++tries > 14) {
            tries = 0;
            store.del('code');
            code = '';
        } });
    }
    function qr(t) { var q = qrcode(0, 'M'); q.addData(t); q.make(); var n = q.getModuleCount(); var d = ''; for (var r = 0; r < n; r++)
        for (var c = 0; c < n; c++)
            if (q.isDark(r, c))
                d += "M".concat(c + 3, ",").concat(r + 3, "h1v1h-1z"); $('#qr').innerHTML = "<svg viewBox=\"0 0 ".concat(n + 6, " ").concat(n + 6, "\" shape-rendering=\"crispEdges\"><path d=\"").concat(d, "\"/></svg>"); }
    function accept(c) {
        c._rx = Date.now();
        conns.push(c);
        var up = null;
        var bye = function () { var i = conns.indexOf(c); if (i >= 0)
            conns.splice(i, 1); if (asking === c) {
            asking = null;
            show('#ask', false);
        } draw(); };
        c._bye = function () { bye(); try {
            c.close();
        }
        catch (e) { } };
        c.on('close', bye);
        c.on('error', c._bye);
        c.on('data', function (d) {
            c._rx = Date.now();
            if (typeof d !== 'string') {
                if (!c._ok || !up)
                    return;
                up.parts.push(d);
                up.got += d.byteLength;
                if (up.got >= up.m.size) {
                    var u = up;
                    up = null;
                    finish(u);
                }
                return;
            }
            var m;
            try {
                m = JSON.parse(d);
            }
            catch (e) {
                return;
            }
            if (m.t === 'ping')
                return send(c, { t: 'pong' });
            if (m.t === 'hi') {
                c._name = String(m.name || '端末').slice(0, 20);
                c._key = String(m.key || '');
                if (allowed.indexOf(c._key) >= 0 || m.sec === secret)
                    return welcome(c);
                if (asking && asking !== c)
                    return c._bye();
                asking = c;
                $('#ask-name').textContent = c._name;
                show('#ask', true);
                return send(c, { t: 'ask' });
            }
            if (!c._ok)
                return;
            if (m.t === 'do')
                act(m.a, m.arg);
            else if (m.t === 'z' && m.id === st.id && st.n === 1) {
                st.z = +m.z || 1;
                st.cx = +m.cx;
                st.cy = +m.cy;
                view.st = st;
                view.fix(st);
                view.place(true);
                all(stateMsg(), c);
                clearTimeout(saveTimer);
                saveTimer = setTimeout(function () { return store.set('view', JSON.stringify(st)); }, 400);
            }
            else if (m.t === 'add') {
                up = { m: m, parts: [], got: 0 };
                if (!m.size) {
                    var u = up;
                    up = null;
                    finish(u);
                }
            }
        });
        function finish(u) {
            var m = u.m;
            if (!list.some(function (x) { return x.id === m.id; })) {
                var it_1 = { id: m.id, kind: m.kind, name: m.name, w: m.w, h: m.h, text: m.text, thumb: m.thumb, ord: (ord = Math.max(ord + 1, Date.now())) };
                if (u.parts.length)
                    it_1.blob = new Blob(u.parts, { type: 'image/jpeg' });
                list.push(it_1);
                all(pub(it_1));
                if (it_1.blob) {
                    var r_3 = new FileReader();
                    r_3.onload = function () { var o = Object.assign({}, it_1, { buf: r_3.result }); delete o.blob; tx(function (s) { return s.put(o); }); };
                    r_3.readAsArrayBuffer(it_1.blob);
                }
                else
                    tx(function (s) { return s.put(it_1); });
            }
            send(c, { t: 'got', id: m.id });
            pairOpen = false;
            if (m.show || list.length === 1)
                act('show', m.id);
            else {
                draw();
                if (list.length === st.n + 1)
                    auto();
            }
        }
    }
    function welcome(c) {
        c._ok = true;
        if (c._key && allowed.indexOf(c._key) < 0) {
            allowed.push(c._key);
            allowed = allowed.slice(-20);
            store.set('allowed', JSON.stringify(allowed));
        }
        conns.slice().forEach(function (o) { if (o !== c && o._key === c._key)
            o._bye(); }); // 同じ端末の古い接続は捨てる
        pairOpen = false;
        send(c, { t: 'ok', rtc: RTC, sec: secret });
        list.forEach(function (it) { return send(c, pub(it)); });
        send(c, stateMsg());
        send(c, { t: 'end' });
        draw();
    }
    $('#ask-ok').onclick = function () { var c = asking; asking = null; show('#ask', false); if (c)
        welcome(c); };
    $('#ask-no').onclick = function () { var c = asking; asking = null; show('#ask', false); if (c) {
        send(c, { t: 'no' });
        setTimeout(c._bye, 300);
    } };
    setInterval(function () {
        conns.slice().forEach(function (c) { if (Date.now() - c._rx > (c.relay ? 90000 : 60000))
            c._bye(); });
        if (!visible())
            return;
        if (!RTC)
            return;
        if (!peer || peer.destroyed)
            makePeer();
        else if (peer.disconnected) {
            try {
                peer.reconnect();
            }
            catch (e) {
                makePeer();
            }
        }
    }, 4000);
    var hidAt = 0;
    document.addEventListener('visibilitychange', function () { if (!visible()) {
        hidAt = Date.now();
        return;
    } if (relay)
        relay.kick(); if (Date.now() - hidAt > 20000 && !conns.length)
        makePeer(); });
    dbReady.then(load).then(function () { list.sort(function (a, b) { return a.ord - b.ord; }); view.size(innerWidth, innerHeight); draw(false); auto(); makePeer(); });
    window.__ot = { list: list, conns: conns, get st() { return st; } };
}
/* ---------- 操作側 ---------- */
function runController() {
    var _this = this;
    show('#ctl', true);
    var key = store.get('key');
    if (!key)
        store.set('key', key = rnd(12));
    var code = store.get('to'), sec = store.get('to-sec'), peer = null, conn = null, ok = false, since = 0, fails = 0, rx = 0, want = !!code, mode = RTC ? store.get('to-mode') || 'rtc' : 'relay', lastPing = 0;
    var swap = function () { if (RTC)
        mode = mode === 'rtc' ? 'relay' : 'rtc'; };
    var list = [], next = null, st = newState(), vw = 1024, vh = 768;
    var local = new Map(), jobs = [];
    var busy = false, wait = null, total = 0, doneN = 0;
    var view = new View($('#pad-in'), function (it) { return ({ url: local.get(it.id) || it.thumb }); });
    var say = function (t) { $('#msg').textContent = t || ''; };
    /* 裏に回ってもつないでおく。iOSのSafariは裏のページを止めるが、音を再生中なら止めないので、聞こえない音を流し続ける */
    var mobile = /iPhone|iPad|Android/.test(devName);
    var bgOn = store.get('bg') !== '0', au = null, playing = false;
    var alive = function () { return visible() || playing || !mobile; };
    function hush() {
        var sr = 8000, n = sr * 20, b = new DataView(new ArrayBuffer(44 + n * 2)), w = function (o, t) { for (var i = 0; i < t.length; i++)
            b.setUint8(o + i, t.charCodeAt(i)); };
        w(0, 'RIFF');
        b.setUint32(4, 36 + n * 2, true);
        w(8, 'WAVEfmt ');
        b.setUint32(16, 16, true);
        b.setUint16(20, 1, true);
        b.setUint16(22, 1, true);
        b.setUint32(24, sr, true);
        b.setUint32(28, sr * 2, true);
        b.setUint16(32, 2, true);
        b.setUint16(34, 16, true);
        w(36, 'data');
        b.setUint32(40, n * 2, true);
        for (var i = 0; i < n; i++)
            b.setInt16(44 + i * 2, i % 97 ? 0 : 1, true);
        return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
    }
    function bgLabel() {
        var b = $('#bg');
        show('#bg-box', mobile || FORCE_OLD);
        b.classList.toggle('on', bgOn);
        b.textContent = '裏でもつないでおく:' + (bgOn ? 'オン' : 'オフ');
        $('#bg-note').textContent = !bgOn ? '別のアプリに切り替えると切れる。戻ればつながり直す' : playing ? '別のアプリを使っていても切れない。そのかわり、ほかのアプリの音楽は止まる' : '画面のどこかを一度押すと有効になる';
    }
    function hold() {
        if (!mobile || !bgOn || !want || !code || playing)
            return;
        if (!au) {
            au = document.createElement('audio');
            au.src = hush();
            au.loop = true;
            au.setAttribute('playsinline', '');
            au.addEventListener('playing', function () { playing = true; bgLabel(); });
            au.addEventListener('pause', function () { playing = false; bgLabel(); });
            try {
                if (navigator.audioSession)
                    navigator.audioSession.type = 'playback';
                if (navigator.mediaSession)
                    navigator.mediaSession.metadata = new MediaMetadata({ title: 'おとなり', artist: 'サブ画面とつないでいます' });
            }
            catch (e) { }
        }
        var q = au.play();
        if (q && q.catch)
            q.catch(function () { });
    }
    document.addEventListener('click', hold, true);
    document.addEventListener('touchend', hold, true);
    document.addEventListener('visibilitychange', function () { if (visible())
        hold(); });
    $('#bg').onclick = function () { bgOn = !bgOn; store.set('bg', bgOn ? '1' : '0'); if (bgOn)
        hold();
    else if (au)
        au.pause(); bgLabel(); };
    function fit() { var b = $('#pad'), W = b.clientWidth, H = b.clientHeight; if (!W)
        return; var s = Math.min(W / vw, H / vh), w = Math.round(vw * s), h = Math.round(vh * s); Object.assign($('#pad-in').style, { width: w + 'px', height: h + 'px', left: (W - w) / 2 + 'px', top: (H - h) / 2 + 'px' }); if (w !== view.W || h !== view.H)
        view.size(w, h); }
    function draw() {
        show('#join', !ok && !list.length || !code);
        show('#panel', ok || list.length);
        $('#panel').classList.toggle('off', !ok);
        $('#cstate').textContent = ok ? '接続中' : want ? 'つないでいます…' : '未接続';
        $('#cstate').classList.toggle('on', ok);
        fit();
        view.render(list, st, false);
        setLabels($('#ctl'), st);
        show('#pad-empty', !list.length);
        show('#pad-in', list.length);
        show('#clear', list.length);
        show('#pad-hint', list.length && st.n === 1);
        $$('#thumbs .th').forEach(function (n) { return n.classList.toggle('on', n.dataset.id === st.id); });
    }
    function thumbNode(it) {
        var d = document.createElement('div');
        d.className = 'th';
        d.dataset.id = it.id;
        if (it.kind === 'text') {
            var p = document.createElement('p');
            p.textContent = it.text;
            d.appendChild(p);
        }
        else {
            var i = new Image();
            i.src = it.thumb;
            i.alt = it.name || '';
            d.appendChild(i);
        }
        var b = document.createElement('button');
        b.textContent = '✕';
        b.setAttribute('aria-label', '消す');
        d.appendChild(b);
        return d;
    }
    function relist() { var t = $('#thumbs'); t.textContent = ''; list.forEach(function (it) { return t.appendChild(thumbNode(it)); }); }
    $('#thumbs').onclick = function (e) { var n = e.target.closest('.th'); if (n)
        cmd(e.target.closest('button') ? 'del' : 'show', n.dataset.id); };
    function cmd(a, arg) { if (!ok)
        return say('いまはつながっていない。つながったらもう一度押してね'); say(''); send(conn, { t: 'do', a: a, arg: arg }); }
    $('#ctl').addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (b)
        cmd(b.dataset.a); });
    var zt = 0;
    gestures($('#pad'), view, { zoom: function () { if (!zt)
            zt = setTimeout(function () { zt = 0; send(conn, { t: 'z', id: st.id, z: st.z, cx: st.cx, cy: st.cy }); }, conn && conn.relay ? 80 : 33); }, nav: function (d) { return cmd(d > 0 ? 'next' : 'prev'); } });
    window.addEventListener('resize', draw);
    /* つなぐ */
    function makePeer() {
        if (peer) {
            try {
                peer.destroy();
            }
            catch (e) { }
        }
        var p = peer = new Peer(Object.assign({ debug: 0 }, window.OTONARI_PEER || {}));
        p.on('open', function () { if (p === peer)
            join(); });
        p.on('error', function (e) { if (p !== peer)
            return; if (e.type === 'peer-unavailable') {
            drop();
            swap();
            join();
        }
        else if (e.type === 'network' && !ok)
            say('ネットにつながっていないみたい'); });
    }
    function join() {
        if (conn || !want || !code || !alive())
            return;
        if (mode === 'relay')
            return hook(Relay.connect(code, sec));
        if (!peer || peer.destroyed)
            return makePeer();
        if (peer.disconnected) {
            try {
                peer.reconnect();
            }
            catch (e) {
                makePeer();
            }
            return;
        }
        if (!peer.open)
            return;
        hook(peer.connect(PREFIX + code, { reliable: true, serialization: 'raw' }));
    }
    function hook(c) {
        conn = c || null;
        if (!c)
            return;
        since = Date.now();
        c.on('open', function () { if (c !== conn)
            return c.close(); c._open = true; rx = lastPing = Date.now(); send(c, { t: 'hi', key: key, name: devName, sec: sec }); });
        c.on('data', function (d) { if (c === conn) {
            rx = Date.now();
            onMsg(d);
        } });
        c.on('close', function () { if (c !== conn)
            return; drop(); if (c.relay && c._open)
            setTimeout(join, 300); });
        c.on('error', function () { if (c === conn)
            drop(); });
    }
    function drop() { var c = conn; conn = null; ok = false; next = null; if (c)
        try {
            c.close();
        }
        catch (e) { } if (wait) {
        var w = wait;
        wait = null;
        w.no();
    } draw(); }
    function onMsg(d) {
        var m;
        try {
            m = JSON.parse(d);
        }
        catch (e) {
            return;
        }
        if (m.t === 'ask')
            say('サブ画面に出ている「許可する」を押してね');
        else if (m.t === 'no') {
            want = false;
            say('サブ画面で断られた');
            drop();
        }
        else if (m.t === 'ok') {
            next = [];
            if (m.sec)
                store.set('to-sec', sec = m.sec);
            store.set('to-mode', m.rtc && RTC ? 'rtc' : 'relay');
        }
        else if (m.t === 'item') {
            if (next)
                next.push(m);
            else {
                list.push(m);
                $('#thumbs').appendChild(thumbNode(m));
                draw();
            }
        }
        else if (m.t === 'st') {
            st = m.st;
            vw = m.vw;
            vh = m.vh;
            if (!next)
                draw();
        }
        else if (m.t === 'end') {
            list = next || [];
            next = null;
            ok = true;
            fails = 0;
            say('');
            relist();
            draw();
            pump();
        }
        else if (m.t === 'gone') {
            list = list.filter(function (x) { return x.id !== m.id; });
            free(m.id);
            var n = $$('#thumbs .th').find(function (x) { return x.dataset.id === m.id; });
            if (n)
                n.remove();
            draw();
        }
        else if (m.t === 'cleared') {
            list.forEach(function (x) { return free(x.id); });
            list = [];
            relist();
            draw();
        }
        else if (m.t === 'got') {
            if (wait && wait.id === m.id) {
                var w = wait;
                wait = null;
                w.ok();
            }
        }
    }
    function free(id) { var u = local.get(id); if (u) {
        URL.revokeObjectURL(u);
        local.delete(id);
    } }
    setInterval(function () {
        if (!alive())
            return;
        if (conn) {
            if (conn._open) {
                var w = conn.relay ? 9000 : 0;
                if (Date.now() - lastPing > w) {
                    lastPing = Date.now();
                    send(conn, { t: 'ping' });
                }
                if (Date.now() - rx > (conn.relay ? 25000 : 13000))
                    drop();
            }
            else if (Date.now() - since > (conn.relay ? 10000 : 12000)) {
                var rl = conn.relay;
                drop();
                swap();
                if (rl && ++fails > 1)
                    say('サブ画面が見つからない。古いほうで「おとなり」を開いているか、数字が合っているか、ネットにつながっているか確かめてね');
            }
        }
        if (!conn)
            join();
    }, 3000);
    document.addEventListener('visibilitychange', function () { if (!visible())
        return; if (conn && conn._open) {
        var t_1 = Date.now();
        send(conn, { t: 'ping' });
        var c_1 = conn;
        setTimeout(function () { if (conn === c_1 && rx < t_1) {
            drop();
            join();
        } }, conn.relay ? 4000 : 2500);
    }
    else
        join(); });
    $('#go').onclick = function () { var v = $('#code-in').value.replace(/[０-９]/g, function (x) { return String.fromCharCode(x.charCodeAt(0) - 65248); }).replace(/\D/g, ''); if (v.length !== 6)
        return say('6けたの数字を入れてね'); if (v !== code) {
        sec = '';
        store.del('to-sec');
        mode = RTC ? 'rtc' : 'relay';
    } code = v; store.set('to', code); want = true; fails = 0; say(''); if (conn)
        drop(); draw(); join(); };
    $('#code-in').addEventListener('keydown', function (e) { if (e.key === 'Enter')
        $('#go').click(); });
    $('#c-role').onclick = function () { ['role', 'to', 'to-sec', 'to-mode'].forEach(store.del); location.hash = ''; location.reload(); };
    /* 送る */
    var canvas = function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; return [c, x]; };
    var pack = function (cv) { return __awaiter(_this, void 0, void 0, function () { var blob, s, a, o; return __generator(this, function (_a) {
        switch (_a.label) {
            case 0: return [4 /*yield*/, new Promise(function (r) { return cv.toBlob(r, 'image/jpeg', .9); })];
            case 1:
                blob = _a.sent();
                if (!blob)
                    throw 0;
                s = Math.min(1, 240 / Math.max(cv.width, cv.height)), a = canvas(Math.max(1, Math.round(cv.width * s)), Math.max(1, Math.round(cv.height * s)));
                a[1].drawImage(cv, 0, 0, a[0].width, a[0].height);
                o = { kind: 'img', blob: blob, w: cv.width, h: cv.height, thumb: a[0].toDataURL('image/jpeg', .65) };
                cv.width = cv.height = a[0].width = 0;
                return [2 /*return*/, o];
        }
    }); }); };
    var fromImage = function (f) { return new Promise(function (ok_, no) {
        var u = URL.createObjectURL(f), i = new Image();
        i.onerror = function () { URL.revokeObjectURL(u); no(Error('読めない画像')); };
        i.onload = function () { var s = Math.min(1, MAXEDGE / Math.max(i.naturalWidth, i.naturalHeight)), a = canvas(Math.max(1, Math.round(i.naturalWidth * s)), Math.max(1, Math.round(i.naturalHeight * s))); a[1].drawImage(i, 0, 0, a[0].width, a[0].height); URL.revokeObjectURL(u); pack(a[0]).then(ok_, no); };
        i.src = u;
    }); };
    var script = function (s) { return new Promise(function (r, n) { var e = document.createElement('script'); e.src = s; e.onload = r; e.onerror = n; document.head.appendChild(e); }); };
    var pdfLib = null;
    function loadPdf() {
        var _this = this;
        return pdfLib || (pdfLib = (function () { return __awaiter(_this, void 0, void 0, function () { return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, script('vendor/pdf.min.js')];
                case 1:
                    _a.sent();
                    return [4 /*yield*/, script('vendor/cmaps.js')];
                case 2:
                    _a.sent();
                    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', location.href).href;
                    return [2 /*return*/];
            }
        }); }); })().catch(function (e) { pdfLib = null; throw e; }));
    }
    var CMF = /** @class */ (function () {
        function CMF() {
        }
        CMF.prototype.fetch = function (_a) {
            return __awaiter(this, arguments, void 0, function (_b) {
                var b;
                var name = _b.name;
                return __generator(this, function (_c) {
                    b = CMAPS[name];
                    if (!b)
                        throw Error('cmap ' + name);
                    return [2 /*return*/, { cMapData: Uint8Array.from(atob(b), function (c) { return c.charCodeAt(0); }), compressionType: 1 }];
                });
            });
        };
        return CMF;
    }());
    var notes = [];
    function addFiles(files) {
        return __awaiter(this, void 0, void 0, function () {
            var first, put, _loop_1, files_1, files_1_1, f, e_1_1;
            var e_1, _a;
            var _this = this;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        first = true;
                        notes = [];
                        files = Array.from(files);
                        if (!files.length)
                            return [2 /*return*/];
                        put = function (name, make) { jobs.push({ id: rnd(8), name: name, make: make, show: first }); first = false; total++; };
                        _loop_1 = function (f) {
                            var doc_1, n_1, _c, _d, _loop_2, p, e_2;
                            var _e;
                            return __generator(this, function (_f) {
                                switch (_f.label) {
                                    case 0:
                                        if (!(f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) return [3 /*break*/, 7];
                                        $('#prog').textContent = 'PDFを開いています…';
                                        _f.label = 1;
                                    case 1:
                                        _f.trys.push([1, 5, , 6]);
                                        return [4 /*yield*/, loadPdf()];
                                    case 2:
                                        _f.sent();
                                        _d = (_c = pdfjsLib).getDocument;
                                        _e = {};
                                        return [4 /*yield*/, f.arrayBuffer()];
                                    case 3: return [4 /*yield*/, _d.apply(_c, [(_e.data = _f.sent(), _e.CMapReaderFactory = CMF, _e.cMapUrl = 'x/', _e.cMapPacked = true, _e.useWorkerFetch = false, _e)]).promise];
                                    case 4:
                                        doc_1 = _f.sent(), n_1 = Math.min(doc_1.numPages, MAXPAGES);
                                        if (doc_1.numPages > n_1)
                                            notes.push("".concat(f.name, " \u306F").concat(doc_1.numPages, "\u30DA\u30FC\u30B8\u3042\u308B\u306E\u3067\u3001\u6700\u521D\u306E").concat(n_1, "\u30DA\u30FC\u30B8\u3060\u3051\u9001\u3063\u305F"));
                                        _loop_2 = function (p) {
                                            put(f.name + ' p' + p, function () { return __awaiter(_this, void 0, void 0, function () { var pg, v1, v, a; return __generator(this, function (_a) {
                                                switch (_a.label) {
                                                    case 0: return [4 /*yield*/, doc_1.getPage(p)];
                                                    case 1:
                                                        pg = _a.sent(), v1 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 2200 / Math.max(v1.width, v1.height) }), a = canvas(Math.round(v.width), Math.round(v.height));
                                                        return [4 /*yield*/, pg.render({ canvasContext: a[1], viewport: v }).promise];
                                                    case 2:
                                                        _a.sent();
                                                        pg.cleanup();
                                                        if (p === n_1)
                                                            setTimeout(function () { return doc_1.destroy(); }, 5000);
                                                        return [2 /*return*/, pack(a[0])];
                                                }
                                            }); }); });
                                        };
                                        for (p = 1; p <= n_1; p++) {
                                            _loop_2(p);
                                        }
                                        return [3 /*break*/, 6];
                                    case 5:
                                        e_2 = _f.sent();
                                        notes.push(f.name + (e_2 && e_2.name === 'PasswordException' ? ' はパスワードつきなので開けない' : ' は開けなかった'));
                                        return [3 /*break*/, 6];
                                    case 6: return [3 /*break*/, 8];
                                    case 7:
                                        if (/^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i.test(f.name))
                                            put(f.name || '画像', function () { return fromImage(f); });
                                        else
                                            notes.push(f.name + ' は映せない種類(画像とPDFだけ)');
                                        _f.label = 8;
                                    case 8: return [2 /*return*/];
                                }
                            });
                        };
                        _b.label = 1;
                    case 1:
                        _b.trys.push([1, 6, 7, 8]);
                        files_1 = __values(files), files_1_1 = files_1.next();
                        _b.label = 2;
                    case 2:
                        if (!!files_1_1.done) return [3 /*break*/, 5];
                        f = files_1_1.value;
                        return [5 /*yield**/, _loop_1(f)];
                    case 3:
                        _b.sent();
                        _b.label = 4;
                    case 4:
                        files_1_1 = files_1.next();
                        return [3 /*break*/, 2];
                    case 5: return [3 /*break*/, 8];
                    case 6:
                        e_1_1 = _b.sent();
                        e_1 = { error: e_1_1 };
                        return [3 /*break*/, 8];
                    case 7:
                        try {
                            if (files_1_1 && !files_1_1.done && (_a = files_1.return)) _a.call(files_1);
                        }
                        finally { if (e_1) throw e_1.error; }
                        return [7 /*endfinally*/];
                    case 8:
                        prog();
                        pump();
                        return [2 /*return*/];
                }
            });
        });
    }
    function prog() { $('#prog').textContent = jobs.length ? "\u9001\u4FE1\u4E2D ".concat(doneN + 1, " / ").concat(total) + (ok ? '' : '(つながったら続きを送る)') : notes.join(' / '); }
    function pump() {
        return __awaiter(this, void 0, void 0, function () {
            var j, _a, e_3, e_4;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        if (busy)
                            return [2 /*return*/];
                        busy = true;
                        _b.label = 1;
                    case 1:
                        if (!(jobs.length && ok)) return [3 /*break*/, 10];
                        j = jobs[0];
                        prog();
                        _b.label = 2;
                    case 2:
                        _b.trys.push([2, 5, , 6]);
                        if (!!j.data) return [3 /*break*/, 4];
                        _a = j;
                        return [4 /*yield*/, j.make()];
                    case 3:
                        _a.data = _b.sent();
                        _b.label = 4;
                    case 4: return [3 /*break*/, 6];
                    case 5:
                        e_3 = _b.sent();
                        jobs.shift();
                        doneN++;
                        notes.push(j.name + ' は読めなかった');
                        return [3 /*break*/, 1];
                    case 6:
                        _b.trys.push([6, 8, , 9]);
                        return [4 /*yield*/, upload(j)];
                    case 7:
                        _b.sent();
                        jobs.shift();
                        doneN++;
                        return [3 /*break*/, 9];
                    case 8:
                        e_4 = _b.sent();
                        return [3 /*break*/, 10];
                    case 9: return [3 /*break*/, 1];
                    case 10:
                        busy = false;
                        if (!jobs.length)
                            total = doneN = 0;
                        prog();
                        if (jobs.length && ok)
                            setTimeout(pump, 500);
                        return [2 /*return*/];
                }
            });
        });
    }
    function upload(j) {
        return __awaiter(this, void 0, void 0, function () {
            var d, c, ch, buf, _a, gt, got, CH, o;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        d = j.data, c = conn, ch = c && c.dataChannel;
                        if (!ch)
                            throw 0;
                        if (!d.blob) return [3 /*break*/, 2];
                        return [4 /*yield*/, new Response(d.blob).arrayBuffer()];
                    case 1:
                        _a = _b.sent();
                        return [3 /*break*/, 3];
                    case 2:
                        _a = new ArrayBuffer(0);
                        _b.label = 3;
                    case 3:
                        buf = _a;
                        if (d.blob && !local.has(j.id))
                            local.set(j.id, URL.createObjectURL(d.blob));
                        gt = 0;
                        got = new Promise(function (ok_, no) { wait = { id: j.id, ok: ok_, no: no }; });
                        got.catch(function () { });
                        if (!send(c, { t: 'add', id: j.id, kind: d.kind, name: j.name, w: d.w, h: d.h, text: d.text, thumb: d.thumb, size: buf.byteLength, show: !!j.show }))
                            throw 0;
                        CH = ch.chunk || CHUNK;
                        o = 0;
                        _b.label = 4;
                    case 4:
                        if (!(o < buf.byteLength)) return [3 /*break*/, 9];
                        _b.label = 5;
                    case 5:
                        if (!(ch.bufferedAmount > (c.relay ? 200000 : 1 << 20))) return [3 /*break*/, 7];
                        return [4 /*yield*/, new Promise(function (r) { return setTimeout(r, 15); })];
                    case 6:
                        _b.sent();
                        if (c !== conn)
                            throw 0;
                        return [3 /*break*/, 5];
                    case 7:
                        if (c !== conn || ch.readyState !== 'open')
                            throw 0;
                        ch.send(buf.slice(o, o + CH));
                        _b.label = 8;
                    case 8:
                        o += CH;
                        return [3 /*break*/, 4];
                    case 9:
                        gt = setTimeout(function () { if (wait && wait.id === j.id && conn === c)
                            drop(); }, 30000); // 届いた返事が来なければつなぎ直して送り直す
                        _b.label = 10;
                    case 10:
                        _b.trys.push([10, , 12, 13]);
                        return [4 /*yield*/, got];
                    case 11:
                        _b.sent();
                        return [3 /*break*/, 13];
                    case 12:
                        clearTimeout(gt);
                        return [7 /*endfinally*/];
                    case 13: return [2 /*return*/];
                }
            });
        });
    }
    $('#pick').onclick = function () { return $('#file').click(); };
    $('#file').onchange = function (e) { addFiles(e.target.files); e.target.value = ''; };
    $('#paste').onclick = function () { return __awaiter(_this, void 0, void 0, function () {
        var fs, text, _a, _b, it, t, _c, _d, _e, e_5_1, e_6;
        var e_5, _f;
        return __generator(this, function (_g) {
            switch (_g.label) {
                case 0:
                    _g.trys.push([0, 13, , 14]);
                    fs = [];
                    text = '';
                    _g.label = 1;
                case 1:
                    _g.trys.push([1, 10, 11, 12]);
                    return [4 /*yield*/, navigator.clipboard.read()];
                case 2:
                    _a = __values.apply(void 0, [_g.sent()]), _b = _a.next();
                    _g.label = 3;
                case 3:
                    if (!!_b.done) return [3 /*break*/, 9];
                    it = _b.value;
                    t = it.types.find(function (x) { return /^image\/(png|jpe?g|heic)/.test(x); });
                    if (!t) return [3 /*break*/, 5];
                    _d = (_c = fs).push;
                    _e = File.bind;
                    return [4 /*yield*/, it.getType(t)];
                case 4:
                    _d.apply(_c, [new (_e.apply(File, [void 0, [_g.sent()], '貼り付け', { type: t }]))()]);
                    return [3 /*break*/, 8];
                case 5:
                    if (!it.types.includes('text/plain')) return [3 /*break*/, 8];
                    return [4 /*yield*/, it.getType('text/plain')];
                case 6: return [4 /*yield*/, (_g.sent()).text()];
                case 7:
                    text = _g.sent();
                    _g.label = 8;
                case 8:
                    _b = _a.next();
                    return [3 /*break*/, 3];
                case 9: return [3 /*break*/, 12];
                case 10:
                    e_5_1 = _g.sent();
                    e_5 = { error: e_5_1 };
                    return [3 /*break*/, 12];
                case 11:
                    try {
                        if (_b && !_b.done && (_f = _a.return)) _f.call(_a);
                    }
                    finally { if (e_5) throw e_5.error; }
                    return [7 /*endfinally*/];
                case 12:
                    if (fs.length)
                        addFiles(fs);
                    else if (text)
                        addText(text);
                    else
                        say('コピーした画像や文字がない');
                    return [3 /*break*/, 14];
                case 13:
                    e_6 = _g.sent();
                    say('貼り付けできなかった。先に画像か文字をコピーしてね');
                    return [3 /*break*/, 14];
                case 14: return [2 /*return*/];
            }
        });
    }); };
    function addText(t) { t = t.trim().slice(0, 4000); if (!t)
        return; notes = []; total++; jobs.push({ id: rnd(8), name: '文字', show: true, data: { kind: 'text', text: t, w: 4, h: 3 } }); pump(); }
    $('#memo').onclick = function () { $('#memo-box').classList.toggle('hidden'); $('#memo-t').focus(); };
    $('#memo-ok').onclick = function () { addText($('#memo-t').value); $('#memo-t').value = ''; show('#memo-box', false); };
    $('#clear').onclick = function () { if (confirm('サブ画面の資料を全部消す?'))
        cmd('clear'); };
    document.addEventListener('paste', function (e) { if (/INPUT|TEXTAREA/.test(e.target.tagName))
        return; var f = e.clipboardData && e.clipboardData.files; if (f && f.length) {
        e.preventDefault();
        addFiles(f);
    } });
    document.addEventListener('dragover', function (e) { e.preventDefault(); document.body.classList.add('over'); });
    document.addEventListener('dragleave', function (e) { if (!e.relatedTarget)
        document.body.classList.remove('over'); });
    document.addEventListener('drop', function (e) { e.preventDefault(); document.body.classList.remove('over'); if (e.dataTransfer.files.length)
        addFiles(e.dataTransfer.files); });
    window.__ot = { get list() { return list; }, get st() { return st; }, addFiles: addFiles };
    bgLabel();
    draw();
    if (mode === 'rtc')
        makePeer();
    else
        join();
    if (FORCE_OLD)
        window.__ot.audio = function () { return au; };
}
/* ---------- 起動 ---------- */
(function () {
    var m = /^#(\d{6})\.([0-9a-f]+)(\.r)?$/.exec(location.hash);
    if (m) {
        store.set('to', m[1]);
        store.set('to-sec', m[2]);
        store.set('to-mode', m[3] ? 'relay' : 'rtc');
        store.set('role', 'ctl');
        try {
            history.replaceState(null, '', location.pathname);
        }
        catch (e) { }
    }
    var start = function (r) { store.set('role', r); show('#start', false); if (r === 'mon') {
        var s = document.createElement('script');
        s.src = 'vendor/qrcode.js';
        s.onload = runMonitor;
        document.head.appendChild(s);
    }
    else
        runController(); };
    var r = store.get('role');
    if (r === 'mon' || r === 'ctl')
        start(r);
    else {
        show('#start', true);
        $('#as-mon').onclick = function () { return start('mon'); };
        $('#as-ctl').onclick = function () { return start('ctl'); };
    }
    if (window.__boot)
        window.__boot();
    if ('serviceWorker' in navigator && !window.OTONARI_PEER && !FORCE_OLD)
        navigator.serviceWorker.register('sw.js').catch(function () { });
})();
