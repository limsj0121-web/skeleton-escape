// ───────── 온라인 협동: 각자의 상태를 presence로 흘려보내고, 사건은 최근 목록을 함께 실어 놓치지 않게 한다 ─────────
const Net = {
  on: false, id: 'me', room: null, lobby: null, code: '', host: false, hostId: null, j: 0, q: [], seq: 0, seen: new Map(), t: 0, run: null, over: '', status: 'wait', orphan: 0, len: 4, busy: false,
  async init() {
    try { this.lobby = window.claude?.use ? await window.claude.use('room') : P2P.usable() ? P2P.lobby : null; } catch (e) { this.lobby = null; }
    if (this.lobby?.p2p) { this.len = P2P.LEN; $('#code').maxLength = this.len; const c = P2P.invited(); if (c) { $('#code').value = c; $('#omenu').classList.add('inv'); $('#join button').textContent = '초대받은 방 참가'; } }
    if (!this.lobby) { this.status = 'none'; UI.lobby(); return; } this.status = 'ok'; const dead = () => { this.status = 'none'; UI.lobby(); };
    this.lobby.onPeers(() => UI.lobby(), dead); this.lobby.onConnection?.(() => UI.lobby(), dead); UI.lobby();
  },
  rooms() { const m = new Map(); for (const p of this.lobby?.peers() || []) { const r = p.presence?.rm; if (Array.isArray(r) && /^[a-z0-9]{4}$/.test(r[0]) && !p.sameTab) m.set(r[0], { code: r[0], name: String(r[1]).slice(0, 10), n: r[2] | 0, run: !!r[3] }); } return [...m.values()]; },
  async enter(code, host) {
    if (!this.lobby || this.busy || this.on) return false; code = String(code).toLowerCase().trim(); if (!/^[a-z0-9]+$/.test(code) || code.length !== this.len) { UI.toast(`방 코드는 영문과 숫자 ${this.len}자리다`, 'bad'); return false; }
    this.busy = true; UI.lobby(); try { this.room = await this.lobby.join(code, host); } catch (e) { UI.toast({ no_room: '그런 방이 없거나 이어지지 않는다. 방장이 방을 열어 두었는지 확인하자', full: '방이 꽉 찼다', offline: '연결 서버에 닿지 않는다. 인터넷이 막혀 있을 수 있다' }[e?.code] || '방에 들어가지 못했다. 잠시 뒤 다시 해 보자', 'bad'); return false; } finally { this.busy = false; UI.lobby(); }
    if (G.on) { this.room.leave(); this.room = null; return false; }
    this.on = true; this.code = code; this.host = host; this.j = Date.now(); this.seen.clear(); this.q = []; this.run = null; this.over = ''; this.orphan = 0; const me = this.room.peers().find((p) => p.sameTab); if (me) this.id = me.peer;
    this.push(); this.room.onPeers((c) => this.peers(c), () => this.lost()); this.room.onConnection?.((ok) => { if (!ok && G.on) UI.toast('연결이 흔들린다...', 'bad'); }, () => {}); UI.lobby(); return true;
  },
  lost() { if (!this.on) return; UI.toast('온라인 연결이 끊겼다', 'bad'); this.leave(); if (G.on) goTitle(); },
  leave() { try { this.room?.leave(); this.lobby?.presence({ rm: null }); } catch (e) {} this.room = null; this.on = false; this.host = false; this.hostId = null; this.id = 'me'; this.run = null; this.code = ''; UI.lobby(); },
  list() { return [...(this.room?.peers() || [])].filter((p) => p.kind !== 'agent' && p.presence?.j).sort((a, b) => a.presence.j - b.presence.j || (a.peer < b.peer ? -1 : 1)); },
  peers(c) {
    const me = c.peers.find((p) => p.sameTab); if (me) this.id = me.peer; const l = this.list(), h = l.find((p) => p.presence.h); this.hostId = h ? h.peer : null; if (this.host && h && h.peer !== this.id) this.host = false; if (this.host) this.hostId = this.id;
    for (const p of c.left) if (G.sk.has(p.peer) && p.peer !== this.id) { const s = G.sk.get(p.peer); scene.remove(s.rig.root); G.sk.delete(p.peer); UI.toast(`${josa(s.name, '이', '가')} 떠났다`, 'bad'); }
    if (h && h.peer !== this.id && h.presence.r) this.follow(h.presence.r); for (const p of l) if (!p.sameTab) this.read(p); UI.lobby();
  },
  read(p) {
    const s = G.sk.get(p.peer), P = p.presence; if (s && Array.isArray(P.s) && P.s[0] === G.floor) {
      const [, x, z, y, yaw, sp, fl, an, hp, hd] = P.s; if ([x, z, y, yaw].every(Number.isFinite)) { const n = !s.net || dist2(s.x, s.z, x, z) > 6; s.net = { x, z, y, yaw, sp: +sp || 0 }; if (n) { s.x = x; s.z = z; s.y = y; } }
      s.dead = !!(fl & 1); s.climbed = !!(fl & 2); if (fl & 4) s.cheer = 0.3; s.fl = fl & 16 ? 1 : 0; if (fl & 32) s.hide = 0.5; if (fl & 64) s.stn = 0.3; s.pig = typeof P.s[14] === 'string' && P.s[14] !== p.peer ? P.s[14] : null; if (an !== s.atkN) { s.atkN = an; } if (Array.isArray(hp)) PARTS.forEach((q, i) => { const v = +hp[i] || 0; if (!v) delete s.parts[q]; else s.parts[q] = { hp: Math.abs(v), s: v < 0 ? 1 : 0, o: p.peer }; }); s.hands = { L: P.s[10] ? upk(P.s[10]) : null, R: hd ? upk(hd) : null }; s.tow = typeof P.s[13] === 'string' ? P.s[13] : null; s.atkS = fl & 8 ? 'L' : 'R'; s.rh = s.rh || { L: { p: new V3() }, R: { p: new V3() } }; HANDS.forEach((i, n) => { const a = P.s[11 + n], h = s.rh[i], on = Array.isArray(a) && a.length === 3 && a.every(Number.isFinite); if (on) { h.tp = [a[0] / 20, a[1] / 20, a[2] / 20]; if (!h.on) h.p.set(s.x, s.y + 1, s.z); } h.on = on; });
    }
    if (G.on && Array.isArray(P.g) && s && P.s?.[0] === G.floor && P.g.every(Number.isFinite)) { const q = G.F.gates[P.g[0]]; if (q && q.k === 'push' && !(q.drv > 0)) { q.net = [clamp(P.g[1] / 100, -LEAF.max, LEAF.max), clamp(P.g[2] / 100, -LEAF.max, LEAF.max)]; q.auto = null; } }
    if (!Array.isArray(P.e)) return; let last = this.seen.get(p.peer); if (last === undefined) { this.seen.set(p.peer, P.e.length ? P.e[P.e.length - 1][0] : 0); return; }
    for (const e of P.e) { if (!Array.isArray(e) || e[0] <= last) continue; if (e[1] > G.floor) break; last = e[0]; if (G.on && G.phase === 'play' && e[1] === G.floor && G.sk.has(p.peer)) try { apply(e[2], e.slice(3), p.peer); } catch (x) { console.warn(x); } } this.seen.set(p.peer, last);
  },
  follow(r) { // 방장이 알려 준 진행 상황을 따라간다
    if (!Array.isArray(r.pl)) return; const mineIn = r.pl.find((p) => p[0] === this.id); if (!mineIn) { this.waiting = true; return; } this.waiting = false;
    if (!this.run || this.run.id !== r.id) { if (r.ov) return; this.run = { id: r.id }; this.over = ''; this.begin(r, r.f); return; }
    if (r.ov && G.phase === 'play') return endRun(r.ov === 'win'); if (r.f > G.floor && G.phase === 'play') { G.np = r.np; this.roster(r.pl); loadFloor(r.f); }
    if (r.f !== G.floor || G.phase !== 'play') return; const d = r.t - G.lavaT; G.lavaT += Math.abs(d) > 0.5 ? d : d * 0.15; G.freeze = r.fr; G.time = r.tm; if (r.pu >= 0 && !G.pushed) { apply('push', [], ''); G.pushT = r.pu; }
    if (Array.isArray(r.m)) { const got = new Set(); for (const a of r.m) { const m = G.mobs[a[0]]; if (!m) continue; got.add(a[0]); m.dormant = false; m.tx = a[1] / 10; m.tz = a[2] / 10; m.tyaw = a[3] / 10; if (m.hp <= 0) { m.deadT = m.gone = 0; m.x = m.tx; m.z = m.tz; } m.hp = Math.max(1, a[4]); m.fg = a[8] | 0; m.tgt = a[9] ? [...G.sk.values()].find((s) => s.ci === a[9] - 1) || null : null; if (a[6] !== m.kk) { const first = m.kk === undefined && G.lavaT > 2; m.k = m.kk = a[6]; m.st = a[5] | 0; if (first) m.stT = 9; else onSt(m); } const hs = a[7] ? [...G.sk.values()].find((s) => s.ci === a[7] - 1)?.id || null : null; if (hs !== (m.held || null) && !m.fly && performance.now() - (m.heldT || 0) > 1200) m.held = hs; } for (const m of G.mobs) if (!m.dormant && m.hp > 0 && !got.has(m.i)) m.hp = 0; }
  },
  begin(r, f) { const m = r.pl.find((p) => p[0] === this.id); startRun({ seed: r.sd, np: r.np, floor: f, me: { id: this.id, name: String(m[1]).slice(0, 10), ci: m[2] }, others: r.pl.filter((p) => p[0] !== this.id).map((p) => ({ id: p[0], name: String(p[1]).slice(0, 10), ci: p[2] })) }); },
  roster(pl) { for (const [id, s] of G.sk) if (!pl.some((p) => p[0] === id)) { scene.remove(s.rig.root); G.sk.delete(id); } for (const p of pl) if (!G.sk.has(p[0])) { const s = new Skel(p[0], String(p[1]).slice(0, 10), p[2]); G.sk.set(p[0], s); UI.toast(`${s.name} 합류!`, 'good'); } },
  start() { const pl = this.list().slice(0, 4).map((p, i) => [p.peer, String(p.presence.n || '해골').slice(0, 10), i]); if (!pl.length) return; this.over = ''; this.run = { id: Math.random().toString(36).slice(2, 8), sd: (Math.random() * 1e9) | 0, np: pl.length, pl }; this.begin(this.run, 1); this.push(); },
  onFloor() { // 방장: 새 층에서 기다리던 사람을 합류시킨다
    if (!this.on || !isHost() || !this.run) return; const live = this.list(), pl = (this.run.pl || [...G.sk.values()].map((s) => [s.id, s.name, s.ci])).filter((p) => live.some((l) => l.peer === p[0])); for (const p of live) if (pl.length < 4 && !pl.some((q) => q[0] === p.peer)) pl.push([p.peer, String(p.presence.n || '해골').slice(0, 10), [0, 1, 2, 3].find((c) => !pl.some((q) => q[2] === c)) ?? 0]);
    this.run.pl = pl; this.run.np = G.np = pl.length; this.run.sd = G.seed; this.roster(pl);
  },
  queue(type, a) { if (!this.on) return; this.q.push({ t: performance.now(), e: [++this.seq, G.floor, type, ...a] }); this.push(); },
  push() {
    if (!this.on || !this.room) return; const now = performance.now(); while (this.q.length > 16 || (this.q.length && now - this.q[0].t > 4000)) this.q.shift();
    const d = { j: this.j, n: UI.name(), h: this.host ? 1 : null, e: this.q.map((q) => q.e), s: null, r: null, g: null }, s = G.me, dr = G.on && G.F && G.F.gates.find((q) => q.mine && q.drv > 0); if (dr) d.g = [dr.i, Math.round(dr.a[0] * 100), Math.round(dr.a[1] * 100)]; if (G.on && s) d.s = [G.floor, r2(s.x), r2(s.z), r2(s.y), r2(s.yaw), r2(s.sp), (s.dead ? 1 : 0) | (s.climbed ? 2 : 0) | (s.cheer > 0 ? 4 : 0) | (s.atkS === 'L' ? 8 : 0) | (s.fl > 0 ? 16 : 0) | (s.hide > 0 ? 32 : 0) | (s.stn > 0 ? 64 : 0), s.atkN, PARTS.map((p) => (s.parts[p] ? Math.max(1, Math.round(s.parts[p].hp)) * (s.parts[p].s ? -1 : 1) : 0)), s.hands.R ? pk(s.hands.R) : 0, s.hands.L ? pk(s.hands.L) : 0, ...HANDS.map((i) => { const h = s.H[i]; return s.up && h.act && h.sw >= 1 && s.parts[ARM[i]] ? [Math.round(h.p.x * 20), Math.round(h.p.y * 20), Math.round(h.p.z * 20)] : 0; }), s.tow || 0, s.pig || 0];
    if (this.host && this.run) d.r = { id: this.run.id, sd: G.seed, np: G.np, f: G.floor, pl: this.run.pl, t: r2(G.lavaT), fr: r2(Math.max(0, G.freeze)), pu: G.pushed ? r2(G.pushT) : -1, tm: Math.round(G.time), ov: this.over, m: G.mobs.filter((m) => m.hp > 0 && !m.dormant).map((m) => [m.i, Math.round(m.x * 10), Math.round(m.z * 10), Math.round((m.yaw % TAU) * 10), Math.round(m.hp), m.st, m.k, m.held ? (G.sk.get(m.held)?.ci ?? -1) + 1 : 0, m.fg, m.tgt ? m.tgt.ci + 1 : 0]) };
    while (d.e.length > 1 && JSON.stringify(d).length > 3700) { d.e.shift(); this.q.shift(); } this.room.presence(d).catch(() => {});
  },
  tick(dt) {
    if (!this.on) return; if ((this.t -= dt) <= 0) { this.t = 0.08; this.push(); }
    if (!this.hostId) { this.orphan += dt; if (this.orphan > 1.6) { const l = this.list(); if (!l.length || l[0].peer === this.id) { this.host = true; this.hostId = this.id; this.orphan = 0; if (this.run && G.on) { this.run.pl = [...G.sk.values()].map((s) => [s.id, s.name, s.ci]); this.run.sd = G.seed; UI.toast('방장을 이어받았다'); } UI.lobby(); } } } else this.orphan = 0;
    if ((this.lt = (this.lt || 0) - dt) <= 0) { this.lt = 1; this.lobby?.presence({ rm: this.host ? [this.code, UI.name(), this.list().length, G.on ? 1 : 0] : null }).catch(() => {}); }
  },
  lerp(s, dt) { const n = s.net; if (!n) return; const k = 1 - Math.exp(-dt * 12); s.x = lerp(s.x, n.x, k); s.z = lerp(s.z, n.z, k); s.y = lerp(s.y, n.y, 1 - Math.exp(-dt * 18)); s.yaw += angDiff(s.yaw, n.yaw) * k; s.sp = lerp(s.sp, n.sp, k); if (s.rh) for (const i of HANDS) { const h = s.rh[i]; if (h.on) { h.p.x = lerp(h.p.x, h.tp[0], k); h.p.y = lerp(h.p.y, h.tp[1], k); h.p.z = lerp(h.p.z, h.tp[2], k); } } },
};
