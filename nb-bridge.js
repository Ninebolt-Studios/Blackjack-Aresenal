/* Ninebolt bridge for Blackjack: Arsenal (made by Hunter Meilies, ported by Ninebolt Studios).
   The game was built on Base44. This file answers the game's Base44 calls right here in the page,
   using Ninebolt accounts (Firebase), so the game runs on Ninebolt's own hosting without changing it.
   - sign in / register: Ninebolt accounts (the same login as every Ninebolt game)
   - game records (profile, weapons, matches, bots, missions): saved to your Ninebolt save, synced across devices
   - Base44-only extras (analytics, page logs, server functions): answered so the game falls back to its built-in logic */
(function () {
  'use strict';
  var BASE = '/Blackjack-Aresenal';
  var FB_CFG = { apiKey: 'AIzaSyAptGcd7k_mjVwkZPdnMLgR-4KPABtBOPU', authDomain: 'dustline-8da4d.firebaseapp.com', projectId: 'dustline-8da4d', storageBucket: 'dustline-8da4d.firebasestorage.app', messagingSenderId: '288529644668', appId: '1:288529644668:web:5e8f9a3b2c1d4e6f7a8b9c' };
  var FBV = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var ENTITIES = ['PlayerProfile', 'PlayerWeapon', 'MatchRecord', 'BotRecord', 'MissionRecord'];
  var LS = 'nb-bja-';

  /* ---------- Firebase ---------- */
  function loadJs(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('load ' + src)); }; (document.head || document.documentElement).appendChild(s); }); }
  var fb = null, authReady = null;
  function firebaseReady() {
    if (fb) return fb;
    fb = loadJs(FBV + 'firebase-app-compat.js').then(function () { return Promise.all([loadJs(FBV + 'firebase-auth-compat.js'), loadJs(FBV + 'firebase-firestore-compat.js')]); }).then(function () {
      var app = (firebase.apps && firebase.apps.length) ? firebase.app() : firebase.initializeApp(FB_CFG);
      authReady = new Promise(function (ok) { var un = firebase.auth().onAuthStateChanged(function (u) { un(); ok(u); }); });
      return app;
    });
    return fb;
  }
  function auth() { return firebaseReady().then(function () { return authReady; }).then(function () { return firebase.auth(); }); }
  function currentUser() { return auth().then(function (a) { return a.currentUser; }); }

  /* ---------- your saved game data ---------- */
  var DATA = null, DATA_UID = null, saveTimer = 0;
  function emptyData() { var d = { user: {} }; ENTITIES.forEach(function (e) { d[e] = {}; }); return d; }
  function loadData(u) {
    if (DATA && DATA_UID === u.uid) return Promise.resolve(DATA);
    var local = null; try { local = JSON.parse(localStorage.getItem(LS + u.uid) || 'null'); } catch (e) {}
    return firebase.firestore().collection('saves').doc(u.uid).get().then(function (snap) {
      var cloud = snap.exists && snap.data().bja ? snap.data().bja : null;
      var cloudAt = snap.exists ? (snap.data().bjaAt || 0) : 0, localAt = local ? (local._at || 0) : 0;
      DATA = (cloud && cloudAt >= localAt) ? cloud : (local || cloud || emptyData());
      ENTITIES.forEach(function (e) { DATA[e] = DATA[e] || {}; }); DATA.user = DATA.user || {};
      DATA_UID = u.uid; return DATA;
    }).catch(function () { DATA = local || emptyData(); DATA_UID = u.uid; return DATA; });
  }
  function persist() {
    if (!DATA || !DATA_UID) return; DATA._at = Date.now();
    // keep match history short so the save stays small
    var m = Object.values(DATA.MatchRecord || {}); if (m.length > 120) { m.sort(function (a, b) { return a.created_date < b.created_date ? 1 : -1; }); DATA.MatchRecord = {}; m.slice(0, 100).forEach(function (r) { DATA.MatchRecord[r.id] = r; }); }
    try { localStorage.setItem(LS + DATA_UID, JSON.stringify(DATA)); } catch (e) {}
    clearTimeout(saveTimer); var uid = DATA_UID, snap = JSON.parse(JSON.stringify(DATA));
    saveTimer = setTimeout(function () { firebase.firestore().collection('saves').doc(uid).set({ bja: snap, bjaAt: snap._at }, { merge: true }).catch(function () {}); }, 900);
  }
  addEventListener('pagehide', function () { if (saveTimer && DATA && DATA_UID) { clearTimeout(saveTimer); saveTimer = 0; try { firebase.firestore().collection('saves').doc(DATA_UID).set({ bja: DATA, bjaAt: DATA._at || Date.now() }, { merge: true }); } catch (e) {} } });

  /* ---------- helpers ---------- */
  function hexId() { var s = ''; for (var i = 0; i < 24; i++) s += '0123456789abcdef'[Math.random() * 16 | 0]; return s; }
  function now() { return new Date().toISOString(); }
  function res(status, body) { return { status: status, body: body }; }
  function err(status, msg) { return res(status, { detail: msg, message: msg, error: { message: msg } }); }
  function me(u) {
    var extra = (DATA && DATA_UID === u.uid && DATA.user) || {};
    var name = extra.full_name || u.displayName || (u.email || 'Player').split('@')[0];
    return Object.assign({ id: u.uid, email: u.email, full_name: name, role: 'user', disabled: false, is_verified: true, app_id: '6af67c4974e46af7a6bb1200', created_date: (u.metadata && u.metadata.creationTime) ? new Date(u.metadata.creationTime).toISOString() : now(), updated_date: now() }, extra, { id: u.uid, email: u.email });
  }
  function token(u) { return 'nb.' + u.uid; }
  var ERR = { 'auth/invalid-email': 'That email does not look right.', 'auth/missing-password': 'Type a password.', 'auth/weak-password': 'Password needs at least 6 characters.', 'auth/invalid-credential': 'Email or password is wrong.', 'auth/wrong-password': 'Email or password is wrong.', 'auth/user-not-found': 'No account with that email. Create one first.', 'auth/too-many-requests': 'Too many tries. Wait a minute and try again.', 'auth/network-request-failed': 'No internet connection.' };
  function authErr(e) { return err(e && e.code === 'auth/too-many-requests' ? 429 : 401, ERR[e && e.code] || ('Something went wrong' + (e && e.code ? ' (' + e.code + ')' : '') + '. Try again.')); }
  function matches(rec, q) {
    for (var k in q) { var want = q[k], have = rec[k];
      if (want && typeof want === 'object' && !Array.isArray(want)) {
        for (var op in want) { var v = want[op];
          if (op === '$in' && !(v || []).some(function (x) { return x === have; })) return false;
          if (op === '$nin' && (v || []).some(function (x) { return x === have; })) return false;
          if (op === '$ne' && have === v) return false; if (op === '$gt' && !(have > v)) return false; if (op === '$gte' && !(have >= v)) return false;
          if (op === '$lt' && !(have < v)) return false; if (op === '$lte' && !(have <= v)) return false; if (op === '$exists' && (have !== undefined) !== !!v) return false; }
      } else if (have !== want) return false; }
    return true;
  }
  function list(name, params) {
    var q = {}; try { q = params.q ? JSON.parse(params.q) : {}; } catch (e) {}
    var rows = Object.values(DATA[name] || {}).filter(function (r) { return matches(r, q); });
    var sort = params.sort || '-created_date', desc = sort.charAt(0) === '-', key = sort.replace(/^[-+]/, '');
    rows.sort(function (a, b) { var x = a[key], y = b[key]; return (x === y ? 0 : x > y ? 1 : -1) * (desc ? -1 : 1); });
    var skip = +params.skip || 0, limit = params.limit != null ? +params.limit : rows.length;
    return rows.slice(skip, skip + limit);
  }
  function make(name, body, u) { var t = now(), r = Object.assign({}, body || {}, { id: hexId(), created_date: t, updated_date: t, created_by: u.email, created_by_id: u.uid, is_sample: false }); DATA[name][r.id] = r; return r; }

  /* ---------- the Base44 API, answered locally ---------- */
  function route(method, url, body) {
    var u = new URL(url, location.href), path = u.pathname, params = {}; u.searchParams.forEach(function (v, k) { params[k] = v; });
    var m;
    if (/\/_serverFn\//.test(path)) return Promise.resolve(err(503, 'Not available here'));         // the game falls back to its own logic
    if (/\/api\/app-logs\//.test(path) || /\/analytics\//.test(path)) return Promise.resolve(res(200, {}));
    if (/\/api\/apps\/public\/login-info\//.test(path)) return Promise.resolve(res(200, { auth_config: { enable_username_password: true, enable_google_login: false, enable_microsoft_login: false, enable_facebook_login: false, enable_apple_login: false, sso_provider_name: null } }));
    if ((m = path.match(/\/api\/apps\/[^/]+\/auth\/(login|register|verify-otp|resend-otp|reset-password-request|reset-password|change-password)$/))) {
      var act = m[1];
      if (act === 'login') return auth().then(function (a) { return a.signInWithEmailAndPassword(String(body.email || '').trim(), body.password || ''); }).then(function (c) { return loadData(c.user).then(function () { return res(200, { access_token: token(c.user), user: me(c.user) }); }); }, authErr);
      if (act === 'register') return auth().then(function (a) {
        var email = String(body.email || '').trim();
        return a.createUserWithEmailAndPassword(email, body.password || '').catch(function (e) { if (e && e.code === 'auth/email-already-in-use') return a.signInWithEmailAndPassword(email, body.password || '').catch(function () { throw { code: 'exists' }; }); throw e; });
      }).then(function (c) { return loadData(c.user).then(function () { hint(); return res(200, { success: true }); }); }, function (e) { return e && e.code === 'exists' ? err(400, 'You already have a Ninebolt account with that email. Sign in instead.') : authErr(e); });
      if (act === 'verify-otp' || act === 'resend-otp') return currentUser().then(function (cu) { return cu ? res(200, act === 'resend-otp' ? { success: true } : { access_token: token(cu), user: me(cu) }) : err(400, 'Create your account first.'); });
      if (act === 'reset-password-request') return auth().then(function (a) { return a.sendPasswordResetEmail(String(body.email || '').trim()); }).then(function () { return res(200, { success: true }); }, function () { return res(200, { success: true }); });
      return Promise.resolve(err(400, 'Reset your password with the email link we send you.'));
    }
    if ((m = path.match(/\/api\/apps\/[^/]+\/actors\/([^/]+)\/connection-token$/))) return Promise.resolve(res(200, { websocket_url: 'wss://' + location.host + '/parties/' + decodeURIComponent(m[1]) + '/' + encodeURIComponent((body && body.room) || 'lobby') + '?_pk=' + encodeURIComponent((body && body.connection_id) || ''), token: 'nb' }));
    if (/\/api\/apps\/auth\/logout/.test(path)) return auth().then(function (a) { return a.signOut(); }).then(function () { return res(200, {}); });
    if ((m = path.match(/\/api\/apps\/[^/]+\/entities\/([A-Za-z]+)(?:\/(.*))?$/))) {
      var name = m[1], rest = m[2] || '';
      return currentUser().then(function (cu) {
        if (!cu) return err(401, 'You need to sign in');
        return loadData(cu).then(function () {
          if (name === 'User') { if (method === 'PUT' || method === 'PATCH') { Object.assign(DATA.user, body || {}); persist(); } return res(200, me(cu)); }
          if (!DATA[name]) DATA[name] = {};
          var store = DATA[name];
          if (method === 'GET' && rest === 'count') return res(200, { count: list(name, params).length });
          if (method === 'GET' && !rest) return res(200, list(name, params));
          if (method === 'GET' && rest === 'v2/list') { var items = list(name, params); return res(200, { items: items, count: items.length, next_cursor: null, has_more: false }); }
          if (method === 'GET') return store[rest] ? res(200, store[rest]) : err(404, 'Not found');
          if (method === 'POST' && rest === 'bulk') { var out = (Array.isArray(body) ? body : []).map(function (b) { return make(name, b, cu); }); persist(); return res(200, out); }
          if (method === 'POST' && !rest) { var r = make(name, body, cu); persist(); return res(200, r); }
          if ((method === 'PUT' || method === 'PATCH') && rest === 'bulk') { var up = (Array.isArray(body) ? body : []).map(function (b) { if (store[b.id]) Object.assign(store[b.id], b, { updated_date: now() }); return store[b.id]; }); persist(); return res(200, up); }
          if (method === 'PUT' || method === 'PATCH') { if (!store[rest]) return err(404, 'Not found'); Object.assign(store[rest], body || {}, { id: rest, updated_date: now() }); persist(); return res(200, store[rest]); }
          if (method === 'DELETE' && rest) { var gone = store[rest]; delete store[rest]; persist(); return res(200, gone || {}); }
          if (method === 'DELETE') { var q = body && typeof body === 'object' ? body : {}; Object.keys(store).forEach(function (id) { if (matches(store[id], q)) delete store[id]; }); persist(); return res(200, {}); }
          return err(400, 'Not supported here');
        });
      });
    }
    return Promise.resolve(err(503, 'Not available here'));  // other Base44 services (agents, payments, live tables) aren't part of the port
  }
  var route0 = route; route = function (method, url, body) { return route0(method, url, body).then(function (r) { if (window.__nbDebug) console.log('[nb]', method, url, r.status, JSON.stringify(body || '').slice(0, 120), '->', JSON.stringify(r.body).slice(0, 160)); return r; }); };
  function isApi(url) { try { var p = new URL(url, location.href); return p.origin === location.origin && /\/(api\/(apps|app-logs)\/|_serverFn\/)/.test(p.pathname); } catch (e) { return false; } }
  function parseBody(b) { if (b == null) return null; if (typeof b === 'string') { try { return JSON.parse(b); } catch (e) { return b; } } return b; }

  /* ---------- fetch ---------- */
  var nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (!isApi(url)) return nativeFetch(input, init);
    var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    return route(method, url, parseBody(init && init.body)).then(function (r) { return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } }); });
  };

  /* ---------- XMLHttpRequest (the Base44 SDK uses axios) ---------- */
  var NX = window.XMLHttpRequest;
  function XHR() { var x = new NX(); x._nb = null; return x; }
  var P = NX.prototype, open = P.open, send = P.send, setH = P.setRequestHeader, getAll = P.getAllResponseHeaders, getOne = P.getResponseHeader;
  var desc = function (k) { return Object.getOwnPropertyDescriptor(P, k); };
  ['status', 'statusText', 'readyState', 'responseText', 'response', 'responseURL'].forEach(function (k) {
    var d = desc(k); if (!d || !d.get) return;
    Object.defineProperty(P, k, { configurable: true, get: function () { return this._nb && this._nb.done ? this._nb[k] : d.get.call(this); } });
  });
  P.open = function (method, url) { if (isApi(url)) { this._nb = { method: String(method).toUpperCase(), url: url, done: false }; return; } this._nb = null; return open.apply(this, arguments); };
  P.setRequestHeader = function () { if (this._nb) return; return setH.apply(this, arguments); };
  P.getAllResponseHeaders = function () { return this._nb ? 'content-type: application/json\r\n' : getAll.apply(this, arguments); };
  P.getResponseHeader = function (h) { return this._nb ? (/content-type/i.test(h) ? 'application/json' : null) : getOne.apply(this, arguments); };
  P.send = function (body) {
    if (!this._nb) return send.apply(this, arguments);
    var x = this, n = this._nb;
    route(n.method, n.url, parseBody(body)).then(function (r) {
      var text = JSON.stringify(r.body);
      Object.assign(n, { done: true, status: r.status, statusText: r.status < 400 ? 'OK' : 'Error', readyState: 4, responseText: text, response: x.responseType === 'json' ? r.body : text, responseURL: new URL(n.url, location.href).href });
      ['readystatechange', 'load', 'loadend'].forEach(function (t) { x.dispatchEvent(new ProgressEvent(t)); });
    });
  };


  /* ---------- online tables (replaces Base44's table servers): players link up peer-to-peer with PeerJS,
     the first player at a table runs it, and anyone takes over if they leave ---------- */
  var NBT = (function () {
    var SUITS = [['♠', false], ['♥', true], ['♦', true], ['♣', false]], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    var ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' }, { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' }, { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }] };
    function peerLib() { return window.Peer ? Promise.resolve() : loadJs('https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'); }
    function total(hand) { var t = 0, aces = 0; hand.forEach(function (c) { if (!c) return; if (c.rank === 'A') { aces++; t += 11; } else t += /[JQK]/.test(c.rank) ? 10 : +c.rank; }); while (t > 21 && aces) { t -= 10; aces--; } return t; }
    // the table itself (runs on whoever hosts)
    function Table(broadcast) {
      var T = { phase: 'waiting', players: [], dealer: [], dealerTotal: 0, round: 1, maxPlayers: 6, deck: [], conns: {}, timer: 0 };
      function deal() { if (T.deck.length < 15) { T.deck = []; for (var d = 0; d < 4; d++) SUITS.forEach(function (su) { RANKS.forEach(function (r) { T.deck.push({ rank: r, symbol: su[0], red: su[1] }); }); }); for (var i = T.deck.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, x = T.deck[i]; T.deck[i] = T.deck[j]; T.deck[j] = x; } } var c = Object.assign({}, T.deck.pop()); c.id = Math.random().toString(36).slice(2, 10); return c; }
      function view() { return { type: 'state', phase: T.phase, round: T.round, maxPlayers: T.maxPlayers, dealer: T.phase === 'settled' ? T.dealer : T.dealer.map(function (c, i) { return i === 1 ? null : c; }), dealerTotal: T.phase === 'settled' ? T.dealerTotal : 0,
        players: T.players.map(function (p) { return { seat: p.seat, name: p.name, hand: p.hand, total: total(p.hand), status: p.status, ready: p.ready, result: p.result, wins: p.wins }; }) }; }
      function push() { broadcast(view()); }
      function startRound() { var inRound = T.players.filter(function (p) { return p.ready; }); if (!inRound.length) return;
        T.phase = 'playing'; T.dealer = [deal(), deal()]; T.players.forEach(function (p) { p.result = null; p.hand = []; p.status = 'waiting'; });
        inRound.forEach(function (p) { p.hand = [deal(), deal()]; p.status = total(p.hand) === 21 ? 'stood' : 'playing'; p.idle = Date.now(); }); check(); }
      function check() { if (T.phase !== 'playing') return; if (T.players.some(function (p) { return p.status === 'playing'; })) { push(); return; }
        var live = T.players.some(function (p) { return p.hand.length && p.status !== 'bust'; });
        while (live && total(T.dealer) < 17) T.dealer.push(deal()); T.dealerTotal = total(T.dealer); T.phase = 'settled';
        var dbj = T.dealer.length === 2 && T.dealerTotal === 21;
        T.players.forEach(function (p) { if (!p.hand.length) return; var t = total(p.hand), bj = p.hand.length === 2 && t === 21;
          p.result = p.status === 'bust' ? 'loss' : bj && !dbj ? 'blackjack' : dbj && !bj ? 'loss' : T.dealerTotal > 21 || t > T.dealerTotal ? 'win' : t === T.dealerTotal ? 'push' : 'loss';
          if (p.result === 'win' || p.result === 'blackjack') p.wins = (p.wins || 0) + 1; });
        push(); clearTimeout(T.timer); T.timer = setTimeout(function () { T.phase = 'waiting'; T.round++; T.dealer = []; T.dealerTotal = 0; T.players.forEach(function (p) { p.hand = []; p.status = 'waiting'; p.ready = false; p.result = null; }); push(); }, 6000); }
      T.join = function (cid) { if (T.players.length >= T.maxPlayers && !T.players.some(function (p) { return p.cid === cid; })) return -1; var p = T.players.find(function (p) { return p.cid === cid; });
        if (!p) { var seat = 0; while (T.players.some(function (q) { return q.seat === seat; })) seat++; p = { cid: cid, seat: seat, name: 'Operator', hand: [], status: 'waiting', ready: false, result: null, wins: 0 }; T.players.push(p); T.players.sort(function (a, b) { return a.seat - b.seat; }); }
        return p.seat; };
      T.leave = function (cid) { T.players = T.players.filter(function (p) { return p.cid !== cid; }); if (!T.players.length) { T.phase = 'waiting'; T.dealer = []; } check(); push(); };
      T.msg = function (cid, m) { var p = T.players.find(function (q) { return q.cid === cid; }); if (!p || !m || typeof m !== 'object') return;
        if (m.type === 'join') { p.name = String(m.name || 'Operator').replace(/[<>]/g, '').slice(0, 20); push(); }
        else if (m.type === 'ready' && T.phase === 'waiting') { p.ready = m.value !== false; push(); if (T.players.every(function (q) { return q.ready; })) setTimeout(function () { if (T.phase === 'waiting' && T.players.length && T.players.every(function (q) { return q.ready; })) startRound(); }, 1200); }
        else if (m.type === 'hit' && T.phase === 'playing' && p.status === 'playing') { p.hand.push(deal()); p.idle = Date.now(); var t = total(p.hand); if (t > 21) p.status = 'bust'; else if (t === 21) p.status = 'stood'; check(); }
        else if (m.type === 'stand' && T.phase === 'playing' && p.status === 'playing') { p.status = 'stood'; check(); } };
      T.view = view;
      setInterval(function () { if (T.phase === 'playing') T.players.forEach(function (p) { if (p.status === 'playing' && Date.now() - p.idle > 45000) { p.status = 'stood'; check(); } }); }, 3000); // nobody can stall a round forever
      return T;
    }
    var rooms = {};
    function Room(room) {
      var R = { sockets: new Set(), host: null, table: null, peer: null, conn: null, dead: false };
      var pid = 'nbbja-' + room.replace(/[^a-z0-9-]/gi, '').slice(0, 40);
      function toLocal(cid, m) { R.sockets.forEach(function (s) { if (s.cid === cid) s._recv(m); }); }
      function becomeHost(peer) {
        R.host = true; R.peer = peer; var remote = {};
        R.table = Table(function (st) { R.sockets.forEach(function (s) { s._recv(st); }); Object.keys(remote).forEach(function (cid) { try { remote[cid].send(st); } catch (e) {} }); });
        R.sockets.forEach(function (s) { s._hostJoin(); });
        R.beat = setInterval(function () { var st = R.table.view(); Object.keys(remote).forEach(function (cid) { try { remote[cid].send(st); } catch (e) {} }); }, 3000);
        peer.on('connection', function (c) { c.on('data', function (d) { if (!d || typeof d !== 'object') return;
            if (d.t === 'hello') { var cid = String(d.cid).slice(0, 64); remote[cid] = c; c._cid = cid; var seat = R.table.join(cid); c.send(seat < 0 ? { type: 'full' } : { type: 'you', seat: seat }); c.send(R.table.view()); }
            else if (c._cid) R.table.msg(c._cid, d); });
          c.on('close', function () { if (c._cid) { delete remote[c._cid]; R.table.leave(c._cid); } }); });
      }
      function connect(tries) {
        peerLib().then(function () {
          var peer = new Peer(pid, { debug: 0, config: ICE });
          peer.on('open', function () { if (R.dead) return peer.destroy(); becomeHost(peer); });
          peer.on('error', function (e) {
            if (e && e.type === 'unavailable-id') { try { peer.destroy(); } catch (x) {}  // someone already runs this table: join them
              var me = new Peer(undefined, { debug: 0, config: ICE }); R.peer = me;
              me.on('open', function () { var c = me.connect(pid, { reliable: true, serialization: 'json' }); R.conn = c;
                c.on('open', function () { R.host = false; R.sockets.forEach(function (s) { c.send({ t: 'hello', cid: s.cid }); }); });
                R.seen = Date.now(); clearInterval(R.dog); R.dog = setInterval(function () { if (!R.dead && R.conn === c && Date.now() - R.seen > 10000) { clearInterval(R.dog); try { c.close(); } catch (x) {} if (R.conn === c) { R.conn = null; try { me.destroy(); } catch (x) {} connect(0); } } }, 2000);
                c.on('data', function (d) { R.seen = Date.now(); R.sockets.forEach(function (s) { s._recv(d); }); });
                c.on('close', function () { if (R.dead || R.conn !== c) return; clearInterval(R.dog); R.conn = null; try { me.destroy(); } catch (x) {} setTimeout(function () { connect(0); }, 400 + Math.random() * 1600); }); }); // host left: try to take over
              me.on('error', function () { if (!R.dead) setTimeout(function () { connect((tries || 0) + 1); }, 1500); });
            } else if (!R.dead && (tries || 0) < 5) setTimeout(function () { connect((tries || 0) + 1); }, 1500);
          });
        }).catch(function () { R.sockets.forEach(function (s) { s._fail(); }); });
      }
      R.add = function (s) { R.sockets.add(s); if (R.host && R.table) s._hostJoin(); else if (R.conn && R.conn.open) R.conn.send({ t: 'hello', cid: s.cid }); };
      R.send = function (s, m) { if (R.host && R.table) R.table.msg(s.cid, m); else if (R.conn && R.conn.open) R.conn.send(m); };
      R.remove = function (s) { R.sockets.delete(s); if (R.host && R.table) R.table.leave(s.cid); if (!R.sockets.size) { clearInterval(R.beat); clearInterval(R.dog); R.dead = true; try { R.peer && R.peer.destroy(); } catch (e) {} delete rooms[room]; } };
      R.hostJoin = function (s) { var seat = R.table.join(s.cid); s._recv(seat < 0 ? { type: 'full' } : { type: 'you', seat: seat }); s._recv(R.table.view()); };
      connect(0); return R;
    }
    // a stand-in for the WebSocket the game opens to its table
    function TableSocket(url) {
      var u = new URL(url), room = decodeURIComponent(u.pathname.split('/').pop() || 'lobby'), s = this;
      this.url = url; this.readyState = 0; this.CONNECTING = 0; this.OPEN = 1; this.CLOSING = 2; this.CLOSED = 3; this.binaryType = 'blob'; this.protocol = ''; this.extensions = ''; this.bufferedAmount = 0;
      this._l = {}; this.cid = u.searchParams.get('_pk') || Math.random().toString(36).slice(2);
      var R = rooms[room] || (rooms[room] = Room(room));
      this._room = R; this._hostJoin = function () { R.hostJoin(s); };
      this._recv = function (m) { if (s.readyState !== 1) { s.readyState = 1; s._emit('open', new Event('open')); } s._emit('message', new MessageEvent('message', { data: JSON.stringify(m) })); };
      this._fail = function () { s._emit('error', new Event('error')); s.close(); };
      setTimeout(function () { R.add(s); }, 0);
    }
    TableSocket.prototype.addEventListener = function (t, f) { (this._l[t] = this._l[t] || []).push(f); };
    TableSocket.prototype.removeEventListener = function (t, f) { this._l[t] = (this._l[t] || []).filter(function (x) { return x !== f; }); };
    TableSocket.prototype.dispatchEvent = function (e) { this._emit(e.type, e); return true; };
    TableSocket.prototype._emit = function (t, e) { try { Object.defineProperty(e, 'target', { value: this }); } catch (x) {} var h = this['on' + t]; if (typeof h === 'function') h.call(this, e); (this._l[t] || []).slice().forEach(function (f) { f.call(this, e); }, this); };
    TableSocket.prototype.send = function (data) { var m; try { m = JSON.parse(data); } catch (e) { return; } if (m && m.type === '__ping') { var s = this; setTimeout(function () { s._recv({ type: '__pong' }); }, 0); return; } this._room.send(this, m); };
    TableSocket.prototype.close = function () { if (this.readyState === 3) return; this.readyState = 3; this._room.remove(this); this._emit('close', new CloseEvent('close', { code: 1000, wasClean: true })); };
    TableSocket.CONNECTING = 0; TableSocket.OPEN = 1; TableSocket.CLOSING = 2; TableSocket.CLOSED = 3;
    var NWS = window.WebSocket;
    window.WebSocket = function (url, protocols) { if (/\/parties\/BlackjackTable\//.test(String(url))) return new TableSocket(String(url)); return protocols === undefined ? new NWS(url) : new NWS(url, protocols); };
    window.WebSocket.prototype = NWS.prototype; ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k) { window.WebSocket[k] = NWS[k]; });
    addEventListener('pagehide', function () { Object.keys(rooms).forEach(function (k) { var r = rooms[k]; r.dead = true; try { r.conn && r.conn.close(); } catch (e) {} try { r.peer && r.peer.destroy(); } catch (e) {} }); });
    return { rooms: rooms, Table: Table };
  })();

  /* ---------- sign-out link and page addresses ---------- */
  if (/\/api\/apps\/auth\/logout/.test(location.pathname)) {   // the game sends you here to sign out
    var back = new URLSearchParams(location.search).get('from_url') || (location.origin + BASE + '/');
    document.documentElement.style.background = '#1a1d24';
    firebaseReady().then(auth).then(function (a) { return a.signOut(); }).catch(function () {}).then(function () {
      try { localStorage.removeItem('base44_access_token'); localStorage.removeItem('token'); } catch (e) {}
      var t = new URL(back, location.href); location.replace(t.origin === location.origin && t.pathname.indexOf(BASE) === 0 ? t.href : location.origin + BASE + '/');
    });
    return;
  }
  if (/\/api\/apps\/auth\//.test(location.pathname)) {   // "Continue with Google" etc. go to Base44's login service, which isn't part of the port
    location.replace(location.origin + BASE + '/login?nb_msg=google'); return;
  }
  firebaseReady().catch(function () {});
  if (/nb_msg=google/.test(location.search)) addEventListener('load', function () { toast('Google sign-in isn\u2019t available here. Sign in or create an account with your email: it\u2019s the same account as every Ninebolt game.', 9000); });

  /* ---------- small add-ons: credit + "no code needed" hint ---------- */
  function hint() { toast('Ninebolt accounts don’t need an email code: type any 6 numbers, then verify.', 9000); }
  function toast(text, ms) { var t = document.createElement('div'); t.textContent = text; t.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:2147483646;max-width:min(520px,calc(100vw - 32px));padding:12px 16px;border-radius:12px;background:#11131a;color:#fff;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.45);border:1px solid #ffd23f;text-align:center'; document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms || 4000); }
  function credit() {
    if (document.getElementById('nbCredit')) return;
    var a = document.createElement('a'); a.id = 'nbCredit'; a.href = 'https://ninebolt-studios.github.io/Ninebolt-Studios-Website/'; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = 'Made by Hunter Meilies · Ported by Ninebolt Studios';
    a.style.cssText = 'position:fixed;left:10px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:2147483645;padding:4px 10px;border-radius:999px;background:rgba(10,12,18,.62);color:rgba(255,255,255,.78);font:600 11px/1.3 system-ui,sans-serif;text-decoration:none;letter-spacing:.02em;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);pointer-events:auto';
    document.body.appendChild(a);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', credit); else credit();
  window.__nbBridge = { route: route, data: function () { return DATA; }, online: NBT };
})();
