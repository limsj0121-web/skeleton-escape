// ───────── 몬스터의 행동과 판정 ─────────
// 생각(Brain)은 방장만 한다. 방장은 상태 번호(st)와 바뀐 횟수(k)를 보내고, 모두가 onSt와 mobFx로 같은 공격을 재현한다
// 맞았는지는 각자 자기 몸으로 판정한다. 수치는 data.js의 MOBS, 모양은 beasts.js

// ── 해골이 받는 것: 피해, 날아감, 기절, 둔화, 환각, 붙잡힘 ──
const mobTop = (m) => (m.type === 'lurker' ? ([ST.wind, ST.dash, ST.b5, ST.b6].includes(m.st) ? 2.7 : MOBS.lurker.h) : MOBS[m.type].h);
const touchY = (m, s, pad = 0.15) => s.y < (m.yy || 0) + mobTop(m) + pad && s.y + s.top() > (m.yy || 0) + (MOBS[m.type].lo || 0) - pad;
const mineUp = () => [...G.sk.values()].filter((s) => mine(s) && s.up);
const sees = (m, t, max = 99) => { const dx = t.x - m.x, dz = t.z - m.z, d = Math.hypot(dx, dz); return d < max && (d < 0.7 || G.F.ray(m.x, m.z, dx / d, dz / d, d) > d - 0.35); };
function stunSkel(s, t) { // 기절: 관절이 없는 것처럼 축 늘어진다
  if (!(t > 0) || !s.up) return; s.stn = Math.max(s.stn, t); s.rig.eyes && (s.rig.eyes.dizzy = t); s.pig = null; if (s === G.me) { letGo(s); UI.closeBag(); }
}
// o: only 맞는 부위, kb 밀려남, fl 날아감, up 위로, stun 기절, slow 둔화, wall 벽에 박으면 받는 피해, inv 잠깐 안 맞는 초, m 때린 몬스터
function harm(s, n, x, z, o = {}) {
  if (!mine(s) || !s.up || s.inv > 0 || s.nab?.k === 'drown') return false; const a = Math.atan2(s.x - x, s.z - z); if (n > 0) hurt(s, n, o.only, x, z); s.inv = o.inv ?? 0.35; Snd.play('hurt', near(s.x, s.z)); Fx.burst(s.x, s.y + 1, s.z, BONE, 5, 3);
  if (o.m && n > 0 && s === G.me) { const e = Bag.charm('thorn'); if (e) fire('hm', o.m.i, r2(e), r2(Math.sin(a) * -0.4), r2(Math.cos(a) * -0.4)); } if (!s.up) return true;
  if (o.fl) { fling(s, Math.sin(a), Math.cos(a), o.fl, o.up || FLING.up, o.stun > 0); s.inv = Math.max(s.inv, 0.9); s.wallD = o.wall || 0; } else if (o.kb) { s.vx += Math.sin(a) * o.kb; s.vz += Math.cos(a) * o.kb; s.rig.jolt(rnd(-3, 3), -3); } else s.rig.jolt(rnd(-3, 3), -2);
  if (o.stun) stunSkel(s, o.stun); if (o.slow) s.slw = Math.max(s.slw, o.slow); if (s === G.me) Fx.shake = Math.max(Fx.shake, o.fl ? 0.55 : 0.28); return true;
}
function drownEnd(s) { // 물 밑에서 그 자리 위로 뿜어져 나온다
  const n = s.nab; s.nab = null; s.y = 0.05; s.inv = 0; splash(s.x, s.z, 26); Snd.play('splash', near(s.x, s.z)); hurt(s, MOBS.lurker.drown, null); if (!s.up) return; s.vy = 9.5; s.inv = 1.2; s.fl = FLING.roll; s.rig.jolt(0, 0, 9); if (s === G.me) { Fx.shake = 0.5; UI.toast('푸하아아!', 'bad'); }
}
function nabbed(s, dt) { // 몬스터에게 물리거나 들려 있는 동안은 몸이 그쪽에 붙어 다닌다. 손은 움직일 수 있다
  const n = s.nab; if (!n) return false; const m = n.m; n.t += dt; s.vx = s.vz = s.vy = 0; s.sp = 0; s.fl = 0;
  if (n.k === 'drown') { s.y = Math.max(-1.1, s.y - dt * 5); s.dz = 0.3; if (Math.random() < dt * 14) Fx.one(s.x + rnd(-0.4, 0.4), 0.05, s.z + rnd(-0.4, 0.4), '#d8fff0', 0, rnd(0.5, 1.2), 0, 0.5, 0.07, 0); if (n.t >= n.T) drownEnd(s); return true; }
  if (m.hp <= 0 || m.stun > 0 || m.held || m.fly || n.t > n.T || (n.k === 'carry' && m.st !== ST.carry)) { s.nab = null; s.inv = Math.max(s.inv, 0.8); if (n.k === 'bite' && n.t > n.T) { s.vy = 3; stunSkel(s, MOBS.screamer.stun); } return false; }
  const D = MOBS[m.type], q = D.r + (n.k === 'carry' ? 0.55 : 0.45), k = 1 - Math.exp(-dt * 18); s.x = lerp(s.x, m.x + Math.sin(m.yaw) * q, k); s.z = lerp(s.z, m.z + Math.cos(m.yaw) * q, k); s.y = lerp(s.y, n.k === 'carry' ? 0.45 : 0.2, k); G.F.collide(s, 0.3, 1); if (Math.random() < dt * 6) s.rig.jolt(rnd(-4, 4), rnd(-4, 4)); return true;
}
function nab(s, m, k, T) { if (carrierOf(s)) hopOff(s); s.pig = null; if (s === G.me) letGo(s); s.nab = { m, k, t: 0, T }; }
function bodyBlock(s) { // 몸끼리 부딪친다: 몬스터는 뚫고 지나갈 수 없다
  let hit = 0; for (const m of G.mobs) if (foeOk(m) && touchY(m, s, -0.1)) { const D = MOBS[m.type], R = D.r + s.rad() * 0.75, dx = s.x - m.x, dz = s.z - m.z, d = Math.hypot(dx, dz) || 1e-3; if (d >= R) continue; const k = (R - d) * (D.size > 130 ? 1 : 0.6); s.x += (dx / d) * k; s.z += (dz / d) * k; hit = 1; } if (hit) G.F.collide(s, s.rad(), 1);
}

// ── 몬스터가 받는 것 ──
const fireproof = (m) => m.type === 'ram' || m.type === 'bomber';
function stunMob(m, t) { const D = MOBS[m.type]; t = clamp(t, 0, 4) * (D.tough || 1); if (!(t > 0.05) || (m.fg & FG.hid)) return; m.stun = Math.max(m.stun || 0, t); if (isHost()) { if (m.load) bugDrop(m); if (m.st !== ST.go && m.st !== ST.hide && !isStone(m) && !(m.lit > 0)) setSt(m, ST.go); m.cd = Math.max(m.cd, 0.4); } }
function mobHurt(m, dmg, kx, kz, stun, from, by = 0) { // 방장만 부른다. 맞아도 하던 공격은 끊기지 않는다. by: 1 망치, 2 폭탄
  const D = MOBS[m.type], w = clamp(110 / D.size, D.boss ? 0.08 : 0.3, 1); if (m.hp <= 0) return; if (by === 2 && D.shatter) dmg = m.hp; else if (isStone(m)) { dmg *= by === 1 ? D.crush : D.stone; if (by !== 1) kx = kz = 0; } m.hp -= dmg; m.kb = [kx, kz]; m.x += kx * w; m.z += kz * w; m.aggro = 8; if (D.flinch) m.flinch = 0.28; G.F.collide(m, D.r, true); if (m.type === 'mummy') m.fg |= FG.rage;
  if (m.type === 'scarab' && G.sk.has(from)) { bugMad(m, from); if (m.st === ST.carry && (m.grab = (m.grab || 0) + dmg) >= 18) setSt(m, ST.go); } if (m.type === 'spider' && m.st === ST.hide) setSt(m, ST.act); if (m.hp <= 0) return killMob(m, from); if (stun || dmg >= STRIKE.shock) stunMob(m, stun || STRIKE.stun);
}
const isStone = (m) => m.type === 'gargoyle' && m.st === ST.cry;
const lookYaw = (s) => (s === G.me ? Cam.yaw + Math.PI : s.yaw), facing = (s, m, c) => { const dx = m.x - s.x, dz = m.z - s.z, d = Math.hypot(dx, dz) || 1, a = lookYaw(s); return (Math.sin(a) * dx + Math.cos(a) * dz) / d > c; };
const watched = (m) => [...G.sk.values()].some((s) => s.up && !(s.bld > 0) && !(s.stn > 0) && dist2(s.x, s.z, m.x, m.z) < 18 && facing(s, m, 0.5) && sees(s, m)); // 누가 가고일을 보고 있는가
function flashPop(m, thrown) { // 번쩍! 쳐다보던 해골은 앞이 안 보이고, 던져서 터지면 둘레의 몬스터가 어지럽다
  const D = MOBS.flash, s = G.me, y = (m.yy || 0) + 0.7; Snd.play('zap', near(m.x, m.z)); Fx.burst(m.x, y, m.z, '#fffbd0', 36, 6); m.lamp = 1; if (thrown) { for (const o of G.mobs) if (o !== m && foeOk(o) && dist2(o.x, o.z, m.x, m.z) < D.pop) { o.flash = 1; stunMob(o, TOSS.stun); } return; }
  if (!s.up || s.inv > 0.5 || dist2(s.x, s.z, m.x, m.z) > D.reach || !sees(m, s)) return; if (facing(s, m, 0.3)) { s.bld = D.blind; Snd.play('warn'); UI.toast('번쩍! 눈이 부셔 앞이 안 보인다', 'bad'); } else nice('dodge');
}
const inWax = (x, z) => G.zones.some((q) => q.k === 'wax' && dist2(q.x, q.z, x, z) < MOBS.monk.wax.r);
function mobBoom(m) { // 파이어봄: 벽은 부수지 않는다
  const D = MOBS.bomber, near1 = near(m.x, m.z), y = (m.yy || 0) + 0.5; m.boomed = 1; m.hp = 0; m.deadT = 9; m.gone = 1; m.held = null; m.fly = null; Snd.play('boom', near1); Fx.burst(m.x, y, m.z, '#ffd24a', 34, 7); Fx.burst(m.x, y, m.z, '#ff5a2a', 26, 5); Fx.shake = Math.max(Fx.shake, 0.6 * near1);
  for (const s of mineUp()) { const d = dist2(s.x, s.z, m.x, m.z); if (d < D.blast && sees(m, s)) { s.inv = Math.min(s.inv, 0); harm(s, D.dmg, m.x, m.z, { fl: 14, up: 8, stun: D.stun, inv: 1 }); } }
  if (isHost()) for (const o of G.mobs) if (o !== m && foeOk(o) && dist2(o.x, o.z, m.x, m.z) < D.blast) mobHurt(o, D.dmg, 0, 0, 2, m.by || '', 2);
}

// ── 상태 바꾸기: 방장이 부르고, 다른 사람은 net.js의 follow가 같은 일을 한다 ──
function setSt(m, st) { m.st = st; m.k = (m.k + 1) % 1000; onSt(m); }
const SWING = new Set(['zombie', 'mummy', 'knight', 'mimic', 'golem', 'guardian', 'gargoyle']);
function onSt(m) {
  const D = MOBS[m.type], st = m.st, v = near(m.x, m.z), was = m.pv; m.stT = 0; m.pv = st; m.hitS = new Set(); m.mark = 0;
  if (st === ST.rest && SWING.has(m.type)) { m.swing = 0.35; Snd.play('swing', v); if (D.heavy) { Snd.play('thud', v); Fx.shake = Math.max(Fx.shake, 0.3 * v); const q = D.reach * 0.7; Fx.burst(m.x + Math.sin(m.yaw) * q, 0.2, m.z + Math.cos(m.yaw) * q, m.type === 'golem' ? '#e6fbff' : G.F.theme.floor[0], 16, 4); } return meleeHit(m, D.reach, D.arc ?? 0.1, D.dmg, D.hit || { kb: 4.5 }); }
  if (st === ST.wind && D.heavy) Snd.play('push', v * 0.3); if (st === ST.wind && ['zombie', 'mummy', 'bat', 'imp', 'rocker', 'mimic'].includes(m.type)) Snd.play('pop', v * 0.5);
  switch (m.type) {
    case 'spider': if (st === ST.act) { Snd.play('squish', v); Fx.burst(m.x, WALLH - 0.2, m.z, G.F.theme.ceil, 10, 2); } if (st === ST.rest) { Snd.play('thud', v); Fx.burst(m.x, 0.2, m.z, G.F.theme.floor[0], 14, 3.5); } if (st === ST.b1) { m.bite = 0.25; Snd.clack(0.2 * v); Snd.play('hit', v); meleeHit(m, D.reach, 0, D.dmg, { kb: 3 }); } break;
    case 'ram': if (st === ST.wind) Snd.play('bleat', v); break;
    case 'shroom': if (st === ST.act) { Snd.play('gasp', v); const { x, z } = m, F = G.F; G.delay.push([0.24, () => { if (G.F === F) addZone({ k: 'spore', x, z, T: SPORE.life }); }]); } break;
    case 'imp': if (st === ST.cry && was !== ST.cry) Snd.play('freeze', v * 0.4); break;
    case 'scarab': if (st === ST.carry) { m.grab = 0; const s = m.tgt; if (s && mine(s) && s.up && dist2(s.x, s.z, m.x, m.z) < 2.6 && s.inv <= 0) { harm(s, D.nab, m.x, m.z, { m, inv: 0.1 }); if (s.up) { nab(s, m, 'carry', 14); if (s === G.me) UI.toast('집게에 붙잡혔다! 때려서 벗어나자', 'bad'); } } } if (st === ST.rest && was === ST.carry) for (const s of mineUp()) if (s.nab?.m === m) { s.nab = null; fling(s, Math.sin(m.yaw), Math.cos(m.yaw), 6, 4.5, true); stunSkel(s, D.stun); } break;
    case 'bomber': if (st === ST.dash) { m.lit = 0.001; Snd.play('fuse', Math.max(0.25, v)); } break;
    case 'rocker': if (st === ST.rest && m.tgt) { Snd.play('swing', v); const t = m.tgt, d = dist2(m.x, m.z, t.x, t.z), T = 0.42 + d * 0.07; lob(m, t.x, t.z, T, 1.35, { k: 'rock', dmg: D.dmg, kb: 5, r: 0.45 }); } break;
    case 'flash': if (st === ST.wind) Snd.play('charm', v * 0.7); if (st === ST.act) flashPop(m); break;
    case 'toad': if (st === ST.wind) Snd.play('gasp', v * 0.5); if (st === ST.dash) Snd.play('squish', v); if (st === ST.b1) Snd.play('pop', v * 0.6); break;
    case 'gargoyle': if (st === ST.cry || was === ST.cry) { Snd.play('push', v * 0.35); Fx.burst(m.x, 1, m.z, '#a8a2b4', 6, 1.6); } break;
    case 'monk': if (st === ST.wind) Snd.play('fuse', v * 0.5); if (st === ST.rest && m.tgt) { Snd.play('swing', v); const t = m.tgt, d = dist2(m.x, m.z, t.x, t.z); lob(m, t.x, t.z, 0.5 + d * 0.07, 1.5, { k: 'wax', dmg: D.dmg, kb: 2, r: 0.4 }); } break;
    case 'screamer': if (st === ST.dash) Snd.play('scream', v); break;
    case 'eligan': if (st === ST.wind) Snd.play('roar', v * 0.6); if (st === ST.dash) Snd.play('swing', v); break;
    case 'guardian': if (st === ST.act) Snd.play('push', v * 0.4); break;
    case 'mage': if (st === ST.act) Snd.play('charm', v); break;
    case 'dread': if (st === ST.wind || st === ST.b1) Snd.play('roar', v * 0.8); if (st === ST.b3) Snd.play('charm', v * 0.7); break;
    case 'lurker': if (st === ST.wind) Snd.play('roar', v); if ([ST.b1, ST.b2, ST.b5, ST.b6].includes(st)) { Snd.play('splash', v); splash(m.x, m.z, 12); } break;
    case 'rider': case 'steed': if (st === ST.wind) { Snd.play('bleat', v * 0.6); Snd.play('roar', v * 0.6); } if (st === ST.b2 || st === ST.b3) Snd.play('charm', v); break;
  }
}
function meleeHit(m, reach, arc, dmg, hit) {
  const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw); for (const s of mineUp()) { const dx = s.x - m.x, dz = s.z - m.z, d = Math.hypot(dx, dz) || 1e-3; if (d < reach + s.rad() && touchY(m, s) && (d < MOBS[m.type].r + 0.25 || (dx * fx + dz * fz) / d > arc) && sees(m, s)) harm(s, dmg, m.x, m.z, { ...hit, m }); }
}
function rushHit(m, dmg, o, pad = 0.18) { // 돌진: 몸에 닿으면 한 번만 맞는다
  const D = MOBS[m.type]; m.hitS = m.hitS || new Set(); let n = 0; for (const s of mineUp()) if (!m.hitS.has(s) && dist2(s.x, s.z, m.x + Math.sin(m.yaw) * 0.25, m.z + Math.cos(m.yaw) * 0.25) < D.r + s.rad() + pad && touchY(m, s) && s.inv <= 0) { m.hitS.add(s); if (harm(s, dmg, m.x - Math.sin(m.yaw), m.z - Math.cos(m.yaw), { ...o, m })) n++; } return n;
}

// ── 날아가는 것과 바닥에 남는 것 ──
function lob(m, x, z, T, y0, o) { const x0 = m.x + Math.sin(m.yaw) * 0.4, z0 = m.z + Math.cos(m.yaw) * 0.4, g = 11; G.shots.push({ by: m, x: x0, y: y0, z: z0, vx: (x - x0) / T, vz: (z - z0) / T, vy: (0.7 - y0 + (g * T * T) / 2) / T, g, t: 0, life: 3, ...o }); }
function addZone(o) { if (G.zones.length > 40) return; const z = { t: 0, tick: 0, ...o }; G.zones.push(z); return z; }
const inBox = (F, x, z, y = 0) => { const c = F.cellAt(x, z); return c < 0 || !F.valid[c] || F.bx[c].some((b) => (b[4] !== 1 || b[5]) && !(b[4] === 3 && y > 0.9) && x > b[0] && x < b[2] && z > b[1] && z < b[3]); };
function stepShots(dt) {
  const F = G.F, V = G.V; for (const p of [...G.shots]) {
    p.t += dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; let end = p.t > p.life || p.y < 0.05 || p.y > WALLH + 1 || inBox(F, p.x, p.z, p.y);
    if (!end) for (const s of mineUp()) if (dist2(s.x, s.z, p.x, p.z) < p.r + s.rad() * 0.8 && p.y > s.y - 0.15 && p.y < s.y + s.top() + 0.2 && harm(s, p.dmg, p.x - p.vx * 0.1, p.z - p.vz * 0.1, { kb: p.kb, fl: p.fl, up: p.up, stun: p.stun })) { end = true; break; }
    if (!end && F.line && p.by) for (const o of G.mobs) if (o !== p.by && foeOk(o) && o.st !== ST.hide && dist2(o.x, o.z, p.x, p.z) < MOBS[o.type].r + p.r * 0.5 && p.y > (o.yy || 0) + (MOBS[o.type].lo || 0) && p.y < (o.yy || 0) + mobTop(o)) { end = true; o.flash = 1; if (isHost()) { const g = o.aggro; mobHurt(o, p.dmg, p.vx * 0.03, p.vz * 0.03, 0, ''); o.aggro = g; } break; } // 좁은 길에서는 앞에 선 몬스터가 대신 맞는다
    if (end) { G.shots.splice(G.shots.indexOf(p), 1); if (p.m) V.g.remove(p.m); Snd.play(p.k === 'spear' ? 'hit' : p.k === 'wax' ? 'squish' : 'thud', near(p.x, p.z) * 0.7); Fx.burst(p.x, Math.max(0.2, p.y), p.z, p.k === 'spear' ? '#dfe6ee' : p.k === 'wax' ? '#ffe9b0' : '#8a8478', 10, 3); if (p.k === 'wax') addZone({ k: 'wax', x: p.x, z: p.z, T: MOBS.monk.wax.last }); }
  }
  for (const q of [...G.zones]) {
    q.t += dt; const me = mineUp(), v = near(q.x, q.z);
    if (q.k === 'spore') { for (const s of me) if (dist2(s.x, s.z, q.x, q.z) < SPORE.r) { s.slw = Math.max(s.slw, SPORE.after); if (s === G.me) { if (!(s.hal > 0)) UI.toast('포자를 마셨다... 세상이 꿀렁거린다', 'bad'); s.hal = SPORE.after; } } }
    if (q.k === 'flame' && (q.tick -= dt) <= 0) { q.tick = 0.2; if (q.t > 0.45) for (const s of me) if (s.y < 0.9 && dist2(s.x, s.z, q.x, q.z) < MOBS.rider.flame.r + 0.1) { hurt(s, MOBS.rider.flame.dps * 0.2, s.legs() ? ['legL', 'legR'] : null, q.x, q.z); Snd.play('hurt', near(s.x, s.z) * 0.5); } }
    if (q.k === 'wax') { const W = MOBS.monk.wax; q.tick -= dt; const hit = q.t < W.hot && q.tick <= 0; if (hit) q.tick = 0.25; for (const s of me) if (s.y < 0.3 && dist2(s.x, s.z, q.x, q.z) < W.r) { s.slw = Math.max(s.slw, 0.3); if (hit) { hurt(s, W.dps * 0.25, s.legs() ? ['legL', 'legR'] : null, q.x, q.z); Snd.play('hurt', near(s.x, s.z) * 0.5); } } }
    if (q.k === 'fist' && !q.done && q.t >= MOBS.lurker.wind) { q.done = 1; Snd.play('splash', v); Snd.play('thud', v); splash(q.x, q.z, 22); Fx.shake = Math.max(Fx.shake, 0.4 * v); const f = MOBS.lurker.fist; for (const s of me) if (dist2(s.x, s.z, q.x, q.z) < 0.95 + s.rad() * 0.6) harm(s, f.dmg, q.x, q.z, { stun: f.stun, fl: 4, up: 7 }); }
    if (q.t > q.T) { G.zones.splice(G.zones.indexOf(q), 1); if (q.m) V.g.remove(q.m); }
  }
}
function splash(x, z, n = 14) { for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(0.6, 2.8); Fx.one(x + Math.sin(a) * 0.3, 0.1, z + Math.cos(a) * 0.3, pick(['#a9d8c0', '#d8fff0', '#6fa890']), Math.sin(a) * v, rnd(2, 6), Math.cos(a) * v, rnd(0.5, 1), rnd(0.06, 0.13), 10); } }

// ── 모두의 화면에서 도는 부분: 높이, 흔들림, 닿으면 아픈 순간들 ──
function mobFx(m, D, dt) {
  const T = (m.stT += dt), at = (q) => T >= q && T - dt < q, st = m.st, F = G.F, v = near(m.x, m.z), fx = Math.sin(m.yaw), fz = Math.cos(m.yaw); if (m.swing > 0) m.swing -= dt; if (m.bite > 0) m.bite -= dt; m.wv = st === ST.wind ? clamp(T / (D.wind || 0.5), 0, 1) : Math.max(0, (m.wv || 0) - dt * 6);
  let y = 0; if (m.type === 'spider') y = st === ST.hide ? WALLH - 1.24 : st === ST.act ? (WALLH - 1.24) * (1 - step01(T / 0.34) ** 2) : 0; if (m.type === 'mimic') y = m.sp > 0.4 ? Math.abs(Math.sin(m.t * 5.6)) * 0.62 : Math.max(0, (m.yy || 0) - dt * 3); if (m.type === 'imp' && st === ST.dash) y = Math.sin(step01(T / D.rush.t) * Math.PI) * 0.75; if (m.type === 'bomber' && st === ST.dash) y = Math.sin(step01(T / 0.5) * Math.PI) * 0.9;
  if (m.type === 'toad' && m.sp > 0.3) y = Math.abs(Math.sin(m.t * 5)) * 0.42; if (m.type === 'flash' && m.sp > 0.3) y = Math.abs(Math.sin(m.t * 8)) * 0.2;
  if (!D.fly && !D.hover && F.bars.length) { const b = F.barNear(m.x, m.z, 0.7); if (b) y = Math.max(y, 0.62 * (1 - clamp((b[1] - 0.25) / 0.45, 0, 1))); } m.yy = y - (D.boss ? 0 : F.wade(m.x, m.z));
  if (D.heavy && m.sp > 0.6 && (m.foot = (m.foot || 0) + dt * m.sp) > 1.7) { m.foot = 0; Snd.play('thud', v * 0.8); Fx.shake = Math.max(Fx.shake, 0.1 * v); }
  if (m.lit > 0) m.lit += dt; if (m.stun > 0) return;
  switch (m.type) {
    case 'bat': if (st === ST.dash) rushHit(m, D.dmg, { kb: 4 }, D.reach - D.r - 0.36); break;
    case 'ram': if (st === ST.dash) rushHit(m, D.dmg, { fl: D.rush.fl, up: D.rush.up, stun: D.rush.stun, wall: D.rush.wall }); break;
    case 'imp': if (st === ST.dash) rushHit(m, D.dmg, { kb: D.rush.kb }); break;
    case 'flash': if (m.lamp > 0) m.lamp -= dt * 2.5; break;
    case 'toad': m.tl = 0; if (st === ST.dash) { m.tl = Math.min(F.ray(m.x, m.z, fx, fz, D.reach), D.reach) * bump(T / 0.45); for (const s of mineUp()) { const dx = s.x - m.x, dz = s.z - m.z, al = dx * fx + dz * fz; if (m.hitS.has(s) || al < 0.3 || al > m.tl + 0.25 || Math.abs(dx * fz - dz * fx) > 0.16 + s.rad() || s.y > 0.95) continue; m.hitS.add(s); if (harm(s, D.dmg, m.x, m.z, { m, inv: 0.3 }) && s.up) { fling(s, -fx, -fz, clamp((al - 1) * 1.9, 1, 8), 3.6); if (s === G.me) UI.toast('혀에 낚였다! 두꺼비 쪽으로 끌려간다', 'bad'); } } }
      if (st === ST.b1 && at(0.28)) { m.bite = 0.25; Snd.play('hit', v); meleeHit(m, 1.7, 0.1, D.bite, { kb: 4 }); } break;
    case 'bomber': if (!(m.lit > 0) && m.sp > 0.3 && (m.tk = (m.tk || 0) - dt) <= 0) { m.tk = 0.38; Snd.play('tick', v); } break;
    case 'golem': for (const s of mineUp()) if (dist2(s.x, s.z, m.x, m.z) < D.cold) s.cold = 0.2; break;
    case 'screamer': if (st === ST.dash) { if ((m.scr = (m.scr ?? rnd(2)) - dt) <= 0) { m.scr = rnd(1.5, 2.1); Snd.play('scream', v); } for (const s of mineUp()) { const dx = s.x - m.x, dz = s.z - m.z, d = Math.hypot(dx, dz) || 1e-3; if (d < D.reach + s.rad() && (dx * fx + dz * fz) / d > D.arc && touchY(m, s) && s.inv <= 0 && !s.nab) { m.swing = 0.3; if (harm(s, D.dmg, m.x, m.z, { m, inv: 1.4 }) && s.up) nab(s, m, 'bite', 0.9); } } } break;
    case 'eligan': if (st === ST.dash) rushHit(m, D.dmg, { kb: D.rush.kb }); break;
    case 'steed': if (st === ST.dash) rushHit(m, D.dmg, { fl: D.rush.fl, up: D.rush.up }); break;
    case 'guardian': if (st === ST.act && at(0.66)) { Snd.play('boom', v * 0.6); Fx.shake = Math.max(Fx.shake, 0.75 * v); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; Fx.one(m.x + Math.sin(a), 0.15, m.z + Math.cos(a), F.theme.floor[0], Math.sin(a) * 6, 2, Math.cos(a) * 6, 0.7, 0.13, 6); } for (const s of mineUp()) if (s.y < 0.3 && dist2(s.x, s.z, m.x, m.z) < D.quake) { s.slw = Math.max(s.slw, D.slow); s.rig.jolt(0, 0, 5); if (s === G.me) { Fx.shake = 0.8; UI.toast('땅이 울려 다리가 후들거린다', 'bad'); } } else if (s === G.me && s.y >= 0.3 && dist2(s.x, s.z, m.x, m.z) < D.quake) nice('hop'); } break;
    case 'mage': { const b = D.beam; m.beam = 0; if (st !== ST.act || T < b.warm || T > b.warm + b.last) break; if (at(b.warm)) { Snd.play('boom', v * 0.5); m.bt = 0; } const L = (m.beam = F.ray(m.x, m.z, fx, fz, 26)); if ((m.bt -= dt) > 0) break; m.bt = 1 / b.rate; Snd.play('zap', Math.max(v, near(G.me.x, G.me.z) * 0.3)); for (const s of mineUp()) { const dx = s.x - m.x, dz = s.z - m.z, al = dx * fx + dz * fz; if (al > 0 && al < L + 0.3 && Math.abs(dx * fz - dz * fx) < b.w + s.rad() * 0.7 && s.y + s.top() > 0.75 && s.y < 1.5 && s.inv < 0.5) { hurt(s, D.dmg, ['ribs'], m.x, m.z); s.rig.jolt(rnd(-2, 2), -1); if (s === G.me) Fx.shake = Math.max(Fx.shake, 0.2); } } break; }
    case 'dread': if (st === ST.dash) rushHit(m, D.rush.dmg, { kb: D.rush.kb }); if (st === ST.b1 && at(0.5)) { const s = m.tgt; if (s === G.me && s.up && sees(m, s)) { s.bld = D.blind; Snd.play('warn'); UI.toast('어둠과 눈이 마주쳤다! 앞이 안 보인다', 'bad'); } } if (st === ST.b2) for (let i = 0; i < 4; i++) if (at(0.3 + i * 0.35)) { Snd.play('swing', v); for (let j = 0; j < 7; j++) { const a = m.yaw + rnd(-0.8, 0.8), q = rnd(1, D.reach); Fx.one(m.x + Math.sin(a) * q, rnd(0.6, 1.8), m.z + Math.cos(a) * q, '#b9a2ff', fx * 3, rnd(-1, 1), fz * 3, 0.25, 0.09, 0); } meleeHit(m, D.reach, D.arc, D.dmg, D.hit); }
      if (st === ST.b3 && at(0.45)) { Snd.play('boom', v * 0.5); Fx.shake = Math.max(Fx.shake, 0.4 * v); for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; Fx.one(m.x + Math.sin(a) * 0.6, 1, m.z + Math.cos(a) * 0.6, pick(['#8a5cff', '#241a40']), Math.sin(a) * 9, rnd(-0.5, 1.5), Math.cos(a) * 9, 0.4, 0.16, 0); } for (const s of mineUp()) if (dist2(s.x, s.z, m.x, m.z) < 2.9 && sees(m, s)) harm(s, D.burst, m.x, m.z, { fl: 9, up: 4, m }); } break;
    case 'lurker': if (st === ST.dash) { for (const s of mineUp()) if (!s.nab && s.inv <= 0 && s.y < 1.6 && dist2(s.x, s.z, m.x + fx * 0.4, m.z + fz * 0.4) < D.r + s.rad() + 0.25) { nab(s, m, 'drown', 1.5); Snd.play('splash', near(s.x, s.z)); splash(s.x, s.z, 24); if (s === G.me) UI.toast('물속으로 끌려간다!', 'bad'); fire('dunk', m.i); } if (Math.random() < dt * 30) splash(m.x, m.z, 3); }
      if (st === ST.b2 && m.tgt && (at(0.02) || at(1.35))) { addZone({ k: 'fist', x: m.tgt.x, z: m.tgt.z, T: 1.7 }); Snd.play('splash', near(m.tgt.x, m.tgt.z) * 0.6); }
      if (st === ST.b5 && at(0.55)) { Snd.play('splash', v); Snd.play('thud', v); for (let i = -14; i <= 14; i++) { const a = m.yaw + i * 0.07; for (const h of [1.5, 4]) Fx.one(m.x + Math.sin(a), 0.2, m.z + Math.cos(a), pick(['#a9d8c0', '#d8fff0']), Math.sin(a) * 9, h, Math.cos(a) * 9, 0.8, 0.17, 7); } for (const s of mineUp()) { const dx = s.x - m.x, dz = s.z - m.z, d = Math.hypot(dx, dz) || 1; if (d < 7 && (dx * fx + dz * fz) / d > 0.35 && sees(m, s)) harm(s, 0, m.x, m.z, { fl: 13, up: 4, inv: 0.2 }); } }
      if (st === ST.b6 && at(1.5) && m.tgt) { const t = m.tgt, d = dist2(m.x, m.z, t.x, t.z), q = D.rock; Snd.play('swing', v); lob(m, t.x, t.z, 0.4 + d * 0.05, 2.6, { k: 'boulder', dmg: q.dmg, fl: 9, up: 4, stun: q.stun, r: 0.6 }); } break;
    case 'rider': { const ft = m.fg & FG.foot, R = ft ? D.walk : D.rush; if (st === ST.dash) rushHit(m, R.dmg, { fl: R.fl, up: R.up }, 0.3); if (st === ST.b1 && at(0.72) && m.tgt) { const t = m.tgt, dx = t.x - m.x, dz = t.z - m.z, d = Math.hypot(dx, dz) || 1, y = ft ? 1.5 : 2.3, V = 15; Snd.play('swing', v); G.shots.push({ k: 'spear', x: m.x + (dx / d) * 0.5, y, z: m.z + (dz / d) * 0.5, vx: (dx / d) * V, vz: (dz / d) * V, vy: ((1 - y) * V) / Math.max(d, 1.5), g: 0, t: 0, life: 2.5, dmg: D.spear, kb: 8, r: 0.35 }); }
      if (st === ST.b3 && at(0.75) && m.tgt) { addZone({ k: 'flame', x: m.tgt.x, z: m.tgt.z, T: D.flame.last }); Snd.play('magic', near(m.tgt.x, m.tgt.z)); } break; }
  }
}

// ── 방장의 생각 ──
const goTo = (m, x, z, v) => { m.gx = x; m.gz = z; m.gv = v; };
const turnTo = (m, t, dt, k = 7) => { m.yaw += angDiff(m.yaw, Math.atan2(t.x - m.x, t.z - m.z)) * (1 - Math.exp(-dt * k)); };
function forward(m, v, dt) { const x = m.x + Math.sin(m.yaw) * v * dt, z = m.z + Math.cos(m.yaw) * v * dt; m.x = x; m.z = z; m.sp = v; m.ran = true; const r = MOBS[m.type].r; m.bump = G.F.collide(m, r, true) && dist2(m.x, m.z, x, z) > v * dt * 0.55; if (m.bump) { const p = G.F.propAt(x, z, r + 0.12); if (p) fire('prop', p.i, PROP.ram); } } // 돌진하던 몬스터는 소품을 들이받아 부순다
function chase(m, t, v) { const F = G.F, c = F.cellAt(m.x, m.z), tc = F.cellAt(t.x, t.z); if (tc === c) return goTo(m, t.x, t.z, v); if (!t.dF) return; const n = F.next(c, t.dF); if (n !== c) n === tc ? goTo(m, t.x, t.z, v) : goTo(m, ...F.xz(n), v); }
function goCell(m, tc, v) { const F = G.F, c = F.cellAt(m.x, m.z); if (m.hc !== tc || !(m.hcT > G.time)) { m.hc = tc; m.hcT = G.time + 1.5; m.hD = F.bfs(tc, (a, b) => F.valid[b] === 1, true); } if (c === tc) return true; const n = F.next(c, m.hD); if (n === c) return true; goTo(m, ...F.xz(n), v); return false; }
const wetAt = (F, x, z, s = 2) => G.freeze <= 0 && F.arrAt(x, z) < G.lavaT + s;
function wander(m, v, dt) { // 용암과 함정은 피해서 어슬렁거린다
  const F = G.F, c = F.cellAt(m.x, m.z); if ((m.wander -= dt) <= 0) { m.wander = rnd(2, 5); const o = [0, 1, 2, 3].filter((d) => { const n = F.nb(c, d); return F.has(c, d) && F.valid[n] === 1 && !F.blockAt(c, d) && (!F.trapAt(n) || m.type === 'mummy') && !wetAt(F, ...F.xz(n), 9); }), n = o.length && (Math.random() < 0.65 || F.trapAt(c)) ? F.nb(c, pick(o)) : c, [a, b] = F.xz(n); m.wx = a + rnd(-1.2, 1.2); m.wz = b + rnd(-1.2, 1.2); }
  if (m.wx !== undefined && dist2(m.x, m.z, m.wx, m.wz) > 0.3) goTo(m, m.wx, m.wz, v);
}
function flee(m, t, v) { const F = G.F, c = F.cellAt(m.x, m.z); let n = c, b = t.dF?.[c] ?? 0; for (let d = 0; d < 4; d++) if (F.has(c, d) && !F.blockAt(c, d)) { const q = F.nb(c, d), e = t.dF?.[q] ?? 0; if (F.valid[q] === 1 && e < INF && e > b && !wetAt(F, ...F.xz(q))) { b = e; n = q; } } if (n !== c) return goTo(m, ...F.xz(n), v); const [x, z] = F.xz(c), dx = m.x - t.x, dz = m.z - t.z, l = Math.hypot(dx, dz) || 1; goTo(m, clamp(m.x + (dx / l) * 2, x - 1.8, x + 1.8), clamp(m.z + (dz / l) * 2, z - 1.8, z + 1.8), v); }
const ready = (m, t, d, r) => t && m.cd <= 0 && d < r && sees(m, t);
function melee(m, D, dt, t, d, v) {
  if (m.st === ST.wind) { if (t && m.stT < D.wind * 0.45) turnTo(m, t, dt, 5); if (m.stT >= D.wind) { setSt(m, ST.rest); m.cd = rnd(...D.cd); } return; }
  if (m.st === ST.rest) { if (m.stT > (D.heavy ? 0.65 : 0.3)) setSt(m, ST.go); return; }
  if (!t) return wander(m, v * 0.4, dt); if (ready(m, t, d, D.near)) return setSt(m, ST.wind); if (d > D.near * 0.75 || !sees(m, t)) chase(m, t, v * (m.cd > 0.5 && d < 3 ? 0.5 : 1)); else turnTo(m, t, dt);
}
function charge(m, D, dt, t, R, wind, aim, rest) { // 벼르고 → 정해진 방향으로 돌진 → 숨 고르기. 맡았으면 true
  if (m.st === ST.wind) { if (t && m.stT < aim) turnTo(m, t, dt, 9); if (m.stT >= wind) setSt(m, ST.dash); return true; }
  if (m.st === ST.dash) { forward(m, R.v, dt); if (m.stT >= R.t || m.bump) setSt(m, ST.rest); return true; }
  if (m.st === ST.rest) { if (m.stT > rest) setSt(m, ST.go); return true; } return false;
}
// 집게 풍뎅이: 물건을 보금자리로 모은다
const nestOf = (m) => [m.hx, m.hz];
function bugMad(m, id) { m.mad = id; m.madT = 12; m.fg |= FG.rage; if (m.load) bugDrop(m); }
function bugDrop(m, x = m.x, z = m.z) { if (m.load) fire('bugd', m.i, `n${m.i}.${G.floor}.${G.did++}`, pk(m.load), r2(x), r2(z)); }
function bugTake(from, w) { // 누가 물건을 집었다. 곁에 있거나 보금자리에서 가져간 것이면 화낸다
  if (isHost() && w) for (const m of G.mobs) if (m.type === 'scarab' && foeOk(m) && (dist2(w.x, w.z, ...nestOf(m)) < 2 || (dist2(w.x, w.z, m.x, m.z) < 5 && sees(m, w)))) bugMad(m, from);
}
const Brain = {
  bat(m, D, dt, t, d) {
    if (m.st === ST.wind) { if (t && m.stT < 0.5) turnTo(m, t, dt, 8); if (m.stT >= D.wind) setSt(m, ST.dash); return; } if (m.st === ST.dash) { forward(m, 4.6, dt); if (m.stT > 0.26) { setSt(m, ST.go); m.cd = rnd(...D.cd); } return; }
    if (!t) return wander(m, D.sp * 0.4, dt); if (ready(m, t, d, D.near)) return setSt(m, ST.wind); if (d > 1.4) chase(m, t, D.sp * (m.cd > 0.4 && d < 3 ? 0.45 : 1)); else turnTo(m, t, dt);
  },
  spider(m, D, dt, t, d) {
    if (m.st === ST.hide) { for (const s of G.sk.values()) if (s.up && !(s.hide > 0) && dist2(s.x, s.z, m.x, m.z) < D.trap && sees(m, s)) { setSt(m, ST.act); m.tgt = s; m.aggro = 8; break; } return; }
    if (m.st === ST.act) { if (m.stT > 0.34) setSt(m, ST.rest); return; } if (m.st === ST.rest) { if (m.stT > D.land) setSt(m, ST.go); return; } if (m.st === ST.b1) { if (m.stT > 0.3) setSt(m, ST.go); return; }
    if (!t) return wander(m, D.sp * 0.4, dt); if (ready(m, t, d, D.near)) { m.yaw = Math.atan2(t.x - m.x, t.z - m.z); setSt(m, ST.b1); m.cd = rnd(...D.cd); return; } if (d > D.near * 0.8) chase(m, t, D.sp); else turnTo(m, t, dt);
  },
  ram(m, D, dt, t, d) { if (charge(m, D, dt, t, D.rush, D.wind, D.wind - 0.12, 0.5)) { if (m.st === ST.rest) m.cd = D.cool; return; } if (!t || m.cd > 0) return wander(m, D.sp * 0.5, dt); if (ready(m, t, d, D.near)) return setSt(m, ST.wind); chase(m, t, D.sp); },
  shroom(m, D, dt) {
    let t = null, d = 99; for (const s of G.sk.values()) if (s.up && !(s.hide > 0)) { const e = dist2(s.x, s.z, m.x, m.z); if (e < d) { d = e; t = s; } }
    if (m.st === ST.act) { if (m.stT > 0.55) setSt(m, ST.flee); return; } if (m.st === ST.flee) { if (t) flee(m, t, D.sp * 1.3); if (m.stT > 4 || (m.stT > 1.5 && d > 11)) setSt(m, ST.go); return; }
    if (t && d < D.scare && sees(m, t)) { if (m.cd <= 0) { m.cd = D.cool; return setSt(m, ST.act); } return setSt(m, ST.flee); } wander(m, D.sp * 0.4, dt);
  },
  imp(m, D, dt) { // 보금자리를 지킨다: 멀리서는 노려보고, 더 다가오면 떼로 달려든다
    if (m.st === ST.wind || m.st === ST.dash || m.st === ST.rest) { charge(m, D, dt, m.tgt, D.rush, D.wind, D.wind - 0.1, 0.25); if (m.st === ST.go) m.cd = rnd(...D.cd); return; }
    let t = null, d = 99; for (const s of G.sk.values()) if (s.up && !(s.hide > 0)) { const e = dist2(s.x, s.z, m.x, m.z); if (e < d && e < 13) { d = e; t = s; } } const far = t && dist2(t.x, t.z, m.hx, m.hz) > 15; if (t && !far && (d < D.rage || (m.aggro > 0 && d < 12)) && (m.rg > 0 || sees(m, t))) { if (!(m.rg > 0)) for (const o of G.mobs) if (o.type === 'imp' && o.pack === m.pack && foeOk(o)) { o.rg = 4; o.aggro = Math.max(o.aggro, 4); } m.rg = Math.max(m.rg || 0, 2); }
    m.rg = (m.rg || 0) - dt; if (m.rg > 0 && t && !far) { m.tgt = t; if (m.st !== ST.go) setSt(m, ST.go); if (ready(m, t, d, D.near)) return setSt(m, ST.wind); if (d > 1.3) chase(m, t, D.sp); else turnTo(m, t, dt); return; } m.tgt = null;
    if (t && !far && d < D.alert && sees(m, t)) { if (m.st !== ST.cry) setSt(m, ST.cry); turnTo(m, t, dt); return; } if (m.st !== ST.go) setSt(m, ST.go); if (dist2(m.x, m.z, m.hx, m.hz) > 4) { if (goCell(m, G.F.cellAt(m.hx, m.hz), D.sp * 0.6)) goTo(m, m.hx, m.hz, D.sp * 0.5); } else wander(m, D.sp * 0.3, dt);
  },
  mummy(m, D, dt, t, d) { melee(m, D, dt, t, d, m.fg & FG.rage ? D.fast : D.sp); }, zombie(m, D, dt, t, d) { melee(m, D, dt, t, d, D.sp); }, knight(m, D, dt, t, d) { melee(m, D, dt, t, d, D.sp); }, golem(m, D, dt, t, d) { melee(m, D, dt, t, d, D.sp); },
  mimic(m, D, dt, t, d) { melee(m, D, dt, t, d, D.sp); if (m.gv > 0.5 && Math.abs(Math.sin(m.t * 5.6)) < 0.25) m.gv *= 0.25; }, // 땅에 닿는 동안은 웅크린다
  scarab(m, D, dt) {
    const F = G.F, [hx, hz] = nestOf(m), mad = m.mad && G.sk.get(m.mad); if (m.madT > 0) m.madT -= dt;
    if (m.st === ST.carry) { const s = m.tgt; if (!s || !s.up || (m.stT > 0.7 && dist2(s.x, s.z, m.x, m.z) > 2.6)) return setSt(m, ST.go); const ax = m.x + Math.sin(m.yaw) * 3.2, az = m.z + Math.cos(m.yaw) * 3.2, lava = wetAt(F, ax, az, 0) && F.cellAt(ax, az) >= 0; if (lava || m.stT > 11 || goCell(m, F.start < F.N * F.M ? F.start : F.id(F.rx, F.M - 1), D.sp)) { if (m.stT > 0.5) { setSt(m, ST.rest); m.mad = null; m.madT = 0; m.fg &= ~FG.rage; } } return; }
    if (m.st === ST.rest) { if (m.stT > 0.7) setSt(m, ST.go); return; }
    if (mad && mad.up && m.madT > 0) { const d = dist2(mad.x, mad.z, m.x, m.z); m.tgt = mad; if (ready(m, mad, d, D.near) && !mad.nab) { m.yaw = Math.atan2(mad.x - m.x, mad.z - m.z); setSt(m, ST.carry); m.cd = 2; return; } return chase(m, mad, D.sp * 1.1); } m.tgt = null; m.fg &= ~FG.rage;
    if (m.load) { if (dist2(m.x, m.z, hx, hz) < 0.9) { bugDrop(m, hx + rnd(-0.7, 0.7), hz + rnd(-0.7, 0.7)); return; } if (goCell(m, F.cellAt(hx, hz), D.sp * 0.8)) goTo(m, hx, hz, D.sp * 0.8); return; }
    let w = m.want && G.items.get(m.want); if ((m.look = (m.look || rnd(1)) - dt) <= 0) { m.look = 0.8; w = null; let b = 9; for (const q of G.items.values()) if (q.a >= 1 && dist2(q.x, q.z, hx, hz) > 1.7 && !F.inRest(F.cellAt(q.x, q.z)) && !G.mobs.some((o) => o !== m && o.type === 'scarab' && dist2(q.x, q.z, o.hx, o.hz) < 1.7)) { const d = dist2(q.x, q.z, m.x, m.z); if (d < b && sees(m, q)) { b = d; w = q; } } m.want = w?.id; }
    if (w) { if (dist2(w.x, w.z, m.x, m.z) < 0.9) { m.want = null; return fire('bug', m.i, w.id); } goTo(m, w.x, w.z, D.sp * 0.7); return; } if (dist2(m.x, m.z, hx, hz) > 9) return void goCell(m, F.cellAt(hx, hz), D.sp * 0.5); wander(m, D.sp * 0.4, dt);
  },
  bomber(m, D, dt, t, d) {
    if (m.lit >= D.fuse) return fire('boomb', m.i); if (m.st === ST.dash) { if (m.stT < 0.5) forward(m, 6.6, dt); return; }
    if (!t) return wander(m, D.sp * 0.7, dt); if (d < D.near && sees(m, t)) { m.yaw = Math.atan2(t.x - m.x, t.z - m.z); return setSt(m, ST.dash); } chase(m, t, D.sp);
  },
  rocker(m, D, dt, t, d) {
    if (m.st === ST.wind) { if (t) turnTo(m, t, dt, 9); if (m.stT >= D.wind) { setSt(m, ST.rest); m.cd = rnd(...D.cd); } return; } if (m.st === ST.rest) { if (m.stT > 0.3) setSt(m, ST.go); return; }
    if (!t) return wander(m, D.sp * 0.4, dt); if (ready(m, t, d, D.near)) return setSt(m, ST.wind); if (d > 5.5 || !sees(m, t)) chase(m, t, D.sp); else turnTo(m, t, dt);
  },
  flash(m, D, dt, t, d) { // 다가와 빛을 모았다가 번쩍이고 달아난다
    if (m.st === ST.wind) { if (t) turnTo(m, t, dt, 8); if (m.stT >= D.wind) { setSt(m, ST.act); m.cd = rnd(...D.cd); } return; } if (m.st === ST.act) { if (m.stT > 0.45) setSt(m, ST.flee); return; } if (m.st === ST.flee) { if (t) flee(m, t, D.sp * 1.25); if (m.stT > 2.4) setSt(m, ST.go); return; }
    if (!t) return wander(m, D.sp * 0.4, dt); if (ready(m, t, d, D.near)) return setSt(m, ST.wind); if (d > D.near * 0.7 || !sees(m, t)) chase(m, t, D.sp); else turnTo(m, t, dt);
  },
  toad(m, D, dt, t, d) { // 멀면 혀로 낚아채고 가까우면 문다
    m.tc = (m.tc ?? 0.6) - dt; if (m.st === ST.wind) { if (t && m.stT < D.wind - 0.25) turnTo(m, t, dt, 8); if (m.stT >= D.wind) setSt(m, ST.dash); return; } if (m.st === ST.dash) { if (m.stT > 0.45) { setSt(m, ST.rest); m.cd = 0.25; } return; } if (m.st === ST.rest) { if (m.stT > 0.3) setSt(m, ST.go); return; } if (m.st === ST.b1) { if (m.stT > 0.5) setSt(m, ST.go); return; }
    if (!t) return wander(m, D.sp * 0.4, dt); if (ready(m, t, d, 1.6)) { m.yaw = Math.atan2(t.x - m.x, t.z - m.z); m.cd = rnd(...D.cd); return setSt(m, ST.b1); } if (m.tc <= 0 && d > 1.9 && d < D.near && sees(m, t)) { m.tc = D.cool; return setSt(m, ST.wind); } if (d > 1.3) chase(m, t, D.sp); else turnTo(m, t, dt);
  },
  gargoyle(m, D, dt, t, d) { // 누가 보고 있으면 돌이 되고, 눈을 떼면 달려든다
    m.eye = watched(m) ? 0.2 : (m.eye || 0) - dt; if (m.eye > 0) { if (m.st !== ST.cry) setSt(m, ST.cry); return; } if (m.st === ST.cry) { setSt(m, ST.go); m.cd = Math.max(m.cd, 0.3); } melee(m, D, dt, t, d, D.sp);
  },
  monk(m, D, dt, t, d) { // 촛농을 던지고 거리를 둔다
    if (m.st === ST.wind) { if (t) turnTo(m, t, dt, 9); if (m.stT >= D.wind) { setSt(m, ST.rest); m.cd = rnd(...D.cd); } return; } if (m.st === ST.rest) { if (m.stT > 0.35) setSt(m, ST.go); return; }
    if (!t) return wander(m, D.sp * 0.4, dt); if (ready(m, t, d, D.near)) return setSt(m, ST.wind); if (d < 3) flee(m, t, D.sp); else if (d > 6 || !sees(m, t)) chase(m, t, D.sp); else turnTo(m, t, dt);
  },
  screamer(m, D, dt) { // 앞만 보고 달린다. 막혀야 돈다
    const F = G.F, c = F.cellAt(m.x, m.z), open = (d) => { const n = F.nb(c, d); return F.has(c, d) && F.valid[n] === 1 && !F.blockAt(c, d) && !wetAt(F, ...F.xz(n), 0.5); }; if (m.st === ST.rest) { const [x, z] = F.xz(F.nb(c, m.dir)); turnTo(m, { x, z }, dt, 9); if (m.stT > 0.55) setSt(m, ST.dash); return; }
    if (m.st !== ST.dash) return setSt(m, ST.dash); if (m.dir === undefined || m.nc === undefined || c === m.nc) { const [x, z] = F.xz(c); if (m.dir === undefined || dist2(m.x, m.z, x, z) < 0.35) { if (m.dir === undefined || !open(m.dir)) { const o = [0, 1, 2, 3].filter((d) => open(d) && d !== (m.dir + 2) % 4), b = o.length ? pick(o) : [0, 1, 2, 3].find(open); if (b === undefined) return wander(m, D.sp * 0.5, dt); m.dir = b; m.nc = F.nb(c, b); return setSt(m, ST.rest); } m.nc = F.nb(c, m.dir); } else return goTo(m, x, z, D.sp); }
    if (F.blockAt(c, m.dir) || (c !== m.nc && F.nb(c, m.dir) !== m.nc)) { m.nc = undefined; return; } goTo(m, ...F.xz(m.nc), D.sp);
  },
  eligan(m, D, dt, t, d) { if (charge(m, D, dt, t, D.rush, D.wind, D.aim, 0.6)) { if (m.st === ST.rest) m.cd = Math.max(m.cd, rnd(...D.cd)); return; } if (!t) return wander(m, D.sp * 0.4, dt); if (ready(m, t, d, D.near)) return setSt(m, ST.wind); chase(m, t, D.sp); },
  guardian(m, D, dt, t, d) {
    m.qk = (m.qk ?? 3) - dt; if (m.st === ST.act) { if (m.stT > 1.1) setSt(m, ST.go); return; } if (m.st === ST.go && t && m.qk <= 0 && d < D.quake && d > 2.5) { m.qk = rnd(6, 9); return setSt(m, ST.act); } melee(m, D, dt, t, d, D.sp);
  },
  mage(m, D, dt, t, d) {
    const b = D.beam; if (m.st === ST.act) { if (t) { const k = m.stT < b.warm - 0.3 ? 5 : m.stT > b.warm ? 0.22 : 0; if (k) m.yaw += clamp(angDiff(m.yaw, Math.atan2(t.x - m.x, t.z - m.z)), -k * dt, k * dt); } if (m.stT > b.warm + b.last + 0.4) { setSt(m, ST.go); m.cd = rnd(...D.cd); } return; }
    if (!t) return wander(m, D.sp * 0.4, dt); if (ready(m, t, d, D.near)) return setSt(m, ST.act); if (d < 4.5) flee(m, t, D.sp); else if (d > 7 || !sees(m, t)) chase(m, t, D.sp); else turnTo(m, t, dt);
  },
  dread(m, D, dt, t, d) {
    m.cb = (m.cb || 0) - dt; if (charge(m, D, dt, t, D.rush, D.wind, D.wind - 0.15, 0.7)) return; if (m.st === ST.b1) { if (t) turnTo(m, t, dt, 9); if (m.stT > 0.8) setSt(m, ST.go); return; } if (m.st === ST.b2) { if (t) { turnTo(m, t, dt, 2.5); if (d > 1.6) forward(m, 1.6, dt); } if (m.stT > 1.6) setSt(m, ST.go); return; } if (m.st === ST.b3) { if (m.stT > 0.9) setSt(m, ST.go); return; }
    if (!t) return wander(m, D.sp * 0.5, dt); if (d < 2.3 && m.cb <= 0 && sees(m, t)) { m.cb = 4.5; return setSt(m, ST.b3); }
    if (m.cd <= 0 && sees(m, t)) { m.cd = rnd(1.8, 2.8); if (d < 3.2) { m.yaw = Math.atan2(t.x - m.x, t.z - m.z); return setSt(m, ST.b2); } if (d < 13) return setSt(m, d < 8 && Math.random() < 0.55 ? ST.wind : ST.b1); } if (d > 1.8) chase(m, t, D.sp); else turnTo(m, t, dt);
  },
  lurker(m, D, dt, t, d) {
    const F = G.F, hid = (on) => { if (on) m.fg |= FG.hid; else m.fg &= ~FG.hid; }; if (charge(m, D, dt, t, D.rush, 1.1, 0.85, 0.6)) return;
    if (m.st === ST.b1) { if (m.stT > 0.55 && !m.mark && t && !m.dunk) { m.mark = 1; for (let i = 0; i < 12; i++) { const a = rnd(TAU), x = t.x + Math.sin(a) * rnd(2.4, 3.4), z = t.z + Math.cos(a) * rnd(2.4, 3.4), c = F.cellAt(x, z); if (c >= 0 && F.valid[c] === 1 && !inBox(F, x, z) && sees({ x, z }, t)) { m.x = x; m.z = z; F.collide(m, D.r, true); break; } } } hid(m.stT < (m.dunk ? 2 : 1.25)); if (m.stT > (m.dunk ? 2.6 : 1.8)) { m.dunk = 0; setSt(m, ST.go); } if (t && m.stT > 1.2) turnTo(m, t, dt, 9); return; }
    if (m.st === ST.b2) { if (m.stT > 2.9) setSt(m, ST.go); return; } if (m.st === ST.b5) { if (t && m.stT < 0.4) turnTo(m, t, dt, 9); if (m.stT > 1.2) setSt(m, ST.go); return; } if (m.st === ST.b6) { hid(m.stT < 0.8); if (t) turnTo(m, t, dt, 9); if (m.stT > 2) setSt(m, ST.go); return; } hid(false);
    if (!t) return wander(m, D.sp * 0.6, dt); if (m.cd <= 0) { m.cd = rnd(2, 3.2); const see = sees(m, t); if (!see || d > 11) return setSt(m, ST.b1); const o = d < 4 ? [ST.b5, ST.b2, ST.b1, ST.wind] : [ST.wind, ST.b6, ST.b2, ST.b2, ST.b1], a = pick(o.filter((q) => q !== m.lastA)); m.lastA = a; return setSt(m, a); } if (d > 3) chase(m, t, D.sp); else turnTo(m, t, dt);
  },
  rider(m, D, dt, t, d) {
    const F = G.F, bells = F.bells.filter((b) => b.on).length; if (bells >= 2 && !(m.fg & FG.foot)) { m.fg |= FG.foot; const h = G.mobs.find((o) => o.type === 'steed'); if (h) wake(h, m.x + 0.9, m.z + 0.4); setSt(m, ST.go); m.cd = 1.5; UI.say({ position: new V3(m.x, 0.4, m.z) }, '히히히힝! (말이 도망간다)', 2.5); }
    const ft = !!(m.fg & FG.foot), v = ft ? D.foot : D.sp; m.sm = (m.sm ?? 6) - dt; if (charge(m, D, dt, t, ft ? D.walk : D.rush, D.wind, D.wind - 0.15, 0.7)) return;
    if (m.st === ST.b1 || m.st === ST.b3) { if (t) turnTo(m, t, dt, 9); if (m.stT > 1.15) setSt(m, ST.go); return; }
    if (m.st === ST.b2) { if (m.stT > 1.1 && !m.mark) { m.mark = 1; G.mobs.filter((o) => o.summon && (o.dormant || o.hp <= 0)).slice(0, 3).forEach((o, i) => { const a = m.yaw + (i - 1) * 1.6; wake(o, m.x + Math.sin(a) * 1.9, m.z + Math.cos(a) * 1.9); }); } if (m.stT > 1.7) setSt(m, ST.go); return; }
    if (!t) return wander(m, v * 0.6, dt); if (m.cd <= 0 && sees(m, t)) { m.cd = rnd(1.6, 2.6); if (m.sm <= 0 && G.mobs.filter((o) => o.summon && !o.dormant && o.hp > 0).length < 2) { m.sm = 24; return setSt(m, ST.b2); } if (!m.met) { m.met = 1; return setSt(m, ST.wind); } const a = pick([ST.wind, ST.wind, ST.b1, ST.b3].filter((q) => q !== m.lastA || q === ST.wind)); m.lastA = a; return setSt(m, a); } if (d > 2.6) chase(m, t, v); else turnTo(m, t, dt);
  },
  steed(m, D, dt, t, d) { if (charge(m, D, dt, t, D.rush, D.wind, D.wind - 0.12, 0.4)) { if (m.st === ST.rest) m.cd = D.cool; return; } if (ready(m, t, d, D.near)) return setSt(m, ST.wind); wander(m, D.sp, dt); m.wander -= dt; },
};
function wake(m, x, z) { // 숨어 있던 몬스터를 깨운다: 소환된 갑옷, 분리된 말
  const D = MOBS[m.type]; m.dormant = false; m.hp = m.max; m.deadT = 0; m.gone = 0; m.x = m.tx = x; m.z = m.tz = z; m.stun = 0; m.held = m.fly = null; m.st = ST.go; m.stT = 0; m.k++; m.cd = 1.2; m.aggro = 6; m.wx = undefined; G.F.collide(m, D.r, true); Fx.burst(m.x, 1, m.z, '#3fe07a', 24, 4); Snd.play('magic', near(m.x, m.z));
}

// ── 던져진 몬스터: 붕 떠서 빙글빙글 돌고, 벽과 바닥에 튕기고, 다른 몬스터를 볼링핀처럼 쳐서 함께 날린다 ──
// 움직임은 모두의 화면에서 저마다 셈하고, 피해는 방장만 준다. 다 구르면 방장의 자리로 맞춰진다
function launch(m, x, y, z, vx, vy, vz, by) {
  const D = MOBS[m.type], l = Math.hypot(vx, vy, vz), k = l > 18 ? 18 / l : 1; m.held = null; m.x = x; m.z = z; m.yy = clamp(y - D.mid, 0, WALLH - 0.5); m.by = by; m.stun = Math.max(m.stun || 0, l > 5 ? TOSS.stun : 0.4); m.lay = l > 5; m.fly = { vx: vx * k, vy: vy * k, vz: vz * k, t: 0, g: 0, n: 0, hard: l > 5, land: false, hit: new Set() }; if (l > 3) m.yaw = Math.atan2(vx, vz); m.sp = 0; m.rig?.eyes.kick(rnd(-9, 9), 9);
}
// ── 시체: 죽은 몬스터는 사라지지 않고 쓰러져 남는다. 차이고 밀리고, 잡아서 던지면 무기가 되고, 용암에는 녹는다 ──
// 저마다의 화면에서 셈한다. 누가 집어 들거나 던지면 그 자리로 모두 맞춰진다
const bodyMass = (m) => clamp(110 / MOBS[m.type].size, 0.3, 1.2), bodyY = (m) => (m.yy || 0) + Math.min(MOBS[m.type].mid, MOBS[m.type].r * 0.8); // 가벼울수록 멀리 간다
function beCorpse(m, D) {
  m.corpse = true; m.burn = 0; m.webT = m.lit = m.beam = m.wv = 0; m.held = null; m.tgt = null; m.fg &= FG.foot; if (m.fly) return; const [kx, kz] = m.kb || [0, 0], l = Math.hypot(kx, kz) || 1, v = 3.6 * bodyMass(m); launch(m, m.x, (m.yy || 0) + D.mid, m.z, (kx / l) * v, D.fly ? 1 : 3, (kz / l) * v, ''); m.tum = 0.01;
}
function stepBody(m, D, dt, H, ps) {
  const F = G.F; m.sp = 0; m.stun = 0; m.wv = 0; if (m.held) { const s = G.sk.get(m.held); if (!s || !s.up) m.held = null; else { const p = heldAt(s, m); m.x = p.x; m.z = p.z; m.yy = p.y - D.mid * HELD_SCALE; m.yaw = s.yaw + Math.PI; return; } }
  const wet = G.freeze > 0 ? 0 : F.lavaH(m.x, m.z, G.lavaT); if (wet > 0.05 && (m.yy || 0) < wet) { m.fly = null; m.burn += dt; m.yy = wet - D.r * 0.5; if (Math.random() < dt * 14) Fx.one(m.x + rnd(-0.3, 0.3), wet + 0.2, m.z + rnd(-0.3, 0.3), pick(['#ffd24a', '#ff8a2c', '#4a3a44']), 0, rnd(1, 2.4), 0, 0.7, 0.09, 0); if (m.burn > 1.8) { m.gone = 1; Fx.burst(m.x, wet + 0.2, m.z, '#ff8a2c', 16, 3.5); } return; }
  if (m.fly) return flyMob(m, D, dt, H); m.yy = -F.wade(m.x, m.z); const r = Math.min(D.r, 0.6), k0 = bodyMass(m);
  for (const s of ps) { if (s.y > 0.7) continue; const dx = m.x - s.x, dz = m.z - s.z, d = Math.hypot(dx, dz) || 1e-3, R = r * 0.85 + s.rad() * 0.75; if (d >= R) continue; const nx = dx / d, nz = dz / d, v = (s.vx || 0) * nx + (s.vz || 0) * nz, share = clamp(k0 * 0.75, 0.2, 0.85); if (v > 3.4 && k0 > 0.5) { launch(m, m.x, (m.yy || 0) + D.mid, m.z, nx * v * 0.75 * k0, 1.6, nz * v * 0.75 * k0, ''); m.tum = 1.5; Snd.play('step', near(m.x, m.z)); return; } m.x += nx * (R - d) * share; m.z += nz * (R - d) * share; if (mine(s)) { s.x -= nx * (R - d) * (1 - share) * 0.6; s.z -= nz * (R - d) * (1 - share) * 0.6; F.collide(s, s.rad(), 1); } }
  for (const o of G.mobs) if (o !== m && !o.dormant && !o.held && !o.gone && !o.fly && (o.corpse || foeOk(o))) { const O = MOBS[o.type], dx = m.x - o.x, dz = m.z - o.z, d = Math.hypot(dx, dz) || 1e-3, R = (r + Math.min(O.r, 0.6)) * 0.75; if (d < R) { m.x += (dx / d) * (R - d) * 0.4; m.z += (dz / d) * (R - d) * 0.4; } } F.collide(m, r, true);
}
function flyMob(m, D, dt, H) {
  const f = m.fly, F = G.F, r = Math.min(D.r, 0.6), v = near(m.x, m.z), x = (m.x += f.vx * dt), z = (m.z += f.vz * dt), end = () => { m.fly = null; m.tx = m.x; m.tz = m.z; m.yy = -F.wade(m.x, m.z); }; f.t += dt; f.vy -= TOSS.g * dt; m.yy += f.vy * dt; m.sp = 5; m.wv = 0.5; if (m.lit > 0) { m.lit += dt; if (H && m.lit >= D.fuse) return fire('boomb', m.i); }
  if (F.collide(m, r, true)) { const nx = m.x - x, nz = m.z - z, l = Math.hypot(nx, nz), d = l > 1e-4 ? (f.vx * nx + f.vz * nz) / (l * l) : 0; if (d < 0) { const sp = -d * l; const b = 1.55 * (1 - (F.soft || 0) * 0.7), p = H && sp > 4 && F.propAt(x, z, r + 0.12); if (p) fire('prop', p.i, PROP.toss); f.vx -= d * nx * b; f.vz -= d * nz * b; if (sp > 3) { Snd.play('hit', v); Fx.burst(m.x, m.yy + D.mid, m.z, '#fff', 7, 3); m.rig?.eyes.kick(rnd(-9, 9), rnd(-9, 9)); m.flash = 0.7; if (H && !m.corpse && f.hard && f.n++ < 3 && m.type !== 'bomber') { mobHurt(m, TOSS.wall, 0, 0, 0, m.by); if (m.hp <= 0) return; } } } }
  if (m.yy + D.h * 0.7 > WALLH) { m.yy = WALLH - D.h * 0.7; f.vy = Math.min(f.vy, -f.vy * 0.3); }
  const sp = Math.hypot(f.vx, f.vz); if (f.hard && sp > 2.5) for (const o of G.mobs) if (o !== m && foeOk(o) && o.st !== ST.hide && !f.hit.has(o)) {
    const O = MOBS[o.type], dx = o.x - m.x, dz = o.z - m.z, d = Math.hypot(dx, dz) || 1e-3, y0 = (o.yy || 0) + (O.lo || 0); if (d > r + O.r + 0.12 || m.yy > y0 + mobTop(o) || m.yy + D.h < y0) continue; f.hit.add(o); o.flash = 1; Snd.play('hit', v); Snd.play('thud', v * 0.7); Fx.burst((m.x + o.x) / 2, m.yy + D.mid, (m.z + o.z) / 2, '#fff', 12, 4); Fx.shake = Math.max(Fx.shake, 0.2 * v); const nx = dx / d, nz = dz / d; f.vx = f.vx * 0.35 - nx * sp * 0.3; f.vz = f.vz * 0.35 - nz * sp * 0.3;
    if (H) { mobHurt(o, TOSS.hit, nx * 0.5, nz * 0.5, TOSS.stun, m.by); if (foeOk(o) && O.size <= TOSS.big && !O.boss) fire('punt', o.i, r2(nx * sp * 0.65), 3.4, r2(nz * sp * 0.65), m.by); if (m.type !== 'bomber') mobHurt(m, TOSS.hit * 0.5, 0, 0, 0, m.by); if (m.hp <= 0 && !m.corpse) return; }
  }
  const y0 = -F.wade(m.x, m.z); if (m.yy <= y0) { m.yy = y0;
    if (H && !m.corpse && G.freeze <= 0 && F.lavaH(m.x, m.z, G.lavaT) > 0.05) { Fx.burst(m.x, 0.6, m.z, '#ff8a2c', 26, 5); return killMob(m, m.by); }
    if (f.vy < -2.6) { if (!f.land) { f.land = true; if (m.type === 'flash' && f.hard && !m.corpse) flashPop(m, true); if (m.corpse) m.flash = 0.4; else if (m.type === 'bomber') { if (!(m.lit > 0)) { m.lit = 0.35; Snd.play('fuse', v); } } else if (H && f.hard) { mobHurt(m, TOSS.land, 0, 0, 0, m.by); if (m.hp <= 0) return; } } f.vy *= -TOSS.bounce; f.vx *= 0.78; f.vz *= 0.78; Snd.play('thud', v * 0.8); Fx.burst(m.x, 0.2, m.z, F.theme.floor[0], 9, 2.6); }
    else { f.vy = 0; f.g += dt; const k = Math.exp(-dt * 3.4); f.vx *= k; f.vz *= k; }
  }
  if (f.g > FLING.roll || f.t > 4) end();
}

const crowdOn = (s) => G.mobs.reduce((n, o) => n + (o.hp > 0 && !o.dormant && o.tgt === s ? 1 : 0), 0); // 지금 이 해골에게 덤비는 몬스터 수
let mobTick = 0;
function stepMobs(dt, H) {
  const F = G.F, ps = [...G.sk.values()].filter((s) => s.up); mobTick -= dt; const think = mobTick <= 0; if (think) { mobTick = 0.4; if (H) for (const s of ps) s.dF = F.bfs(F.cellAt(s.x, s.z), (a, b) => F.valid[b] === 1, true); }
  for (const m of G.mobs) {
    if (m.dormant) continue; const D = MOBS[m.type]; m.t += dt; if (m.webT > 0) m.webT -= dt; if (m.hp <= 0) { if (m.gone) { m.held = m.fly = null; continue; } if (!m.corpse && !((m.deadT || 0) > 5)) beCorpse(m, D); m.deadT = (m.deadT || 0) + dt; if (m.corpse) stepBody(m, D, dt, H, ps); else m.held = m.fly = null; continue; } if (m.corpse) { m.corpse = false; m.burn = m.tum = 0; }
    if (m.held) { const s = G.sk.get(m.held); if (!s || !s.up) { m.held = null; m.stun = 0.6; } else { const p = heldAt(s, m); m.x = p.x; m.z = p.z; m.yy = p.y - D.mid * HELD_SCALE; m.yaw = s.yaw + Math.PI; m.sp = 5; m.wv = 0.6; if (m.lit > 0) { m.lit += dt; if (H && m.lit >= D.fuse) fire('boomb', m.i); } continue; } }
    if (m.fly) { // 던져져서 나는 중. 용암에 떨어지면 끝이다
      flyMob(m, D, dt, H); continue; }
    if (m.stun > 0) { m.stun -= dt; if (m.lit > 0) { m.lit += dt; if (H && m.lit >= D.fuse) { fire('boomb', m.i); continue; } } if (H && F.lavaH(m.x, m.z, G.lavaT) <= 0.6) { m.sp = 0; m.wv = 0; m.yy = -F.wade(m.x, m.z); continue; } }
    if (!H) { const far = dist2(m.x, m.z, m.tx, m.tz) > 3.5, k = far ? 1 : 1 - Math.exp(-dt * 11), ox = m.x, oz = m.z; m.x = lerp(m.x, m.tx, k); m.z = lerp(m.z, m.tz, k); m.sp = far ? 0 : Math.hypot(m.x - ox, m.z - oz) / Math.max(dt, 1e-3); m.yaw += angDiff(m.yaw, m.tyaw || 0) * k; mobFx(m, D, dt); continue; }
    const c = F.cellAt(m.x, m.z); if (F.lavaH(m.x, m.z, G.lavaT) > (D.fly || D.hover || D.boss ? 1.7 : 0.6) && G.freeze <= 0) { if (m.load) bugDrop(m); m.hp = 0; Fx.burst(m.x, 0.8, m.z, '#ff8a2c', 14, 4); continue; }
    if (think && D.see) { m.aggro -= 0.4; let b = null, bd = m.aggro > 0 ? Math.max(9, D.see + 4) : D.see + 0.4; for (const s of ps) { if (s.hide > 0 || s.nab?.k === 'drown') continue; const d = s.dF?.[c] ?? INF; if (d < bd && !F.inRest(F.cellAt(s.x, s.z)) && !(F.line && m.tgt !== s && !(m.aggro > 0) && !D.boss && crowdOn(s) >= LINE.gang)) { bd = d; b = s; } } if (m.type !== 'scarab' && m.type !== 'imp') { if (b && !m.tgt && m.st !== ST.hide) Snd.play('pop', near(m.x, m.z) * 0.6); if (b || ![ST.wind, ST.act, ST.b1, ST.b2, ST.b3].includes(m.st)) m.tgt = b; } if (b) m.aggro = Math.max(m.aggro, 2); }
    if (m.tgt && !m.tgt.up) m.tgt = null; m.cd -= dt; m.gv = 0; m.sp = 0; m.ran = false; const t = m.tgt, d = t ? dist2(m.x, m.z, t.x, t.z) : 99; Brain[m.type](m, D, dt, t, d); if (m.hp <= 0) continue;
    if (!m.ran) { const dx = m.gx - m.x, dz = m.gz - m.z, q = Math.hypot(dx, dz); let v = m.gv; if (m.flinch > 0) { m.flinch -= dt; v = 0; } if (G.webs.length && inWeb(m.x, m.z)) v *= COB.slow; if (G.zones.length && !D.fly && m.type !== 'monk' && inWax(m.x, m.z)) v *= SLOW; if (v && q > 0.05) { const s = Math.min(q, v * dt); m.x += (dx / q) * s; m.z += (dz / q) * s; m.sp = v; m.yaw += angDiff(m.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-dt * 9)); } }
    if (m.st !== ST.hide && !(m.fg & FG.hid)) { for (const o of G.mobs) if (o !== m && foeOk(o) && o.st !== ST.hide) { const O = MOBS[o.type], R = (D.r + O.r) * 0.9, ex = m.x - o.x, ez = m.z - o.z, e = Math.hypot(ex, ez); if (e < R && e > 0.01 && !!D.fly === !!O.fly) { const k = (R - e) * (O.size / (O.size + D.size)) * 0.6; m.x += (ex / e) * k; m.z += (ez / e) * k; } }
      if (D.size <= 170 && m.st !== ST.dash) for (const s of ps) if (touchY(m, s, -0.1) && !s.nab) { const R = D.r + s.rad() * 0.75, ex = m.x - s.x, ez = m.z - s.z, e = Math.hypot(ex, ez); if (e < R && e > 0.01) { const k = (R - e) * (D.size > 130 ? 0.25 : 0.4); m.x += (ex / e) * k; m.z += (ez / e) * k; } } }
    F.collide(m, D.r, true); trapMob(m, D, dt); if (m.hp > 0) mobFx(m, D, dt);
  }
  stepShots(dt);
}
function trapMob(m, D, dt) { // 함정은 몬스터도 다친다. 미라는 다치지 않고 화만 낸다
  if (D.fly || D.hover || D.boss || m.st === ST.hide || (m.trapT = (m.trapT || 0) - dt) > 0) return; const F = G.F, q = F.trapAt(F.cellAt(m.x, m.z)); if (!q) return; const n = q.k === 'spike' ? (spikeUp(q) > 0.6 && Math.abs(m.x - q.x) < SPIKE.half && Math.abs(m.z - q.z) < SPIKE.half ? SPIKE.mob : 0) : crackHot(q) >= 1 && onCrack(q, m.x, m.z, 0) && !fireproof(m) ? CRACK.mob : 0; if (!n) return; m.trapT = q.k === 'spike' ? 1.2 : CRACK.every; m.flash = 1; Snd.play('hit', near(m.x, m.z) * 0.6);
  if (m.type === 'mummy') { if (!(m.fg & FG.rage)) { m.fg |= FG.rage; m.aggro = 8; } return; } m.hp -= n; if (m.hp <= 0) { if (m.load) bugDrop(m); m.hp = 0; }
}

// ── 그리기 ──
const FAKE = ['zombie', 'shroom', 'bat', 'mummy', 'knight', 'imp', 'ram', 'rocker', 'bomber', 'scarab', 'spider', 'flash', 'toad', 'gargoyle', 'monk'];
const fakeOf = (o, not) => { if (!o.fake) { const l = FAKE.filter((k) => k !== not); o.fake = mobRig(pick(l)); G.V.g.add(o.fake.g); } return o.fake; }; // 환각에 걸린 동안 대신 보이는 모습
function drawMobs(dt, t) {
  const hal = G.me.hal > 0 && G.me.up; for (const m of G.mobs) {
    const D = MOBS[m.type], R = m.rig, g = R.g; if (m.fake && !(hal && m.i % 3)) m.fake.g.visible = false; if (m.dormant || (!m.held && dist2(m.x, m.z, cam.position.x, cam.position.z) > 46)) { g.visible = false; if (m.fake) m.fake.g.visible = false; continue; } // 안개(40m) 너머는 그리지 않는다
    if (m.hp <= 0 && (m.gone || !m.corpse)) { g.visible = false; if (m.fake) m.fake.g.visible = false; continue; } const C = m.hp <= 0; if (C && m.fake) m.fake.g.visible = false;
    // 구르기: 나는 동안 몸통 가운데를 축으로 돌고, 떨어지면 쭉 뻗어 누웠다가 정신이 들면 일어난다
    if (m.fly) m.tum = (m.tum || 0) + dt * (m.fly.g > 0 ? 3 : 4 + Math.hypot(m.fly.vx, m.fly.vz) * 0.7) * (m.fly.hard ? 1 : C ? 0.45 : 0); else if (m.tum || C) { if (m.held) m.tum = 0; m.tum = Math.atan2(Math.sin(m.tum), Math.cos(m.tum)); const lay = C || (m.lay && m.stun > 0.4), to = lay ? (m.tum >= 0 ? 1.5 : -1.5) : 0; m.tum = lerp(m.tum, to, 1 - Math.exp(-dt * 9)); if (!lay && Math.abs(m.tum) < 0.02) m.tum = m.lay = 0; } const tu = m.tum || 0, ts = Math.sin(tu), mid = D.mid, cy = (m.yy || 0) + (tu ? lerp(mid, Math.min(mid, D.r * 0.8), Math.abs(ts)) : mid);
    const fake = hal && m.i % 3 && !C ? fakeOf(m, m.type) : null, o = fake ? fake.g : g; g.visible = !fake; o.visible = true; m.flash = Math.max(0, m.flash - dt * 5); o.position.set(m.x - ts * Math.sin(m.yaw) * mid, cy - Math.cos(tu) * mid, m.z - ts * Math.cos(m.yaw) * mid); o.rotation.order = 'YXZ'; o.rotation.set(tu, m.yaw, C ? (m.held ? 0.5 : 0) : m.held ? Math.sin(t * 21 + m.i) * 0.28 : m.stun > 0 && !m.fly ? Math.sin(t * 9) * 0.16 : 0); o.scale.setScalar((1 + (m.flash || 0) * (D.size > 170 ? 0.08 : 0.2)) * (m.held ? HELD_SCALE * Math.min(1, 150 / D.size) : 1) * (C ? clamp(1 - (m.burn || 0) / 2, 0.05, 1) : 1));
    if (m.stun > 0 && !m.fly && Math.random() < dt * 9) { const a = t * 6 + rnd(1), h = Math.min(WALLH - 0.2, mobTop(m) + 0.25), q = D.r * 0.8; Fx.one(m.x + Math.sin(a) * q, h, m.z + Math.cos(a) * q, '#ffe36b', 0, 0.1, 0, 0.45, 0.07, 0); }
    if (m.webT > 0 && !R.web) { R.web = mesh([0, 1, 2, 3].map((i) => ['t', '#fffaf5', [0, 0, 0], [D.r * 1.05, D.r * 1.05, D.r], [i * 0.9, i * 0.7, i * 0.4]]), Mat.toon, false); R.web.position.y = D.mid; g.add(R.web); } if (R.web) R.web.visible = m.webT > 0;
    if (C) { if (m.deadT < 1.2) R.anim(m.t, 0, 0, { ...STILL, held: 1, fg: m.fg, t: m.t, hp: 0 }); R.eyes.update(dt); R.sh.visible = false; if (R.ring) R.ring.visible = R.ray.visible = false; continue; }
    if (fake) { fake.anim(m.t, m.sp || 0, m.wv || 0); fake.eyes.update(dt); } else { R.anim(m.t, m.sp || 0, m.wv || 0, m); if (m.stun > 0) R.eyes.dizzy = 0.1; R.eyes.update(dt); R.sh.position.y = 0.03 - (m.yy || 0); R.sh.visible = !(m.fg & FG.hid) && !m.held && !tu; } drawBeam(m, R, t);
  }
  drawShots(dt, t);
}
function drawBeam(m, R, t) { // 메지션의 마법진과 광선
  if (m.type !== 'mage') return; const on = m.st === ST.act && !(m.stun > 0), b = MOBS.mage.beam; if (on && !R.ring) { R.ring = mesh([['t', '#ff5ad0', [0, 0, 0], [0.75, 0.75, 0.2]], ['t', '#ffe0f8', [0, 0, 0], [0.5, 0.5, 0.16]], ...[0, 1, 2].map((i) => ['b', '#ff8fe0', [0, 0, 0], [1.24, 0.05, 0.03], [0, 0, i * 1.047]])], Mat.glow, false); R.ray = mesh([['c', '#ff5ad0', [0, 0, 0.5], [1, 1, 1], [Math.PI / 2, 0, 0]], ['c', '#ffffff', [0, 0, 0.5], [0.45, 1, 0.45], [Math.PI / 2, 0, 0]]], Mat.beam, false); R.g.add(R.ring, R.ray); } if (!R.ring) return;
  R.ring.visible = on && m.stT < b.warm + b.last; R.ray.visible = on && m.beam > 0; if (R.ring.visible) { const k = clamp(m.stT / b.warm, 0, 1); R.ring.position.set(0, 1.1, 1.25); R.ring.scale.setScalar(k * (1 + Math.sin(t * 20) * 0.04)); R.ring.rotation.z = t * (2 + k * 7); if (k < 1 && Math.random() < 0.5) { const a = rnd(TAU), x = m.x + Math.sin(m.yaw) * 1.25, z = m.z + Math.cos(m.yaw) * 1.25; Fx.one(x + Math.cos(m.yaw) * Math.cos(a), 1.1 + Math.sin(a), z - Math.sin(m.yaw) * Math.cos(a), '#ff8fe0', -Math.cos(m.yaw) * Math.cos(a) * 2.4, -Math.sin(a) * 2.4, Math.sin(m.yaw) * Math.cos(a) * 2.4, 0.4, 0.06, 0); } }
  if (R.ray.visible) { const w = b.w * (0.85 + Math.sin(t * 60) * 0.15), L = Math.max(0.3, m.beam - 1.25); R.ray.position.set(0, 1.1, 1.25); R.ray.scale.set(w, w, L); Fx.one(m.x + Math.sin(m.yaw) * m.beam, 1.1, m.z + Math.cos(m.yaw) * m.beam, pick(['#ffffff', '#ff5ad0']), rnd(-3, 3), rnd(-1, 4), rnd(-3, 3), 0.35, 0.09, 6); }
}
const SHOT = { wax: () => mesh([['l', '#ffe9b0', [0, 0, 0], [0.2, 0.17, 0.2]], ['s', '#ffb04a', [0, 0.06, 0], [0.13, 0.13, 0.13]]], Mat.glow), rock: () => mesh([['l', '#8a8078', [0, 0, 0], [0.22, 0.19, 0.2]]]), boulder: () => mesh([['l', '#8a8478', [0, 0, 0], [0.42, 0.36, 0.4]], ['l', '#5f8f3e', [0.1, 0.24, 0], [0.26, 0.12, 0.24]]]), spear: () => mesh([['c', '#8a8794', [0, 0, 0], [0.035, 1.6, 0.035], [Math.PI / 2, 0, 0]], ['k', '#dfe6ee', [0, 0, 0.95], [0.1, 0.36, 0.05], [Math.PI / 2, 0, 0]], ['s', '#3fe07a', [0, 0, 0.72], 0.08]]) };
const ZONE = {
  wax: () => mesh([['l', '#fff0cc', [0, 0.02, 0], [1.2, 0.07, 1.1]], ...[0, 1, 2, 3, 4, 5].map((i) => ['l', i % 2 ? '#ffe3a8' : '#fff6e0', [Math.sin(i * 1.05) * 0.85, 0.02, Math.cos(i * 1.05) * 0.85], [0.42, 0.06, 0.38]])], Mat.toon, false),
  spore: () => mesh(Array.from({ length: 26 }, (_, i) => { const a = i * 2.4, q = Math.sqrt((i + 0.5) / 26) * SPORE.r * 0.86; return ['l', ['#e79be8', '#b86fd1', '#ffd0f4'][i % 3], [Math.sin(a) * q, 0.55 + (i % 4) * 0.42, Math.cos(a) * q], 0.62 + (i % 3) * 0.16, [i, i, 0]]; }), Mat.puff, false),
  flame: () => grp(...[[0, 0, 1.5], [0.7, 0.2, 1.1], [-0.6, 0.4, 1.2], [0.1, -0.75, 1.05], [-0.45, -0.5, 0.9], [0.5, 0.75, 0.9]].map(([x, z, s]) => { const m = mesh(flameList('#3fe07a', '#d8ffe0', s), Mat.glow, false); m.position.set(x, 0.12, z); return m; }), mesh([['c', '#1f7a44', [0, 0.02, 0], [1.25, 0.03, 1.25]]], Mat.glow, false)),
  fist: () => grp(mesh([1, 0.72, 0.44].map((r, i) => ['t', i % 2 ? '#d8fff0' : '#7fc9a4', [0, 0.03, 0], [r, r, 0.12], [Math.PI / 2, 0, 0]]), Mat.glow, false), mesh([['q', '#4c7a34', [0, 1.1, 0], [0.52, 2.6, 0.52]], ['l', '#5f8f3e', [0, 2.75, 0], [0.82, 0.72, 0.78]], ...[-0.45, -0.15, 0.15, 0.45].map((x) => ['l', '#7bab4f', [x, 3.1, 0.45], [0.2, 0.26, 0.24]]), ...Array.from({ length: 14 }, (_, i) => ['l', ['#5f8f3e', '#4c7a34', '#7bab4f'][i % 3], [Math.sin(i * 2) * 0.48, 0.3 + i * 0.15, Math.cos(i * 2) * 0.48], [0.22, 0.16, 0.2], [i, i, 0]])])),
};
function drawShots(dt, t) {
  const V = G.V; for (const p of G.shots) { if (!p.m) { p.m = SHOT[p.k](); V.g.add(p.m); } p.m.position.set(p.x, p.y, p.z); if (p.k === 'spear') { p.m.rotation.set(-Math.atan2(p.vy, Math.hypot(p.vx, p.vz)), Math.atan2(p.vx, p.vz), 0, 'YXZ'); if (Math.random() < 0.6) Fx.one(p.x, p.y, p.z, '#3fe07a', 0, 0.3, 0, 0.35, 0.06, 0); } else { p.m.rotation.x += dt * 9; p.m.rotation.z += dt * 5; } }
  for (const q of G.zones) {
    if (!q.m) { q.m = ZONE[q.k](); q.m.position.set(q.x, 0, q.z); V.g.add(q.m); } const out = clamp((q.T - q.t) * 1.6, 0.01, 1), inn = clamp(q.t * 2.6, 0.05, 1);
    if (q.k === 'spore') { q.m.scale.set(inn, Math.max(0.05, inn * out), inn); q.m.rotation.y = t * 0.18; if (Math.random() < 0.5) { const a = rnd(TAU), r = rnd(SPORE.r); Fx.one(q.x + Math.sin(a) * r, rnd(0.2, 2), q.z + Math.cos(a) * r, pick(['#ffd0f4', '#fff36b', '#9dffb0']), rnd(-0.3, 0.3), rnd(0, 0.4), rnd(-0.3, 0.3), 1.2, 0.06, 0); } }
    if (q.k === 'wax') { const k = Math.min(1, q.t * 6) * out; q.m.scale.set(k, 1, k); if (q.t < MOBS.monk.wax.hot && Math.random() < 0.5) Fx.one(q.x + rnd(-0.9, 0.9), 0.12, q.z + rnd(-0.9, 0.9), pick(['#ffb04a', '#ffe9b0']), 0, rnd(0.6, 1.6), 0, 0.5, 0.06, 0); }
    if (q.k === 'flame') { const k = inn * out; q.m.children.forEach((c, i) => { if (i < 6) c.scale.set(k, k * (1 + Math.sin(t * 13 + i * 2) * 0.22), k); else c.scale.set(k, 1, k); }); if (Math.random() < 0.4) Fx.one(q.x + rnd(-1, 1), 0.4, q.z + rnd(-1, 1), '#9dffb0', 0, rnd(1, 2.4), 0, 0.6, 0.06, -0.5); }
    if (q.k === 'fist') { const w = MOBS.lurker.wind, u = q.t - w, [r, f] = q.m.children; r.scale.setScalar(0.5 + ((q.t * 1.8) % 1) * 0.7); r.visible = u < 0.2; f.visible = u > 0; f.position.y = u < 0.12 ? lerp(-3.4, 0, u / 0.12) : u < 0.5 ? 0 : lerp(0, -3.8, clamp((u - 0.5) / 0.4, 0, 1)); f.rotation.y = 0.4; }
  }
}
