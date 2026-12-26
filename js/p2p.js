// ───────── 링크만으로 접속: 브라우저끼리 직접 잇는 온라인 방 ─────────
// js/net.js가 쓰는 방 객체(window.claude.use('room'))와 같은 모양이다. Claude 밖에서 열었을 때만 쓴다.
// 자리 방식: 방 코드마다 자리가 0~7까지 있고, 들어온 사람은 빈자리 하나를 차지한 뒤 다른 자리 모두에 연결한다.
// 가운데 서버가 없으니 방장이 나가도 남은 사람끼리 이어진다. PeerJS 무료 서버는 처음에 서로를 찾을 때만 쓴다.
const P2P = (() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
  const SEATS = 8, LEN = 6, QUIET = 9000, MAXMSG = 6000, seat = (code, n) => `skelesc-${code}-${n}`, err = (code) => Object.assign(new Error(code), { code });
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
  let lib = null;
  const load = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => { lib = null; s.remove(); no(err('offline')); }; document.head.append(s); }));

  // 자리 하나를 차지한다. 이미 누가 앉아 있으면 null
  const sit = (id) => new Promise((ok, no) => {
    const p = new window.Peer(id, { debug: 0 }), end = (f, v) => { clearTimeout(t); p.off('open'); p.off('error'); if (f !== ok || !v) p.destroy(); f(v); }, t = setTimeout(() => end(no, err('offline')), 12000);
    p.on('open', () => end(ok, p)); p.on('error', (e) => (e.type === 'unavailable-id' ? end(ok, null) : end(no, err('offline'))));
  });

  async function join(code, make) {
    if (!window.RTCPeerConnection) throw err('offline'); await load(); let P = null, my = -1;
    for (const n of make ? [0] : [1, 2, 3, 4, 5, 6, 7]) { P = await sit(seat(code, n)); if (P) { my = n; break; } } if (!P) throw err(make ? 'taken' : 'full');
    const ME = newId(), wrap = (id, presence) => Object.freeze({ peer: id, by: null, isMe: id === ME, sameTab: id === ME, kind: 'viewer', guest: false, presence, updatedAt: Date.now() });
    const all = new Map([[ME, wrap(ME, Object.freeze({}))]]), info = new Map(), lines = new Set(), subs = new Set(), links = new Set(), gone = new Map(); // info: 사람마다 { n 마지막 번호, at 마지막 소식, d 그 사람과 바로 이어진 사람들 }, lines: 연결 줄
    let mine = Object.freeze({}), seq = 0, snap = [...all.values()], ch = { joined: [], left: [], updated: [] }, queued = false, wait = 0, sent = 0, over = false, wake = () => {}, back = 1000;
    const flush = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; if (over) return; snap = Object.freeze([...all.values()]); const c = { peers: snap, ...ch }; ch = { joined: [], left: [], updated: [] }; subs.forEach((f) => f(c)); }, 8); };
    const direct = () => [...new Set([...lines].filter((c) => c.open && c.who).map((c) => c.who))];
    const say = (c, m) => { try { if (c.open && !(c.dataChannel?.bufferedAmount > 65536)) c.send(m); } catch (e) {} };
    const toAll = (m) => { const done = new Set(); for (const c of lines) { if (!c.open || (c.who && done.has(c.who))) continue; if (c.who) done.add(c.who); say(c, m); } }; // 같은 사람과 줄이 둘이면 하나로만 보낸다
    const pack = () => ({ i: ME, n: ++seq, p: mine, d: direct() });
    const push = () => { if (wait || over) return; wait = setTimeout(() => { wait = 0; if (over) return; sent = Date.now(); toAll(pack()); }, Math.max(0, 25 - (Date.now() - sent))); };
    const drop = (id) => { const o = all.get(id); if (!o || id === ME) return; all.delete(id); info.delete(id); gone.set(id, Date.now()); ch.left.push(o); flush(); };
    const good = (m) => m && typeof m === 'object' && typeof m.i === 'string' && /^[a-z0-9]{10}$/.test(m.i) && m.i !== ME;

    function recv(c, m) {
      if (over || !good(m)) return; if (!m.v) { if (c.who && c.who !== m.i) return; c.who = m.i; } // v: 다른 사람이 대신 전해 준 소식
      if (m.l) { drop(m.i); relay(c, m); return; }
      if (!Number.isFinite(m.n) || !m.p || typeof m.p !== 'object' || Array.isArray(m.p) || JSON.stringify(m.p).length > MAXMSG) return; const o = info.get(m.i); if (o && m.n <= o.n) return; if (m.v && Date.now() - (gone.get(m.i) || 0) < 5000) return; if (!o && all.size >= SEATS) return;
      info.set(m.i, { n: m.n, at: Date.now(), d: m.v ? o?.d || [] : Array.isArray(m.d) ? m.d.slice(0, SEATS) : [] }); const x = wrap(m.i, Object.freeze(m.p)); all.set(m.i, x); (o ? ch.updated : ch.joined).push(x); flush(); wake(); if (!m.v) relay(c, m);
    }
    // 두 사람이 공유기 때문에 바로 이어지지 못하면, 둘 다와 이어진 사람이 대신 전해 준다
    function relay(from, m) { if (m.v) return; const done = new Set([m.i]); for (const c of lines) if (c.open && c.who && c !== from && !done.has(c.who)) { done.add(c.who); if (!(info.get(c.who)?.d || []).includes(m.i)) say(c, { i: m.i, n: m.n, p: m.p, l: m.l, v: 1 }); } }

    function wire(c) {
      lines.add(c); c.on('open', () => { if (over) return c.close(); say(c, pack()); }); c.on('data', (m) => recv(c, m));
      const end = () => { if (!lines.delete(c)) return; wake(); if (c.who && !direct().includes(c.who) && ![...info].some(([id, q]) => id !== c.who && q.d.includes(c.who))) drop(c.who); }; c.on('close', end); c.on('error', end);
    }
    P.on('connection', (c) => { if (over || c.label !== 'skel' || lines.size > SEATS * 2) return c.close(); wire(c); });
    P.on('error', (e) => { if (e.type !== 'peer-unavailable') return; const id = String(e.message).split(' ').pop(); for (const c of [...lines]) if (c.peer === id && !c.open) { lines.delete(c); c.close(); } wake(); });
    P.on('open', () => { back = 1000; }); P.on('disconnected', () => { if (!over) setTimeout(() => { if (!over && !P.destroyed && P.disconnected) try { P.reconnect(); } catch (e) {} }, (back = Math.min(back * 2, 30000))); }); // 찾기 서버가 끊겨도 이미 이어진 사람과는 계속된다

    const beat = setInterval(() => { const t = Date.now(); if (t - sent > 900) push(); for (const [id, q] of [...info]) if (t - q.at > QUIET) drop(id); for (const [id, at] of [...gone]) if (t - at > 5000) gone.delete(id); }, 1000);
    const leave = () => { if (over) return; toAll({ i: ME, l: 1 }); over = true; clearInterval(beat); clearTimeout(wait); subs.clear(); links.clear(); removeEventListener('pagehide', leave); setTimeout(() => P.destroy(), 150); }; addEventListener('pagehide', leave);

    if (!make) { // 다른 자리 모두에 말을 건다. 한 명이라도 답하면 그 사람과 이어진 나머지까지 기다린다
      for (let n = 0; n < SEATS; n++) if (n !== my) { const c = P.connect(seat(code, n), { label: 'skel', reliable: true, serialization: 'json' }); if (c) wire(c); }
      const t0 = Date.now(); let t1 = 0; await new Promise((ok) => { const timer = setInterval(() => wake(), 250); wake = () => { const t = Date.now(), dialing = [...lines].some((c) => !c.open); if (info.size && !t1) t1 = t; const known = new Set([...info.values()].flatMap((q) => q.d).filter((id) => id !== ME)), full = [...known].every((id) => info.has(id)); if ((t1 && ((full && t - t1 > 400) || t - t1 > 4000)) || (!t1 && (!dialing || t - t0 > 15000))) { clearInterval(timer); wake = () => {}; ok(); } }; });
      if (!info.size) { leave(); throw err('no_room'); }
    }
    return {
      name: code, peers: () => snap, connected: () => !over,
      onPeers(f) { subs.add(f); ch.joined.push(...all.values()); flush(); return () => subs.delete(f); },
      onConnection(f) { links.add(f); setTimeout(() => f(true), 0); return () => links.delete(f); },
      async presence(patch) { const n = { ...mine }; for (const k in patch) patch[k] === null ? delete n[k] : (n[k] = JSON.parse(JSON.stringify(patch[k]))); if (new TextEncoder().encode(JSON.stringify(n)).length > 4096) throw err('invalid_argument'); mine = Object.freeze(n); const x = wrap(ME, mine); all.set(ME, x); ch.updated.push(x); flush(); push(); },
      async leave() { leave(); },
    };
  }

  const usable = () => !window.claude && !/(^|\.)(claude\.ai|claudeusercontent\.com|claude\.site)$/.test(location.hostname) && !!window.RTCPeerConnection;
  return {
    LEN, usable, lobby: { p2p: true, peers: () => [], onPeers() {}, onConnection() {}, async presence() {}, join },
    link: (code) => location.href.split('#')[0] + '#' + code, invited: () => (location.hash.match(/^#([a-z0-9]{6})$/i) || [])[1]?.toLowerCase() || '',
    local: () => /^(localhost|127\.|\[::1\]|$)/.test(location.hostname),
  };
})();
