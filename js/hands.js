// ───────── 손: 왼쪽 클릭은 왼손, 오른쪽 클릭은 오른손. 뻗고, 닿으면 잡고, 놓으면 놓는다 ─────────
const REACH = STRETCH.reach, SHAPES = ['b_arm', 'b_leg', 'b_skull', 'b_ribs'];
const mkHand = (side) => ({ side, sd: side === 'L' ? -1 : 1, o: new V3(side === 'L' ? -0.3 : 0.3, -0.4, 0), v: new V3(), p: new V3(), d: new V3(0, 0, 1), press: false, mode: 'idle', t: 0, rt: 0, tg: null, grip: null, sw: 1, sip: null, carry: null, flick: null, curl: 0.35, roll: 0, act: false, hit: false, q: false, rec: 0, rdy: 0, pd: false, touch: new Map(), dv: new V3() }); // q: 다음 주먹 예약, rec: 맞히고 튕겨 돌아오는 중, touch: 아직 붙어 있는 몬스터, dv: 손목이 흔들리는 빠르기
const View = { o: new V3(), d: new V3(0, 0, -1), r: new V3(1, 0, 0), u: new V3(0, 1, 0) };
Object.assign(In, { hand: { L: false, R: false }, was: { L: false, R: false }, map: { L: null, R: null }, aim: null, tip: '' });
const v3 = (a) => new V3(a[0], a[1], a[2]), isBone = (it) => !!it && ITEMS[it.k].t === 'b', isWeap = (it) => !!it && (ITEMS[it.k].t === 'w' || ITEMS[it.k].t === 'b'), isLit = (it) => isBone(it) && it.lit > G.time;
const flat = (n, x, z) => { const h = Math.hypot(x, z) || 1; return n ? z / h : x / h; };

function refreshView(s) {
  const V = View, sy = Math.sin(Cam.yaw), cy = Math.cos(Cam.yaw), cp = Math.cos(Cam.pitch), sp = Math.sin(Cam.pitch); V.o.set(s.x, clamp(s.y - G.F.wade(s.x, s.z) + (Cam.h || s.by), 0.35, WALLH - 0.3), s.z); V.d.set(-sy * cp, sp, -cy * cp); V.r.set(cy, 0, -sy); V.u.crossVectors(V.r, V.d);
}
const at = (x, y, z) => new V3().copy(View.o).addScaledVector(View.r, x).addScaledVector(View.u, y).addScaledVector(View.d, z); // 눈 기준 (오른쪽, 위, 앞)
function lidEdge(c) { const a = G.V.chests[c.i].o * 1.9, y = 0.46 + 0.06 * Math.cos(a) + 0.6 * Math.sin(a), l = -0.27 - 0.06 * Math.sin(a) + 0.6 * Math.cos(a); return [c.x + Math.sin(c.rot) * l, y, c.z + Math.cos(c.rot) * l]; }
const soulPos = (s) => { const [x, z] = G.F.restPos.fire, a = s.ci * 1.57 + 2.6; return [x + Math.sin(a) * 1.55, 1.15, z + Math.cos(a) * 1.55]; };

// ── 손이 닿을 수 있는 것들. g: 손으로 하는 일, e: E키로 하는 일 ──
// 슬라임으로 만들 수 있는 부위: 지금 누군가에게 없는 것만. 내 것이 먼저 나온다
function slimeList() {
  const l = []; for (const s of [G.me, ...[...G.sk.values()].filter((o) => o !== G.me && !o.climbed)]) for (const k of SHAPES) { const miss = PARTS.filter((p) => PKIND[p] === k && canJoin(s, p)); if (miss.length) l.push({ key: s.id + ':' + k, k, n: `${s === G.me ? '내' : s.name + '의'} ${miss.length > 1 ? ITEMS[k].n : PNAME[miss[0]]}` }); } return l;
}
const slimePick = (l = slimeList()) => l.find((e) => e.key === G.shape) || l[0] || null;
const shapeNow = () => slimePick()?.k || null;
function slimeTarget() {
  const R = G.F.restPos.slime, n = slimeLeft(), l = n > 0 ? slimeList() : [], c = slimePick(l), say = (t) => { Snd.play('no'); UI.say(G.V.slime.g, t, 2); };
  return { k: 'slime', key: 'slime', p: [R[0], 0.5, R[1]], r: 0.68, near: 2.4, n: n <= 0 ? '슬라임씨: 오늘은 지쳤어...' : !c ? '슬라임씨: 뼈가 없어지면 와!' : `슬라임씨 (${n}번 남음): ` + l.map((e) => (e === c ? `▶${e.n}◀` : e.n)).join(' · '), g: c ? `당기고 밀어서 ${c.n} 만들기` : '', e: l.length > 1 ? '다른 부위 고르기' : '말 걸기',
    use: () => { if (l.length > 1) { G.shape = l[(l.indexOf(c) + 1) % l.length].key; Snd.play('squish'); G.V.slime.poke(); } else say(n <= 0 ? '오늘은 끝... 말랑...' : c ? pick(SLIME_IDLE) : pick(SLIME_FULL)); } };
}
function targets(s) {
  const F = G.F, V = G.V, l = [], R = F.restPos, held = [s.hands.L, s.hands.R], bone = held.find(isBone), lit = held.find(isLit), far = (x, z, r) => dist2(s.x, s.z, x, z) > r, add = (t) => l.push({ hold: 0, pr: 0, r: 0.3, ...t });
  for (const w of G.items.values()) if (w.a >= 1 && !far(w.x, w.z, 2.4)) add({ k: 'item', key: w.id, w, p: [w.x, 0.4, w.z], r: 0.27, pr: 0.3, near: 1.9, n: itemName(w.it), g: '잡기', e: '가방에 담기', use: () => pickup(w) });
  for (const c of F.chests) if (!c.open && !far(c.x, c.z, 2.8)) add({ k: 'chest', key: 'c' + c.i, c, p: lidEdge(c), r: 0.45, near: 2.1, hold: 0.45, n: c.rest ? '푸른 상자' : '상자', g: '뚜껑 잡고 들어 올리기', e: '열기', use: () => openChest(c) });
  for (const b of F.bells) if (!b.on && !far(b.x, b.z, 3)) add({ k: 'bell', key: 'b' + b.i, b, p: [b.x, 1.35, b.z], r: 0.5, near: 2.2, hold: 0.8, n: F.final ? '성문의 종' : '낡은 종', g: '잡고 흔들기', e: '울리기', use: () => fire('bell', b.i) });
  for (const m of G.mobs) if (foeOk(m) ? m.st !== ST.hide && !far(m.x, m.z, 2.9) : bodyOk(m) && !far(m.x, m.z, 2.9)) { const D = MOBS[m.type]; if (m.corpse) { add({ k: 'mob', key: 'mob' + m.i, m, p: [m.x, bodyY(m), m.z], r: Math.max(0.42, D.r * 0.8), pr: -0.15, n: `${D.n}의 시체`, g: bigMob(m) ? '두 손으로 들기' : '집어 들기' }); continue; } const ok = canGrab(m), big = bigMob(m); add({ k: 'mob', key: 'mob' + m.i, m, p: [m.x, (m.yy || 0) + D.mid, m.z], r: Math.max(0.42, D.r * 0.8), pr: 0.1, n: ok ? D.n : `${D.n} (덩치가 크다. 체력이 절반 아래이면서 ${GRAB.hp} 이하가 되면 잡힌다)`, g: !ok ? '' : big ? '두 손으로 함께 붙잡기' : '붙잡기' }); }
  if (F.mole && !G.pushed && !far(F.mole.x, F.mole.z, 4)) { const m = F.mole, h = held.find((i) => i && ITEMS[i.k].t === 't'), b = [...G.bag].filter((e) => ITEMS[e.it.k].t === 't').sort((x, y) => ITEMS[y.it.k].gold - ITEMS[x.it.k].gold)[0], arm = h || (b ? null : held.find((i) => i && worth(i))), spare = arm || b ? null : G.bag.find((e) => Bag.off(e) && e.it.k !== 'candle'); add({ k: 'ore', key: 'ore', p: [F.stall[0], 0.85, F.stall[1]], r: 0.4, near: 1.7, hold: (arm && !h) || spare ? 0.6 : h || b ? 0.3 : 0, n: '강화 재료 좌판 (보물, 손에 든 무기와 부적, 겹쳐서 꺼진 부적을 받는다)', g: held.some((i) => i && worth(i)) ? '손에 든 것 내고 재료 받기' : '', e: arm || b || spare ? `${spare ? '꺼진 ' : ''}${itemName(arm || (b || spare).it)} 내고 강화 재료 받기` : '구경하기', use: () => { if (arm) { s.hands[s.hands.L === arm ? 'L' : 'R'] = null; buyOre(arm); } else if (b || spare) { Bag.del(b || spare); buyOre((b || spare).it); } else { UI.say(V.mole.g, '보물이나 안 쓰는 무기, 부적을 주면 숫돌로 바꿔 주쥬. 덩굴 채찍도 받수다.', 3); Snd.play('no'); } UI.dirty = true; } }); add({ k: 'mole', key: 'mole', p: [m.x + Math.sin(m.rot) * 0.35, 0.72, m.z + Math.cos(m.rot) * 0.35], r: 0.5, near: 2.6, hold: h || b ? 0.3 : 0, n: '보물상 두더지', g: h ? `${ITEMS[h.k].n} 건네기` : '악수하기', e: h || b ? `${ITEMS[(h || b.it).k].n} 주고 바꾸기` : '말 걸기', use: () => { if (h) { s.hands[s.hands.L === h ? 'L' : 'R'] = null; trade(h); } else if (b) { Bag.del(b); trade(b.it); } else { UI.say(V.mole.g, pick(MOLE_IDLE), 2.5); Snd.play('no'); } UI.dirty = true; } }); }
  for (const b of F.blocks) if (b.hp > 0 && !far(b.x, b.z, 3.4)) { const ax = b.d % 2, o = View.o, d = View.d, q = ax ? (b.x - o.x) / d.x : (b.z - o.z) / d.z; if (q > 0 && q < 2.1) { const x = o.x + d.x * q, y = o.y + d.y * q, z = o.z + d.z * q; if (y > 0.05 && y < (b.low ? 0.75 : WALLH) && Math.abs(ax ? z - b.z : x - b.x) < CS / 2) add({ k: 'vine', key: 'v' + b.i, b, p: [x, y, z], r: 0.3, pr: -0.6, n: b.low ? '밑동 (뛰어넘거나 마저 뜯자)' : F.theme.block === 'vine' ? '덩굴 (가끔 채찍이 남는다)' : '거미줄 (가끔 던질 뭉치가 남는다)', g: '움켜쥐고 뜯기' }); } }
  for (const q of F.gates) if (!q.open && !far(q.x, q.z, 4.2)) { // 나무문은 잡고 밀거나 당기고, 쇠창살은 손잡이를 잡고 위로 든다
    const ax = q.d % 2, o = View.o, d = View.d; if (q.k === 'push') { for (let j = 0; j < 2; j++) { const f = F.leaf(q, j), px = f.p[0] - o.x, pz = f.p[1] - o.z, dn = d.x * f.n[0] + d.z * f.n[1], t = (px * f.n[0] + pz * f.n[1]) / (dn || 1e-6), on = t > 0 && t < 2.8, w = (on ? (d.x * t - px) * f.e[0] + (d.z * t - pz) * f.e[1] : -px * f.e[0] - pz * f.e[1]), rho = clamp(w, 0.25, LEAF.L - 0.1), y = clamp(on ? o.y + d.y * t : 1.2, 0.35, 2.5), x = f.p[0] + f.e[0] * rho, z = f.p[1] + f.e[1] * rho, shut = Math.max(Math.abs(q.a[0]), Math.abs(q.a[1])) < 0.35; add({ k: 'door', key: 'g' + q.i + j, q, j, rho, p: [x, y, z], r: 0.35, near: shut ? 1.9 : 2.7, hold: LEAF.use, pr: -0.15, n: '나무 문짝', g: '잡고 밀거나 당기기', e: shut ? '밀어 열기' : '문 닫기', use: () => useDoor(q, s) }); } continue; }
    const t = ax ? (q.x - o.x) / d.x : (q.z - o.z) / d.z, on = t > 0 && t < 2.6, u = clamp(on ? (ax ? o.z + d.z * t - q.z : o.x + d.x * t - q.x) : ax ? s.z - q.z : s.x - q.x, -1.8, 1.8), y = 0.95 + q.o * GATE.rise;
    add({ k: 'lift', key: 'g' + q.i, q, p: ax ? [q.x, y, q.z + u] : [q.x + u, y, q.z], r: 0.55, near: 2.2, hold: GATE.use, pr: -0.1, n: '내려앉은 쇠창살', g: '손잡이 잡고 위로 들기', e: '들어 올리기', use: () => fire('door', q.i) });
  }
  for (const o of G.sk.values()) if (o !== s && o.up && !far(o.x, o.z, 2.6)) { // E는 업기. 내 다리가 하나도 없으면 거꾸로 업힌다
    const it = held.find((i) => isLit(i) && freeSlot(o, i)), free = !it && !s.pig && !o.pig && !carrierOf(s) && !carrierOf(o), up = free && s.legs() > 0 && s.arms() > 0, ask = free && !s.legs() && o.legs() > 0; if (o.id === s.pig || o === carrierOf(s)) continue;
    add({ k: 'mate', key: 'm' + o.id, o, p: [o.x, o.y + o.by * 0.67, o.z], r: Math.min(0.33, o.by * 0.5), pr: it ? 0.4 : -0.35, hold: 0.35, n: o.name, g: it ? '뼈 붙여 주기' : '잡고 끌기, 흔들기', e: up ? '업어 주기' : ask ? '업히기' : '', use: up ? () => { s.pig = o.id; Snd.play('pop'); UI.toast(`${josa(o.name, '을', '를')} 업었다! 조금 느려진다. E로 내려놓기`, 'good'); if (o.bot) UI.say(o, pick(RIDER), 2); } : ask ? () => { fire('ride', o.id); UI.toast(o.bot ? '업혔다! WASD로 몰고, Space로 내린다' : '업어 달라고 했다! Space로 내린다', 'good'); } : null }); }
  if (F.final) { if (G.gateOpen) add({ k: 'sun', key: 'sun', p: [R.ladder[0], 1.6, R.ladder[1]], r: 0.9, near: 2.6, hold: 0.4, n: '햇빛', e: '밖으로!', use: () => climb(s) }); }
  else if (F.boss && !G.gateOpen) { if (!far(...R.ladder, 2.8)) add({ k: 'up', key: 'up', p: [R.ladder[0], 2.2, R.ladder[1]], r: 0.7, n: `사다리가 높이 걸려 있다. 종 3개를 울리자 (${F.bells.filter((b) => b.on).length}/3)`, g: '' }); }
  else if (!far(...R.ladder, 2.8)) add({ k: 'ladder', key: 'ladder', p: [R.ladder[0], clamp(View.o.y + View.d.y * 1.2, 0.5, 3.2), R.ladder[1]], r: 0.45, near: 1.9, hold: 0.35, n: '사다리', g: '잡고 오르기', e: '바로 오르기', use: () => climb(s) });
  if (F.rest && !far(...R.fire, 12)) {
    if (!far(...R.fire, 3)) add({ k: 'fire', key: 'fire', p: [R.fire[0], 0.75, R.fire[1]], r: 0.55, near: 2.7, pr: bone && !lit ? 0.4 : -0.1, n: '푸른 모닥불', g: bone ? (lit ? '' : '뼈에 푸른 불 붙이기') : '', e: '가방에서 뼈 고르기', use: () => UI.openBag(true) });
    if (!G.pushed && !far(...R.slime, 3)) add(slimeTarget());
    if (!G.pushed && !far(...R.armor, 3)) add({ k: 'armor', key: 'armor', p: [R.armor[0], 1.15, R.armor[1]], r: 0.45, near: 2.1, hold: 0.7, n: '갑옷씨 (치우면 결계가 깨져 용암이 솟는다!)', g: '밀어서 치우기', e: '밀쳐 치우기', use: () => fire('push') });

    if (F.inRest(F.cellAt(s.x, s.z))) for (const o of G.sk.values()) if (o.dead && !far(...R.fire, 5)) add({ k: 'soul', key: 's' + o.id, o, p: soulPos(o), r: 0.4, pr: lit ? 0.5 : 0, n: `${o.name}의 영혼`, g: lit ? '뼈 붙여 되살리기' : bone ? '' : '쓰다듬기' });
    if (lit && freeSlot(s, lit)) add({ k: 'self', key: 'self', p: [s.x, s.y + 0.75, s.z], r: 0.3, pr: 0.3, n: '내 몸', g: '끼우기' });
  }
  return l;
}
function findAim(s, list) { // 시선에 가장 가까운 것 하나
  const V = View, F = G.F, o = Cam.fp ? V.o : cam.position, d = V.d; let b = null, bs = 1e9;
  for (const t of list) { const x = t.p[0] - o.x, y = t.p[1] - o.y, z = t.p[2] - o.z, al = x * d.x + y * d.y + z * d.z; if (al < 0) continue; const pe = Math.sqrt(Math.max(0, x * x + y * y + z * z - al * al)), dx = t.p[0] - V.o.x, dz = t.p[2] - V.o.z, h = Math.hypot(dx, dz), de = Math.hypot(h, t.p[1] - V.o.y); if (de > REACH + t.r * 0.5) continue; const lim = t.r + 0.1 + al * 0.05; if (pe > lim) continue; const sc = pe / lim + de * 0.12 - t.pr; if (sc < bs && (h < 0.8 || F.ray(V.o.x, V.o.z, dx / h, dz / h, h) > h - 0.85)) { bs = sc; b = t; } }
  if (b || !s.arms()) return b; const h = Math.hypot(d.x, d.z); if (h < 0.22) return null; const q = F.hit(s.x, s.z, d.x / h, d.z / h, 1.2); if (!q) return null; q.t = Math.max(0.1, q.t - 0.1); return { k: 'wall', key: 'wall', n: '벽', g: '붙잡고 기어오르기', p: [s.x + (d.x / h) * q.t, clamp(V.o.y + (d.y / h) * q.t, s.y + 0.4, 3.4), s.z + (d.z / h) * q.t], nx: q.nx, nz: q.nz, r: 0.3, quiet: true };
}
function nearUse(s, list) { let b = null, bs = 1e9; for (const t of list) if (t.use && t.near) { const d = dist2(s.x, s.z, t.p[0], t.p[2]); if (d > t.near) continue; const sc = d + Math.abs(angDiff(s.yaw, Math.atan2(t.p[0] - s.x, t.p[2] - s.z))) * 0.3 - (t.k === 'item' ? 0.5 : 0.2); if (sc < bs) { bs = sc; b = t; } } return b; }
function pickUse(s, list) { // E키가 할 일
  const li = HANDS.find((i) => isLit(s.hands[i]) && freeSlot(s, s.hands[i])); if (li) { const it = s.hands[li]; return { k: 'self', key: 'self', hold: 0.25, p: [s.x, s.y + 0.8, s.z], n: itemName(it), e: '내 몸에 끼우기', hand: li, use: () => joinBone(s, s.H[li], s) }; }
  const a = In.aim; if (a && a.use) return a;
  if (s.pig) { const o = G.sk.get(s.pig); if (o) return { k: 'pig', key: 'pig', hold: 0.25, n: o.name, e: '내려놓기', use: () => { s.pig = null; Snd.play('step'); } }; }
  const n = a && !a.quiet && a.k !== 'vine' && a.k !== 'mate' && a.k !== 'mob' ? null : nearUse(s, list); if (n) return n;
  const i = heldSide(s); if (i) return { k: 'stash', key: 'stash' + i, hold: 0, n: itemName(s.hands[i]), e: '가방에 넣기', hand: i, use: () => stash(s, i) }; return null;
}
const heldSide = (s) => (s.hands[s.lastH] ? s.lastH : HANDS.find((i) => s.hands[i]));

// ── 손으로 하는 일들 ──
function openChest(c, H) { if (c.open) return; const mimic = c.mimic; fire('open', c.i); if (mimic && H) { hurt(G.me, 14, G.me.parts[ARM[H.side]] ? [ARM[H.side]] : null, c.x, c.z); UI.toast('앙! 손을 물렸다', 'bad'); Fx.shake = 0.35; } }
function trade(it) { const m = G.F.mole, n = ITEMS[it.k].gold; for (let i = 0; i < (n >= 4 ? 2 : 1); i++) { const k = n >= 4 && !i ? pickFair(RARES) : n === 1 ? pickFair(['milk', 'glue', 'fly', 'wing', 'ice', 'bomb', 'knife', ...TRADE.slice(0, 2)]) : pickFair(TRADE); dropItem(ITEMS[k].grow ? { k, lv: n >= 4 ? 2 : 0 } : { k }, m.x, m.z, m.rot + rnd(-0.6, 0.6), 1.9); } UI.say(G.V.mole.g, pick(['좋은 거래였수!', '손해 보고 파는 거유.', '환불은 없수다.']), 2.5); Snd.play('chest'); }
function buyOre(it) { const m = G.F.mole, gold = worth(it), n = gold >= 4 ? 3 : gold >= 2 ? 2 : 1; for (let i = 0; i < n; i++) dropItem(rollOre(G.floor, gold), G.F.stall[0], G.F.stall[1], m.rot + rnd(-0.5, 0.5), 1.5); UI.say(G.V.mole.g, pick(['장비 위에 얹고 뚝딱하면 끝이유.', '두드릴수록 세지는 법이유.', '별똥별은 높은 층에서만 떨어진다우.']), 2.8); Snd.play('chest'); }
function stash(s, i) { const it = s.hands[i]; if (!it) return; if (Bag.add(it)) { s.hands[i] = null; s.H[i].carry = { it, t: 0.35, from: null }; Snd.play('pop'); } else { Snd.play('no'); UI.toast('가방에 자리가 없다. Tab으로 정리하자', 'bad'); } UI.dirty = true; }
function joinBone(s, H, o) { // 푸른 불이 붙은 뼈를 몸이나 친구에게 끼운다
  const it = s.hands[H.side], p = it && freeSlot(o, it); if (!p) return false; s.hands[H.side] = null; const q = { ...it }; delete q.lit; fire('att', o.id, p, pk(q)); if (!mine(o)) o.parts[p] = { hp: 10, o: q.o, s: q.s }; UI.toast(o === s ? `${josa(PNAME[p], '이', '가')} 철컥 붙었다!` : `${o.name}에게 ${josa(PNAME[p], '을', '를')} 붙였다!`, 'good'); UI.dirty = true; return true;
}
function flight(v, side) { // 던진 물건이 떨어질 자리를 미리 계산한다
  const s = G.me, F = G.F, p = at((side === 'L' ? -1 : 1) * 0.25, -0.15, 0.4), a = { x: p.x, y: p.y, z: p.z }, u = new V3().copy(View.d).multiplyScalar(v); u.y += 1.2 + v * 0.12; u.x += s.vx * 0.6; u.z += s.vz * 0.6; const G0 = 14, q = { x: p.x, z: p.z }; let y = p.y, T = 0, hit = null;
  while (T < 2.2) { T += 0.02; u.y -= G0 * 0.02; q.x += u.x * 0.02; q.z += u.z * 0.02; y += u.y * 0.02; if (y > WALLH - 0.3 && u.y > 0) u.y *= -0.3; if (F.collide(q, 0.2)) { u.x *= -0.25; u.z *= -0.25; } if (!hit) for (const m of G.mobs) if (foeOk(m) && dist2(m.x, m.z, q.x, q.z) < 0.65 && y < 1.9) { hit = { m, T, x: u.x, z: u.z }; u.x *= -0.2; u.z *= -0.2; } if (y <= 0.35) break; }
  return { x: r2(q.x), z: r2(q.z), x0: r2(a.x), y0: r2(a.y), z0: r2(a.z), T: r2(T), hit };
}
function throwHeld(pow) {
  const s = G.me, i = heldSide(s); if (!i || !s.up) return; const it = s.hands[i], H = s.H[i]; s.hands[i] = null; H.sw = 0; UI.dirty = true; Snd.play('swing'); if (it.k === 'bomb' && pow > 0.15) return throwBomb(H, 3 + pow * 7); if (it.k === 'cob') return throwCob(H, 3 + pow * 7); const f = flight(1.2 + pow * 9.5, i); delete it.lit;
  fire('drop', `${s.id}.${G.floor}.${G.did++}`, pk(it), f.x0, f.z0, f.x, f.z, f.y0, r2((14 * f.T * f.T) / 8), r2(1 / Math.max(0.2, f.T))); if (f.hit && pow > 0.25) { const d = ITEMS[it.k], n = Math.hypot(f.hit.x, f.hit.z) || 1; G.delay.push([f.hit.T, () => f.hit.m.hp > 0 && fire('hm', f.hit.m.i, r2((d.dmg || 5) * (0.7 + pow * 0.7) * (1 + UP.dmg * (it.up || 0))), r2((f.hit.x / n) * 0.7), r2((f.hit.z / n) * 0.7), 0, it.k === 'hammer' ? 1 : 0)]); }
}
function throwBomb(H, v = 6) { const f = flight(v, H.side); H.sw = 0; fire('bomb', f.x, f.z, f.x0, f.y0, f.z0, f.T); }
function throwCob(H, v = 8) { const f = flight(v, H.side); H.sw = 0; Snd.play('swing'); fire('web', f.x, f.z, f.x0, f.y0, f.z0, f.T); }

// ── 몬스터 붙잡기: 꾹 누르는 동안 들고 있다가 떼면 보는 쪽으로 던진다. 오래 들면 버둥거리다 물고 빠져나간다 ──
const HELD_SCALE = 0.7;
function heldAt(s, m) { // 들려 있는 몬스터의 몸통 가운데가 놓일 자리
  if (s === G.me) { const l = HANDS.map((i) => s.H[i]).filter((h) => h.grip && h.grip.m === m); if (l.length) { const p = l[0].p.clone(); if (l[1]) p.lerp(l[1].p, 0.5); return p.addScaledVector(View.d, l[1] ? 0.4 : 0.22); } }
  else if (s.rh) { const h = HANDS.map((i) => s.rh[i]).find((q) => q.on); if (h) return h.p.clone().add(new V3(Math.sin(s.yaw) * 0.22, 0, Math.cos(s.yaw) * 0.22)); }
  return new V3(s.x + Math.sin(s.yaw) * 0.75, s.y + 1, s.z + Math.cos(s.yaw) * 0.75);
}
function throwMob(s, H) {
  const m = H.grip.m, v = TOSS.v * (H.grip.two ? 0.82 : 1), p = heldAt(s, m), u = new V3().copy(View.d).multiplyScalar(v); u.y += 1.4 + v * 0.1; u.x += s.vx * 0.6; u.z += s.vz * 0.6; H.grip = null; H.sw = 0; H.tip = null; fire('toss', m.i, r2(p.x), r2(p.y), r2(p.z), r2(u.x), r2(u.y), r2(u.z)); // 날아가고 부딪히는 것은 mobs.js의 flyMob
}
function tearLoot(s, H, b) { // 길막이를 손으로 끝까지 뜯어내면 가끔 재료가 손에 남는다
  if (Math.random() > DROP.tear) { H.mode = 'done'; return; } const it = { k: G.F.theme.block === 'vine' ? 'whip' : 'cob' }; if (!s.hands[H.side]) s.hands[H.side] = it; else if (!Bag.add(it)) dropItem(it, s.x, s.z, s.yaw); H.mode = 'done'; UI.dirty = true; UI.got(it); UI.toast(it.k === 'whip' ? '덩굴 채찍을 얻었다! 휘두르면 멀리서 몬스터를 끌어온다' : '거미줄 뭉치를 얻었다! 짧게 눌러 던지면 몬스터가 묶인다', 'good');
}

// ── 닿아서 치기: 저절로 휘둘러 주지 않는다. 내민 손과 무기가 빠르게 움직이다 닿으면 그 빠르기만큼 아프다 ──
// 화면을 휙 돌려 쓸어 치거나, 클릭을 반복해 내밀었다 뺐다 찌른다. 두 손이 따로 움직인다
// 한 번 닿으면 거기서 끝이다. 손이 튕겨 돌아오고, 뗀 다음 다시 뻗거나 휘둘러야 또 아프다. 대고 비비는 것은 아무 소용이 없다
function jab(s, H) { if (!H.sip && !H.grip) H.q = true; }
function thrust(s, H) { H.q = false; H.touch.clear(); H.pd = false; H.rec = 0; const cd = weapon(s, H.side).cd; H.jab = Math.max(STRIKE.jab, cd * STRIKE.lag); H.rdy = G.time + cd; s.atkN++; // 빗나가도 공격 속도만큼은 기다린다
  s.atkS = H.side; s.yaw = Cam.yaw + Math.PI; Snd.play('swing', 0.8); }
// 화면에 그려진 무기의 방향: 세워 든 자세(aim 0)에서 앞으로 뻗은 자세(aim 1)까지. models.js의 ArmRig와 같은 셈이다
function bladeDir(H, k) {
  if (!k || isBig(k)) return H.d.clone(); const x = new V3().crossVectors(H.up || View.u, H.d); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const t = lerp(HOLD.tilt, Math.PI / 2, H.aim || 0); return new V3().crossVectors(H.d, x).multiplyScalar(Math.cos(t)).addScaledVector(H.d, Math.sin(t));
}
function contact(s, H, dt, live) {
  const V = View, w = weapon(s, H.side), len = w.k ? heldLen(w.k, H.aim || 0) : 0.1, old = H.tip, a = H.p.clone(), b = H.p.clone().addScaledVector(bladeDir(H, w.k), len); H.tip = { a, b, o: V.o.clone(), F: G.F }; if (!old || old.F !== G.F || dt <= 0) { H.tv = 0; return; }
  const mv = V.o.clone().sub(old.o), a0 = old.a.clone().add(mv), b0 = old.b.clone().add(mv), turn = Math.hypot(V.wx, V.wy); H.tv = Math.max(b.distanceTo(b0) / dt, (H.tv || 0) * Math.exp(-dt * 12)); if (!live) return; // 걷는 빠르기는 뺀다
  const raw = Math.min(H.tv / STRIKE.v, turn > 1.2 ? STRIKE.max : 1), pow = H.jab > 0 && raw >= STRIKE.min ? Math.max(1, raw) : raw, big = s.giant > 0 ? 2 : 1, fast = pow >= STRIKE.min, now = G.time, T = H.touch; let n = 0; if (fast) { H.wnd = 0.08; H.ch = clamp(pow / STRIKE.max, 0, 1); }
  const back = () => { H.rdy = Math.max(H.rdy, now + w.cd - 0.15); if (turn < STRIKE.spin) { H.rec = STRIKE.rec; H.jab = 0; H.v.multiplyScalar(0.15).addScaledVector(V.d, -1.5 * Math.min(pow, 1)).addScaledVector(V.u, rnd(-1, 1.5)); } else H.v.addScaledVector(V.d, -2 * pow); };
  if (fast && turn > 4 && !(H.sn > now)) { H.sn = now + 0.35; s.atkN++; s.atkS = H.side; Snd.play('swing'); } if (fast && pow > 0.7) { G.V.junk.punch(b, V.d, pow); Fx.one(b.x, b.y, b.z, '#ffffff', 0, 0, 0, 0.13, 0.04, 0); } if (fast && w.pull) for (let i = 0; i < 2; i++) { const q = rnd(len); Fx.one(a.x + H.d.x * q, a.y + H.d.y * q, a.z + H.d.z * q, pick(['#6fbf4d', '#58a645']), 0, 0, 0, 0.16, 0.06, 0); }
  for (const m of G.mobs) if (foeOk(m)) {
    const D = MOBS[m.type], dx = m.x - s.x, dz = m.z - s.z, d = Math.hypot(dx, dz) || 1, y0 = (m.yy || 0) + (D.lo || 0) - STRIKE.fat, y1 = (m.yy || 0) + mobTop(m) + STRIKE.fat; if (d > w.reach + 0.4 + D.r) { if (now > (T.get(m)?.t || 0) + w.cd * 0.7) T.delete(m); continue; } let on = false;
    for (let k = 1; k <= 3 && !on; k++) for (let q = 0; q <= 1.001 && !on; q += 0.25) { const f = k / 3, x = lerp(lerp(a0.x, b0.x, q), lerp(a.x, b.x, q), f), y = lerp(lerp(a0.y, b0.y, q), lerp(a.y, b.y, q), f), z = lerp(lerp(a0.z, b0.z, q), lerp(a.z, b.z, q), f); on = dist2(x, z, m.x, m.z) < D.r + STRIKE.fat && y > y0 && y < y1; }
    const q = T.get(m); if (!on) { if (q && (q.off += dt) > STRIKE.gap && now > q.t + w.cd * 0.7) T.delete(m); continue; } if (q) { q.off = 0; continue; } if (!fast) { if (!(H.jab > 0)) T.set(m, { off: 0, t: 0 }); continue; } // 붙어 있는 동안은 아프지 않다. 천천히 갖다 댄 것도 붙은 것으로 친다
    if (G.F.ray(s.x, s.z, dx / d, dz / d, d) < d - 0.3 - D.r) continue; T.set(m, { off: 0, t: now }); H.hit = true; n++; const c = 0.55 * (w.kb || 1) * pow, side = clamp(V.wx / 6, -1, 1) * 0.7; let kx = (dx / d + V.r.x * side) * c, kz = (dz / d + V.r.z * side) * c; if (w.pull) { const p = Math.min(w.pull, d - 1); kx = (-dx / d) * p; kz = (-dz / d) * p; }
    fire('hm', m.i, r2(w.dmg * pow * big), r2(kx), r2(kz), w.stun && pow >= 1 ? w.stun : 0, w.k === 'hammer' ? 1 : 0); Fx.shake = Math.max(Fx.shake, 0.08 * pow);
  }
  if (!n && fast && !H.pd) for (const m of G.mobs) if (bodyOk(m)) { const D = MOBS[m.type], y = bodyY(m); if (Math.min(Math.hypot(b.x - m.x, b.y - y, b.z - m.z), Math.hypot((a.x + b.x) / 2 - m.x, (a.y + b.y) / 2 - y, (a.z + b.z) / 2 - m.z)) > D.r + 0.2) continue; const v = 5.5 * pow * bodyMass(m); launch(m, m.x, (m.yy || 0) + D.mid, m.z, V.d.x * v, 2 + pow, V.d.z * v, ''); m.tum = m.tum || 1.5; m.flash = 0.6; Snd.play('hit', 0.7); Fx.burst(b.x, b.y, b.z, '#fff', 6, 3); H.pd = true; n = 1; break; } // 시체를 치면 나동그라진다
  if (n) back(); else if (fast && !H.pd && (H.jab > 0 || H.mode === 'hit') && strikeProps(s, { ...w, reach: Math.hypot(b.x - s.x, b.z - s.z) + 0.2 }, flat(0, V.d.x, V.d.z), flat(1, V.d.x, V.d.z), pow * big)) { H.pd = true; back(); Fx.shake = Math.max(Fx.shake, 0.09); }
}
function useHeld(s, H) { const it = s.hands[H.side]; if (it.k === 'bomb') { s.hands[H.side] = null; throwBomb(H); } else if (it.k === 'cob') { s.hands[H.side] = null; throwCob(H); } else H.sip = { it, t: 0, T: ITEMS[it.k].use || 1, eat: true }; UI.dirty = true; }
function fixHands(s) { // 팔이 없어진 손의 물건을 옮긴다. 두 팔이 다 없으면 입에 문다
  for (const i of HANDS) { const it = s.hands[i], j = i === 'L' ? 'R' : 'L'; if (!it || s.parts[ARM[i]] || (i === 'L' && !s.arms())) continue; if ((s.parts[ARM[j]] || (!s.arms() && j === 'L')) && !s.hands[j]) { s.hands[j] = it; s.hands[i] = null; } else { s.hands[i] = null; if (!Bag.add(it)) dropItem(it, s.x, s.z); } UI.dirty = true; }
}

// ── 누르고 떼기 ──
function foeAhead(s) { const fx = -Math.sin(Cam.yaw), fz = -Math.cos(Cam.yaw); return G.mobs.some((m) => { if (!foeOk(m) || m.st === ST.hide) return false; const x = m.x - s.x, z = m.z - s.z, d = Math.hypot(x, z); return d < 2.8 && (d < 0.9 || (x * fx + z * fz) / d > 0.62); }); }
function wants(a, it) { if (!a.k) return false; if (isBone(it)) return (a.k === 'fire' && !isLit(it)) || (isLit(it) && ((a.k === 'self' && freeSlot(G.me, it)) || ((a.k === 'soul' || a.k === 'mate') && freeSlot(a.o, it)))); return (ITEMS[it.k].t === 't' && a.k === 'mole') || (a.k === 'ore' && worth(it) > 0); }
// 물건을 든 손으로도 꾹 누르면 잡을 수 있는 것들. 짧게 누르면 든 것을 쓴다
const GRIPS = new Set(['door', 'lift', 'chest', 'bell', 'armor', 'slime', 'ladder', 'wall', 'mate', 'soul']);
const canGrip = (a, it) => !!a && !!a.g && (!it || wants(a, it) || GRIPS.has(a.k));
function useNow(s, H) { const it = s.hands[H.side]; if (!it || isWeap(it)) { s.yaw = Cam.yaw + Math.PI; attack(s, H.side); } else if (ITEMS[it.k].t === 'u') useHeld(s, H); else UI.toast({ c: 'E로 가방에 넣으면 효과가 난다. 두더지 좌판에서 강화 재료로 바꿀 수도 있다', m: '가방(Tab)에서 무기나 부적 위에 끌어다 놓으면 강화된다' }[ITEMS[it.k].t] || '보물상에게 손으로 건네 보자'); }
function press(s, i) {
  const a = In.aim, other = (q) => (q === 'L' ? 'R' : 'L'); let j = i; if (!s.arms()) j = 'L'; else if (!s.parts[ARM[i]]) j = other(i); if (a && a.k === 'item' && s.hands[j] && s.parts[ARM[other(j)]] && !s.hands[other(j)]) j = other(j); // 든 손으로 바닥 물건을 누르면 빈손이 대신 집는다
  const H = s.H[j]; In.map[i] = H; if (H.press) return; Object.assign(H, { press: true, t: 0, rt: 0, tg: null, grip: null, hit: false, mode: 'idle' }); s.lastH = j; if (H.sip) { H.mode = 'done'; return; }
  const it = s.hands[j], foe = foeAhead(s), hit = () => { H.mode = 'hit'; jab(s, H); }; // 누른 쪽 손이 직접 나간다. 한 손에 칼이 있어도 빈손은 빈손대로 친다
  if (it) { if (wants(a || {}, it) || (canGrip(a, it) && !(foe && isWeap(it)))) { H.mode = 'reach'; return; } if (isWeap(it)) return hit(); H.mode = 'done'; return useNow(s, H); }
  if (a && a.g && (a.k === 'mob' || (a.k === 'vine' && !foe))) { H.mode = 'reach'; return; } // 빈손: 꾹 누르면 잡거나 뜯고, 짧게 누르면 친다
  if (foe) return hit(); H.mode = 'reach';
}
function release(s, i) { const H = In.map[i]; In.map[i] = null; if (!H || !H.press) return; if (s.up) { if (H.mode === 'reach' && !H.hit && H.t < 0.3) useNow(s, H); if (H.grip && H.grip.k === 'mob') throwMob(s, H); } drop1(s, H); H.press = false; H.mode = 'idle'; }
function drop1(s, H) { const g = H.grip; H.grip = null; H.tg = null; if (!g) return; if (g.k === 'mate') s.tow = null; if (g.k === 'bell') Object.assign(G.V.bells[g.a.b.i], { px: 0, pz: 0, sw: 0.8 }); if (g.k === 'slime') G.V.slimePull = null; if (g.k === 'mob' && g.m.held === s.id) fire('toss', g.m.i, r2(H.p.x), r2(H.p.y), r2(H.p.z), r2(View.d.x * 1.5), 0.5, r2(View.d.z * 1.5)); }
function letGo(s) { for (const i of HANDS) { const H = s.H[i]; drop1(s, H); if (H.press) H.mode = 'done'; } s.cling = null; s.tow = null; }

// 큰 몬스터는 두 손으로 함께 잡아야 들린다. 먼저 뻗은 손은 다른 손을 기다린다
function bothOn(s, H, m) {
  if (!bigMob(m)) return true; const o = s.H[H.side === 'L' ? 'R' : 'L']; H.hit = true; if (o.press && o.mode === 'reach' && o.tg?.m === m) return true; In.tip = s.arms() < 2 ? '팔이 하나라 들 수 없다' : s.hands[o.side] ? '두 손을 비우고 함께 잡자' : '한 손으로는 못 든다. 다른 손도 꾹 눌러 함께 잡자'; return false;
}
function startGrip(s, H, a) {
  if (a.k === 'mob' && !bothOn(s, H, a.m)) return; H.hit = true; H.rt = 0; H.grip = null; const it = s.hands[H.side]; Snd.play('step', 0.8);
  if (a.k === 'item') { if (!G.items.has(a.w.id)) return; fire('take', a.w.id); s.hands[H.side] = a.w.it; H.mode = 'done'; Snd.play('pop'); UI.dirty = true; if (!G.hint1) { G.hint1 = 1; UI.toast('E 가방에 넣기 · Q 던지기 (꾹 누르면 멀리)'); } return; }
  if (a.k === 'mob') { const m = a.m; fire('grab', m.i); if (m.held !== s.id) { H.mode = 'done'; return; } const two = bigMob(m), hold = (h) => { h.hit = true; h.grip = { k: 'mob', a, m, two, p: v3(a.p), p0: v3(a.p), t: 0 }; }; hold(H); if (two) hold(s.H[H.side === 'L' ? 'R' : 'L']); if (!G.hint2) { G.hint2 = 1; UI.toast('잡았다! 떼면 보는 쪽으로 던진다. 용암에 던지면 한 방이다', 'good'); } return; }
  if (a.k === 'soul' || a.k === 'self' || (a.k === 'mate' && isLit(it) && freeSlot(a.o, it))) { if (it && joinBone(s, H, a.k === 'self' ? s : a.o)) { H.mode = 'done'; return; } if (a.k === 'soul') { UI.say({ position: v3(soulPos(a.o)).add(new V3(0, -1.6, 0)) }, pick(['뼈 하나만...', '간지러워', '나 여기 있어!']), 2); H.mode = 'done'; } return; }

  if (it && a.k !== 'wall' && wants(a, it) && (a.k === 'mole' || a.k === 'ore')) { s.hands[H.side] = null; H.mode = 'done'; UI.dirty = true; return a.k === 'ore' ? buyOre(it) : trade(it); }
  const g = (H.grip = { k: a.k, a, p: v3(a.p), p0: v3(a.p), d: Math.max(0.5, View.o.distanceTo(v3(a.p))), base: v3(a.p) }); if (a.k === 'door') { if (a.rho > LEAF.L - 0.45 && Math.abs(a.q.a[0] - a.q.a[1]) < 0.4) for (let j = 0; j < 2; j++) { const p = G.F.leaf(a.q, j).p; if (((p[0] - a.q.x) * View.r.x + (p[1] - a.q.z) * View.r.z) * H.sd > 0.5) a = g.a = { ...a, j, rho: LEAF.L - 0.35 }; } const f = G.F.leaf(a.q, a.j), n = Math.sign(View.r.x * f.e[0] + View.r.z * f.e[1]) || 1; g.rho = clamp(a.rho + n * (H.side === 'L' ? -0.14 : 0.14), 0.2, LEAF.L - 0.05); a.q.auto = null; } if (a.k === 'lift') { const c = a.q.d % 2 ? 'z' : 'x', n = Math.sign(View.r[c]) * (H.side === 'L' ? -0.26 : 0.26), w = clamp(g.p[c] + n, a.q[c] - 1.9, a.q[c] + 1.9); g.p[c] = g.p0[c] = g.base[c] = w; } // 두 손이 나란히 놓이게
  if (a.k === 'wall' || a.k === 'ladder') { const other = s.H[H.side === 'L' ? 'R' : 'L']; if (s.cling && other.grip && a.p[1] > other.grip.p.y - 0.05) { s.pull = 0.34; Snd.play('jump', 0.5); } if (!s.cling) { s.vy = 0; s.vx *= 0.2; s.vz *= 0.2; } s.cling = a.k === 'wall' ? { k: 'wall', nx: a.nx, nz: a.nz } : { k: 'ladder', nx: 0, nz: 1 }; }
  if (a.k === 'mate') { s.tow = a.o.id; if (a.o.bot && Math.random() < 0.6) UI.say(a.o, pick(['어어? 어디 가?', '손 놓지 마!', '팔 빠진다!']), 2); }
  if (a.k === 'armor' && !G.shoveSaid) { G.shoveSaid = 1; UI.say(G.V.helm, '어어? 밀지 마요! 뒤에 용암 있어요!', 2); } if (a.k === 'slime') { g.st = 0; Snd.play('squish'); G.V.slime.poke(); } if (a.k === 'mole') UI.say(G.V.mole.g, '악수는 공짜유.', 2);
}
// 잡은 팔이 제 길이보다 늘어나면 몸을 되당긴다. 늘어날수록 저항이 세지고, 그래도 버티면 팔뼈가 뜯어져 그 자리에 떨어진다
function strainArm(s, H, dt) {
  const g = H.grip; if (!g || g.k === 'mob' || g.k === 'wall' || g.k === 'ladder' || dt <= 0) return; const dx = g.p.x - s.x, dz = g.p.z - s.z, h = Math.hypot(dx, dz) || 1, L = g.p.distanceTo(View.o); if (g.rest === undefined) { g.rest = clamp(L, 1.4, REACH + 0.2) + STRETCH.slack; g.str = 0; } const e = L - g.rest;
  if (e <= 0) { g.str = Math.max(0, g.str - dt * 1.5); return; } const f = STRETCH.pull * e * (1 + e * 1.5) * dt; s.vx += (dx / h) * f; s.vz += (dz / h) * f;
  if (e > STRETCH.safe) g.str += (e - STRETCH.safe) * STRETCH.rate * (g.k === 'vine' ? 0.4 : 1) * dt; else g.str = Math.max(0, g.str - dt * 0.6); const k = Math.max(g.str, e / STRETCH.snap); if (k > 0.35) { H.v.add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(k * 0.9)); if (e > STRETCH.safe) In.tip = `팔이 빠지려고 한다! 다가가거나 놓자 ${Math.min(99, Math.round(k * 100))}%`; if (Math.random() < dt * 7 * k) Snd.play('step', 0.7); }
  if (g.str >= 1 || e > STRETCH.snap) ripArm(s, H, g.p.clone());
}
function ripArm(s, H, at) {
  const p = ARM[H.side]; drop1(s, H); H.mode = 'done'; if (!s.parts[p] || !holds(s, p)) return UI.toast('손이 미끄러졌다'); const it = boneOf(s, p), held = s.hands[H.side], x = lerp(at.x, s.x, 0.35), z = lerp(at.z, s.z, 0.35); if (held) { s.hands[H.side] = null; dropItem(held, s.x, s.z, s.yaw); }
  delete s.parts[p]; G.stats.lost++; fire('drop', `${s.id}.${G.floor}.${G.did++}`, pk(it), r2(lerp(at.x, s.x, 0.15)), r2(lerp(at.z, s.z, 0.15)), r2(x), r2(z)); Snd.play('break'); Fx.burst(at.x, at.y, at.z, BONE, 16, 3.5); Fx.shake = Math.max(Fx.shake, 0.3); s.rig.jolt(rnd(-4, 4), -4); UI.toast(`${josa(PNAME[p], '이', '가')} 뜯어졌다! 주워서 휴식터에서 끼우자`, 'bad'); UI.dirty = true;
}
function stepGrip(s, H, dt) {
  const g = H.grip, a = g.a, V = G.V, F = G.F, D = at(0, 0, g.d), done = (m = 'done') => { drop1(s, H); H.mode = m; }; if (g.p.distanceTo(View.o) > REACH + 2.5) return done();
  switch (g.k) {
    case 'mob': { // 오래 들고 있을수록 심하게 버둥거린다
      const m = g.m, D2 = MOBS[m.type]; if (m.held !== s.id || (m.hp <= 0 && !m.corpse)) { H.grip = null; H.mode = 'done'; return; } g.t += dt; if (m.corpse) g.t = 0; const q = g.t / D2.grip, j = 0.015 + q * q * 0.06; g.p.copy(at(H.sd * (g.two ? 0.4 : 0.36) + Math.sin(g.t * 31) * j, (g.two ? -0.24 : -0.3) + Math.sin(g.t * 23) * j, g.two ? 0.95 : 0.85)); if (!m.corpse && Math.random() < dt * 5) m.rig?.eyes.kick(rnd(-9, 9), rnd(-9, 9)); In.tip = q > 0.6 ? '빠져나가려고 한다! 지금 던지자!' : '놓으면 던진다. 다른 몬스터나 용암을 겨누자';
      if (q >= 1) { done(); hurt(s, D2.dmg * 0.5, s.parts[ARM[H.side]] ? [ARM[H.side]] : null, m.x, m.z); Snd.play('hurt'); UI.toast(`${josa(D2.n, '이', '가')} 손을 물고 빠져나갔다`, 'bad'); } break; }
    case 'chest': { const c = a.c; if (c.open) return done(); c.grab = 0.1; c.lift = Math.min(clamp((D.y - g.p0.y) / 0.42, 0, 1), (c.lift || 0) + dt * 3.2); g.p.copy(v3(lidEdge(c))); In.tip = '마우스를 위로 올려 뚜껑을 들자'; if (c.lift > 0.86) { H.v.set(0, 3, 0); done(); openChest(c, H); } break; }
    case 'bell': { const x = D.x - g.p0.x, z = D.z - g.p0.z, l = Math.hypot(x, z, D.y - g.p0.y), k = Math.min(1, 0.55 / (l || 1)), B = V.bells[a.b.i]; B.px = x * k; B.pz = z * k; g.p.set(g.p0.x + x * k, g.p0.y - 0.1, g.p0.z + z * k); In.tip = '잡은 채로 마우스를 크게 흔들자'; if (a.b.on) return done(); if (l > 0.42) { fire('bell', a.b.i); done(); B.sw = 3; } break; }
    case 'armor': { if (G.pushed) return done(); const x = F.restPos.armor[0] - s.x, z = F.restPos.armor[1] - s.z, l = Math.hypot(x, z) || 1; G.shove = (G.shove || 0) + dt * (0.3 + (In.z > 0.2 ? 0.95 : 0)); G.shoveT = 0.2; G.shoveD = [x / l, z / l]; g.p.set(F.restPos.armor[0] - (x / l) * 0.3 + (x / l) * G.shove * 0.3 + (z / l) * H.sd * -0.16, 1.2, F.restPos.armor[1] - (z / l) * 0.3 + (z / l) * G.shove * 0.3 + (x / l) * H.sd * 0.16); In.tip = '앞으로 걸으며 밀자. 두 손이면 더 빠르다'; if (G.shove >= 1) { done(); fire('push'); } break; }
    case 'door': { // 손은 문짝에 붙어 있고, 손이 가려는 곳으로 문짝을 끈다. 앞으로 걸으면 밀리고 뒤로 걸으면 당겨진다
      const q = a.q, j = a.j; if (q.open) return done(); const df = clamp(F.leafAngle(q, j, D.x, D.z) - q.a[j], -0.8, 0.8), lev = 0.25 + 0.75 * (g.rho / LEAF.L); if (dt > 0) { q.w[j] = (q.w[j] + df * LEAF.hand * lev * dt) * Math.exp(-dt * LEAF.damp); F.own(q); q.auto = null; } const f = F.leaf(q, j); g.p.set(f.p[0] + f.e[0] * g.rho, g.p0.y, f.p[1] + f.e[1] * g.rho); if (D.distanceTo(g.p) > 1.5) return done(); In.tip = '잡은 채 앞으로 가면 밀리고, 뒤로 가면 당겨진다'; break; }
    case 'lift': { const q = a.q, t = clamp((D.y - g.p0.y) / GATE.rise, 0, 1); if (q.open) return done(); q.grab = 0.15; q.o = t > q.o ? Math.min(t, q.o + dt * GATE.lift) : Math.max(t, q.o - dt * 1.5); g.p.set(g.p0.x, 0.95 + q.o * GATE.rise, g.p0.z); In.tip = `잡은 채로 위를 올려다보며 들자. 두 손이면 더 빠르다 ${Math.round(q.o * 100)}%`; if (Math.random() < dt * 8 * q.o) Fx.one(q.x + rnd(-0.3, 0.3), 3, q.z + rnd(-0.3, 0.3), '#8a7a78', 0, -0.5, 0, 0.6, 0.06, 6); if (q.o > 0.93) { H.v.set(0, 3, 0); done(); fire('door', q.i); } break; }
    case 'vine': { const b = a.b; if (b.hp <= 0) return done(); const pull = D.distanceTo(g.base); g.p.copy(g.p0).lerp(D, Math.min(0.5, 0.25 / (pull || 1))); V.blocks[b.i].userData.sh = Math.min(1, pull * 1.4); const link = G.time - (s.ripT ?? -9) < RIP.gap; In.tip = link && s.ripN > 0 ? `북! 북! 연속 ${s.ripN + 1}번 (멈추지 말자)` : '마우스를 흔들거나 뒤로 물러나 뜯어내자. 쉬지 않고 뜯으면 점점 세진다';
      if (pull > 0.42) { s.ripN = link ? s.ripN + 1 : 0; s.ripT = G.time; const low = b.low; fire('hb', b.i, Math.min(RIP.max, RIP.dmg + s.ripN * RIP.step)); g.base.copy(D); H.v.addScaledVector(View.d, -3); Fx.shake = Math.max(Fx.shake, 0.05 + Math.min(0.12, s.ripN * 0.03)); const vine = F.theme.block === 'vine'; for (let i = 0; i < 6 + s.ripN * 2; i++) Fx.one(g.p.x, g.p.y, g.p.z, pick(vine ? ['#6fbf4d', '#58a645', '#8fd36b'] : ['#fffaf5', '#e8dff0']), -View.d.x * rnd(1, 4) + rnd(-1.5, 1.5), rnd(0.5, 3.5), -View.d.z * rnd(1, 4) + rnd(-1.5, 1.5), rnd(0.4, 0.8), rnd(0.05, 0.13), 9); if (b.hp <= 0) { done(); tearLoot(s, H, b); nice('rip'); } else if (b.low && !low) { done(); nice('rip'); } } break; }
    case 'slime': {
      if (G.pushed || slimeLeft() <= 0 || !shapeNow()) return done(); const off = D.clone().sub(g.p0), st = clamp(off.length() * 1.1, 0, 1.6), K = (G.knead = G.knead || { p: 0, q: 1, n: 0 }); K.p += Math.min(Math.abs(st - g.st), dt * 3.2) * 0.17; g.st = st; g.p.copy(g.p0).add(off); V.slimePull = off.multiplyScalar(0.9); In.tip = `당겼다 놓았다 주무르자 ${Math.min(99, Math.round(K.p * 100))}%${st > 0.85 ? ' (너무 당기면 찢어진다!)' : ''}`; if (K.p > (K.n + 1) * 0.2) { K.n++; Snd.play('squish'); V.slime.poke(); }
      if (st > 1.2) { K.q = Math.max(0.5, K.q - 0.17); UI.say(V.slime.g, '아야! 찢어져!', 1.8); Snd.play('no'); return done(); }
      if (K.p >= 1) { const it = { k: shapeNow(), s: 1, hp: r2(K.q), o: 0 }; G.knead = null; G.shape = null; drop1(s, H); H.mode = 'done'; fire('slm'); if (!s.hands[H.side]) s.hands[H.side] = it; else if (!Bag.add(it)) dropItem(it, s.x, s.z, s.yaw); UI.dirty = true; Fx.burst(g.p.x, g.p.y, g.p.z, '#7fe36b', 16, 3); UI.toast(`${itemName(it)} 뽁! 푸른 불에 달궈서 끼우자`, 'good'); } break; }
    case 'fire': { const it = s.hands[H.side]; if (!isBone(it)) return done(); g.h = (g.h || 0) + dt / 0.8; g.p.set(F.restPos.fire[0], 0.85 + Math.sin(G.time * 9) * 0.04, F.restPos.fire[1]); In.tip = '뼈를 달구는 중...'; if (Math.random() < dt * 40) Fx.one(g.p.x + rnd(-0.15, 0.15), 0.9, g.p.z + rnd(-0.15, 0.15), pick(['#4fd6ff', '#e6fbff']), 0, rnd(1, 2.4), 0, 0.6, 0.07, -1); if (g.h >= 1) { it.lit = G.time + 30; done(); Snd.play('magic'); Fx.magic(...F.restPos.fire); UI.toast(freeSlot(s, it) ? '푸른 불이 붙었다! E로 내 몸에 끼우거나 친구에게 가져다 대자' : '푸른 불이 붙었다! 친구나 영혼에게 가져다 대자', 'good'); } break; }
    case 'mate': { const o = a.o; if (!o.up || dist2(o.x, o.z, s.x, s.z) > 3.4) return done(); g.p.set(o.x, o.y + o.by * 0.67, o.z); g.cd = (g.cd || 0) - dt; const q = D.clone().sub(g.base), l = Math.hypot(q.x, q.z, q.y); if (l > CARRY.shake && g.cd <= 0) { g.cd = CARRY.every; g.n = (g.n || 0) + 1; const h = Math.hypot(q.x, q.z) || 1; fire('shake', o.id, r2(q.x / h), r2(q.z / h)); g.base.copy(D); if (g.n === 6 && o.bot) UI.say(o, '그만! 뼈 순서 섞인다!', 2); } else if (g.cd <= 0) g.base.lerp(D, Math.min(1, dt * 2)); In.tip = '걸으면 끌려온다. 마우스를 흔들면 덜그럭덜그럭 흔든다'; break; }
    case 'mole': case 'soul': g.p.copy(g.p0).add(new V3(0, Math.sin(G.time * 14) * 0.08, 0)); break;
    case 'wall': case 'ladder': In.tip = g.k === 'wall' ? 'WASD로 기어오르기, Space로 뛰기' : 'W로 오르기. 두 손을 번갈아 잡으면 빠르다'; break;
  }
}

// ── 매달리기: 잡은 동안 떨어지지 않는다. 벽은 지구력을 쓴다 ──
function stepCling(s, dt) {
  const hs = HANDS.map((i) => s.H[i]).filter((H) => H.grip && (H.grip.k === 'wall' || H.grip.k === 'ladder')); if (!hs.length || !s.cling) { s.cling = null; return false; } const C = s.cling, lad = C.k === 'ladder', fx = -C.nx, fz = -C.nz, F = G.F;
  if (In.jump) { In.jump = false; letGo(s); s.vy = 5.2; s.vx = C.nx * 2.6 - Math.sin(Cam.yaw) * 2.6; s.vz = C.nz * 2.6 - Math.cos(Cam.yaw) * 2.6; G.stam -= 8; Snd.play('jump'); return false; }
  const mv = Math.hypot(In.x, In.z) > 0.1; if (!lad && s.y > 0.02 && s.wing <= 0) { G.stam -= dt * (mv ? 12 : 6) * (hs.length === 1 ? 1.25 : 1) * (F.theme.slip ? 1.7 : 1); if (G.stam <= 0) { G.stam = 0; G.tired = true; letGo(s); UI.toast('손에 힘이 빠졌다!', 'bad'); return false; } } else if (!mv) G.stam = Math.min(100, G.stam + dt * 14);
  s.pull = Math.max(0, (s.pull || 0) - dt * 1.7); const up = In.z * (lad ? 2 : 1.6) * (hs.length === 2 ? 1.2 : 1) + (s.pull > 0 ? 1.9 : 0), sd = lad ? 0 : In.x * 1.8; s.vy = 0; s.y = clamp(s.y + up * dt, 0, 1.8); const q = lad ? null : F.hit(s.x, s.z, fx, fz, 1.3); if (!lad && !q) { letGo(s); return false; }
  if (lad) { const [lx, lz] = F.restPos.ladder; s.x = lerp(s.x, lx, 1 - Math.exp(-dt * 9)); s.z = lerp(s.z, lz + 0.48, 1 - Math.exp(-dt * 9)); if (s.y > 1.72) { climb(s); return true; } } else { const k = (q.t - 0.55) * (1 - Math.exp(-dt * 8)); s.x += fx * k - fz * sd * dt; s.z += fz * k + fx * sd * dt; F.collide(s, 0.36, 1); }
  s.vx = s.vz = 0; s.sp = mv ? 1.2 : 0; const tx = -fz, tz = fx, wt = lad ? 0 : (F.hit(s.x, s.z, fx, fz, 1.4)?.t ?? 0.6) - 0.1, wl = lad ? [F.restPos.ladder[0], F.restPos.ladder[1] + 0.09] : [s.x + fx * wt, s.z + fz * wt]; // 손은 벽 겉면에 얹는다
  if (!hs.some((H) => H.grip.st > 0)) for (const H of hs) { const g = H.grip, r = H.sd * (lad ? 0.2 : 0.3), ix = wl[0] + tx * r, iz = wl[1] + tz * r, iy = s.y + 1.55 + H.sd * 0.05; if (Math.hypot(g.p.x - ix, g.p.y - iy, g.p.z - iz) > (lad ? 0.42 : 0.52)) { g.from = g.p.clone(); g.to = new V3(ix + tx * Math.sign(sd) * 0.3, clamp(iy + Math.sign(up) * 0.32 + (lad ? 0 : rnd(-0.05, 0.05)), 0.3, 3.45), iz + tz * Math.sign(sd) * 0.3); g.st = 0.14; break; } }
  for (const H of hs) { const g = H.grip; if (g.st > 0) { g.st -= dt; const k = clamp(1 - g.st / 0.14, 0, 1); g.p.lerpVectors(g.from, g.to, k); g.p.x += C.nx * Math.sin(k * Math.PI) * 0.12; g.p.z += C.nz * Math.sin(k * Math.PI) * 0.12; if (g.st <= 0) { Snd.clack(0.07); if (Math.random() < 0.4) Fx.burst(g.p.x, g.p.y, g.p.z, F.theme.wall[0], 2, 1); } } }
  return true;
}
function applyTow(s, dt) { // 누가 내 손을 잡고 있으면 그쪽으로 끌려간다
  for (const o of G.sk.values()) if (o !== s && o.up && o.tow === s.id) { const x = o.x - s.x, z = o.z - s.z, d = Math.hypot(x, z); if (d > 1.05 && d < 4) { const k = Math.min(d - 1.05, 6.5 * dt) / d; s.x += x * k; s.z += z * k; G.F.collide(s, s.rad(), 1); } if (o.y - s.y > 0.45) { s.y = Math.min(o.y, s.y + 2.4 * dt); s.vy = 0; } }
}

// ── 손의 움직임: 목표까지 용수철처럼 따라가서 시선을 돌리면 살짝 늦게 흔들린다 ──
const SWAY = [150, 10.5, 120, 8.5]; // 가만히 든 손의 용수철: [손의 뻣뻣함, 잦아듦, 손목의 뻣뻣함, 잦아듦]. 낮을수록 흐물거리며 늦게 따라온다. 몸의 빠르기가 바뀌면 그만큼 쏠린다
function stepHands(s, dt) {
  refreshView(s); fixHands(s); { const V = View, q = V.yaw === undefined || dt <= 0 ? 0 : 1 / dt; V.wx = lerp(V.wx || 0, -angDiff(V.yaw || 0, Cam.yaw) * q, 0.6); V.wy = lerp(V.wy || 0, (Cam.pitch - (V.pitch || 0)) * q, 0.6); V.yaw = Cam.yaw; V.pitch = Cam.pitch; const c = (v) => clamp(v || 0, -9, 9); V.ax = c(s.vx - V.lx); V.ay = c(s.vy - V.ly); V.az = c(s.vz - V.lz); V.lx = s.vx; V.ly = s.vy; V.lz = s.vz; } const block = UI.modal || UI.bagOpen || s.stn > 0 || s.nab?.k === 'drown', V = View, list = block ? [] : targets(s); In.tip = ''; In.aim = block ? null : findAim(s, list); In.tgt = block ? null : pickUse(s, list); if (block && (s.cling || s.tow || HANDS.some((i) => s.H[i].grip))) letGo(s);
  for (const i of HANDS) { const w = !!In.hand[i] && !block; if (w && !In.was[i]) press(s, i); if (!w && In.was[i]) release(s, i); In.was[i] = w; }
  const t = In.tgt, eh = t && In.use && In.useT > 0 && t.hold ? t.hand || HANDS.find((i) => s.H[i].side === 'R' && s.parts.armR && !s.hands.R) || HANDS.find((i) => s.parts[ARM[i]] && !s.hands[i]) || (s.parts.armR ? 'R' : 'L') : null, ph = s.rig.ph, mv = clamp(s.sp / 5, 0, 1.2) * (s.y < 0.05 ? 1 : 0.2);
  for (const i of HANDS) {
    const H = s.H[i], it = s.hands[i], sd = H.sd; if (H.press) H.t += dt; H.act = true; let goal, dir = null, up = null, curl = 0.35, k = 0, roll = sd * 0.35;
    if (H.wnd > 0) H.wnd -= dt; if (H.jab > 0) H.jab -= dt; if (H.rec > 0) H.rec -= dt; if (H.grip || H.sip || (!H.press && s.stn > 0)) H.q = false; const ext = H.o.dot(V.d); if (H.q && ext < STRIKE.wind && !(H.jab > 0) && G.time >= H.rdy) thrust(s, H);
    if (H.press && H.mode === 'reach' && !H.grip) { const spin = !it && In.aim?.k === 'mob' && Math.hypot(V.wx, V.wy) > STRIKE.spin, a = spin ? null : In.aim; if (spin) H.t = Math.min(H.t, 0.05); H.tg = canGrip(a, it) ? a : null; if (H.tg) { H.rt += dt; if (a.k === 'mob' ? H.t > 0.2 : H.rt > (it ? 0.2 : 0.15) || (!it && H.p.distanceTo(v3(H.tg.p)) < 0.2)) startGrip(s, H, H.tg); } else H.rt = 0; } if (H.grip) { stepGrip(s, H, dt); strainArm(s, H, dt); } const g = H.grip;
    const live = !g && !H.sip && !H.q && !(H.rec > 0) && (H.jab > 0 || (H.press && (H.mode === 'hit' || (H.mode === 'reach' && !H.tg && !it)))); if (!live && !(H.rec > 0) && ext < STRIKE.cock) { H.touch.clear(); H.pd = false; } // 내민 손과 무기만 닿으면 때린다
    if (H.sip) { const q = H.sip; q.t += dt; In.tip = `${itemName(q.it)} 쓰는 중... ${Math.min(99, Math.round((q.t / q.T) * 100))}%`; if (q.eat && s.hands[i] !== q.it) H.sip = null; else if (q.t > q.T) { H.sip = null; if (q.eat) s.hands[i] = null; applyUse(q.it); UI.dirty = true; } } if (H.carry && (H.carry.t += dt) > 0.55) H.carry = null; if (H.flick && (H.flick.t -= dt) <= 0) H.flick = null; if (H.sw < 1) H.sw = Math.min(1, H.sw + dt / 0.3);
    const wp = isWeap(it), slow = wp && ITEMS[it.k].cd > 1; if (dt > 0) H.aim = lerp(H.aim || 0, wp && (live || H.rec > STRIKE.rec - STRIKE.stick) ? 1 : wp && H.rec > 0 ? 0.6 : 0, 1 - Math.exp(-dt * (live ? 26 : 12)));
    if (live) { const h = Math.hypot(V.d.x, V.d.z), q = h > 0.3 && G.F.hit(s.x, s.z, V.d.x / h, V.d.z / h, 3.6), z = Math.min(wp ? STRIKE.out : STRIKE.fist, q ? Math.max(0.5, (q.t - 0.05) / h - (wp ? heldLen(it.k) : 0.1)) : 9); goal = wp ? at(sd * 0.3, -0.26, z) : at(sd * 0.08, -0.11, z); dir = (wp ? at(sd * -0.26, 0.22, heldLen(it.k)) : at(sd * -0.06, 0.02, 1)).sub(V.o); curl = 1.05; k = slow ? 16 : wp ? 21 : 24; } // 쭉 내민다. 무기는 옆에서 비스듬히 나가 끝이 화면 가운데로 모인다.
    else if (H.rec > STRIKE.rec - STRIKE.stick && !g && !H.sip) { goal = H.p.clone(); dir = H.d.clone(); curl = 1.05; k = 15; } // 맞힌 자리에 잠깐 박혀 있다 벽이 있으면 무기 끝이 벽에서 멈춘다. 화면을 돌리면 손과 무기가 따라 돌며 휩쓴다
    else if (!g && !H.sip && (H.q || H.rec > 0)) { goal = at(sd * 0.4, H.q ? -0.14 : -0.26, H.q ? 0.14 : 0.42); if (wp) dir = at(sd * 0.1, 0.65, 0.7).sub(V.o); curl = 1.05; k = H.q ? 24 : 15; } // 어깨 뒤로 당겨서 벼르기, 맞히고 튕겨 돌아오기
    else if (H.sw < 1) { const w = H.sw, a = w < 0.3 ? w / 0.3 : 1 - (w - 0.3) / 0.7, f = w < 0.3 ? 0 : Math.sin(((w - 0.3) / 0.7) * Math.PI); goal = isWeap(it) ? at(sd * (0.42 - 0.62 * f), 0.12 * a - 0.2 * f, 0.4 + f * 0.6) : at(sd * (0.3 - 0.26 * f), -0.16 + f * 0.06, 0.28 + f * 0.95); dir = isWeap(it) ? at(-sd * 0.5 * f, 0.9 * a - 0.7 * f, 0.6 + f * 0.5).sub(V.o) : null; curl = 1.05; k = 34; }
    else if (g) { goal = g.p; curl = g.k === 'armor' || g.k === 'mole' ? 0.1 : g.k === 'door' ? 0.75 : g.k === 'fire' || g.k === 'lift' ? 1 : 0.8; k = 30; roll = g.k === 'armor' || g.k === 'door' ? 0 : roll; if (g.k === 'armor' || g.k === 'door') dir = new V3(V.d.x, 0.9, V.d.z); if (g.k === 'wall' && s.cling) { dir = new V3(-s.cling.nx * 0.3 + V.r.x * -sd * 0.18, 1, -s.cling.nz * 0.3 + V.r.z * -sd * 0.18); up = new V3(s.cling.nx, 0.2, s.cling.nz); curl = g.st > 0 ? 0.1 : 0.5; roll = 0; } if (g.k === 'ladder' && s.cling) { dir = new V3(0, 0.25, -1); curl = 1; roll = 0; } }

    else if (H.sip) { goal = at(sd * 0.07, -0.25, 0.5); dir = new V3(0, 1, 0).addScaledVector(V.d, -0.5); curl = 1; k = 22; }
    else if (H.carry) { const c = H.carry; if (c.t < 0.16 && c.from) { goal = c.from; curl = 0.1; } else { goal = at(sd * 0.42, 0.0, -0.12); curl = 1; } k = 24; }
    else if (eh === i && t.p) { goal = v3(t.p); curl = 0.6; k = 16; if (t.k === 'chest') { t.c.lift = clamp(In.useT / t.hold, 0, 0.8); t.c.grab = 0.1; } if (t.k === 'armor') { G.shove = clamp(In.useT / t.hold, 0, 0.95); G.shoveT = 0.15; G.shoveD = [V.d.x, V.d.z]; curl = 0.1; } if (t.k === 'lift') { t.q.o = Math.max(t.q.o, clamp(In.useT / t.hold, 0, 0.95)); t.q.grab = 0.12; curl = 1; } if (t.k === 'self') goal = at(sd * 0.1, -0.5, 0.2); }
    else if (H.flick) { goal = H.flick.p; curl = 0.6; k = 24; }
    else if (H.press && H.mode === 'reach') { const a = H.tg; if (a) { goal = v3(a.p); curl = 0.12; k = 20; } else { const w = G.F.hit(s.x, s.z, flat(0, V.d.x, V.d.z), flat(1, V.d.x, V.d.z), 1.4); goal = at(sd * 0.12, -0.12, Math.min(1.25, w ? w.t : 1.25)); curl = 0.02; } }
    else if (it) { goal = at(sd * 0.34, -0.31 + Math.abs(Math.sin(ph)) * 0.03 * mv, 0.6 + Math.sin(ph) * sd * 0.05 * mv); curl = 1; dir = new V3().copy(V.d).addScaledVector(V.u, 0.12); H.act = false; if (ITEMS[it.k].t === 'b' || ITEMS[it.k].t === 'w') dir.addScaledVector(V.r, -sd * 0.16); }
    else { goal = at(sd * (0.31 - 0.05 * mv), -0.37 + Math.sin(ph * 0.5) * 0.008 + Math.max(0, Math.sin(ph) * -sd) * 0.1 * mv, 0.5 + Math.sin(ph) * -sd * 0.2 * mv); dir = new V3().copy(V.d).addScaledVector(V.r, -sd * 0.25).addScaledVector(V.u, 0.25); curl = 0.45 + mv * 0.45; H.act = false; }
    const o = goal.clone().sub(V.o), [K, C, KD, CD] = k ? [k * k * 1.15, k * 1.3, 520, 27] : SWAY; if (!g && !live) { H.v.x -= V.ax * 0.3; H.v.y -= V.ay * 0.16; H.v.z -= V.az * 0.3; } if (dt > 0) for (let n = 0; n < 4; n++) { const h = dt / 4; H.v.addScaledVector(o, K * h).addScaledVector(H.o, -K * h).multiplyScalar(Math.max(0, 1 - C * h)); H.o.addScaledVector(H.v, h); } const L = H.o.length(); if (L > 3.4) H.o.multiplyScalar(3.4 / L);
    H.p.copy(V.o).add(H.o); H.up = up; H.curl = curl; H.roll = isWeap(it) && !g ? sd * 1.25 : roll; const sh = at(0, 0, 0); sh.addScaledVector(V.r, sd * 0.25); sh.y -= 0.36; if (!dir) dir = H.p.clone().sub(sh); dir.normalize(); if (dt > 0) for (let n = 0; n < 4; n++) { const h = dt / 4; H.dv.addScaledVector(dir, KD * h).addScaledVector(H.d, -KD * h).multiplyScalar(Math.max(0, 1 - CD * h)); H.d.addScaledVector(H.dv, h); } if (H.d.lengthSq() < 0.04) H.d.copy(dir); H.d.normalize(); H.s = sh; contact(s, H, dt, live);
  }
  if (G.shoveT > 0) G.shoveT -= dt; else G.shove = Math.max(0, (G.shove || 0) - dt * 1.5);
}
// 그릴 때 쓰는 팔 자세. 1인칭이면 늘 두 팔, 3인칭과 친구 화면은 손을 뻗을 때만
function armPose(s, fp) {
  const o = {}; if (s === G.me) { const m = !s.arms(); for (const i of HANDS) { const H = s.H[i]; if (!H.s || (m && (i === 'R' || !fp))) continue; if (!m && !s.parts[ARM[i]]) continue; if (fp || (H.act && H.sw >= 1)) o[ARM[i]] = { p: H.p, d: H.d, up: H.up || (fp ? View.u : null), s: fp ? H.s : null, curl: H.curl, roll: H.roll, mouth: m, aim: H.aim || 0 }; } return o; }
  for (const i of HANDS) { const r = s.rh && s.rh[i]; if (r && r.on) o[ARM[i]] = { p: r.p, curl: 0.7, aim: isWeap(s.hands[i]) ? 1 : 0 }; } if (s.show && s.show.t > 0) o[s.parts.armR ? 'armR' : 'armL'] = { p: s.show.p, curl: 0.4 }; return o;
}
const showReach = (s, x, y, z, t = 0.35) => { s.show = { p: new V3(x, y, z), t }; };
