// ───────── 게임 상태와 규칙 ─────────
class Skel {
  constructor(id, name, ci) {
    this.id = id; this.name = name; this.ci = ci; this.color = COLORS[ci % 4]; this.x = this.z = this.y = 0; this.vx = this.vz = this.vy = 0; this.yaw = 0; this.pitch = 0; this.sp = 0; this.parts = {}; this.hands = { L: null, R: null }; this.H = { L: mkHand('L'), R: mkHand('R') }; this.lastH = 'R'; this.atkS = 'R'; this.tow = null; this.cling = null; this.dead = false; this.climbed = false; this.atkCd = 0; this.atkN = 0; this.inv = 0; this.wing = 0; this.cheer = 0; this.by = BODY.legs; this.bv = 0; this.fl = 0; this.pig = null; this.hopT = 0; this.dz = 0; this.giant = 0; this.hide = 0; this.calm(); // by: 지금 눈높이, fl: 날아가는 중, pig: 내가 업은 친구, dz: 어질어질
    this.rig = new SkelRig(this.color); this.fresh();
  }
  fresh() { for (const p of PARTS) this.parts[p] = { hp: PMAX[p], o: this.id, s: 0 }; }
  calm() { this.stn = this.slw = this.cold = this.hal = this.bld = this.zip = this.wallD = 0; this.nab = null; this.hopB = null; } // 기절, 둔화, 냉기, 환각, 시야 감소, 신남, 벽 충돌 피해, 붙잡힘
  legs() { return !!this.parts.legL + !!this.parts.legR; }
  arms() { return !!this.parts.armL + !!this.parts.armR; }
  count() { return PARTS.filter((p) => this.parts[p]).length; }
  get up() { return !this.dead && !this.climbed; }
  // 붙어 있는 부위만큼의 몸. tall 똑바로 섰을 때 눈높이, top 정수리 높이, rad 몸 둘레 반지름. 모두 실제 충돌과 피격에 쓴다
  tall() { return this.legs() ? (this.parts.ribs ? BODY.legs : BODY.noribs) : this.parts.ribs ? BODY.torso : BODY.skull; }
  top() { return this.by + (this.parts.skull ? 0.2 : -0.25); }
  rad() { return this.parts.ribs ? (this.arms() ? 0.36 : 0.3) : this.legs() ? 0.3 : 0.24; }
  settle(dt) { // 다리가 사라지면 몸통이 그 길이만큼 떨어져 쿵 하고 튄다. 다시 붙이면 일어선다
    const t = this.tall(); if (this.by > t || this.bv > 0) { this.bv -= BODY.g * dt; this.by += this.bv * dt; if (this.by <= t) { const v = -this.bv; this.by = t; this.bv = 0; if (v > 1.2) { this.bv = v * 0.32; if (this.y < 0.1) { Snd.play('step', near(this.x, this.z)); Fx.burst(this.x, this.y + 0.1, this.z, BONE2, Math.min(9, v * 3) | 0, 1.8); } this.rig.jolt(0, 0, -v * 1.6); if (this === G.me) Fx.shake = Math.max(Fx.shake, v * 0.04); } } } else if (this.by < t) this.by = Math.min(t, this.by + BODY.up * dt);
  }
}
const carrierOf = (s) => (s.hopT > 0 ? null : [...G.sk.values()].find((o) => o !== s && o.pig === s.id && !o.dead) || null); // 나를 업고 있는 사람
// 서로 돌아가며 업어 고리가 생기면 번호가 가장 큰 사람이 놓는다. 모두의 화면에서 같은 답이 나온다
const ringTop = (s) => { let o = s, m = s.ci; for (let i = 0; i < 4; i++) { o = G.sk.get(o?.pig); if (!o) return false; if (o === s) return m === s.ci; m = Math.max(m, o.ci); } return false; };
const G = {
  on: false, seed: 0, floor: 0, F: null, V: null, sk: new Map(), me: null, bots: [], items: new Map(), mobs: [], lavaT: 0, freeze: 0, pushed: false, pushT: 0, time: 0, kills: 0, gold: 0, np: 1, phase: 'menu', bag: [], did: 0, slimeUsed: 0, bones: {}, took: new Map(), bombs: [], webs: [], shots: [], zones: [], delay: [], fly: 0, grace: 0, dmgT: 0, stats: { hits: 0, lost: 0, revive: 0 },
};
const isHost = () => !Net.on || Net.hostId === Net.id;
const mine = (s) => s === G.me || s.bot;
const foeOk = (m) => m.hp > 0 && !m.dormant && !m.held && !m.fly && !(m.fg & FG.hid); // 때리거나 노릴 수 있는 몬스터. 누가 들고 있거나 날아가거나 물속에 숨었으면 뺀다
const bodyOk = (m) => m.hp <= 0 && m.corpse && !m.held && !m.gone; // 바닥에 남은 시체. 잡고 던지고 차고 밀 수 있다
const bigMob = (m) => MOBS[m.type].size > GRAB.size; // 두 손으로 들어야 하는 크기
const canGrab = (m, slack = 0) => !bigMob(m) || !!m.corpse || (m.hp < m.max * (0.5 + slack) && m.hp <= GRAB.hp * (1 + slack));
const inWeb = (x, z) => G.webs.some((w) => w.on && dist2(w.x, w.z, x, z) < COB.r);
const nums = (a, i, j) => a.slice(i, j).every((v) => typeof v === 'number' && Number.isFinite(v));
const scene = new THREE.Scene();

// ── 가방 (디아블로식 격자) ──
const dims = (e) => { const d = ITEMS[e.it.k]; return e.r ? [d.h, d.w] : [d.w, d.h]; };
const Bag = {
  fits(it, x, y, r, skip) {
    const d = ITEMS[it.k], w = r ? d.h : d.w, h = r ? d.w : d.h; if (x < 0 || y < 0 || x + w > BAGW || y + h > BAGH) return false;
    return !G.bag.some((e) => { if (e === skip) return false; const [ew, eh] = dims(e); return x < e.x + ew && x + w > e.x && y < e.y + eh && y + h > e.y; });
  },
  spot(it) { for (const r of [0, 1]) for (let x = 0; x < BAGW; x++) for (let y = 0; y < BAGH; y++) if (this.fits(it, x, y, r)) return { x, y, r }; return null; },
  add(it) { const o = HOME.get(it), s = o && this.fits(it, o.x, o.y, o.r) ? o : this.spot(it); if (!s) return false; G.bag.push({ it, ...s }); UI.dirty = true; return true; },
  del(e) { const i = G.bag.indexOf(e); if (i >= 0) { G.bag.splice(i, 1); HOME.set(e.it, { x: e.x, y: e.y, r: e.r }); } UI.dirty = true; },
  find(k) { return G.bag.find((e) => e.it.k === k); },
  best(k) { return G.bag.reduce((b, e) => (e.it.k === k && (!b || (e.it.up || 0) > (b.it.up || 0)) ? e : b), null); },
  off(e) { return ITEMS[e.it.k].t === 'c' && this.best(e.it.k) !== e; }, // 같은 부적은 겹치지 않는다. 가장 많이 강화한 것 하나만 켜지고 나머지는 꺼진다
  charm(k) { return this.find(k) ? charmVal(k, this.up(k)) : 0; }, // 가방에 든 부적 가운데 가장 많이 강화한 것 하나의 효과
  lv(k) { let m = -1; for (const e of G.bag) if (e.it.k === k) m = Math.max(m, e.it.lv || 0); return m; },
  up(k) { let m = 0; for (const e of G.bag) if (e.it.k === k) m = Math.max(m, e.it.up || 0); return m; },
};
const HOME = new WeakMap(); // 꺼낸 물건이 있던 가방 자리. 다시 넣으면 되도록 그 자리로 간다
// ── 핫바: 플레이어가 직접 지정한 여섯 칸. 칸은 종류를 기억해서, 다 쓰면 같은 종류의 다른 물건이 이어받는다 ──
const Hot = {
  slots: Array(6).fill(null), sel: -1, side: 'R',
  can: (k) => typeof k === 'string' && Object.hasOwn(ITEMS, k) && 'uw'.includes(ITEMS[k].t),
  load() { const l = store.get('hot', []); this.slots = this.slots.map((_, i) => (Array.isArray(l) && this.can(l[i]) ? { k: l[i], it: null } : null)); this.sel = -1; },
  save() { store.set('hot', this.slots.map((q) => q && q.k)); UI.dirty = true; },
  where(it) { const h = HANDS.find((i) => G.me.hands[i] === it), e = !h && G.bag.find((q) => q.it === it); return h || e ? { it, h, e } : null; },
  get(i) { // 칸에 묶인 물건을 지금 가지고 있으면 { it, h: 든 손, e: 가방 칸 }
    const q = this.slots[i]; if (!q) return null; const w = q.it && this.where(q.it); if (w) return w;
    q.it = [...HANDS.map((h) => G.me.hands[h]), ...G.bag.map((e) => e.it)].filter((it) => it && it.k === q.k && !this.slots.some((o) => o && o !== q && o.it === it)).sort((a, b) => (b.up || 0) - (a.up || 0) || (b.lv || 0) - (a.lv || 0))[0] || null; return q.it && this.where(q.it);
  },
  put(i, it) { if (!this.can(it.k)) { UI.toast('핫바에는 무기와 쓰는 아이템만 놓을 수 있다', 'bad'); Snd.play('no'); return false; } this.slots = this.slots.map((q) => (q && q.it === it ? null : q)); this.slots[i] = { k: it.k, it }; this.save(); Snd.play('pop'); return true; },
  clear(i) { if (!this.slots[i]) return; this.slots[i] = null; this.save(); Snd.play('step'); },
  empty() { const n = performance.now(); if (n - (this.said || -1e9) > 4000) { this.said = n; UI.toast('핫바가 비었다. 가방에서 아이템을 핫바 칸에 끌어다 놓자'); } },
  draw(i) { // 손에 들기. 핫바로 들고 있던 것은 가방으로 돌아간다
    const s = G.me, r = this.get(i); if (!r || !s.up) return false; if (r.h) { this.sel = i; this.side = s.lastH = r.h; return true; }
    if (!s.arms()) { UI.toast('팔이 없어서 들 수 없다', 'bad'); Snd.play('no'); return false; }
    const cur = this.sel >= 0 && this.get(this.sel), h = cur && cur.h && s.parts[ARM[cur.h]] ? cur.h : ['R', 'L'].find((q) => s.parts[ARM[q]] && !s.hands[q] && !s.H[q].grip) || ['R', 'L'].find((q) => s.parts[ARM[q]]), H = s.H[h];
    if (H.grip || H.sip) return false; const old = s.hands[h]; Bag.del(r.e); if (old && !Bag.add(old)) { G.bag.push(r.e); UI.toast('들고 있는 것을 넣을 자리가 없다', 'bad'); Snd.play('no'); return false; }
    if (old) delete old.lit; s.hands[h] = r.it; s.lastH = this.side = h; this.sel = i; H.carry = null; H.o.y -= 0.35; if (H.press) H.mode = 'done'; Snd.play('pop'); UI.dirty = true; return true;
  },
  wheel(d) { // 빈손이면 마지막에 고른 것을 다시 들고, 들고 있으면 다음 칸으로 넘어간다
    if (!G.me.up) return; const l = this.slots.map((_, i) => i).filter((i) => this.get(i)); if (!l.length) return this.empty(); const cur = this.sel >= 0 && this.get(this.sel); if (cur && !cur.h) return this.draw(this.sel);
    const n = this.slots.length; let i = this.sel < 0 ? (d > 0 ? -1 : n) : this.sel; do i = (i + d + n) % n; while (!l.includes(i)); if (i !== this.sel || !cur) this.draw(i);
  },
  use(i) { // 숫자키: 쓰는 아이템은 바로 쓰고, 무기는 손에 든다
    const s = G.me, r = this.get(i); if (!s.up) return; if (!r) return this.slots[i] ? Snd.play('no') : this.empty(); if (ITEMS[r.it.k].t === 'w') return this.draw(i); if (!r.h) return useItem(r.e); if (HANDS.some((q) => s.H[q].sip)) return Snd.play('no'); useHeld(s, s.H[r.h]);
  },
};
const headIn = (s) => { const F = G.F, [x, z] = F.restPos.ladder; return !F.final && (!F.boss || G.gateOpen) && Math.abs(s.x - x) < HOLE.x && Math.abs(s.z - z - 0.2) < HOLE.z && s.y + s.tall() + 0.35 > HOLE.reach; }; // 머리가 위층 구멍에 닿았는가
const maxHp = (s, p) => Math.round(PMAX[p] * (s.parts[p]?.s ? SLIMEHP : 1) * (s === G.me ? 1 + Bag.charm('neck') : 1));
// 통신용 축약형: [종류, 성장, 뼈에 남은 체력(%), 주인, 슬라임, 주인 이름, 강화]
const pk = (it) => [it.k, it.lv | 0, Math.round((it.hp || 0) * 100), it.o || 0, it.s | 0, it.on || 0, it.up | 0];
const upk = (a) => { if (!Array.isArray(a) || !Object.hasOwn(ITEMS, a[0])) return null; const it = { k: a[0] }; if (ITEMS[a[0]].grow) it.lv = clamp(a[1] | 0, 0, 99); if (+a[2] > 0) it.hp = clamp(+a[2] / 100, 0.01, 1); if (a[3]) it.o = String(a[3]).slice(0, 40); if (a[4]) it.s = 1; if (a[5]) it.on = String(a[5]).slice(0, 12); if (a[6] && isGear(it)) it.up = clamp(a[6] | 0, 0, UP.max); return it; };

// ── 이벤트: 내 화면에 바로 적용하고 다른 접속자에게 보낸다 ──
function fire(type, ...a) { apply(type, a, G.me ? G.me.id : ''); Net.queue(type, a); }
function apply(type, a, from) {
  const F = G.F, V = G.V;
  switch (type) {
    case 'drop': { const it = upk(a[1]); if (it) spawnItem(String(a[0]), it, +a[2], +a[3], +a[4], +a[5], a[6] !== undefined && { y0: clamp(+a[6] || 0, 0, 4), hop: clamp(+a[7] || 0, 0, 3), rate: clamp(+a[8] || 2, 0.4, 5) }); break; }
    case 'take': { const w = G.items.get(a[0]); if (from === G.me.id) G.took.set(a[0], w && w.it); else if (!w && G.took.has(a[0]) && G.sk.get(from)?.ci < G.me.ci) giveBack(a[0]); if (w) { if (w.it.o) G.bones[a[0]] = 'bag'; scene.remove(w.m); G.items.delete(a[0]); bugTake(from, w); } break; }
    case 'die': { const [x, z, tx, tz, l, id] = a; if (Array.isArray(l)) l.slice(0, 16).forEach((p, i) => { const it = upk(p), t = (i / l.length) * TAU; if (it) spawnItem(`${id}_${i}`, it, +x, +z, +tx + Math.sin(t) * rnd(0.35, 0.9), +tz + Math.cos(t) * rnd(0.35, 0.9)); }); Fx.burst(+x, 0.8, +z, BONE, 22, 4); Snd.play('break', near(x, z)); const s = G.sk.get(from); if (s && s !== G.me) UI.toast(`${s.name}: 와르르 무너졌다! 뼈를 챙겨라`, 'bad'); break; }
    case 'open': { const c = F.chests[a[0]]; if (!c || c.open) break; c.open = true; Snd.play('chest', near(c.x, c.z)); if (c.mimic) { const m = G.mobs[c.mob]; if (m) { m.dormant = false; m.cd = 0.8; } c.gone = true; F.boxes(); V.chests[c.i].g.visible = false; UI.toast('미믹이다!', 'bad'); break; } const fine = c.loot.find((it) => ITEMS[it.k].fine); if (fine) { Fx.burst(c.x, 1.2, c.z, FINE.color, 44, 5.5); Fx.burst(c.x, 1.2, c.z, FINE.spark, 16, 3.5); Snd.play('magic', near(c.x, c.z)); UI.toast(`상자에서 보랏빛이 솟는다! 고급 장비 ${itemName(fine)}!`, 'good'); } else if (c.loot.some((it) => ITEMS[it.k].rare)) { Fx.burst(c.x, 1.2, c.z, '#fff2a8', 40, 5); Snd.play('magic', near(c.x, c.z)); UI.toast('상자에서 눈부신 빛이 난다! 아주 귀한 물건이다!', 'good'); } c.loot.forEach((it, i) => { const t = c.rot + (i - (c.loot.length - 1) / 2) * 0.55; spawnItem(`c${c.i}_${i}`, { ...it }, c.x, c.z, c.x + Math.sin(t) * 1.35, c.z + Math.cos(t) * 1.35); }); Fx.burst(c.x, 0.8, c.z, '#ffd24a', 14, 3); break; }
    case 'hb': { const b = F.blocks[a[0]]; if (!b || b.hp <= 0) break; const low = b.low, col = F.theme.block === 'vine' ? '#6fbf4d' : '#fffaf5'; b.hp -= clamp(+a[1] || 0, 0, 160); b.low = b.hp <= b.max * RIP.low; V.tear(b, G.sk.get(from)); Fx.burst(b.x, 1.4, b.z, col, 9, 2.8); Snd.play('cut', near(b.x, b.z)); if (b.hp <= 0) Fx.burst(b.x, 1, b.z, col, 26, 4.5); else if (b.low && !low) { Fx.burst(b.x, 1.8, b.z, col, 22, 4); Snd.play('squish', near(b.x, b.z)); if (dist2(b.x, b.z, G.me.x, G.me.z) < 4) UI.toast('밑동만 남았다! 뛰어넘어도 된다', 'good'); } break; }
    case 'prop': { const p = F.props[a[0]]; if (p) propHurt(p, clamp(+a[1] || 0, 0, 300)); break; } // 소품을 때렸다: [번호, 피해]
    case 'door': { // 쇠창살 [번호]: 다 올라갔다. 나무문 [번호, 왼짝 각도, 오른짝 각도, 1이면 E로 여닫기]: 이 각도까지 돈다
      const q = F.gates[a[0]]; if (!q || q.open) break; const v = near(q.x, q.z); if (q.k === 'push') { if (!nums(a, 1, 3)) break; const to = [clamp(a[1], -LEAF.max, LEAF.max), clamp(a[2], -LEAF.max, LEAF.max)]; if (a[3]) { q.auto = { a: to, t: 1.2 }; q.net = null; if (from === G.me.id) F.own(q); Snd.play('step', v); } else if (from !== G.me.id && !(q.drv > 0)) q.net = to; break; }
      q.open = true; Snd.play('thud', v); Snd.clack(0.2 * v, 0.6); Fx.burst(q.x, 3, q.z, F.theme.floor[0], 14, 2.5); break; }
    case 'punt': { // 방장: 던져진 몬스터에 맞은 녀석이 함께 날아간다 [번호, 빠르기 x y z, 던진 사람]
      const m = G.mobs[a[0]]; if (from !== (Net.on ? Net.hostId : G.me.id) || !m || !foeOk(m) || !nums(a, 1, 4)) break; launch(m, m.x, (m.yy || 0) + MOBS[m.type].mid, m.z, a[1], a[2], a[3], G.sk.has(a[4]) ? a[4] : ''); break; }
    case 'hm': { const m = G.mobs[a[0]]; if (!m || m.hp <= 0) break; m.flash = 1; m.rig?.eyes.kick(rnd(-9, 9), 7); Snd.play('hit', near(m.x, m.z)); Fx.burst(m.x, (m.yy || 0) + 0.8, m.z, '#fff', 6, 3); const d = clamp(+a[1] || 0, 0, 300), st = clamp(+a[4] || 0, 0, 4); if (isHost()) mobHurt(m, d, clamp(+a[2] || 0, -2, 2), clamp(+a[3] || 0, -2, 2), st, from, a[5] ? 1 : 0); else if (st || d >= STRIKE.shock) stunMob(m, st || STRIKE.stun); break; }
    case 'grab': { const m = G.mobs[a[0]], s = G.sk.get(from); if (!m || !s || !s.up || !(foeOk(m) || bodyOk(m)) || !canGrab(m, from === G.me.id ? 0 : 0.2)) break; m.held = from; m.heldT = performance.now(); m.fly = null; if (isHost() && !m.corpse) { if (m.load) bugDrop(m); if (m.st !== ST.go) setSt(m, ST.go); } m.stun = 0; m.tgt = null; m.rig?.eyes.kick(rnd(-9, 9), 9); Snd.play('squish', near(m.x, m.z)); break; }
    case 'toss': { // 잡은 사람만 던질 수 있다: [번호, 손 위치 x y z, 던지는 빠르기 x y z]
      const m = G.mobs[a[0]], s = G.sk.get(from); if (!m || m.held !== from) break; m.held = null; m.heldT = performance.now(); if (!nums(a, 1, 7)) { m.yy = 0; break; } const ok = s && dist2(a[1], a[3], s.x, s.z) < 4; launch(m, ok ? a[1] : m.x, a[2], ok ? a[3] : m.z, a[4], a[5], a[6], from); Snd.play('swing', near(m.x, m.z)); break; }
    case 'web': if (nums(a, 0, 6) && G.webs.length < 24) { const [x, z, x0, y0, z0] = a, c = F.cellAt(x, z); if (c >= 0 && F.valid[c]) G.webs.push({ x, z, x0, y0: clamp(y0, 0, WALLH), z0, T: clamp(a[5], 0.05, 2.5), t: 0, by: from, on: false, m: null }); } break;
    case 'kill': if (from !== G.me.id && a[1] === G.me.id) onKill(); break;
    case 'push': if (F.rest && !G.pushed) { G.pushed = true; G.pushT = G.lavaT; F.armorGone = true; F.shut('armor', false); F.boxes(); const D = G.shoveD && G.shoveT > 0 ? G.shoveD : [0, -1]; V.armor.fall(D[0], Math.min(D[1], -0.5)); V.esc = 0.001; const [hx, hz] = F.hole; Fx.burst(hx, 0.3, hz, '#8fe9ff', 34, 5); Fx.burst(hx, 0.3, hz, '#ff8a2c', 26, 5.5); Fx.burst(F.restPos.armor[0], 1, F.restPos.armor[1], '#dbe6f7', 14, 3); Snd.play('push'); Snd.play('break'); Fx.shake = 0.4; UI.toast('갑옷씨가 와르르 무너졌다! 결계가 깨져 구멍에서 용암이 솟는다. 문으로 뛰어!', 'bad'); if (F.theme.blast) { Snd.play('boom'); Fx.shake = 1.1; for (const col of ['#c08bff', '#ff8fe0', '#5ff0e0']) Fx.burst(hx, 1.6, hz, col, 40, 9); UI.toast('공허가 폭발한다!', 'bad'); } UI.say(V.helm, '밀지 말랬잖아요오오오!', 3); } break;
    case 'bomb': { const T = clamp(+a[5] || 0, 0, 2.5); G.bombs.push({ x: +a[0], z: +a[1], t: 1.6 + T, T, f: T, x0: +a[2], y0: +a[3], z0: +a[4], m: null }); break; }
    case 'frz': G.freeze = Math.min(30, G.freeze + 15); Snd.play('freeze'); UI.toast('용암이 굳었다! 15초', 'good'); break;
    case 'clk': G.lavaT = Math.max(0, G.lavaT - 20); Snd.play('freeze'); UI.toast('째깍째깍... 용암이 20초 전으로 돌아갔다!', 'good'); break;
    case 'bolt': { if (!nums(a, 0, 2)) break; Snd.play('boom', near(a[0], a[1])); Fx.shake = Math.max(Fx.shake, 0.5 * near(a[0], a[1])); for (const m of G.mobs) if (foeOk(m) && dist2(m.x, m.z, a[0], a[1]) < 10) { stunMob(m, 2); m.flash = 1; for (let i = 0; i < 9; i++) Fx.one(m.x + rnd(-0.2, 0.2), 0.4 + i * 0.36, m.z + rnd(-0.2, 0.2), pick(['#fff36b', '#e6fbff']), 0, 0, 0, 0.4, 0.12, 0); if (H0()) mobHurt(m, 75, 0, 0, 2, from); } break; }
    case 'boomb': { const m = G.mobs[a[0]]; if (m && m.type === 'bomber' && !m.boomed) mobBoom(m); break; }
    case 'dunk': { const m = G.mobs[a[0]]; if (!m || m.type !== 'lurker' || m.hp <= 0) break; splash(m.x, m.z, 14); if (H0()) { m.dunk = 1; setSt(m, ST.b1); } break; }
    case 'bug': { // 집게 풍뎅이가 물건을 집었다: [번호, 물건]
      const m = G.mobs[a[0]], w = G.items.get(a[1]), it = w ? w.it : G.took.get(a[1]); if (!m || m.type !== 'scarab' || m.load || !it) break; if (!w) giveBack(a[1]); else { scene.remove(w.m); G.items.delete(a[1]); if (it.o) G.bones[a[1]] = 'bag'; } m.load = { ...it }; Snd.play('pop', near(m.x, m.z)); break; }
    case 'bugd': { const m = G.mobs[a[0]], it = upk(a[2]); if (!m || m.type !== 'scarab' || !it || !nums(a, 3, 5)) break; m.load = null; spawnItem(String(a[1]), it, m.x, m.z, a[3], a[4]); break; }
    case 'att': { const s = G.sk.get(a[0]), it = upk(a[2]); if (s && it && PARTS.includes(a[1])) { if (mine(s)) attachTo(s, a[1], it); Fx.magic(...F.restPos.fire); Snd.play('magic', near(...F.restPos.fire)); } break; }
    case 'slm': G.slimeUsed++; V.slime?.poke(); Snd.play('squish'); break;
    case 'bell': { const b = F.bells[a[0]]; if (b && !b.on) { b.on = true; F.aim(); V.bells[b.i].sw = 3; Snd.play('bell'); const n = F.bells.filter((q) => q.on).length; UI.toast(n === 3 ? (F.final ? '성문이 열린다! 햇빛 쪽으로!' : '사다리가 내려온다! 출구로!') : `종이 울린다 (${n}/3). 바닥의 뼈 화살표가 다음 종 쪽으로 돈다`, 'good'); if (n === 3) { G.gateOpen = true; if (F.final) F.shut('gate', false); Fx.shake = 0.5; } } break; }
    case 'ride': { const o = G.sk.get(a[0]), s = G.sk.get(from); if (o && s && mine(o) && o !== s && o.up && s.up && !o.pig && o.legs() && !carrierOf(o) && !carrierOf(s) && dist2(o.x, o.z, s.x, s.z) < 4) { o.pig = from; Snd.play('pop'); if (o.bot) UI.say(o, '꽉 잡아! 어디로 갈까?', 2.4); else UI.toast(`${josa(s.name, '이', '가')} 등에 업혔다! E로 내려놓기`, 'good'); } break; }
    case 'hop': { const o = G.sk.get(a[0]); if (o && mine(o) && o.pig === from) o.pig = null; break; }
    case 'shake': { // 붙잡고 흔들기: [누구, 미는 방향 x z]
      const s = G.sk.get(a[0]), o = G.sk.get(from); if (!s || !o || !s.up || !nums(a, 1, 3) || dist2(s.x, s.z, o.x, o.z) > 4.5) break; const x = clamp(a[1], -1, 1), z = clamp(a[2], -1, 1), c = Math.cos(s.yaw), n = Math.sin(s.yaw); s.rig.jolt((x * c - z * n) * 7, (x * n + z * c) * 7, 2); s.dz = Math.min(3, Math.max(0, s.dz) + 0.6); Snd.play('step', near(s.x, s.z)); Fx.burst(s.x, s.y + s.by * 0.7, s.z, BONE, 3, 2);
      if (mine(s)) { s.vx += x * 3; s.vz += z * 3; if (s === G.me) { G.wob = 1; Fx.shake = Math.max(Fx.shake, 0.16); for (const i of HANDS) s.H[i].v.set(rnd(-5, 5), rnd(-4, 4), rnd(-3, 3)); } else if (Math.random() < 0.3) UI.say(s, pick(SHAKEN), 1.6); } break; }
    case 'say': { const s = G.sk.get(from); if (s && SHOUTS[a[0]]) { UI.say(s, SHOUTS[a[0]], 2.6); Snd.play('pop', near(s.x, s.z)); s.cheer = 0.8; } break; }
  }
}
function giveBack(id) { // 두 사람이 같은 물건을 동시에 주웠다. 번호가 앞선 사람이 갖고, 나는 조용히 내놓는다
  const it = G.took.get(id); G.took.delete(id); if (!it) return; const e = G.bag.find((q) => q.it === it), i = HANDS.find((q) => G.me.hands[q] === it); if (e) Bag.del(e); if (i) G.me.hands[i] = null; if (e || i) { UI.dirty = true; UI.toast(` 친구가 먼저 집었다`); }
}
const H0 = () => isHost();
const near = (x, z) => { const c = Cam.focus; return c ? clamp(1.15 - dist2(x, z, c.x, c.z) / 22, 0, 1) : 1; };

function spawnItem(id, it, x0, z0, x, z, fly) {
  if (G.items.has(id) || ![x0, z0, x, z].every(Number.isFinite)) return; const p = { x, z }; const c = G.F.cellAt(x, z); if (c < 0 || !G.F.valid[c]) { p.x = x0; p.z = z0; } G.F.collide(p, 0.25);
  const m = grp(itemMesh(it).clone(), blobShadow(0.24)), glow = ITEMS[it.k].fine ? glowBeam() : null; if (glow) m.add(glow); m.children[0].scale.setScalar(ITEMS[it.k].t === 'b' ? 0.95 : 1.1); scene.add(m); m.position.set(x0, 0.6, z0); G.items.set(id, { id, it, x: p.x, z: p.z, x0, z0, y0: 0.4, hop: 1.3, rate: 2.1, ...(fly || {}), a: 0, m, glow, ph: rnd(TAU) }); if (it.o) G.bones[id] = 'floor';
}
function dropItem(it, x, z, yaw = rnd(TAU), d = 1.0) { fire('drop', `${G.me.id}.${G.floor}.${G.did++}`, pk(it), r2(x), r2(z), r2(x + Math.sin(yaw) * d), r2(z + Math.cos(yaw) * d)); }
const r2 = (v) => Math.round(v * 100) / 100;

// ── 뼈: 피해, 떨어짐, 무너짐, 다시 붙이기 ──
const HITW = { skull: 14, ribs: 26, armL: 15, armR: 15, legL: 15, legR: 15 };
function hurt(s, n, only, sx, sz) {
  if (s.dead || s.climbed || G.phase !== 'play') return; if (s === G.me) { if (!only) n *= 1 - Bag.charm('lid'); if (s.giant > 0) n *= 0.5; if (!s.parts.ribs) n *= 1.25; G.dmgT = Math.min(1, G.dmgT + n / 30); G.stats.hits++; } if (s.bot) n *= 0.55;
  const have = PARTS.filter((p) => s.parts[p]), cand = only ? only.filter((p) => s.parts[p]) : have, l = cand.length ? cand : have; if (!l.length) return die(s);
  let w = l.reduce((a, p) => a + HITW[p], 0) * Math.random(), p = l[l.length - 1]; for (const q of l) if ((w -= HITW[q]) <= 0) { p = q; break; } const P = s.parts[p]; P.hp -= n; s.rig.eyes?.kick(rnd(-8, 8), rnd(-3, 8)); if (P.hp > 0) return;
  if (!holds(s, p)) return die(s);
  delete s.parts[p]; G.stats.lost++; const it = { k: PKIND[p], hp: BROKEN, o: P.o, s: P.s, on: P.on || (P.o === s.id ? s.name : 0) }, a = sx === undefined ? rnd(TAU) : Math.atan2(s.x - sx, s.z - sz) + rnd(-0.6, 0.6);
  fire('drop', `${s.id}.${G.floor}.${G.did++}`, pk(it), r2(s.x), r2(s.z), r2(s.x + Math.sin(a) * 1.8), r2(s.z + Math.cos(a) * 1.8)); Snd.play('break', near(s.x, s.z)); Fx.burst(s.x, 0.8, s.z, BONE, 10, 3.5);
  if (p === 'ribs') { spill(s); s.inv = Math.max(s.inv, 1.5); }
  if (s === G.me) { UI.toast(p === 'ribs' ? '와르르! 머리만 남았다. 뼈를 주워 굴러가자' : p === 'skull' ? NOHEAD : `${josa(PNAME[p], '이', '가')} 날아갔다! 주워서 휴식터에서 끼우자`, 'bad'); const i = HANDS.find((q) => ARM[q] === p), h = i && s.hands[i]; if (h) { dropItem(h, s.x, s.z, a, 1.4); s.hands[i] = null; } if (i) { drop1(s, s.H[i]); s.H[i].mode = 'done'; } }
}
function safeSpot(s, live) { // 용암에 빠져 무너지면 뼈가 가까운 안전한 칸으로 튄다. live면 살아서 탈출할 수 있는 칸을 고른다
  const F = G.F, c = F.cellAt(s.x, s.z); if (F.inRest(c) && !G.pushed) return [s.x, s.z]; const ok = (q) => F.la[q] > G.lavaT + (live ? 14 : 8) && F.arr[q * NODES + 40] > G.lavaT + 8; if (ok(c)) return [s.x, s.z];
  let b = null, bs = live ? 1e9 : 13; for (let q = 0; q < F.N * F.M; q++) if (ok(q)) { const [x, z] = F.xz(q), d = dist2(x, z, s.x, s.z); if (d < bs) { bs = d; b = [x, z]; } } return b || (live ? F.xz(F.exit) : [s.x, s.z]);
}
// 뼈 p를 잃고도 버티는가: 머리뼈가 있거나, 갈비뼈에 팔다리가 하나라도 붙어 있어야 한다. 갈비뼈만 남으면 무너진다
const holds = (s, p) => { const l = PARTS.filter((q) => q !== p && s.parts[q]); return l.includes('skull') || (l.includes('ribs') && l.length > 1); };
// 끼울 수 있는 자리인가: 팔은 머리뼈에 바로 붙지만 다리는 갈비뼈가 있어야 한다
const canJoin = (s, p) => !s.parts[p] && (p === 'skull' || p === 'ribs' || !!s.parts.ribs || (!!s.parts.skull && ARMS.includes(p)));
const ARMS = ['armL', 'armR'];
function die(s) {
  if (s.dead) return; if (s === G.me) {
    const c = Bag.best('candle'); if (c) { Bag.del(c); s.fresh(); s.calm(); for (const p of PARTS) s.parts[p].hp *= Math.min(1, charmVal('candle', c.it.up)); s.inv = 3; const [x, z] = safeSpot(s, true); s.x = x; s.z = z; Fx.magic(x, z); Snd.play('magic'); UI.toast('영혼 양초가 타올라 다시 일어났다!', 'good'); return; }
  }
  const l = PARTS.filter((p) => s.parts[p]).map((p) => pk({ k: PKIND[p], hp: BROKEN, o: s.parts[p].o, s: s.parts[p].s, on: s.parts[p].on || (s.parts[p].o === s.id ? s.name : 0) })); let carried = [];
  if (s === G.me) { // 들고 있던 친구 뼈는 함께 쏟아진다. 저절로 자라는 아이템은 처음으로 돌아가지만 재료로 올린 강화는 남는다
    carried = G.bag.filter((e) => ITEMS[e.it.k].t === 'b'); carried.forEach((e) => Bag.del(e)); letGo(s); for (const i of HANDS) if (isBone(s.hands[i])) { carried.push({ it: s.hands[i] }); s.hands[i] = null; } let g = 0; for (const e of [...G.bag, ...HANDS.map((i) => ({ it: s.hands[i] || {} }))]) if (e.it.lv && ITEMS[e.it.k].grow) { e.it.lv = 0; g++; } if (g) UI.toast('굶주린 검이 처음으로 돌아갔다', 'bad'); UI.closeAll();
  } else if (s.carry) { carried = s.carry.map((it) => ({ it })); s.carry = []; }
  s.parts = {}; s.dead = true; s.calm(); s.pig = null; s.fl = 0; s.by = BODY.skull; const [tx, tz] = safeSpot(s); s.ghost = [s.x, s.z]; const id = `${s.id}.${G.floor}.${G.did++}`; const all = [...l, ...carried.map((e) => pk(e.it))]; apply('die', [r2(s.x), r2(s.z), r2(tx), r2(tz), all, id], s.id); Net.queue('die', [r2(s.x), r2(s.z), r2(tx), r2(tz), all, id]);
  if (s === G.me) Snd.play('warn');
}
function attachTo(s, p, it) {
  if (!canJoin(s, p)) return; const was = s.dead; s.parts[p] = { hp: 0, o: it.o || s.id, s: it.s ? 1 : 0, on: it.on }; s.parts[p].hp = Math.max(1, Math.round(maxHp(s, p) * (it.hp ? clamp(it.hp, 0.01, 1) : it.s ? 1 : BROKEN)));
  if (was) { s.dead = false; const [x, z] = G.F.restPos.fire, a = rnd(TAU); s.x = x + Math.sin(a) * 1.7; s.z = z + Math.cos(a) * 1.7; s.y = 1; s.vx = s.vz = 0; s.inv = 2; G.stats.revive++; if (s === G.me) UI.toast('돌아왔다! 모자란 뼈를 마저 끼우자', 'good'); }
  s.rig.eyes?.kick(8, 8);
}
// 내 뼈를 스스로 뽑기. 남은 체력은 뼈에 그대로 남아서, 뽑았다 다시 끼워도 낫지 않는다
const boneOf = (s, p) => { const P = s.parts[p]; return { k: PKIND[p], hp: Math.max(0.01, r2(P.hp / maxHp(s, p))), o: P.o, s: P.s, on: P.on || (P.o === s.id ? s.name : 0) }; };
const NOHEAD = '머리가 없어 앞이 안 보인다! 영혼의 시야로 지도만 보인다';
function spill(s) { // 갈비뼈가 빠지면 팔다리도 붙어 있을 곳이 없어 쏟아지고 머리만 굴러다닌다
  if (s === G.me) letGo(s); s.pig = null; const l = PARTS.filter((p) => p !== 'skull' && p !== 'ribs' && s.parts[p]); if (!l.length) return;
  l.forEach((p, i) => { const it = boneOf(s, p), a = (i / l.length) * TAU + rnd(0.5), q = { x: s.x + Math.sin(a) * 1.3, z: s.z + Math.cos(a) * 1.3 }; delete s.parts[p]; G.F.collide(q, 0.25); fire('drop', `${s.id}.${G.floor}.${G.did++}`, pk(it), r2(s.x), r2(s.z), r2(q.x), r2(q.z)); });
  Snd.play('break', near(s.x, s.z)); Fx.burst(s.x, 0.7, s.z, BONE, 18, 3.5); if (s === G.me) { fixHands(s); UI.dirty = true; }
}
const noPull = (p) => { const s = G.me; return !s.up || !s.parts[p] ? '지금은 뽑을 수 없다' : s.stn > 0 || s.nab ? '정신을 차려야 뽑을 수 있다' : s.count() < 2 ? '마지막 뼈는 뽑을 수 없다' : p === 'ribs' && !s.parts.skull ? '머리뼈가 없으면 갈비뼈를 뽑을 수 없다' : !holds(s, p) ? '그 뼈를 뽑으면 무너진다' : p === 'ribs' && !nearFire(s) ? '갈비뼈는 푸른 불 앞에서만 뽑을 수 있다' : ''; };
function pullPart(p) {
  const s = G.me, no = noPull(p); if (no) { UI.toast(no, 'bad'); Snd.play('no'); return null; } const it = boneOf(s, p), i = HANDS.find((q) => ARM[q] === p);
  if (i) { drop1(s, s.H[i]); s.H[i].mode = 'done'; } delete s.parts[p]; if (i && s.hands[i]) { const h = s.hands[i]; s.hands[i] = null; if (!Bag.add(h)) dropItem(h, s.x, s.z, s.yaw); }
  if (p === 'ribs') { spill(s); UI.toast('와르르! 머리만 남았다. 팔뼈는 머리에 바로 붙는다'); } if (p === 'skull') UI.toast(NOHEAD, 'bad');
  Snd.play('break'); Fx.burst(s.x, 0.8, s.z, BONE, 8, 2.5); s.rig.eyes?.kick(rnd(-9, 9), 8); s.rig.jolt(0, 0, 3); UI.say(s, pick(['뽁!', '아얏, 내 뼈!', '시원하네...']), 1.4); UI.dirty = true; return it;
}
const nearFire = (s) => G.F.rest && dist2(s.x, s.z, ...G.F.restPos.fire) < 4.6;

// ── 이동 속도와 공격 ──
function speedOf(s, run) {
  const L = s.legs(), only = s.count() === 1 && s.parts.skull; let v = L === 2 ? 1 : L === 1 ? 0.72 : only ? 0.66 : s.arms() ? 0.5 : 0.4; v *= run ? 6.3 : 4.3; if (s === G.me) v *= 1 + Bag.charm('boots'); if (s.wing > 0) v *= 1.4; if (s.zip > 0) v *= NICE.zip; if (s.slw > 0) v *= SLOW; if (s.cold > 0) v *= COLD; if (HANDS.some((i) => s.H[i].sip)) v *= 0.55; if (s.pig) v *= CARRY.slow; if (!L && G.F.bars.length && G.F.barNear(s.x, s.z, 0.6)) v *= 0.5;
  const h = G.F.lavaH(s.x, s.z, G.lavaT); if (h > 0.02 && s.y < h && G.freeze <= 0) v *= 0.62; return v;
}
function weapon(s, i) { const it = s.hands[i], a = s.arms(); if (!a) return { ...HEADBUTT, reach: 1.45, head: true }; if (!it) return { ...FIST, reach: STRIKE.fist + 0.1 }; const d = ITEMS[it.k], u = 1 + UP.dmg * (it.up || 0); return { dmg: ((d.dmg || 8) + (it.k === 'sword' ? 2 * (it.lv || 0) : 0)) * u, cd: (d.cd || 0.6) * (a === 1 ? 1.25 : 1), cut: (d.cut || 8) * u, reach: STRIKE.out + (isWeap(it) ? heldLen(it.k) : 0.1), k: isWeap(it) ? it.k : null, kb: d.kb, pull: d.pull, stun: d.stun }; }
const hitSide = (s) => HANDS.find((i) => isWeap(s.hands[i]) && s.parts[ARM[i]]) || (s.arms() === 2 ? (s.atkS === 'L' ? 'R' : 'L') : s.parts.armR ? 'R' : 'L');
const sideOf = (q, s) => ((q.d % 2 ? s.x - q.x : s.z - q.z) > 0 ? -1 : 1); // 문을 미는 방향
const useDoor = (q, s) => { const shut = Math.max(Math.abs(q.a[0]), Math.abs(q.a[1])) < 0.35, a = shut ? sideOf(q, s) * 1.5 : 0; fire('door', q.i, a, a, 1); }; // E: 닫힌 문은 밀어 열고, 열린 문은 닫는다
function propHurt(p, n) { // 모두의 화면에서 똑같이 돈다. 빛버섯이 터지면 곁의 몬스터가 비틀거린다
  if (p.gone) return; p.hp -= n; if (p.hp > 0) return G.V.hitProp(p); p.gone = true; G.F.boxes(); G.V.breakProp(p); if (p.k === 'cap') for (const m of G.mobs) if (foeOk(m) && dist2(m.x, m.z, p.x, p.z) < PROP.cap.burst + MOBS[m.type].r) { m.flash = 1; stunMob(m, PROP.cap.stun); }
}
function strikeProps(s, w, fx, fz, pow) { // 몬스터가 맞지 않았을 때: 소품, 길막이나 문, 갑옷씨를 친다
  const F = G.F; for (const p of F.props) if (!p.gone) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 1; if (d < w.reach + 0.3 && (dx * fx + dz * fz) / d > 0.6) { fire('prop', p.i, r2(w.dmg * pow)); return 1; } }
  for (const q of F.gates) if (!q.open && q.k === 'push') for (let j = 0; j < 2; j++) { const f = F.leaf(q, j), dn = fx * f.n[0] + fz * f.n[1], px = f.p[0] - s.x, pz = f.p[1] - s.z, t = (px * f.n[0] + pz * f.n[1]) / (dn || 1e-6); if (Math.abs(dn) < 0.25 || t < 0 || t > w.reach) continue; const at = (fx * t - px) * f.e[0] + (fz * t - pz) * f.e[1]; if (at < 0 || at > LEAF.L) continue; q.auto = null; q.w[j] += Math.sign(dn) * LEAF.punch * Math.min(pow, 1.6) * (0.25 + 0.75 * (at / LEAF.L)); F.own(q); Snd.play('thud', near(s.x, s.z)); return 1; } for (const b of F.blocks) if (b.hp > 0 && !b.low) { const ax = b.d % 2, px = ax ? b.x : clamp(s.x, b.x - 2, b.x + 2), pz = ax ? clamp(s.z, b.z - 2, b.z + 2) : b.z, dx = px - s.x, dz = pz - s.z, d = Math.hypot(dx, dz); if (d < w.reach + 0.15 && (dx * fx + dz * fz) / (d || 1) > 0.3) { const n = r2(w.cut * pow), low = b.low, sharp = n >= RIP.cut; fire('hb', b.i, n); if (s === G.me) { if (sharp) { Snd.play('swing'); for (let i = -8; i <= 8; i++) Fx.one(px - fz * i * 0.12, 1.2 + i * 0.05, pz + fx * i * 0.12, '#ffffff', fx * 1.5, 0, fz * 1.5, 0.22, 0.1, 0); } if (b.hp <= 0 || (b.low && !low)) nice(sharp ? 'cut' : 'rip'); } return 1; } }
  if (s === G.me && F.rest && !G.pushed && dist2(s.x, s.z, ...F.restPos.armor) < 1.7) { const [ax, az] = F.restPos.armor; if ((ax - s.x) * fx + (az - s.z) * fz > 0.4) { G.shove = (G.shove || 0) + 0.45; G.shoveT = 0.5; G.shoveD = [fx, fz]; Snd.play('hit'); UI.say(G.V.helm, pick(['아야!', '때리지 마요!']), 1.4); if (G.shove >= 1) fire('push'); return 1; } }
  return 0;
}
// 나는 손을 내밀 뿐이고, 닿았는지는 hands.js의 contact가 가린다. 봇은 앞쪽 부채꼴로 어림한다
function attack(s, i = hitSide(s)) {
  if (s === G.me) { if (s.up) jab(s, s.H[i]); return; } if (s.atkCd > 0 || !s.up) return; const w = weapon(s, i); s.atkCd = w.cd; s.atkN++; s.atkS = i; s.H[i].sw = 0; Snd.play('swing', near(s.x, s.z)); const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), F = G.F;
  G.delay.push([0.13, () => {
    if (!s.up || G.F !== F) return; let hit = 0;
    for (const m of G.mobs) if (foeOk(m) && m.st !== ST.hide) { const dx = m.x - s.x, dz = m.z - s.z, d = Math.hypot(dx, dz); if (d < w.reach + MOBS[m.type].r && (d < 0.9 || (dx * fx + dz * fz) / d > 0.35)) { const k = 0.55 * (w.kb || 1); fire('hm', m.i, r2(w.dmg), r2((dx / (d || 1)) * k), r2((dz / (d || 1)) * k), 0, w.k === 'hammer' ? 1 : 0); if (s.bot) m.lastBot = s.id; hit++; } }
    if (!hit) strikeProps(s, w, fx, fz, 1);
  }]);
}
function killMob(m, by) { const D = MOBS[m.type]; if (m.load) bugDrop(m); m.hp = 0; m.deadT = 0; fire('kill', m.i, by); if (by === G.me.id) onKill(); if (m.summon) return; for (let i = 0; i < (D.boss ? 2 : D.elite ? 1 : 0); i++) dropItem(rollOre(G.floor, D.boss ? 3 : 2), m.x, m.z, rnd(TAU), 0.8); if (Math.random() < DROP.mob) { const it = { k: pick(['tooth', 'tooth', 'glue', 'cup']) }; dropItem(it, m.x, m.z, rnd(TAU), 0.6); } }
function onKill() { G.kills++; for (const it of [G.me.hands.L, G.me.hands.R, ...G.bag.map((e) => e.it)]) if (it?.k === 'sword' && it.lv < ITEMS.sword.max) { it.lv++; UI.dirty = true; if (HANDS.some((i) => it === G.me.hands[i])) UI.toast(`굶주린 검이 배부르다 +${it.lv}`, 'good'); } }

function applyUse(it) { // 마시고 바르고 쓰는 효과
  const s = G.me; if (!s.up) return; const heal = (p, n) => { s.parts[p].hp = Math.min(maxHp(s, p), s.parts[p].hp + n); }; if (it.k === 'milk') PARTS.forEach((p) => s.parts[p] && heal(p, HEAL.milk)); if (it.k === 'glue') { const p = PARTS.filter((p) => s.parts[p]).sort((a, b) => s.parts[a].hp / maxHp(s, a) - s.parts[b].hp / maxHp(s, b))[0]; heal(p, HEAL.glue); }
  if (it.k === 'milk' || it.k === 'glue') Snd.play('heal'), Fx.burst(s.x, 1, s.z, '#b8ffb0', 12, 2); if (it.k === 'wing') { s.wing = 15; Snd.play('heal'); } if (it.k === 'fly') { G.fly = 25; Snd.play('heal'); } if (it.k === 'ice') fire('frz'); if (it.k === 'clock') fire('clk'); if (it.k === 'bolt') fire('bolt', r2(s.x), r2(s.z));
  if (it.k === 'giant') { s.giant = 15; Snd.play('magic'); Fx.burst(s.x, 1, s.z, '#ff8a2c', 26, 4); UI.toast('힘이 솟는다! 15초 동안 두 배로 세다', 'good'); } if (it.k === 'cloak') { s.hide = 12; Snd.play('magic'); Fx.burst(s.x, 1, s.z, '#cdb8ff', 20, 2.5); UI.toast('12초 동안 몬스터가 나를 못 본다', 'good'); }
}
function useItem(e) { // 가방에서 바로 쓰기 (숫자키, 더블클릭)
  const s = G.me, it = e.it, d = ITEMS[it.k]; if (!s.up || d.t === 'c' || d.t === 't' || d.t === 'm') return; const i = s.parts.armR ? 'R' : 'L', j = i === 'R' ? 'L' : 'R', free = [i, j].find((q) => s.parts[ARM[q]] && !s.hands[q]) || i;
  if (d.t === 'w' || d.t === 'b') { if (!s.arms()) return UI.toast('팔이 없어서 들 수 없다', 'bad'), Snd.play('no'); Bag.del(e); const old = s.hands[free]; s.hands[free] = it; s.lastH = free; if (old && !Bag.add(old)) dropItem(old, s.x, s.z, s.yaw); s.H[free].carry = null; s.H[free].o.y -= 0.35; Snd.play('pop'); UI.dirty = true; return; }
  if (HANDS.some((q) => s.H[q].sip)) return Snd.play('no'); Bag.del(e); if (it.k === 'bomb') return throwBomb(s.H[free]); if (it.k === 'cob') return throwCob(s.H[free]); s.H[free].sip = { it, t: 0, T: d.use || 1 };
}
function pickup(w) {
  const s = G.me, i = ['R', 'L'].find((q) => s.parts[ARM[q]] && !s.hands[q]), H = s.H[i || 'R']; if (Bag.add(w.it)) { H.carry = { it: w.it, t: 0, from: new V3(w.x, 0.4, w.z) }; } else if (i) { s.hands[i] = w.it; UI.toast('가방이 꽉 차서 손에 들었다'); } else { Snd.play('no'); UI.toast('가방과 두 손이 꽉 찼다. Tab으로 정리하자', 'bad'); return false; } fire('take', w.id); Snd.play('pop'); UI.dirty = true; UI.got(w.it); return true;
}
const slimeLeft = () => 1 + G.np - G.slimeUsed;
function climb(s) { if (s.climbed) return; if (s === G.me) { letGo(s); for (const i of HANDS) { const q = s.H[i].sip; s.H[i].sip = null; if (q && !q.eat) Bag.add(q.it); } } s.climbed = true; s.fl = 0; Snd.play('heal', near(s.x, s.z)); Fx.burst(s.x, 1.6, s.z, '#8fe9ff', 14, 3); if (s === G.me) { UI.closeAll(); UI.toast(G.F.final ? '햇빛이다!' : '위층에서 기다리는 중...', 'good'); } }

// ── 층 넘어가기 ──
function loadFloor(n) {
  if (G.V) { scene.remove(G.V.g); G.V.g.traverse((o) => { if (o.geometry && !o.geometry.shared && o.geometry !== shadowGeo && (o === G.V.st || o === G.V.lava)) o.geometry.dispose(); }); for (const w of G.items.values()) scene.remove(w.m); for (const m of G.mobs) if (m.rig) scene.remove(m.rig.g); for (const b of G.bombs) b.m && scene.remove(b.m); }
  const first = G.floor === 0 || n <= G.floor; G.V?.junk.clear();
  G.floor = n; G.items.clear(); G.took = new Map(); G.bombs = []; G.webs = []; G.shots = []; G.zones = []; G.lavaT = 0; G.combo = 0; G.niceT = -99; G.niceAt = {}; G.freeze = 0; G.pushed = false; G.pushT = 0; G.slimeUsed = 0; G.did = 0; G.fly = 0; G.gateOpen = false; G.advT = 0; G.bones = first ? {} : Object.fromEntries(Object.entries(G.bones || {}).filter((e) => e[1] === 'bag')); G.wob = 0; G.seen = new Set(); G.fog = null; G.shove = G.shoveT = 0; G.shoveSaid = 0; G.knead = null; G.shape = null; if (G.me) letGo(G.me); for (const i of HANDS) for (const it of [G.me?.hands[i]]) if (it) delete it.lit;
  G.F = new Floor(G.seed, n, G.np); G.V = new FloorView(G.F); G.V.esc = 0; G.V.helm = { position: new V3(G.F.restPos.armor[0], 0, G.F.restPos.armor[1]) }; scene.add(G.V.g); const R = G.F.rest, [sx, sz] = R ? [G.F.hole[0], G.F.hole[1] - 2.1] : G.F.xz(G.F.start), T = G.F.theme; // 2층부터는 방금 올라온 구멍 앞에서 시작한다
  scene.background = new THREE.Color(T.fog); scene.fog = new THREE.Fog(T.fog, 9, 40); lavaMat.uniforms.uFog.value.set(T.fog); Lights.theme(T); 
  for (const s of G.sk.values()) { const a = (s.ci / 4) * TAU + 0.6; s.x = sx + Math.sin(a) * 0.8; s.z = sz + Math.cos(a) * 0.8; s.y = 0; s.vx = s.vz = 0; s.vy = R ? 3.4 : 0; s.climbed = false; s.pig = null; s.fl = s.hopT = s.dz = 0; s.by = s.tall(); s.bv = 0; s.inv = 2; s.path = null; s.mode = ''; s.ghost = null; s.calm(); s.fake = null; s.spkIn = null; if (!s.rig.root.parent) scene.add(s.rig.root); }
  for (const w of G.F.items) spawnItem(w.id, { ...w.it }, w.x, w.z, w.x, w.z);
  G.mobs = G.F.mobs.map((m) => { const rig = mobRig(m.type); rig.g.position.set(m.x, 0, m.z); scene.add(rig.g); const hp = MOBS[m.type].hp; return { hx: m.x, hz: m.z, ...m, hp, max: hp, yy: 0, stun: 0, held: null, fly: null, yaw: rnd(TAU), tx: m.x, tz: m.z, cd: rnd(0.4, 1), st: m.type === 'spider' ? ST.hide : ST.go, stT: 0, fg: 0, k: 0, aggro: 0, sp: 0, flash: 0, rig, t: rnd(9), wander: 0 }; });
  const dx = G.F.xz(G.F.next(G.F.start, G.F.bfs(G.F.exit))); Cam.yaw = R ? rnd(-0.15, 0.15) : Math.atan2(-(dx[0] - sx), -(dx[1] - sz)) + rnd(-0.6, 0.6); Cam.snap = true; G.phase = 'play'; UI.floorCard(); if (G.me?.bot === undefined) saveRun();
}
function startRun({ seed, np, floor = 1, me, others = [], save }) {
  for (const s of G.sk.values()) scene.remove(s.rig.root); G.sk.clear(); G.bots = []; Title.hide(); G.seed = seed; G.np = np; G.floor = 0; G.time = 0; G.kills = 0; G.bag = []; G.on = true; Hot.load(); G.stats = { hits: 0, lost: 0, revive: 0 }; G.me = new Skel(me.id, me.name, me.ci); G.sk.set(me.id, G.me); for (const o of others) { const s = new Skel(o.id, o.name, o.ci); if (o.bot) { s.bot = true; s.carry = []; G.bots.push(s); } G.sk.set(o.id, s); }
  const spill = []; if (save) { G.time = save.time; G.kills = save.kills; for (const e of save.bag) if (Bag.fits(e.it, e.x, e.y, e.r)) G.bag.push(e); else spill.push(e.it); G.me.hands = save.hands || { L: null, R: save.hand || null }; G.me.parts = save.parts; G.me.dead = !G.me.count(); G.stats = save.stats || G.stats; save.bots?.forEach((b, i) => { if (G.bots[i]) { G.bots[i].parts = b; G.bots[i].dead = !Object.keys(b).length; } }); } else { G.bag.push({ it: { k: 'bomb' }, x: 0, y: 0, r: 0 }); if (np === 1) G.bag.push({ it: { k: 'candle' }, x: 2, y: 0, r: 0 }); } // 막다른 길에 몰렸을 때 쓸 폭탄 하나는 모두에게
  UI.start(); loadFloor(floor); for (const it of spill) if (!Bag.add(it)) dropItem(it, G.me.x, G.me.z); // 가방이 작아지기 전에 저장한 판
}
function saveRun() { if (Net.on || !G.on) return; store.set('run', { v: 1, seed: G.seed, floor: G.floor, np: G.np, time: G.time, kills: G.kills, bag: G.bag, hands: G.me.hands, parts: G.me.parts, stats: G.stats, bots: G.bots.map((b) => b.parts) }); }
function endRun(win) { if (G.phase === 'over') return; G.phase = 'over'; UI.closeAll(); if (!Net.on) store.set('run', null); const b = store.get('best', { f: 0, t: 0 }); const nb = win ? !b.t || G.time < b.t : G.floor > b.f; if (win) { b.f = FLOORS; if (nb) b.t = G.time; } else b.f = Math.max(b.f, G.floor); store.set('best', b); if (win) Ending.show(); UI.over(win, b, nb); Snd.mood = win ? 'win' : 'title'; if (win) Snd.play('win'); }

// ── 갱신 ──
function stepGame(dt) {
  if (G.phase !== 'play') return; G.time += dt; if (G.freeze > 0) G.freeze -= dt; else if (!G.F.rest || G.pushed) G.lavaT += dt; G.wob = Math.max(0, (G.wob || 0) - dt); const F = G.F, V = G.V, H = isHost(); if (F.dirty) V.syncLava(); for (const d of [...G.delay]) if ((d[0] -= dt) <= 0) { G.delay.splice(G.delay.indexOf(d), 1); d[1](); }
  stepMe(dt); for (const b of G.bots) stepBot(b, dt); for (const s of G.sk.values()) { s.atkCd -= dt; s.inv -= dt; s.wing -= dt; s.cheer -= dt; s.hopT -= dt; s.dz -= dt; s.giant -= dt; s.hide -= dt; for (const k of ['stn', 'slw', 'cold', 'hal', 'bld', 'zip']) if (s[k] > 0) s[k] -= dt; if (s.up) s.settle(dt); if (s.pig && mine(s)) { const o = G.sk.get(s.pig); if (!o || !s.up || !o.up || ringTop(s) || [...G.sk.values()].some((q) => q !== s && q.pig === s.pig && q.up && q.ci < s.ci)) s.pig = null; } if (s.show) s.show.t -= dt; if (mine(s)) { if (s.up) applyTow(s, dt); stepHazard(s, dt); } else Net.lerp(s, dt); }
  for (const s of G.sk.values()) if (s.up) { const c = carrierOf(s); if (!c) continue; if (c.climbed) { if (mine(s)) climb(s); } else rideOn(s, c); }
  stepMobs(dt, H); F.stepDoors(dt);
  for (const w of G.items.values()) if (w.a < 1) { w.a = Math.min(1, w.a + dt * w.rate); if (w.a >= 1) Snd.play('step', near(w.x, w.z)); } else if (G.freeze <= 0 && F.lavaH(w.x, w.z, G.lavaT) > 0.85) { if (w.it.o) { G.bones[w.id] = 'burn'; if (dist2(w.x, w.z, G.me.x, G.me.z) < 25) UI.toast(`${josa(itemName(w.it), '이', '가')} 용암에 녹았다`, 'bad'); } Fx.burst(w.x, 0.9, w.z, '#ff8a2c', 10, 3); scene.remove(w.m); G.items.delete(w.id); }
  for (const b of [...G.bombs]) if ((b.t -= dt) <= 0) { G.bombs.splice(G.bombs.indexOf(b), 1); b.m && scene.remove(b.m); const n = F.breach(b.x, b.z, G.lavaT); if (n) { V.buildStatic(); V.syncLava(); V.rubble(b.x, b.z); } V.junk.blast(b.x, b.z); for (const m of G.mobs) if (bodyOk(m) && dist2(m.x, m.z, b.x, b.z) < 3.6) { const dx = m.x - b.x, dz = m.z - b.z, d = Math.hypot(dx, dz) || 1, v = bodyMass(m) * 9; launch(m, m.x, (m.yy || 0) + MOBS[m.type].mid, m.z, (dx / d) * v, 4 + v * 0.3, (dz / d) * v, ''); } for (const q of F.gates) if (!q.open && dist2(q.x, q.z, b.x, b.z) < 3.1) { q.open = q.broken = true; V.smash(q, b.x, b.z); } for (const p of F.props) if (dist2(p.x, p.z, b.x, b.z) < 3.4) propHurt(p, 999); Snd.play('boom', near(b.x, b.z)); Fx.burst(b.x, 1, b.z, '#ffd24a', 40, 7); Fx.burst(b.x, 1.4, b.z, F.theme.wall[0], 30, 5); Fx.shake = 0.7 * near(b.x, b.z); for (const m of G.mobs) if (foeOk(m) && dist2(m.x, m.z, b.x, b.z) < 3.4) { m.flash = 1; if (H) mobHurt(m, 70, 0, 0, 2, G.me.id, 2); else stunMob(m, 2); } for (const s of G.sk.values()) if (mine(s) && s.up && dist2(s.x, s.z, b.x, b.z) < 2.6) hurt(s, 26, null, b.x, b.z); }
  for (const w of [...G.webs]) { w.t += dt; if (!w.on && w.t >= w.T) { w.on = true; Snd.play('squish', near(w.x, w.z)); Fx.burst(w.x, 0.5, w.z, '#fffaf5', 16, 3); let n = 0; for (const m of G.mobs) if (foeOk(m) && dist2(m.x, m.z, w.x, w.z) < COB.r + 0.3) { stunMob(m, COB.hold); m.webT = m.stun; n++; } if (n && w.by === G.me.id) UI.toast(`거미줄에 ${n}마리가 묶였다! 지금 잡거나 때리자`, 'good'); } if (w.t > w.T + COB.life) { G.webs.splice(G.webs.indexOf(w), 1); if (w.m) V.g.remove(w.m); } }
  if (G.fly > 0) G.fly -= dt; if (V.esc > 0) V.esc += dt;
  if (H) { // 살아 있는 모두가 올라갔으면 다음 층
    const all = [...G.sk.values()], up = all.filter((s) => !s.dead); if (up.length && up.every((s) => s.climbed)) { if ((G.advT += dt) > HOLE.wait) advance(); } else G.advT = 0;
    if (!up.length) { if ((G.overT = (G.overT || 0) + dt) > 2.6) { G.overT = 0; Net.over = 'lose'; endRun(false); } } else G.overT = 0;
  }
}
function advance() { if (G.F.final) { Net.over = 'win'; endRun(true); } else { Net.onFloor(); loadFloor(G.floor + 1); } }
function rideOn(s, c) { s.x = c.x - Math.sin(c.yaw) * CARRY.back; s.z = c.z - Math.cos(c.yaw) * CARRY.back; s.y = Math.min(WALLH - 1.5, c.y + Math.max(0.2, c.by - 0.8)); s.vx = s.vz = s.vy = 0; s.sp = 0; if (s.bot) s.yaw = c.yaw; } // 업힌 사람은 업은 사람 등에 붙어 있다
function hopOff(s) { const c = carrierOf(s); if (!c) return; fire('hop', c.id); s.hopT = 1; s.vy = 4.4; }
function fling(s, x, z, v = FLING.v, up = FLING.up, limp) { // 붕 날려 보낸다. 날아가는 동안은 몸을 못 가누고 벽에 튕긴다. limp면 기절한 채로 힘없이 날아간다
  const l = Math.hypot(x, z) || 1; if (carrierOf(s)) hopOff(s); s.pig = null; if (s === G.me) { letGo(s); G.wob = 1; UI.toast(limp ? '눈앞이 핑... 온몸에 힘이 빠진다' : '붕 날아간다아아아!', 'bad'); } s.vx = (x / l) * v; s.vz = (z / l) * v; s.vy = up; s.y = Math.max(s.y, 0.05); s.fl = FLING.roll; s.rig.jolt(0, 0, 6); Snd.play('jump', near(s.x, s.z)); if (!limp) UI.say(s, pick(['으아아아아!', '날아간다아아!', '뼈 살려어어!']), 1.6);
}
const GLIDE = [11, 7]; // 발이 붙는 정도: [움직일 때, 멈출 때]. 낮을수록 미끄러진다
function moveBody(s, wx, wz, dt, r = s.rad()) { // 바라는 속도(wx,wz)로 이동
  if (nabbed(s, dt)) return; if (s.stn > 0) wx = wz = 0; const F = G.F, fl = s.fl > 0, slip = F.theme.slip && s.y < 0.05 && !F.inRest(F.cellAt(s.x, s.z)), k = 1 - Math.exp(-dt * (fl ? (s.y > 0.05 ? 0.5 : 3.2) : slip ? 2.1 : wx || wz ? GLIDE[0] : GLIDE[1])); if (fl) { wx *= 0.15; wz *= 0.15; if (s.y <= 0.02) s.fl -= dt; } s.vx = lerp(s.vx, wx, k); s.vz = lerp(s.vz, wz, k); s.x += s.vx * dt; s.z += s.vz * dt; const x = s.x, z = s.z; if (F.collide(s, r, 1)) { const nx = s.x - x, nz = s.z - z, l = Math.hypot(nx, nz); if (l > 1e-4) { const d = (s.vx * nx + s.vz * nz) / (l * l), b = (fl ? 1 + FLING.bounce : 1) * (1 - (F.soft || 0)); if (d < 0) { if (fl && -d * l > 3) { Snd.play('hit', near(s.x, s.z)); Fx.burst(s.x, s.y + 0.8, s.z, BONE, 6, 2.5); s.rig.jolt(rnd(-4, 4), rnd(-4, 4)); if (s === G.me) Fx.shake = Math.max(Fx.shake, 0.25); const pr = F.propAt(x, z, r + 0.1); if (pr) fire('prop', pr.i, PROP.body); if (s.wallD > 0) { const n = s.wallD, p = pick(PARTS.filter((q) => s.parts[q])); s.wallD = 0; hurt(s, n, [p]); if (!s.up) return; if (s === G.me) { Fx.shake = 0.5; UI.toast(`벽에 ${josa(PNAME[p], '을', '를')} 박았다!`, 'bad'); } } } s.vx -= d * nx * b; s.vz -= d * nz * b; } } }
  if (!fl) s.wallD = 0; bodyBlock(s);
  s.vy -= 17 * dt; s.y += s.vy * dt; if (s.y <= 0) { if (s.vy < -5) Snd.play('step', near(s.x, s.z)); s.y = 0; s.vy = fl && s.vy < -3.5 ? -s.vy * 0.36 : 0; } if (s.y > WALLH - 1.5) { s.y = WALLH - 1.5; s.vy = Math.min(0, s.vy); } s.sp = Math.hypot(s.vx, s.vz);
  for (const [i, p] of F.springs.entries()) if (s.y < 0.5 && s.vy <= 0 && dist2(s.x, s.z, p.x, p.z) < 0.8) { s.vy = 9.2; s.vx *= 1.5; s.vz *= 1.5; G.V.springs[i].userData.sq = 1; Snd.play('squish', near(s.x, s.z)); s.rig.eyes?.kick(0, -14); }
  s.stepD = (s.stepD || 0) + s.sp * dt; if (s.stepD > 1.5 && s.y < 0.05) { s.stepD = 0; Snd.play('step', near(s.x, s.z)); }
}
function stepHazard(s, dt) {
  if (!s.up) return; const F = G.F, h = F.lavaH(s.x, s.z, G.lavaT);
  if (h > 0.02 && s.y < h + 0.04 && G.freeze <= 0 && s.inv < 1.5) { s.burn = (s.burn || 0) - dt; if (s.burn <= 0) { s.burn = 0.3; const d = h - s.y; if (d > 1.7) return die(s); if (d > 0.7) hurt(s, 24, null); else hurt(s, (5.5 + d * 9) * heatOf(s), s.legs() ? ['legL', 'legR'] : null); if (!s.up) return; Fx.burst(s.x, 0.4, s.z, '#ff8a2c', 6, 3); Snd.play('hurt', near(s.x, s.z)); if (s === G.me) Fx.shake = Math.max(Fx.shake, 0.15); } }
  const low = s.legs() ? ['legL', 'legR'] : null, q = s.nab ? null : F.trapAt(F.cellAt(s.x, s.z));
  if (q && q.k === 'spike' && Math.abs(s.x - q.x) < SPIKE.half && Math.abs(s.z - q.z) < SPIKE.half) { s.spkIn = [q, G.time]; if (s.y < 0.6 && spikeUp(q) > 0.6 && !(s.spk > G.time)) { s.spk = G.time + 1; s.spkIn = null; hurt(s, SPIKE.dmg, low); if (!s.up) return; s.vy = 5; Snd.play('hurt', near(s.x, s.z)); if (s === G.me) Fx.shake = Math.max(Fx.shake, 0.35); } }
  else if (s === G.me && s.spkIn) { const [p, t] = s.spkIn; if (G.time - t > 0.45) s.spkIn = null; else if (spikeUp(p) > 0.6) { s.spkIn = null; nice('dodge'); } } // 솟기 직전에 빠져나왔다
  if (q && q.k === 'crack' && crackHot(q) >= 1 && G.freeze <= 0 && onCrack(q, s.x, s.z, 0.05)) { if (s.y < 0.12) { if ((s.crk = (s.crk || 0) - dt) <= 0) { s.crk = CRACK.every; hurt(s, CRACK.dmg * heatOf(s), low); if (!s.up) return; Fx.burst(s.x, 0.2, s.z, '#ff8a2c', 7, 2.6); Snd.play('hurt', near(s.x, s.z)); if (s === G.me) Fx.shake = Math.max(Fx.shake, 0.15); } } else s.hopB = q; } else if (s.crk > 0) s.crk -= dt;
  if (s === G.me) { const b = s.y > 0.35 && F.bars.length ? F.barNear(s.x, s.z, 0.3) : null; if (b) s.hopB = b[0]; else if (s.hopB && s.y < 0.05 && s.fl <= 0) { const o = s.hopB; s.hopB = null; if (o.k !== 'crack' || !onCrack(o, s.x, s.z, 0.05)) if (!(o.hopT > G.time)) { o.hopT = G.time + 4; nice('hop'); } } }
}
const heatOf = (s) => (s === G.me ? 1 - Bag.charm('greave') : 1);
const crackHot = (q) => { const t = (G.lavaT + q.o) % (CRACK.cold + CRACK.warm + CRACK.hot); return t < CRACK.cold ? Math.max(0, 0.4 - t) : t < CRACK.cold + CRACK.warm ? ((t - CRACK.cold) / CRACK.warm) * 0.7 : 1; }; // 1이면 데인다
const onCrack = (q, x, z, pad = 0) => { const u = (x - q.x) * q.s + (z - q.z) * q.c, v = (x - q.x) * q.c - (z - q.z) * q.s; return Math.abs(v) < CRACK.half + pad && Math.abs(u) < CRACK.len / 2; }; // u 균열을 따라, v 가로질러
// 잘 뜯고, 자르고, 넘고, 피하면: 물건은 안 주고 잠깐 신이 난다. 6초 안에 이으면 연속으로 센다
function nice(kind) { const s = G.me, t = G.time; if (!s.up || t - (G.niceAt[kind] ?? -9) < 0.6) return; G.combo = t - G.niceT > NICE.gap ? 1 : G.combo + 1; G.niceT = t; G.niceAt[kind] = t; s.zip = NICE.last; G.stam = Math.min(100, G.stam + NICE.stam); if (G.stam > 25) G.tired = false; UI.nice(pick(NICE.say[kind]), G.combo); Snd.play('pop', 0.8); Fx.burst(s.x, s.y + 0.4, s.z, '#fff2a8', 6, 2.2); }
const spikeUp = (p) => { const t = (G.lavaT + p.o) % 3.2; return t < 1.9 ? 0 : t < 2.25 ? 0.18 : t < 2.35 ? 1 : t < 2.9 ? 1 : 1 - (t - 2.9) / 0.3; };

const In = { x: 0, z: 0, run: false, jump: false, atk: false, use: false, useT: 0, useKey: null, tgt: null };
G.stam = 100;
function stepMe(dt) {
  const s = G.me; if (!s.up) { In.tgt = In.aim = null; letGo(s); return; } const mv = Math.min(1, Math.hypot(In.x, In.z)), sy = Math.sin(Cam.yaw), cy = Math.cos(Cam.yaw), block = UI.modal || s.stn > 0 || s.nab?.k === 'drown'; let wx = 0, wz = 0; const run = In.run && mv > 0.1 && G.stam > 1 && !G.tired;
  if (mv > 0.05 && !block) { const v = speedOf(s, run) * mv; const dx = In.x * cy - In.z * sy, dz = -In.x * sy - In.z * cy; const l = Math.hypot(dx, dz) || 1; wx = (dx / l) * v; wz = (dz / l) * v; s.yaw += angDiff(s.yaw, Math.atan2(wx, wz)) * (1 - Math.exp(-dt * 12)); }
  if (s.cling) { /* 지구력은 stepCling이 다룬다 */ } else if (run && !block) { if (s.wing <= 0) G.stam -= dt * 17; if (G.stam <= 1) G.tired = true; } else { G.stam = Math.min(100, G.stam + dt * (mv > 0.1 ? 17 : 30)); if (G.stam > 25) G.tired = false; }
  const C = carrierOf(s); if (C) { s.want = [wx, wz, run]; if (s.cling || (In.jump && !block)) { In.jump = false; hopOff(s); } }
  if (In.jump && !block && !C && !s.cling && s.y < 0.03 && G.stam > 8) { s.vy = s.legs() === 2 ? 5.6 : s.legs() ? 5 : 3.6; G.stam -= 7; Snd.play('jump', 0.7); } if (!s.cling) In.jump = false;
  if (In.atk && !block) { s.yaw = Cam.yaw + Math.PI; attack(s); } if (!(s.stn > 0) && (Cam.fp || HANDS.some((i) => s.H[i].press))) s.yaw = Cam.yaw + Math.PI; s.pitch = Cam.pitch; if (!(C && s.hopT <= 0) && !(s.cling && !block && stepCling(s, dt))) moveBody(s, wx, wz, dt); if (!s.up) return; if (G.F.final && G.gateOpen && dist2(s.x, s.z, ...G.F.restPos.ladder) < 1.4) return climb(s); if (headIn(s)) return climb(s); G.seen.add(G.F.cellAt(s.x, s.z));
  stepHands(s, dt); const t = In.tgt; if (In.use && t && !(s.stn > 0)) { if (In.useKey !== t.key) { if (t.k !== 'item' || In.useT >= 0) In.useT = 0; In.useKey = t.key; } In.useT += dt; if (In.useT >= t.hold) { t.use(); In.useT = -0.22; if (t.k !== 'item') In.use = false; } } else { In.useT = 0; In.useKey = null; }
}

// ── 봇 동료: 따라다니고, 싸우고, 내가 무너지면 뼈를 챙겨 휴식터까지 간다 ──
function stepBot(s, dt) {
  if (!s.up) return; const F = G.F, me = G.me, c = F.cellAt(s.x, s.z), inR = F.inRest(c); let g = null, stop = 0.4, run = false; s.think = (s.think || 0) - dt;
  const lead = me.up ? me : G.bots.find((b) => b.up); const myBones = [...G.items.values()].filter((w) => w.it.o === me.id && (me.dead || (!me.parts.ribs && (G.pushed || !F.rest))) && ITEMS[w.it.k].t === 'b' && w.a >= 1 && F.arrAt(w.x, w.z) + 6 > G.lavaT);
  const foe = G.mobs.filter((m) => foeOk(m) && !MOBS[m.type].boss && m.st !== ST.hide && !(m.lit > 0) && dist2(m.x, m.z, s.x, s.z) < 3.8 && (F.cellAt(m.x, m.z) === c || dist2(m.x, m.z, s.x, s.z) < 2)).sort((a, b) => dist2(a.x, a.z, s.x, s.z) - dist2(b.x, b.z, s.x, s.z))[0];
  if (carrierOf(s)) { if (foe && dist2(foe.x, foe.z, s.x, s.z) < 1.8) { s.yaw = Math.atan2(foe.x - s.x, foe.z - s.z); attack(s); } else if (Math.random() < dt * 0.1) UI.say(s, pick(RIDER), 2); return; } // 업힌 봇
  if (In.use && In.tgt && In.tgt.o === s) return moveBody(s, 0, 0, dt);
  if (s.pig === me.id) { const [x, z, q] = me.want || [0, 0, false], l = Math.hypot(x, z), v = l > 0.1 ? speedOf(s, q) / l : 0; if (l > 0.1) s.yaw += angDiff(s.yaw, Math.atan2(x, z)) * Math.min(1, dt * 10); return moveBody(s, x * v, z * v, dt); } // 나를 업은 봇은 내가 가자는 대로 간다
  if (!F.final && (!F.boss || G.gateOpen) && c === F.exit && dist2(s.x, s.z, ...F.restPos.ladder) < 2 && (me.climbed || me.dead || F.lavaH(s.x, s.z, G.lavaT) > 0.25) && !(me.dead && myBones.length)) return climb(s);
  if (inR && !G.pushed) {
    if (s.carry.length || (me.dead && !G.me.up)) { g = F.restPos.fire; stop = 1.6; if (dist2(s.x, s.z, ...g) < 1.9 && s.think <= 0) { s.think = 0.8; const i = s.carry.findIndex((it) => freeSlot(it.o === me.id ? me : null, it)); if (i >= 0) { const it = s.carry.splice(i, 1)[0]; fire('att', me.id, freeSlot(me, it), pk(it)); showReach(s, F.restPos.fire[0], 0.9, F.restPos.fire[1]); s.cheer = 0; if (me.count() === 1) UI.say(s, '짜잔! 새것 같지?', 2.5); } else if (s.carry.length) { const it = s.carry.pop(); dropItem(it, s.x, s.z); } else if (me.dead || (me.count() < 3 && slimeLeft() > 0)) { const p = !me.parts.skull ? 'skull' : !me.parts.ribs ? 'ribs' : 'legL'; fire('slm'); fire('att', me.id, p, pk({ k: PKIND[p], s: 1, hp: 1, o: me.id })); UI.say(s, '뼈가 없어서 슬라임으로 했어!', 2.5); } } }
    else if (s.milk !== G.floor && PARTS.some((p) => s.parts[p] && s.parts[p].hp < maxHp(s, p) * 0.6)) { s.milk = G.floor; for (const p of PARTS) if (s.parts[p]) s.parts[p].hp = Math.min(maxHp(s, p), s.parts[p].hp + HEAL.milk); Snd.play('heal', near(s.x, s.z)); UI.say(s, '우유 한 병 마셔야지. 꿀꺽!', 2.2); }
    else { const a = s.ci * 1.7 + 0.6; g = [F.restPos.fire[0] + Math.sin(a) * 2.6, F.restPos.fire[1] + Math.cos(a) * 2.6]; if (Math.random() < dt * 0.05) UI.say(s, pick(['따뜻하다. 뼛속까지.', '나 눈알 돌아갔어?', '슬라임씨 말랑해...', '갑옷씨 불쌍해.']), 2.4); }
  } else if (myBones.length) { const w = myBones.sort((a, b) => dist2(a.x, a.z, s.x, s.z) - dist2(b.x, b.z, s.x, s.z))[0]; g = [w.x, w.z]; run = true; if (dist2(s.x, s.z, w.x, w.z) < 1.1 && s.think <= 0) { s.think = 0.4; if (!s.carry.length) UI.say(s, '친구 뼈는 내가 챙긴다!', 2.4); s.carry.push(w.it); showReach(s, w.x, 0.35, w.z); const o = fire; o('take', w.id); Snd.play('pop', near(s.x, s.z)); } }
  else if (foe && s.think > -99) { g = [foe.x, foe.z]; stop = 1.3; s.yaw += angDiff(s.yaw, Math.atan2(foe.x - s.x, foe.z - s.z)) * Math.min(1, dt * 12); if (dist2(foe.x, foe.z, s.x, s.z) < 1.8) attack(s); }
  else if (me.dead || F.arrAt(s.x, s.z) - G.lavaT < -1 || me.climbed) { const b = F.boss && F.bells.find((b) => !b.on); g = b ? [b.x, b.z - 0.9] : F.final || c === F.exit ? F.restPos.ladder : 'exit'; stop = 1.2; run = true; if (b && dist2(s.x, s.z, b.x, b.z) < 1.7) fire('bell', b.i); if (F.final && !b && dist2(s.x, s.z, ...F.restPos.ladder) < 2.2) return climb(s); }
  else if (F.final && G.gateOpen && F.cellAt(me.x, me.z) === F.exit) { g = F.restPos.ladder; if (dist2(s.x, s.z, ...g) < 2.2) return climb(s); }
  else { g = [me.x, me.z]; stop = 1.7 + (s.ci % 3) * 0.55; run = dist2(s.x, s.z, me.x, me.z) > 6; if (s.think < -14) { s.think = rnd(0, 6); if (Math.random() < 0.4) UI.say(s, pick(['덜그럭...', '여기 아까 온 데 아니야?', '내 다리 잘 붙어 있지?', '용암 냄새 난다.', '왼쪽! 아니 오른쪽!']), 2.2); } }
  let wx = 0, wz = 0; if (g) {
    const tc = g === 'exit' ? F.exit : F.cellAt(g[0], g[1]); let p = g; if (tc !== c && tc >= 0) { if (s.pc !== tc || !s.dist || (s.rp = (s.rp || 0) - dt) < 0) { s.pc = tc; s.rp = 1; s.dist = F.bfs(tc); } const n = F.next(c, s.dist), [nx, nz] = F.xz(n), [cx, cz] = F.xz(c); p = n === tc && g !== 'exit' ? g : [nx, nz]; const ax = Math.abs(nx - cx) > 1, lim = F.inRest(n) !== inR ? 0.6 : 1.5; if (ax ? Math.abs(s.z - cz) > lim : Math.abs(s.x - cx) > lim) p = ax ? [s.x + (nx - cx) * 0.1, cz] : [cx, s.z + (nz - cz) * 0.1]; const d = [0, 1, 2, 3].find((d) => F.nb(c, d) === n), bl = d !== undefined && F.blockAt(c, d); if (bl) { p = [bl.x, bl.z]; if (dist2(s.x, s.z, bl.x, bl.z) < 1.7) { s.yaw = Math.atan2(bl.x - s.x, bl.z - s.z); attack(s); } } const gt = d !== undefined && F.gateAt(c, d); if (gt && gt.k === 'lift') { p = [gt.x, gt.z]; if (dist2(s.x, s.z, gt.x, gt.z) < 1.9) { s.doorT = (s.doorT || 0) + dt; gt.grab = 0.15; gt.o = Math.max(gt.o, Math.min(0.95, s.doorT / 1.2)); if (s.doorT > 1.2) { s.doorT = 0; fire('door', gt.i); } } } } else if (g === 'exit') p = F.xz(tc);
    const dx = p[0] - s.x, dz = p[1] - s.z, d = Math.hypot(dx, dz); if (d > (p === g ? stop : 0.3)) { const v = speedOf(s, run); wx = (dx / d) * v; wz = (dz / d) * v; if (!foe) s.yaw += angDiff(s.yaw, Math.atan2(wx, wz)) * Math.min(1, dt * 10); }
    const h = F.lavaH(s.x, s.z, G.lavaT); if (h > 0.02 && s.y <= 0 && s.legs()) s.vy = 5.4;
    const sp = Math.hypot(wx, wz), q = sp > 0.3 && F.trapAt(F.cellAt(s.x + (wx / sp) * 0.9, s.z + (wz / sp) * 0.9)); // 봇도 함정을 볼 줄 안다: 가시는 기다렸다 건너고 문턱과 균열은 뛰어넘는다
    if (q && q.k === 'spike' && F.cellAt(q.x, q.z) !== c && h <= 0.02 && !spikeSafe(q, 4.8 / sp)) wx = wz = 0; if (sp > 0.3 && s.y <= 0 && s.legs() && (F.barNear(s.x + (wx / sp) * 0.5, s.z + (wz / sp) * 0.5, 0.45) || (q && q.k === 'crack' && crackHot(q) > 0.3 && onCrack(q, s.x + (wx / sp) * 0.7, s.z + (wz / sp) * 0.7, 0.1)))) s.vy = 5.6;
  }
  for (const o of G.sk.values()) if (o !== s && o.up) { const ex = s.x - o.x, ez = s.z - o.z, e = Math.hypot(ex, ez); if (e < 0.8 && e > 0.01) { wx += (ex / e) * 2; wz += (ez / e) * 2; } } moveBody(s, wx, wz, dt);
}
const spikeSafe = (q, need) => { const t = (G.lavaT + q.o) % 3.2; return t > 3 || t < 2.3 - Math.min(2, need); };
function freeSlot(s, it) { if (!s) return null; return (KSLOTS[it.k] || []).find((p) => canJoin(s, p)) || null; }
