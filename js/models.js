// ───────── 모델: 기본 도형을 합쳐 만든 로우폴리 캐릭터와 소품 ─────────
const V3 = THREE.Vector3;
const Base = {
  b: new THREE.BoxGeometry(1, 1, 1), s: new THREE.SphereGeometry(1, 16, 11), l: new THREE.IcosahedronGeometry(1, 1), c: new THREE.CylinderGeometry(1, 1, 1, 10),
  k: new THREE.ConeGeometry(1, 1, 9), q: new THREE.CylinderGeometry(0.62, 1, 1, 10), t: new THREE.TorusGeometry(1, 0.2, 7, 16), h: new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2),
};
for (const k in Base) if (Base[k].index) Base[k] = Base[k].toNonIndexed();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _n = new THREE.Matrix3(), _v = new V3(), _c = new THREE.Color();

// 도형 목록 [종류, 색, 위치, 크기, 회전]을 정점색이 있는 지오메트리 하나로 합친다
class GB {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(kind, color, pos = [0, 0, 0], scl = [1, 1, 1], rot = [0, 0, 0], shade) {
    if (typeof scl === 'number') scl = [scl, scl, scl];
    const g = Base[kind], P = g.attributes.position, N = g.attributes.normal;
    _m.compose(_v.set(...pos).clone(), _q.setFromEuler(_e.set(...rot)), new V3(...scl)); _n.getNormalMatrix(_m); _c.set(color);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); this.p.push(_v.x, _v.y, _v.z); const s = shade ? shade(_v.y) : 1;
      this.c.push(_c.r * s, _c.g * s, _c.b * s); _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z);
    }
    return this;
  }
  list(l) { for (const a of l) this.add(...a); return this; }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 185, 185, 185, 255, 235, 235, 235, 255, 255, 255, 255, 255]), 4, 1); ramp.needsUpdate = true;
const Mat = {
  toon: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp }),
  slime: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, transparent: true, opacity: 0.82, emissive: '#2f8f3a', emissiveIntensity: 0.35 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  world: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  line: new THREE.MeshBasicMaterial({ color: '#241527', side: THREE.BackSide }),
  shadow: new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }),
  ghost: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, transparent: true, opacity: 0.93, emissive: '#2a70c8', emissiveIntensity: 0.3 }),
};
Mat.arm = Mat.toon.clone(); Mat.arm.color.set('#d6cbbd'); Mat.lineThin = Mat.line.clone(); Mat.lineThin.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.0055;'); }; Mat.lineThin.customProgramCacheKey = () => 'thin'; // 1인칭 손은 가까워서 외곽선을 얇게
Mat.line.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.017;').replace('#include <common>', '#include <common>'); };
function mesh(list, mat = Mat.toon, outline = true) {
  const g = list.isBufferGeometry ? list : new GB().list(list).geo(), m = new THREE.Mesh(g, mat);
  if (outline) m.add(new THREE.Mesh(g, Mat.line)); return m;
}
const grp = (...ch) => { const g = new THREE.Group(); ch.forEach((c) => g.add(c)); return g; };
const shadowGeo = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2);
const blobShadow = (r) => { const m = new THREE.Mesh(shadowGeo, Mat.shadow); m.scale.set(r, 1, r); m.position.y = 0.03; return m; };

const BONE = '#f7edd6', BONE2 = '#e6d5b4', DARK = '#3a2338', SLM = '#7fe36b', SLM2 = '#5cc95a';
const boneCol = (s) => (s ? [SLM, SLM2] : [BONE, BONE2]);
function segList(len, r, s, foot) { // 양 끝이 볼록한 만화 뼈, 원점에서 아래로 뻗는다
  const [a, b] = boneCol(s), l = [['c', a, [0, -len / 2, 0], [r * 0.72, len, r * 0.72]], ['s', a, [r * 0.55, -0.01, 0], r * 0.95], ['s', a, [-r * 0.55, -0.01, 0], r * 0.95]];
  if (!foot) l.push(['s', b, [r * 0.55, -len, 0], r * 0.95], ['s', b, [-r * 0.55, -len, 0], r * 0.95]);
  if (foot === 'hand') l.push(['s', b, [0, -len - 0.03, 0], [0.075, 0.085, 0.06]], ['s', a, [0.045, -len - 0.1, 0.02], [0.024, 0.045, 0.024]], ['s', a, [0, -len - 0.115, 0.02], [0.024, 0.05, 0.024]], ['s', a, [-0.045, -len - 0.1, 0.02], [0.024, 0.045, 0.024]]);
  if (foot === 'foot') l.push(['s', b, [0, -len + 0.01, 0.06], [0.085, 0.055, 0.15]], ['s', a, [0.045, -len, 0.17], 0.042], ['s', a, [-0.045, -len, 0.17], 0.042]);
  return l;
}
function skullList(s) {
  const [a, b] = boneCol(s);
  return [['s', a, [0, 0.1, 0], [0.37, 0.34, 0.35]], ['b', b, [0, -0.2, 0.09], [0.36, 0.15, 0.3]], ['b', a, [0, -0.13, 0.12], [0.4, 0.09, 0.32]],
    ...[-0.12, -0.04, 0.04, 0.12].map((x) => ['b', '#fffaf0', [x, -0.17, 0.262], [0.06, 0.09, 0.04]]), ['k', DARK, [0, -0.045, 0.335], [0.04, 0.07, 0.03]],
    ['s', DARK, [-0.16, 0.08, 0.24], [0.135, 0.135, 0.1]], ['s', DARK, [0.16, 0.09, 0.24], [0.115, 0.12, 0.1]]];
}
function ribsList(s) {
  const [a, b] = boneCol(s);
  return [['c', b, [0, 0.2, -0.03], [0.045, 0.46, 0.045]], ['t', a, [0, 0.33, 0], [0.19, 0.14, 0.2], [Math.PI / 2, 0, 0]], ['t', a, [0, 0.23, 0], [0.175, 0.13, 0.2], [Math.PI / 2, 0, 0]], ['t', a, [0, 0.14, 0], [0.145, 0.11, 0.2], [Math.PI / 2, 0, 0]],
    ['b', a, [0, 0.25, 0.14], [0.05, 0.2, 0.03]], ['s', b, [0, 0.0, 0], [0.16, 0.075, 0.1]], ['s', a, [0.19, 0.38, 0], 0.055], ['s', a, [-0.19, 0.38, 0], 0.055], ['c', a, [0, 0.39, 0], [0.03, 0.36, 0.03], [0, 0, Math.PI / 2]]];
}
const eyeGeo = new GB().list([['s', '#ffffff', [0, 0, 0], 1]]).geo(), pupGeo = new GB().list([['s', '#17101a', [0, 0, 0.8], [0.42, 0.42, 0.26]], ['s', '#ffffff', [0.13, 0.17, 1.0], 0.12]]).geo();
class Googly { // 제멋대로 구르는 눈알 한 쌍. 스프링 두 개의 세기가 달라 늘 짝눈이 된다
  constructor(parent, defs) {
    this.e = defs.map(([x, y, z, r], i) => {
      const g = new THREE.Group(), w = new THREE.Mesh(eyeGeo, Mat.glow), o = new THREE.Mesh(eyeGeo, Mat.line), p = new THREE.Mesh(pupGeo, Mat.glow);
      o.scale.setScalar(1.0); w.scale.setScalar(r); p.scale.setScalar(r); w.add(o); g.add(w, p); g.position.set(x, y, z); parent.add(g);
      return { g, p, r, x: 0, y: 0, vx: 0, vy: 0, k: i ? 46 : 26, d: i ? 3.2 : 2.1, tx: 0, ty: 0, nt: 0 };
    });
    this.blink = rnd(2, 5); this.dizzy = 0; this.dt = 0;
  }
  kick(x, y) { for (const e of this.e) { e.vx += x * rnd(0.6, 1.4); e.vy += y * rnd(0.6, 1.4); } }
  update(dt, look) {
    this.blink -= dt; if (this.blink < -0.13) this.blink = rnd(1.5, 5);
    if (this.dizzy > 0) { this.dizzy -= dt; this.dt += dt; this.e.forEach((e, i) => { const a = this.dt * (i ? -8.5 : 10.5) + i; e.x = Math.cos(a) * 0.72; e.y = Math.sin(a) * 0.6; e.vx = e.vy = 0; e.p.rotation.set(-e.y, e.x, 0); e.g.scale.y = 1; }); return; } // 어질어질: 두 눈이 서로 반대로 빙글빙글 돈다
    for (const e of this.e) {
      if ((e.nt -= dt) < 0) { e.nt = rnd(0.5, 2.4); e.tx = rnd(-0.55, 0.55); e.ty = rnd(-0.4, 0.4); }
      const tx = look ? look[0] + e.tx * 0.25 : e.tx, ty = look ? look[1] + e.ty * 0.25 : e.ty;
      e.vx += ((tx - e.x) * e.k - e.vx * e.d) * dt; e.vy += ((ty - e.y) * e.k - e.vy * e.d) * dt;
      e.x = clamp(e.x + e.vx * dt, -0.95, 0.95); e.y = clamp(e.y + e.vy * dt, -0.8, 0.8);
      e.p.rotation.set(-e.y, e.x, 0); e.g.scale.y = this.blink < 0 ? 0.12 : 1;
    }
  }
}

const partGeo = {}; // 부위와 재질별 지오메트리 캐시
function partMesh(kind, s) {
  const k = kind + (s ? 1 : 0);
  if (!partGeo[k]) partGeo[k] = new GB().list({ skull: () => skullList(s), ribs: () => ribsList(s), armU: () => segList(0.2, 0.055, s), armD: () => segList(0.2, 0.05, s, 'hand'), legU: () => segList(0.22, 0.062, s), legD: () => segList(0.24, 0.056, s, 'foot') }[kind]()).geo();
  return mesh(partGeo[k], s ? Mat.slime : Mat.toon);
}
// ── 뻗는 팔: 어깨에서 손까지 두 마디로 잇고, 멀면 뼈가 늘어난다. 손가락은 curl 값(0 펴기, 1 쥐기)으로 움직인다 ──
const HANDS = ['L', 'R'], ARM = { L: 'armL', R: 'armR' };
const armGeo = {}; function armPart(k, s) {
  const id = k + (s ? 1 : 0); if (!armGeo[id]) { const [a, b] = boneCol(s); armGeo[id] = new GB().list({
    shaft: [['c', a, [0, 0.5, 0], [0.036, 1, 0.036]]], knob: [['s', a, [0.028, 0, 0], 0.047], ['s', a, [-0.028, 0, 0], 0.047]],
    palm: [['s', a, [0, 0, 0.045], [0.066, 0.036, 0.075]], ['s', b, [0, 0, -0.025], [0.045, 0.034, 0.04]], ...[-0.045, -0.015, 0.015, 0.045].map((x) => ['c', a, [x, 0.012, 0.075], [0.013, 0.1, 0.013], [Math.PI / 2, 0, 0]])],
    f1: [-0.048, -0.016, 0.016, 0.048].flatMap((x, i) => [['s', b, [x, 0, 0], 0.02], ['c', a, [x, 0, 0.036], [0.0145, 0.066 + (i % 3 ? 0.01 : 0), 0.0145], [Math.PI / 2, 0, 0]]]),
    f2: [-0.048, -0.016, 0.016, 0.048].flatMap((x) => [['s', b, [x, 0, 0], 0.0185], ['c', a, [x, 0, 0.026], [0.013, 0.05, 0.013], [Math.PI / 2, 0, 0]], ['s', a, [x, 0, 0.055], 0.017]]),
    th: [['s', b, [0, 0, 0], 0.022], ['c', a, [0, 0, 0.034], [0.016, 0.066, 0.016], [Math.PI / 2, 0, 0]], ['s', a, [0, 0, 0.072], 0.02]],
  }[k]).geo(); } const m = new THREE.Mesh(armGeo[id], s ? Mat.slime : Mat.arm); m.add(new THREE.Mesh(armGeo[id], Mat.lineThin)); return m;
}
const _a = new V3(), _b = new V3(), _d = new V3(), _x = new V3(), _y = new V3(), _z = new V3(), _mm = new THREE.Matrix4(), UPY = new V3(0, 1, 0);
class ArmRig {
  constructor(sd) { this.sd = sd; this.g = new THREE.Group(); this.key = ''; this.curl = 0.3; this.g.visible = false; } // sd: 왼손 -1, 오른손 +1
  build(sl, it, mouth) {
    this.g.clear(); this.h = new THREE.Group(); this.palm = new THREE.Group(); this.wp = null; this.hold = new THREE.Group(); this.h.add(this.palm, this.hold); this.g.add(this.h); this.arm = null;
    if (!mouth) {
      const P = (k) => armPart(k, sl); this.arm = { u: P('shaft'), d: P('shaft'), k0: P('knob'), k1: P('knob'), k2: P('knob') }; this.g.add(...Object.values(this.arm)); this.palm.scale.setScalar(1.22); this.f1 = grp(P('f1')); this.f2 = grp(P('f2')); this.f1.position.z = 0.112; this.f2.position.z = 0.072; this.f1.add(this.f2); this.th = grp(P('th')); this.th.position.set(this.sd * 0.058, -0.006, 0.02); this.palm.add(P('palm'), this.f1, this.th);
    }
    if (it) { const d = ITEMS[it.k], m = itemMesh(it).clone(), big = isBig(it.k); this.hold.add(m); this.wp = !big && (d.t === 'w' || d.t === 'b') ? m : null; m.traverse((o) => { if (o.material === Mat.line) o.material = Mat.lineThin; else if (o.material === Mat.toon) o.material = Mat.arm; }); m.scale.setScalar(big ? 0.52 : d.t === 'b' ? 0.85 : 0.95); if (big) { m.position.set(0, 0.08, 0.15); m.rotation.y = it.k === 'b_skull' ? 2.6 : 0.4; } else if (d.t === 'w' || d.t === 'b') { m.rotation.set(HOLD.tilt, this.sd * 0.25, 0); m.translateY(HOLD.up); } else { m.position.set(0, 0.08, 0.09); m.rotation.y = -this.sd * 0.5; } }
  }
  // sh 어깨, hd 손(같은 좌표계), dir 손끝 방향, up 손등 방향, roll 손목 비틀기
  update(dt, sh, hd, dir, up, curl, roll, it, sl, mouth, aim = 0) { // aim: 무기를 앞으로 뻗은 정도
    const key = (sl ? 1 : 0) + (mouth ? 'm' : '') + (it ? it.k + (it.s || 0) : ''); if (key !== this.key) { this.key = key; this.build(sl, it, mouth); } if (this.wp && it) { this.hold.rotation.x = aim * (Math.PI / 2 - HOLD.tilt); this.wp.scale.y = heldY(it.k, aim); } this.g.visible = true; this.curl = lerp(this.curl, curl, 1 - Math.exp(-dt * 20));
    _z.copy(dir).normalize(); _x.crossVectors(up, _z); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x); _mm.makeBasis(_x, _y, _z); this.h.quaternion.setFromRotationMatrix(_mm); this.h.position.copy(hd); if (!this.arm) return; this.palm.rotation.z = roll;
    const c = this.curl; this.f1.rotation.x = c * 1.35 - 0.12; this.f2.rotation.x = c * 1.7; this.th.rotation.set(c * 0.7, this.sd * (1.0 - c * 1.5), 0);
    const A = this.arm, w = _a.copy(hd).addScaledVector(_z, -0.05), D = _d.copy(w).sub(sh), L = Math.max(0.05, D.length()), l = Math.max(0.23, L * 0.515), b = Math.sqrt(Math.max(0, l * l - (L * L) / 4)); D.multiplyScalar(1 / L);
    _b.set(0, -1, 0).addScaledVector(_x, this.sd * -0.75).addScaledVector(D, -(-D.y - _x.dot(D) * this.sd * 0.75)); if (_b.lengthSq() < 1e-4) _b.set(0, -1, 0); _b.normalize(); const e = _b.multiplyScalar(b).add(sh).addScaledVector(D, L / 2);
    const bone = (m, p, q) => { const v = _y.copy(q).sub(p), n = v.length() || 1e-3; m.position.copy(p); m.quaternion.setFromUnitVectors(UPY, v.multiplyScalar(1 / n)); m.scale.set(1, n, 1); }; bone(A.u, sh, e); bone(A.d, e, w); A.k0.position.copy(sh); A.k1.position.copy(e); A.k2.position.copy(w); A.k2.quaternion.copy(this.h.quaternion);
  }
}
// 흐물거리는 몸: 몸통, 머리, 팔이 저마다 다른 용수철에 매달려 움직임보다 늦게 따라온다. [뻣뻣함, 잦아듦, 받는 힘, 최대 각도]
const FLOP = { t: [66, 3.7, 0.78, 0.7], h: [44, 2.5, 1.15, 0.95], a: [27, 1.9, 1.6, 1.75], y: [125, 5, 0.68, 0.34] };
class SkelRig {
  constructor(color) {
    this.color = color; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body, (this.sh = blobShadow(0.34))); this.key = ''; this.ph = 0; this.atk = 0; this.roll = 0; this.lean = 0; this.tum = 0; this.fl = {}; for (const k in FLOP) this.fl[k] = { x: 0, z: 0, vx: 0, vz: 0 };
  }
  jolt(x, z, up = 0) { for (const k in FLOP) { const f = this.fl[k], g = FLOP[k][2]; if (k === 'y') f.vx -= up * g; else { f.vx -= z * g * rnd(0.7, 1.3); f.vz += x * g * rnd(0.7, 1.3); } } this.eyes?.kick(rnd(-9, 9), rnd(-9, 9)); } // 몸이 받은 충격(내 몸 기준 옆, 앞, 위)
  flop(dt) { // 뿌리 위치가 움직인 만큼의 속도 변화를 용수철에 넘긴다
    if (dt < 1e-4) return; const P = this.root.position, p = this.pp || (this.pp = { x: P.x, y: P.y, z: P.z, vx: 0, vy: 0, vz: 0, r: this.root.rotation.y }); let vx = (P.x - p.x) / dt, vy = (P.y - p.y) / dt, vz = (P.z - p.z) / dt; if (Math.hypot(vx, vy, vz) > 26) vx = vy = vz = 0;
    vx = lerp(p.vx, vx, 0.45); vy = lerp(p.vy, vy, 0.6); vz = lerp(p.vz, vz, 0.45); const dx = vx - p.vx, dy = vy - p.vy, dz = vz - p.vz, r = this.root.rotation.y, c = Math.cos(r), s = Math.sin(r), lx = dx * c - dz * s, lz = dx * s + dz * c, tw = clamp(angDiff(p.r, r), -0.5, 0.5); Object.assign(p, { x: P.x, y: P.y, z: P.z, vx, vy, vz, r }); this.bank = lerp(this.bank || 0, clamp((-tw / dt) * Math.hypot(vx, vz) * 0.012 - (vx * c - vz * s) * 0.03, -0.38, 0.38), 1 - Math.exp(-dt * 7)); // 방향을 틀면 안쪽으로 기운다
    for (const k in FLOP) { const f = this.fl[k], [K, D, g, M] = FLOP[k]; if (k === 'y') f.vx += dy * g; else { f.vx -= lz * g; f.vz += (lx - tw * 1.6) * g; } for (let n = 0; n < 2; n++) { const h = dt / 2; f.vx += (-f.x * K - f.vx * D) * h; f.vz += (-f.z * K - f.vz * D) * h; f.x += f.vx * h; f.z += f.vz * h; } for (const q of ['x', 'z']) if (Math.abs(f[q]) > M) { f[q] = Math.sign(f[q]) * M; f['v' + q] *= -0.3; } }
  }
  rebuild(parts, hands) {
    this.body.clear(); const has = (p) => parts[p], B = this.body; this.head = this.eyes = this.torso = null; this.arms = {}; this.legs = {};
    const tor = (this.torso = new THREE.Group()); B.add(tor);
    if (has('ribs')) {
      tor.add(partMesh('ribs', parts.ribs.s));
      tor.add(mesh([['t', this.color, [0, 0.43, 0], [0.13, 0.12, 0.26], [Math.PI / 2, 0, 0]], ['b', this.color, [0.09, 0.3, 0.17], [0.09, 0.24, 0.03], [0.1, 0, -0.15]]]));
      tor.add(mesh([['b', this.color, [0, 0.22, -0.24], [0.36, 0.38, 0.2]], ['h', this.color, [0, 0.4, -0.24], [0.19, 0.1, 0.12]], ['b', '#fff1d0', [0, 0.15, -0.35], [0.2, 0.15, 0.05]], ['c', '#6b4a34', [0, 0.47, -0.24], [0.075, 0.42, 0.075], [0, 0, Math.PI / 2]], ['s', '#ffe08a', [0, 0.18, -0.385], 0.022]]));
    }
    const sy = has('ribs') ? 0.37 : 0.06, sx = has('ribs') ? 0.225 : 0.3;
    for (const [p, sd] of [['armL', 1], ['armR', -1]]) if (has(p)) {
      const u = new THREE.Group(), d = new THREE.Group(); u.add(partMesh('armU', parts[p].s)); d.add(partMesh('armD', parts[p].s)); d.position.y = -0.21; u.add(d); u.position.set(sx * sd, sy, 0); tor.add(u); this.arms[p] = { u, d, sd };
      const it = hands[p === 'armL' ? 'L' : 'R']; if (it) { const m = itemMesh(it).clone(), w = new THREE.Group(), q = ITEMS[it.k], big = it.k === 'b_skull' || it.k === 'b_ribs'; m.scale.setScalar(q.t === 'b' ? 0.8 : 0.9); m.position.set(0, -0.26, 0.05); m.rotation.x = Math.PI / 2 - 0.25; m.translateY(big ? 0.05 : q.t === 'w' || q.t === 'b' ? q.h * 0.055 : 0.04); if (big) m.translateZ(-0.16); w.add(m); d.add(w); this.arms[p].it = it; }
    }
    for (const [p, sd] of [['legL', 1], ['legR', -1]]) if (has(p)) {
      const u = new THREE.Group(), d = new THREE.Group(); u.add(partMesh('legU', parts[p].s)); d.add(partMesh('legD', parts[p].s)); d.position.y = -0.23; u.add(d); u.position.set((has('ribs') ? 0.1 : 0.17) * sd, 0, 0); B.add(u); this.legs[p] = { u, d, sd };
    }
    if (has('skull')) {
      const h = (this.head = new THREE.Group()); h.add(partMesh('skull', parts.skull.s));
      this.eyes = new Googly(h, [[-0.165, 0.095, 0.29, 0.15], [0.16, 0.115, 0.29, 0.112]]);
      const jaw = parts.skull.s ? null : 0; h.position.y = has('ribs') ? 0.72 : 0.36; tor.add(h); this.hy = h.position.y; if (!has('armL') && !has('armR') && hands.L) { const m = itemMesh(hands.L).clone(); m.position.set(0, -0.2, 0.36); m.rotation.z = Math.PI / 2; h.add(m); } // 팔이 없으면 입에 문다
    }
    this.nl = !!has('legL') + !!has('legR'); this.na = !!has('armL') + !!has('armR'); this.only = has('skull') && !has('ribs') && !this.nl && !this.na;
    this.hipY = this.nl ? 0.5 : has('ribs') ? 0.1 : 0.05;
  }
  // st: {sp 속도, gy 땅 위 높이, atk 공격 순간, look 시선, prone}
  // st.arms: {armL|armR: {p 손 위치, d 손끝 방향, curl, roll}} 이 있으면 그 팔은 걷기 동작 대신 그 자리로 뻗는다 (월드 좌표)
  update(dt, st, parts, hands) { // limp: 기절. 관절이 없는 것처럼 축 늘어진다
    hands = hands || {}; const hk = (i) => (hands[i] ? hands[i].k + (hands[i].s || 0) : '-'), key = PARTS.map((p) => (parts[p] ? (parts[p].s ? 2 : 1) : 0)).join('') + hk('L') + hk('R');
    if (key !== this.key) { this.key = key; this.rebuild(parts, hands); }
    const sp = st.sp, mv = clamp(sp / 4, 0, 1.5); this.ph += dt * (4 + sp * 1.75) * (mv > 0.05 ? 1 : 0.35); const ph = this.ph, s = Math.sin(ph), air = st.gy > 0.08;
    if (st.atk) this.atk = 1; this.atk = Math.max(0, this.atk - dt * 3.6); this.flop(dt); const W = this.fl;
    let y = this.hipY, rx = 0, rz = 0;
    if (this.nl === 2) y += Math.abs(Math.cos(ph)) * 0.05 * mv; else if (this.nl === 1) { y += Math.abs(Math.sin(ph * 0.75)) * 0.26 * Math.min(1, mv); rz = Math.sin(ph * 0.75) * 0.12; } else if (this.torso && parts.ribs) { rx = mv > 0.05 ? 0.62 : 0.1; y = 0.12; }
    if (this.only) { this.roll += sp * dt * 2.7; y = 0.02 - (this.hy - 0.36); } else this.roll = 0;
    if (st.ride) rx = 0.12; this.lean = lerp(this.lean, rx + mv * mv * 0.15 + (st.load ? 0.2 : 0), 1 - Math.exp(-dt * 7)); this.tum = st.fl ? this.tum + dt * 8.5 : lerp(this.tum > Math.PI ? (this.tum % TAU) - TAU : this.tum, 0, 1 - Math.exp(-dt * 9)); // 날아갈 때는 빙글 돈다
    this.body.position.y = y + (st.drop || 0); this.body.rotation.x = this.lean + this.tum + W.t.x * (this.only ? 0 : 0.5); this.body.rotation.z = rz + W.t.z * 0.5 + (this.only || st.fl ? 0 : (this.bank || 0) + Math.sin(ph) * 0.07 * mv); this.body.position.x = this.only ? 0 : Math.sin(ph) * 0.035 * mv; const q = W.y.x; this.body.scale.set(1 - q * 0.45, 1 + q, 1 - q * 0.45);
    this.lz = lerp(this.lz || 0, st.limp ? 1 : 0, 1 - Math.exp(-dt * (st.limp ? 9 : 6))); if (this.lz > 0.01 && !this.only) { this.body.position.y = lerp(this.body.position.y, 0.2, this.lz); if (!st.fl) this.body.rotation.x = lerp(this.body.rotation.x, -1.5, this.lz); }
    if (this.head) {
      this.head.position.y = this.hy + (mv > 0.05 ? Math.abs(s) * 0.028 : Math.sin(ph * 0.8) * 0.012) + W.y.x * 0.18; this.head.rotation.set(this.only ? this.roll : -this.lean * 0.7 + (st.pitch || 0) * 0.5 + W.h.x, 0, Math.sin(ph * 0.5) * 0.06 * (0.4 + mv) + W.h.z); if (st.dizzy) this.eyes.dizzy = 0.1;
      if (this.atk > 0.95) this.eyes.kick(rnd(-5, 5), rnd(-3, 5)); if (mv > 0.1 && Math.abs(s) < 0.12) this.eyes.kick(rnd(-1.6, 1.6), 2.2); this.eyes.update(dt, st.look);
    }
    for (const p in this.legs) { const L = this.legs[p]; if (air) { L.u.rotation.x = -0.7 * L.sd; L.d.rotation.x = 0.9; } else { const a = this.nl === 1 ? Math.sin(ph * 0.75) * 0.4 : Math.sin(ph + (L.sd > 0 ? 0 : Math.PI)); L.u.rotation.x = a * 0.8 * mv; L.d.rotation.x = Math.max(0, -Math.cos(ph + (L.sd > 0 ? 0 : Math.PI))) * 1.0 * mv; } L.u.rotation.z = 0; if (st.ride) { L.u.rotation.set(-1.25, 0, L.sd * 0.55); L.d.rotation.x = 0.75; } L.u.rotation.x += W.a.x * 0.35; L.u.rotation.z += W.a.z * 0.3; if (st.limp) { L.u.rotation.set(clamp(-0.12 * L.sd + W.a.x * 1.2, -1.2, 0.5), 0, L.sd * 0.3 + W.a.z * 0.8); L.d.rotation.x = clamp(0.2 + Math.abs(W.a.x) * 0.9, 0, 1.6); } else if (st.fl) { L.u.rotation.x = Math.sin(ph * 3 + L.sd) * 1.1; L.d.rotation.x = 0.9 + Math.sin(ph * 4 + L.sd) * 0.7; } }
    for (const p in this.arms) {
      const A = this.arms[p], a = Math.sin(ph + (A.sd > 0 ? Math.PI : 0)); A.u.rotation.set(a * 0.75 * mv, 0, A.sd * (0.22 + (air ? 1.3 : 0))); A.d.rotation.x = -0.3 - mv * 0.5;
      if (rx > 0.5) { A.u.rotation.set(-1.35 + a * 0.9, 0, A.sd * 0.3); A.d.rotation.x = -0.4; }
      if (st.ride || st.load) { A.u.rotation.set(st.ride ? -1.3 : 0.5, 0, A.sd * 0.25); A.d.rotation.x = st.ride ? -0.3 : -1.3; } // 업힌 쪽은 어깨를 잡고, 업은 쪽은 뒤로 받친다
      if (A.it) { A.u.rotation.x = -0.55 + a * 0.2 * mv; A.d.rotation.x = -0.6; }
      if (st.cheer) { A.u.rotation.set(-2.7 + Math.sin(ph * 2 + A.sd) * 0.3, 0, A.sd * 0.5); A.d.rotation.x = -0.2; }
      if (this.atk > 0 && (!st.atkArm || p === st.atkArm)) { const t = 1 - this.atk, k = t < 0.3 ? t / 0.3 : 1 - (t - 0.3) / 0.7; A.u.rotation.x = lerp(A.u.rotation.x, t < 0.3 ? -2.7 : -0.6 - k * 1.6, 0.9); A.u.rotation.z = A.sd * (0.1 - k * 0.3); A.d.rotation.x = -0.25; }
      A.u.rotation.x += W.a.x; A.u.rotation.z += W.a.z; A.d.rotation.x -= Math.abs(W.a.x) * 0.5 + Math.abs(W.a.z) * 0.25; if (st.limp) { A.u.rotation.set(clamp(-0.2 + W.a.x * 1.5, -2.2, 0.9), 0, A.sd * 1.15 + W.a.z * 1.2); A.d.rotation.x = clamp(-0.15 - Math.abs(W.a.x) * 0.8, -1.9, 0); } else if (st.fl) { A.u.rotation.set(Math.sin(ph * 3.3 + A.sd) * 1.8 - 1.4, 0, A.sd * (1 + Math.sin(ph * 2.7) * 0.6)); A.d.rotation.x = -0.6 - Math.sin(ph * 4 + A.sd) * 0.5; }
    }
    if (this.torso) { this.torso.rotation.x = W.t.x * 0.7; this.torso.rotation.z = W.t.z * 0.7; this.torso.rotation.y = this.atk > 0 ? Math.sin((1 - this.atk) * Math.PI) * -0.5 : Math.sin(ph) * 0.22 * mv; if (this.only) this.torso.rotation.x = this.torso.rotation.z = 0; if (!this.na && this.atk > 0) this.body.rotation.x = Math.sin((1 - this.atk) * Math.PI) * 1.0; }
    this.sh.position.y = 0.03 - st.gy; const k = 1 - clamp(st.gy / 3, 0, 0.6); this.sh.scale.set(0.34 * k, 1, 0.34 * k);
    if (this.head) this.head.visible = !st.fp; if (this.body.visible === !!st.fpHide) this.body.visible = !st.fpHide; this.reach(dt, st, parts, hands);
  }
  reach(dt, st, parts, hands) {
    this.xa = this.xa || {}; const R = this.root; let ready = false;
    for (const i of HANDS) {
      const p = ARM[i], A = this.arms[p], q = st.arms && st.arms[p], on = !!q && (!!parts[p] || q.mouth); if (A) A.u.visible = !on; let X = this.xa[i]; if (!on) { if (X) X.g.visible = false; continue; }
      if (!ready) { R.updateMatrixWorld(true); ready = true; } if (!X) { X = this.xa[i] = new ArmRig(i === 'L' ? -1 : 1); R.add(X.g); }
      const sh = q.s ? R.worldToLocal(new V3().copy(q.s)) : A ? R.worldToLocal(A.u.getWorldPosition(new V3())) : new V3(0, 1, 0), hd = R.worldToLocal(new V3().copy(q.p)), dir = q.d ? new V3().copy(q.d) : new V3().copy(hd).sub(sh); if (q.d) { dir.applyQuaternion(R.quaternion.clone().invert()); } const up = q.up ? new V3().copy(q.up).applyQuaternion(R.quaternion.clone().invert()) : new V3(0, 1, 0);
      X.update(dt, sh, hd, dir, up, q.curl ?? 0.4, q.roll || 0, hands[i], parts[p]?.s, q.mouth, q.aim || 0);
    }
  }
}

// 손에 든 무기의 진짜 길이: 그리는 것과 맞는 판정이 같은 값을 쓴다. aim 0 세워 든 자세, 1 앞으로 뻗은 자세(채찍은 뻗을 때 길어진다)
const HOLD = { tilt: 0.62, up: 0.17, big: 0.42 }, heldTops = {}, isBig = (k) => k === 'b_skull' || k === 'b_ribs';
const heldTop = (k) => (heldTops[k] = heldTops[k] || Math.max(0.1, new THREE.Box3().setFromObject(itemMesh({ k })).max.y));
function heldY(k, aim) { const d = ITEMS[k], n = d.t === 'b' ? 0.85 : 0.95; if (!d.len) return n; const l = (d.len - HOLD.up) / heldTop(k); return d.lash ? lerp(n, l, aim) : l; }
const heldLen = (k, aim = 1) => (isBig(k) ? HOLD.big : HOLD.up + heldTop(k) * heldY(k, aim));
let fineGlow = null;
function glowBeam() { // 바닥에 놓인 고급 장비에서 솟는 빛기둥과 바닥의 빛
  if (!fineGlow) {
    const c = new THREE.Color(FINE.color), tint = (g, f) => { const p = g.attributes.position, a = []; for (let i = 0; i < p.count; i++) { const k = f(p, i); a.push(c.r * k, c.g * k, c.b * k); } g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return g; }, mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = (r, k) => tint(new THREE.CylinderGeometry(r * 1.25, r, 2.6, 16, 1, true).translate(0, 1.3, 0), (p, i) => (p.getY(i) < 1 ? k : 0)), disc = tint(new THREE.CircleGeometry(0.75, 24).rotateX(-Math.PI / 2).translate(0, 0.04, 0), (p, i) => (i ? 0 : 0.4)); fineGlow = [beam(0.3, 0.1), beam(0.14, 0.13), disc].map((g) => new THREE.Mesh(g, mat));
  }
  const g = new THREE.Group(); g.add(...fineGlow.map((m) => m.clone())); return g;
}
const itemCache = {};
const ITEM_SHAPES = {
  spear: () => [['c', '#8a5a34', [0, 0.1, 0], [0.028, 1.1, 0.028]], ['k', '#dfe6ee', [0, 0.8, 0], [0.075, 0.3, 0.04]], ['b', '#c4573c', [0, 0.6, 0], [0.12, 0.06, 0.06]]],
  hammer: () => [['c', '#6b4028', [0, 0.05, 0], [0.04, 0.8, 0.04]], ['b', '#7d86a5', [0, 0.52, 0], [0.46, 0.26, 0.26]], ['b', '#ffd24a', [0.2, 0.52, 0], [0.05, 0.29, 0.29]], ['b', '#ffd24a', [-0.2, 0.52, 0], [0.05, 0.29, 0.29]]],
  brand: () => [['b', '#ff5326', [0, 0.28, 0], [0.12, 0.66, 0.035]], ['b', '#ffd24a', [0, 0.28, 0], [0.05, 0.6, 0.045]], ['k', '#ff8a2c', [0, 0.68, 0], [0.066, 0.18, 0.025]], ['b', '#3a2c30', [0, -0.07, 0], [0.28, 0.07, 0.09]], ['c', '#2f2428', [0, -0.21, 0], [0.036, 0.24, 0.036]]],
  thorn: () => [['b', '#5a6b4a', [0, 0, 0], [0.32, 0.36, 0.16]], ...[-1, 0, 1].flatMap((i) => [-0.09, 0.09].map((y) => ['k', '#fff1d0', [i * 0.1, y, 0.13], [0.03, 0.12, 0.03], [Math.PI / 2, 0, 0]]))],
  greave: () => [['b', '#8b93a8', [0, 0.05, -0.03], [0.17, 0.28, 0.17]], ['b', '#6c7282', [0, -0.1, 0.06], [0.18, 0.1, 0.32]], ['b', '#ff8a2c', [0, -0.155, 0.06], [0.19, 0.025, 0.33]]],
  cloak: () => [['h', '#e8e0ff', [0, 0, 0], [0.18, 0.26, 0.18]], ['s', '#241527', [-0.05, 0.08, 0.15], [0.025, 0.04, 0.02]], ['s', '#241527', [0.05, 0.08, 0.15], [0.025, 0.04, 0.02]]],
  giant: () => [['b', '#ffb06b', [0, -0.05, 0], [0.32, 0.36, 0.26]], ['k', '#ff5f33', [0, 0.22, 0], [0.22, 0.18, 0.2], [0, 0.78, 0]], ['b', '#fff', [0, -0.05, 0.135], [0.2, 0.06, 0.02]], ['b', '#fff', [0, -0.05, 0.135], [0.06, 0.2, 0.02]]],
  bolt: () => [['c', '#a8f0ff', [0, -0.04, 0], [0.1, 0.24, 0.1]], ['c', '#b5813f', [0, 0.12, 0], [0.055, 0.08, 0.055]], ['b', '#fff36b', [0.02, 0.0, 0.1], [0.04, 0.12, 0.02], [0, 0, 0.5]], ['b', '#fff36b', [-0.02, -0.09, 0.1], [0.04, 0.12, 0.02], [0, 0, 0.5]]],
  clock: () => [['c', '#f2b92e', [0, 0, 0], [0.16, 0.06, 0.16], [Math.PI / 2, 0, 0]], ['c', '#fff6e0', [0, 0, 0.012], [0.13, 0.06, 0.13], [Math.PI / 2, 0, 0]], ['b', '#241527', [0, 0.04, 0.05], [0.02, 0.09, 0.015]], ['b', '#241527', [0.03, 0, 0.05], [0.07, 0.02, 0.015]], ['b', '#d8a53c', [0, 0.18, 0], [0.05, 0.06, 0.04]]],
  knife: () => [['b', '#cfd6df', [0, 0.17, 0], [0.09, 0.42, 0.025]], ['k', '#cfd6df', [0, 0.43, 0], [0.047, 0.12, 0.014]], ['b', '#b06a3b', [0.03, 0.2, 0], [0.04, 0.1, 0.03]], ['b', '#8c5a2e', [0, -0.05, 0], [0.2, 0.045, 0.07]], ['c', '#6b4028', [0, -0.17, 0], [0.034, 0.22, 0.034]]],
  sword: () => [['b', '#6d5ba8', [0, 0.26, 0], [0.13, 0.62, 0.035]], ['k', '#6d5ba8', [0, 0.63, 0], [0.068, 0.16, 0.02]], ...[-1, 1].flatMap((d) => [0.08, 0.22, 0.36, 0.5].map((y) => ['k', '#fff6e0', [d * 0.075, y, 0], [0.024, 0.08, 0.02], [0, 0, -d * 1.4]])), ['b', '#d8a53c', [0, -0.07, 0], [0.26, 0.06, 0.08]], ['c', '#3e2b52', [0, -0.21, 0], [0.036, 0.24, 0.036]], ['s', '#fff', [0, -0.07, 0.045], 0.05], ['s', '#17101a', [0.01, -0.065, 0.085], 0.025]],
  pan: () => [['c', '#4a4f5c', [0, 0.2, 0], [0.23, 0.06, 0.23], [Math.PI / 2, 0, 0]], ['c', '#6c7282', [0, 0.2, 0.025], [0.19, 0.03, 0.19], [Math.PI / 2, 0, 0]], ['b', '#8c5a2e', [0, -0.17, 0], [0.07, 0.34, 0.05]]],
  torch: () => [['q', '#8a5a34', [0, -0.05, 0], [0.05, 0.5, 0.05], [Math.PI, 0, 0]], ['c', '#5a3a22', [0, 0.2, 0], [0.075, 0.1, 0.075]], ['s', '#ff8a2c', [0, 0.32, 0], [0.09, 0.13, 0.09]], ['s', '#ffe07a', [0, 0.3, 0.03], [0.055, 0.08, 0.07]]],
  neck: () => [['t', '#d8b04a', [0, 0.1, 0], [0.12, 0.16, 0.1]], ['s', '#fff', [0, -0.12, 0.02], [0.08, 0.08, 0.05]], ['s', '#d63a4c', [0, -0.12, 0.06], 0.04]],
  boots: () => [['b', '#c4573c', [0, 0.02, -0.03], [0.12, 0.2, 0.12]], ['s', '#c4573c', [0, -0.06, 0.06], [0.075, 0.06, 0.12]], ['b', '#fff1d0', [0, 0.12, -0.03], [0.14, 0.05, 0.14]], ['b', '#fff', [0.09, 0.04, -0.05], [0.03, 0.08, 0.14], [0.5, 0, 0]]],
  lid: () => [['c', '#e0563f', [0, 0, 0], [0.25, 0.05, 0.25], [Math.PI / 2, 0, 0]], ['c', '#f58b6d', [0, 0, 0.03], [0.19, 0.03, 0.19], [Math.PI / 2, 0, 0]], ['s', '#fff1d0', [0, 0, 0.08], 0.06]],
  milk: () => [['b', '#ffffff', [0, -0.04, 0], [0.18, 0.28, 0.18]], ['b', '#6bc4f2', [0, -0.06, 0.002], [0.184, 0.12, 0.184]], ['k', '#6bc4f2', [0, 0.16, 0], [0.13, 0.12, 0.13], [0, 0.35, 0]], ['b', '#fff', [0, -0.06, 0.095], [0.1, 0.03, 0.01]]],
  glue: () => [['c', '#f3d9a4', [0, 0, 0], [0.11, 0.1, 0.11], [Math.PI / 2, 0, 0]], ['c', '#d88a4a', [0, 0, 0.005], [0.05, 0.11, 0.05], [Math.PI / 2, 0, 0]], ['b', '#e25c5c', [0.0, 0.085, 0.03], [0.06, 0.02, 0.07]]],
  wing: () => [['c', '#9a6be0', [0, -0.05, 0], [0.085, 0.22, 0.085]], ['c', '#e8dcff', [0, 0.1, 0], [0.04, 0.1, 0.04]], ['s', '#b5813f', [0, 0.16, 0], 0.045], ['b', '#5a3a94', [0.12, 0, 0], [0.12, 0.09, 0.015], [0, 0, 0.5]], ['b', '#5a3a94', [-0.12, 0, 0], [0.12, 0.09, 0.015], [0, 0, -0.5]]],
  fly: () => [['c', '#bfeecb', [0, -0.03, 0], [0.095, 0.24, 0.095]], ['c', '#b5813f', [0, 0.12, 0], [0.08, 0.06, 0.08]], ['s', '#fff36b', [0.03, 0, 0.08], 0.032], ['s', '#fff36b', [-0.04, -0.07, 0.08], 0.027], ['s', '#fff36b', [0, 0.05, 0.085], 0.022]],
  ice: () => [['s', '#5aaee0', [0, -0.04, 0], [0.2, 0.18, 0.2]], ['c', '#3b7fb0', [0, 0.13, 0], [0.12, 0.06, 0.12]], ['k', '#e6fbff', [0, 0.22, 0], [0.06, 0.18, 0.06]], ['k', '#c4f1ff', [0.07, 0.19, 0], [0.04, 0.13, 0.04], [0, 0, -0.4]], ['k', '#c4f1ff', [-0.07, 0.19, 0], [0.04, 0.13, 0.04], [0, 0, 0.4]], ['b', '#fff', [0, -0.03, 0.195], [0.15, 0.025, 0.02]], ['b', '#fff', [0, -0.03, 0.195], [0.025, 0.15, 0.02]]],
  bomb: () => [['s', '#3b3244', [0, -0.03, 0], 0.2], ['c', '#6a5a78', [0, 0.17, 0], [0.06, 0.07, 0.06]], ['c', '#e8c98d', [0.03, 0.24, 0], [0.014, 0.12, 0.014], [0, 0, -0.5]], ['s', '#ff8a2c', [0.06, 0.3, 0], 0.035], ['s', '#fff', [-0.07, 0, 0.165], 0.055], ['s', '#fff', [0.07, 0, 0.165], 0.045], ['b', '#fff', [0, -0.1, 0.17], [0.09, 0.03, 0.03]]],
  whip: () => [['c', '#6b4a34', [0, -0.16, 0], [0.036, 0.24, 0.036]], ...[0, 1, 2, 3, 4, 5].map((i) => ['c', i % 2 ? '#4d8a3f' : '#3f7a3a', [Math.sin(i * 1.5) * 0.045, 0.02 + i * 0.13, Math.cos(i * 1.5) * 0.03], [0.034 - i * 0.003, 0.17, 0.034 - i * 0.003], [Math.sin(i) * 0.3, 0, Math.cos(i * 1.5) * -0.45]]), ...[0, 1, 2, 3, 4].map((i) => ['l', i % 2 ? '#86d35c' : '#6fbf4d', [(i % 2 ? 1 : -1) * 0.075, 0.08 + i * 0.15, 0.02], [0.07, 0.035, 0.05], [0.3, i, i % 2 ? 0.5 : -0.5]]), ['l', '#ff8fb0', [0.02, 0.82, 0.02], 0.055]],
  cob: () => [['s', '#f1ece6', [0, 0, 0], 0.15], ...[0, 1, 2, 3].map((i) => ['t', '#ffffff', [0, 0, 0], [0.135, 0.135, 0.12], [i * 0.8, i * 1.1, 0]]), ['b', '#d9d0c8', [0.1, -0.13, 0.05], [0.02, 0.16, 0.02], [0, 0, 0.6]]],
  candle: () => [['c', '#cfe9ff', [0, -0.05, 0], [0.08, 0.24, 0.08]], ['s', '#e8f6ff', [0.06, 0, 0.04], [0.03, 0.07, 0.03]], ['s', '#4fd6ff', [0, 0.14, 0], [0.05, 0.09, 0.05]], ['s', '#ffffff', [0, 0.12, 0.02], [0.025, 0.045, 0.035]], ['c', '#b58a3a', [0, -0.17, 0], [0.12, 0.03, 0.12]]],
  tooth: () => [['b', '#ffd23f', [0, 0.03, 0], [0.15, 0.12, 0.11]], ['k', '#ffc21f', [0.045, -0.08, 0], [0.036, 0.13, 0.04], [Math.PI, 0, 0]], ['k', '#ffc21f', [-0.045, -0.08, 0], [0.036, 0.13, 0.04], [Math.PI, 0, 0]], ['b', '#fff6c8', [-0.04, 0.05, 0.057], [0.03, 0.05, 0.01]]],
  cup: () => [['h', '#dfe6ee', [0, 0.02, 0], [0.12, 0.18, 0.12], [Math.PI, 0, 0]], ['c', '#c3ccd6', [0, 0.03, 0], [0.122, 0.04, 0.122]], ['c', '#c3ccd6', [0, -0.16, 0], [0.025, 0.1, 0.025]], ['c', '#dfe6ee', [0, -0.21, 0], [0.09, 0.03, 0.09]], ['s', '#d63a4c', [0, -0.04, 0.115], 0.025]],
  crown: () => [['c', '#f2b92e', [0, -0.06, 0], [0.21, 0.12, 0.21]], ...[0, 1, 2, 3, 4].map((i) => ['k', '#ffd24a', [Math.sin(i * 1.2566) * 0.17, 0.08, Math.cos(i * 1.2566) * 0.17], [0.06, 0.2, 0.06]]), ...[0, 1, 4].map((i) => ['s', '#d63a4c', [Math.sin(i * 1.2566) * 0.2, -0.05, Math.cos(i * 1.2566) * 0.2], 0.035])],
  b_skull: (s) => [...skullList(s).map((a) => [a[0], a[1], a[2], a[3], a[4]]), ['s', '#fff', [-0.165, 0.095, 0.29], 0.15], ['s', '#fff', [0.16, 0.115, 0.29], 0.112], ['s', '#17101a', [-0.2, 0.05, 0.42], [0.06, 0.06, 0.035]], ['s', '#17101a', [0.18, 0.16, 0.385], [0.045, 0.045, 0.03]]],
  b_ribs: (s) => ribsList(s).map((a) => [a[0], a[1], [a[2][0], a[2][1] - 0.2, a[2][2]], a[3], a[4]]),
  ore1: () => [['b', '#7d8794', [0, 0.1, 0], [0.3, 0.14, 0.18], [0, 0.4, 0]], ['b', '#a9b4c2', [0, 0.175, 0], [0.27, 0.02, 0.15], [0, 0.4, 0]]],
  ore2: () => [['l', '#b9c6d6', [0, 0.13, 0], [0.15, 0.13, 0.12], [0.4, 0.6, 0]], ['l', '#dfe9f4', [0.12, 0.08, 0.06], [0.08, 0.08, 0.07], [1, 0, 0.5]], ['b', '#ffffff', [-0.03, 0.2, 0.07], [0.09, 0.02, 0.02], [0, 0, 0.6]]],
  ore3: () => [['l', '#6a4cd8', [0, 0.16, 0], [0.16, 0.17, 0.15], [0.3, 0.8, 0]], ['k', '#ffe36b', [0.02, 0.33, 0.02], [0.07, 0.18, 0.07], [0.2, 0, -0.2]], ['k', '#ffe36b', [-0.13, 0.2, 0.06], [0.05, 0.14, 0.05], [0, 0, 1.2]], ['s', '#ffffff', [0.06, 0.2, 0.13], 0.03]],
  b_arm: (s) => [...segList(0.2, 0.055, s).map((a) => [a[0], a[1], [a[2][0], a[2][1] + 0.24, a[2][2]], a[3], a[4]]), ...segList(0.2, 0.05, s, 'hand').map((a) => [a[0], a[1], [a[2][0], a[2][1] + 0.03, a[2][2]], a[3], a[4]])],
  b_leg: (s) => [...segList(0.24, 0.062, s).map((a) => [a[0], a[1], [a[2][0], a[2][1] + 0.28, a[2][2]], a[3], a[4]]), ...segList(0.26, 0.056, s, 'foot').map((a) => [a[0], a[1], [a[2][0], a[2][1] + 0.03, a[2][2]], a[3], a[4]])],
};
function itemMesh(it) {
  const k = it.k + (it.s ? 1 : 0); if (!itemCache[k]) itemCache[k] = mesh(ITEM_SHAPES[it.k](it.s), it.s ? Mat.slime : Mat.toon); return itemCache[k];
}

function armorRig() { // 속 빈 갑옷. 조각마다 따로 만들어 두었다가 fall()을 부르면 와르르 무너진다
  const g = new THREE.Group(), b = new THREE.Group(), P = []; g.add(b, blobShadow(0.4)); const part = (l, x, y, z, r) => { const m = grp(mesh(l, Mat.ghost)); m.position.set(x, y, z); b.add(m); P.push({ m, r, p: null }); return m; };
  const helm = part([['c', '#dbe6f7', [0, -0.05, 0], [0.25, 0.36, 0.25]], ['h', '#dbe6f7', [0, 0.12, 0], [0.255, 0.18, 0.255]], ['b', '#1a2340', [0, -0.03, 0.2], [0.36, 0.17, 0.12]], ['k', '#4fd6ff', [0, 0.43, -0.03], [0.09, 0.36, 0.2]]], 0, 1.6, 0, 0.23);
  part([['q', '#c3d2ea', [0, 0, 0], [0.36, 0.62, 0.27], [Math.PI, 0, 0]]], 0, 1.0, 0, 0.24); part([['q', '#8ab0e6', [0, 0.12, 0], [0.24, 0.36, 0.2], [Math.PI, 0, 0]], ['k', '#6fa0e6', [0, -0.15, 0], [0.13, 0.3, 0.12], [Math.PI, 0, 0]]], 0, 0.4, 0, 0.14); for (const s of [1, -1]) part([['s', '#dbe6f7', [0, 0, 0], [0.18, 0.15, 0.18]]], s * 0.42, 1.24, 0, 0.12);
  const al = [['c', '#a9bedd', [0, -0.18, 0], [0.085, 0.36, 0.085]], ['s', '#dbe6f7', [0, -0.42, 0], [0.13, 0.12, 0.13]]], L = part(al, 0.44, 1.2, 0, 0.1), R = part(al, -0.44, 1.2, 0, 0.1), eyes = new Googly(helm, [[-0.1, -0.02, 0.23, 0.095], [0.1, -0.03, 0.23, 0.075]]);
  return { g, b, eyes, helm, down: false,
    anim(t, cast) { b.position.y = 0.12 + Math.sin(t * 2.2) * 0.07; const w = Math.sin(t * 26) * 0.05; b.rotation.set(0, 0, Math.sin(t * 1.4) * 0.03); L.rotation.set(cast ? -1.7 + w : -0.2, 0, cast ? 0.55 : 0.2); R.rotation.set(cast ? -1.7 - w : -0.2, 0, cast ? -0.55 : -0.2); },
    fall(dx, dz) { // 밀린 쪽(내 기준 방향)으로 조각들이 흩어진다
      this.down = true; b.position.y = 0.1; b.rotation.set(0, 0, 0); eyes.dizzy = 1e9; P.forEach((q, i) => { const s = i ? rnd(-1.5, 1.5) : 1.5, v = i ? rnd(1, 3.2) : 2.1; q.p = { vx: dx * v + dz * s, vy: i ? rnd(1.2, 3.8) : 4.6, vz: dz * v - dx * s, rx: rnd(-9, 9), rz: rnd(-9, 9), rest: false }; });
    },
    step(dt, t, lava) { // 조각마다 떨어지고 튀고 멈춘다. 투구는 똑바로 앉아 눈만 빙글빙글, 용암이 오면 그 위에 둥둥 뜬다
      P.forEach((q, i) => { const o = q.p, m = q.m; if (!o) return; o.vy -= 15 * dt; m.position.x += o.vx * dt; m.position.y += o.vy * dt; m.position.z += o.vz * dt; const fl = Math.max(0, lava(g.position.x + m.position.x, g.position.z + m.position.z)) + q.r - 0.1; if (m.position.y <= fl) { m.position.y = lerp(m.position.y, fl, 0.6); if (o.vy < -1.4) { o.vy *= -0.38; o.rx *= 0.5; o.rz *= 0.5; if (!i) eyes.kick(9, 9); } else o.vy = 0; const f = Math.exp(-dt * 5); o.vx *= f; o.vz *= f; o.rx *= f; o.rz *= f; } if (i) { m.rotation.x += o.rx * dt; m.rotation.z += o.rz * dt; } else { const k = 1 - Math.exp(-dt * 3); m.rotation.x = lerp(m.rotation.x + o.rx * dt, Math.sin(t * 2.6) * 0.16, k); m.rotation.z = lerp(m.rotation.z + o.rz * dt, Math.sin(t * 3.4) * 0.22, k); } });
    } };
}
function slimeRig() {
  const g = new THREE.Group(), b = mesh([['s', '#7fe36b', [0, 0.36, 0], [0.62, 0.42, 0.58]], ['s', '#a9f594', [-0.2, 0.62, 0.2], [0.13, 0.07, 0.09]], ['b', '#2f7f3a', [0.02, 0.28, 0.555], [0.2, 0.045, 0.04]], ['s', '#7fe36b', [0.45, 0.1, 0.25], [0.24, 0.12, 0.2]], ['s', '#7fe36b', [-0.5, 0.09, -0.05], [0.22, 0.1, 0.2]]], Mat.slime); g.add(b, blobShadow(0.7));
  const eyes = new Googly(b, [[-0.17, 0.46, 0.5, 0.13], [0.2, 0.5, 0.47, 0.1]]); let sq = 0;
  return { g, eyes, poke() { sq = 1; eyes.kick(rnd(-9, 9), 9); }, anim(t, dt) { sq = Math.max(0, sq - dt * 2.4); const w = Math.sin(t * 2.6) * 0.05 + Math.sin(sq * 18) * sq * 0.25; b.scale.set(1 + w, 1 - w, 1 + w); } };
}
function moleRig() {
  const g = new THREE.Group(), b = mesh([['s', '#7a5a4a', [0, 0.45, 0], [0.38, 0.48, 0.34]], ['s', '#caa58a', [0, 0.36, 0.14], [0.26, 0.32, 0.24]], ['s', '#ff8fa3', [0, 0.62, 0.4], 0.075], ['s', '#caa58a', [0, 0.57, 0.3], [0.15, 0.1, 0.13]], ['c', '#c0392b', [0, 0.86, 0], [0.33, 0.05, 0.33]], ['q', '#c0392b', [0, 0.97, 0], [0.22, 0.2, 0.22]], ['c', '#ffd24a', [0, 0.9, 0], [0.225, 0.05, 0.225]], ['b', '#fff', [0, 0.49, 0.41], [0.08, 0.08, 0.03]]]);
  g.add(b, blobShadow(0.45), mesh([['b', '#8a5a34', [0, 0.28, 0.72], [1.5, 0.08, 0.5]], ['b', '#6b4028', [0.62, 0.13, 0.72], [0.1, 0.26, 0.4]], ['b', '#6b4028', [-0.62, 0.13, 0.72], [0.1, 0.26, 0.4]], ['b', '#c0392b', [0, 0.32, 0.72], [0.7, 0.02, 0.52]], ['s', '#ffd24a', [0.48, 0.38, 0.7], 0.07], ['s', '#ffd24a', [0.36, 0.36, 0.82], 0.05], ['c', '#dfe6ee', [-0.5, 0.4, 0.7], [0.06, 0.16, 0.06]]]));
  const eyes = new Googly(b, [[-0.13, 0.72, 0.27, 0.095], [0.13, 0.71, 0.27, 0.08]]); return { g, eyes, anim(t) { b.position.y = Math.abs(Math.sin(t * 2)) * 0.05; b.rotation.z = Math.sin(t * 1.5) * 0.06; } };
}
function chestRig(rest) {
  const a = rest ? '#3f7fb8' : '#a8642f', c = rest ? '#5a9bd6' : '#bf7638', g = new THREE.Group();
  g.add(mesh([['b', a, [0, 0.24, 0], [0.8, 0.42, 0.55]], ['b', '#ffd24a', [0.34, 0.24, 0], [0.07, 0.44, 0.57]], ['b', '#ffd24a', [-0.34, 0.24, 0], [0.07, 0.44, 0.57]], ['b', '#241527', [0, 0.44, 0], [0.7, 0.03, 0.45]]]), blobShadow(0.55));
  const lid = grp(mesh([['b', c, [0, 0.1, 0.27], [0.84, 0.22, 0.58]], ['b', '#ffd24a', [0.34, 0.1, 0.27], [0.08, 0.24, 0.6]], ['b', '#ffd24a', [-0.34, 0.1, 0.27], [0.08, 0.24, 0.6]], ['b', '#ffe9a0', [0, 0.02, 0.57], [0.14, 0.16, 0.04]]])); lid.position.set(0, 0.46, -0.27); g.add(lid); return { g, lid, o: 0 };
}
function fireRig() {
  const g = new THREE.Group(), fl = []; g.add(mesh([...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['l', i % 2 ? '#8d86a5' : '#a49dbc', [Math.sin(i * 0.785) * 0.62, 0.1, Math.cos(i * 0.785) * 0.62], [0.2, 0.15, 0.18], [i, i, 0]]), ['c', '#6b4028', [0, 0.16, 0], [0.09, 0.9, 0.09], [Math.PI / 2, 0.5, 0]], ['c', '#7d4d30', [0, 0.22, 0], [0.09, 0.9, 0.09], [Math.PI / 2, 0, 1.2]]]));
  [['#2f8cf0', 0.42, 1.25], ['#4fd6ff', 0.3, 0.95], ['#e6fbff', 0.16, 0.6]].forEach(([c, r, h], i) => { const m = mesh([['k', c, [0, 0.5, 0], [1, 1, 1]], ['s', c, [0, 0.06, 0], [1, 0.22, 1]]], new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55 + i * 0.2, depthWrite: false }), false); m.renderOrder = 3 - i; m.scale.set(r, h, r); m.position.set(0, 0.2, i * 0.07); fl.push({ m, r, h }); g.add(m); });
  return { g, anim(t, boost = 0) { fl.forEach((f, i) => { const k = 1 + Math.sin(t * (9 + i * 3) + i) * 0.13 + boost; f.m.scale.set(f.r * (1 + boost * 0.5), f.h * k, f.r * (1 + boost * 0.5)); f.m.rotation.y = t * (1 + i); f.m.rotation.z = Math.sin(t * 6 + i) * 0.07; }); } };
}
function soulRig(color) { // 무너진 친구의 영혼: 푸른 불 곁을 맴돌며 뼈를 기다린다
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8 }), g = new THREE.Group(), b = mesh([['s', '#8fe9ff', [0, 0, 0], [0.27, 0.27, 0.25]], ['k', '#8fe9ff', [0.03, 0.31, -0.03], [0.17, 0.36, 0.16], [-0.2, 0, -0.25]], ['s', '#e6fbff', [-0.09, 0.1, 0.12], [0.08, 0.06, 0.07]], ['t', color, [0, -0.17, 0], [0.19, 0.17, 0.3], [Math.PI / 2, 0, 0]]], m, false); g.add(b);
  const eyes = new Googly(b, [[-0.1, 0.02, 0.2, 0.1], [0.1, 0.04, 0.2, 0.075]]); return { g, eyes, anim(t) { b.position.y = Math.sin(t * 2.3) * 0.08; b.rotation.z = Math.sin(t * 1.7) * 0.12; b.scale.setScalar(1 + Math.sin(t * 5) * 0.04); } };
}
const gooMesh = () => { const m = mesh([['c', '#7fe36b', [0, 0.5, 0], [0.09, 1, 0.09]], ['s', '#7fe36b', [0, 0, 0], [0.24, 0.13, 0.24]], ['s', '#a9f594', [0, 1, 0], [0.15, 0.09, 0.15]]], Mat.slime); m.visible = false; return m; };
const ladderMesh = () => mesh([['b', '#b5793f', [0.36, 1.8, 0], [0.11, 3.7, 0.11]], ['b', '#b5793f', [-0.36, 1.8, 0], [0.11, 3.7, 0.11]], ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ['c', '#d99a5a', [0, 0.25 + i * 0.41, 0], [0.045, 0.72, 0.045], [0, 0, Math.PI / 2 + (i % 3 - 1) * 0.05]])]);
function portalRig(col) { // 상인과 슬라임씨가 튈 때 여는 소용돌이 문
  const g = new THREE.Group(), l = [['c', '#1b1030', [0, 0, -0.03], [0.86, 0.03, 0.86], [Math.PI / 2, 0, 0]]]; for (let a = 0; a < 3; a++) for (let i = 0; i < 9; i++) { const t = a * 2.094 + i * 0.36, r = 0.1 + i * 0.085; l.push(['s', i % 2 ? col : '#ffffff', [Math.cos(t) * r, Math.sin(t) * r, 0.02], [0.03 + i * 0.008, 0.03 + i * 0.008, 0.02]]); }
  const sw = mesh(l, Mat.glow, false), rim = mesh([['t', col, [0, 0, 0], [0.9, 0.9, 0.5]]], Mat.glow, false); g.add(sw, rim); g.visible = false; return { g, col, anim(t, k) { g.visible = k > 0.01; g.scale.set(k, k * (1 + Math.sin(t * 17) * 0.04), k); sw.rotation.z = -t * 7; rim.rotation.z = t * 2; } };
}
const bellRig = () => { const g = new THREE.Group(), b = grp(mesh([['q', '#e8b13a', [0, -0.35, 0], [0.34, 0.55, 0.34]], ['c', '#c98f22', [0, -0.63, 0], [0.38, 0.08, 0.38]], ['s', '#7a5414', [0, -0.7, 0], 0.09], ['h', '#e8b13a', [0, -0.09, 0], [0.21, 0.15, 0.21]]])); b.position.y = 1.85; g.add(mesh([['b', '#6b4028', [0.6, 0.98, 0], [0.13, 1.96, 0.13]], ['b', '#6b4028', [-0.6, 0.98, 0], [0.13, 1.96, 0.13]], ['b', '#85502f', [0, 1.95, 0], [1.5, 0.14, 0.18]]]), b, blobShadow(0.6)); return { g, b, sw: 0 }; };

const cobFloor = () => { const l = []; for (let i = 0; i < 8; i++) l.push(['b', '#f6f0ea', [0, 0, 0], [COB.r * 2, 0.02, 0.05], [0, (i / 8) * Math.PI, 0]]); for (let k = 1; k < 5; k++) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, R = (k / 4) * COB.r * 0.92; l.push(['b', '#fffaf5', [Math.sin(a) * R, 0.01, Math.cos(a) * R], [R * 0.41, 0.02, 0.05], [0, a, 0]]); } return mesh(l, Mat.toon, false); };

// 가방 아이콘: 게임 안 모델을 그대로 그려 쓴다
const Icons = {};
function makeIcons(renderer) {
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#fff', '#a890c0', 2.4)); const dl = new THREE.DirectionalLight('#fff', 2); dl.position.set(-2, 3, 4); sc.add(dl);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10), cv = document.createElement('canvas');
  const list = Object.keys(ITEMS).flatMap((k) => (ITEMS[k].t === 'b' ? [{ k }, { k, s: 1 }] : [{ k }]));
  const pr = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setClearColor(0, 0);
  for (const it of list) {
    const d = ITEMS[it.k], m = itemMesh(it).clone(); const o = grp(m); if (d.t !== 'b' || it.k === 'b_skull') m.rotation.set(0.12, it.k === 'b_skull' ? 0 : -0.35, 0); sc.add(o);
    const box = new THREE.Box3().setFromObject(o), c = box.getCenter(new V3()), sz = box.getSize(new V3()), W = d.w * 80, H = d.h * 80, u = Math.max(sz.x / (d.w - 0.16), sz.y / (d.h - 0.16)) / 2;
    cam.left = c.x - d.w * u; cam.right = c.x + d.w * u; cam.top = c.y + d.h * u; cam.bottom = c.y - d.h * u; cam.updateProjectionMatrix();
    renderer.setSize(W, H, false); renderer.render(sc, cam); cv.width = W; cv.height = H; cv.getContext('2d').drawImage(renderer.domElement, 0, 0); Icons[it.k + (it.s ? 1 : 0)] = cv.toDataURL(); sc.remove(o);
  }
  renderer.setPixelRatio(pr);
}
const iconOf = (it) => Icons[it.k + (it.s ? 1 : 0)] || '';
