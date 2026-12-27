// ───────── 층 생성, 용암, 지형 렌더링 ─────────
const DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0], SUB = 8, NV = SUB + 1, NODES = NV * NV, INF = 1e6;
// 용암은 바닥을 얇게 기어가다가(CREEP초) 갑자기 천장까지 차오른다(RISE초)
const CREEP = 9, RISE = 4.6, THIN = 0.34;
function lavaCurve(s) { if (s <= 0) return -0.12; if (s < 1) return lerp(-0.12, 0.08, s); if (s < CREEP) return lerp(0.08, THIN, (s - 1) / (CREEP - 1)); const k = clamp((s - CREEP) / RISE, 0, 1); return THIN + (WALLH + 0.05 - THIN) * k * k * (3 - 2 * k); }

class Floor {
  constructor(seed, floor, np) {
    const r = (this.r = rngOf(Math.imul(isBoss(floor) ? 777 : seed, 31) + floor * 7919)); // 보스 층은 언제나 같은 지도
    this.rl = rngOf(Math.imul(seed, 37) + floor * 5381); this.seed = seed; this.boss = isBoss(floor); this.floor = floor; this.np = np; this.theme = themeOrder(seed)[floor - 1]; this.final = floor === FLOORS;
    const sh = (this.line = this.theme.shape), long = LINE.len + (np - 1) * LINE.np; // 미로는 N×N, 한 줄은 long×1, 한 열은 3×long 가운데 한 열만 쓴다
    this.tier = TIERS[tierOf(floor)]; const N = (this.N = sh === 'row' ? long : sh ? 3 : sizeOf(floor, np)), M = (this.M = sh === 'row' ? 1 : sh ? long : N), H = (this.H = M + 3); this.W = N;
    this.open = new Uint8Array(N * H); this.valid = new Uint8Array(N * H); this.blocks = []; this.chests = []; this.items = []; this.mobs = []; this.spikes = []; this.cracks = []; this.traps = new Map(); this.hurdles = []; this.bars = []; this.nests = []; this.springs = []; this.bells = []; this.gates = []; this.broke = []; this.decor = []; this.props = [];
    for (let i = 0; i < N * M; i++) this.valid[i] = sh !== 'col' || i % N === 1 ? 1 : 0; this.cells = sh ? long : N * N;
    this.carve(r); this.rest = floor > 1; this.doors = []; this.doorZ = (M - 0.5) * CS;
    // 2층부터는 사다리를 타고 휴식터(북쪽 3x3)의 구멍으로 올라온다. 갑옷씨가 막고 선 남쪽 문을 지나면 바로 이 층의 미로다
    const rx = (this.rx = sh === 'row' ? (r() < 0.5 ? 1 : N - 2) : this.rest ? 1 + Math.floor(r() * (N - 2)) : N >> 1), door = this.id(rx, M - 1); this.restC = this.id(rx, M + 1);
    if (this.rest) {
      for (let z = M; z < M + 3; z++) for (let x = rx - 1; x <= rx + 1; x++) this.valid[this.id(x, z)] = 2;
      for (let z = M; z < M + 3; z++) for (let x = rx - 1; x <= rx + 1; x++) { if (x < rx + 1) this.link(this.id(x, z), 1); if (z < M + 2) this.link(this.id(x, z), 0); }
      this.link(door, 0); this.hole = [rx * CS, (M + 1) * CS + 5.9]; this.doors.push({ k: 'armor', x: rx * CS, z: this.doorZ + 0.5, shut: true });
    }
    // 용암이 나오는 칸: 1층은 가운데 샘, 그 위로는 타고 올라온 구멍. 출구 사다리는 반대쪽 남쪽 벽 가운데 먼 곳에 둔다
    const c0 = (this.center = this.rest ? this.id(rx, M + 2) : this.id(N >> 1, N >> 1)), d0 = this.bfs(c0), exs = shuffle(Array.from({ length: N - 2 }, (_, i) => i + 1), r).slice(0, 4).sort((a, b) => d0[b] - d0[a]), ex = (this.ex = sh === 'row' ? (rx === 1 ? N - 1 : 0) : sh ? 1 : this.boss && floor >= 15 ? N >> 1 : exs[0]); this.exit = ex;
    if (this.final) this.doors.push({ k: 'gate', x: ex * CS, z: -1.5, shut: true });
    // 1층의 시작 칸: 용암보다 먼저 출구에 닿을 여유(la)가 충분한 곳 가운데 출구에서 먼 곳
    this.initLava(); const de = this.bfs(this.exit), want = 60, dm = Math.max(8, N - 2); let best = this.rest ? c0 : -1, bs = -1e9;
    if (!this.rest) for (let i = 0; i < N * N; i++) if (i !== this.exit && d0[i] >= 3 && d0[i] <= dm) { const v = Math.min(this.la[i] - want, 0) * 3 + Math.min(de[i], N * 2) - d0[i] * 0.5; if (v > bs) { bs = v; best = i; } }
    this.start = best; this.ds = this.bfs(best); this.pathLen = de[best]; this.signs = [];
    const cross = []; for (let c = 0; c < N * M; c++) if (this.deg(c) >= 3 && c !== c0 && c !== this.exit) cross.push(c); const ns = lerp(SIGNS[0], SIGNS[1], Math.min(1, floor / RAMP)); // 먼저 간 해골들이 남긴 뼈 화살표
    if (!this.boss) for (const c of cross) if (r() < ns) { let b = -1, bv = -1e9; for (let d = 0; d < 4; d++) if (this.has(c, d)) { const v = this.la[this.nb(c, d)]; if (v > bv) { bv = v; b = d; } } this.signs.push([c, b]); }
    this.populate(r); if (sh || this.theme.blast) this.pace(this.theme.blast ? BLAST.v : LINE.v); this.rebar(); this.boxes();
  }
  slow(k) { const L = this.lead; for (let i = 0; i < this.arr.length; i++) if (this.arr[i] < INF) this.arr[i] = L + (this.arr[i] - L) * k; this.tExit = L + (this.tExit - L) * k; this.speed /= k; } // 용암을 k배 늦춘다
  pace(v) { // 문을 나서 v(m/s)로 종을 차례로 울리고 나가도 용암에 잡히지 않을 때까지 늦춘다
    const way = [], stops = [...this.bells.map((b) => b.c), this.exit]; let t = 2, p = this.id(this.rx, this.M - 1); way.push([p, t]); for (const c of stops) { const D = this.bfs(c); while (p !== c) { const q = this.next(p, D); if (q === p) break; p = q; t += CS / v; way.push([p, t]); } if (c !== this.exit) t += 1.2; }
    let k = 1; for (const [c, u] of way) k = Math.max(k, (u + 1 - this.lead) / Math.max(0.5, this.arr[c * NODES + (NODES >> 1)] - this.lead)); if (k > 1) { this.slow(k); this.calcLA(); }
  }
  trapAt(c) { return this.traps.get(c); }
  rebar() { this.bars = [...this.hurdles, ...this.blocks.filter((b) => b.hp > 0 && b.low)]; } // 뛰어넘을 것들: 문턱과 뜯다 남은 밑동
  barNear(x, z, r) { let b = null; for (const q of this.bars) { const e = q.d % 2 ? Math.abs(x - q.x) : Math.abs(z - q.z), u = q.d % 2 ? Math.abs(z - q.z) : Math.abs(x - q.x); if (u < CS / 2 && e < r && (!b || e < b[1])) b = [q, e]; } return b; }
  wade(x, z) { // 물에 잠긴 깊이. 휴식터는 물 위에 떠 있다
    if (!this.theme.water) return 0; const c = this.cellAt(x, z); if (c < 0 || this.valid[c] !== 1) return 0; return this.theme.water * 0.85 * (this.rest && c === this.id(this.rx, this.M - 1) ? clamp((this.doorZ - z) / 0.9, 0, 1) : 1);
  }
  id(x, z) { return z * this.W + x; }
  xz(c) { return [(c % this.W) * CS, Math.floor(c / this.W) * CS]; }
  cellAt(x, z) { const cx = Math.round(x / CS), cz = Math.round(z / CS); return cx < 0 || cz < 0 || cx >= this.W || cz >= this.H ? -1 : this.id(cx, cz); }
  nb(c, d) { const x = (c % this.W) + DX[d], z = Math.floor(c / this.W) + DZ[d]; return x < 0 || z < 0 || x >= this.W || z >= this.H ? -1 : this.id(x, z); }
  link(c, d) { const n = this.nb(c, d); if (n < 0) return; this.open[c] |= 1 << d; this.open[n] |= 1 << ((d + 2) % 4); }
  has(c, d) { return (this.open[c] >> d) & 1; }
  inRest(c) { return this.valid[c] === 2; }
  blockAt(c, d) { const n = this.nb(c, d); return this.blocks.find((b) => b.hp > 0 && !b.low && ((b.c === c && b.d === d) || (b.c === n && (b.d + 2) % 4 === d))); }
  gateAt(c, d) { if (!this.gates.length) return undefined; const n = this.nb(c, d); return this.gates.find((b) => !b.open && !(b.k === 'push' && Math.max(Math.abs(b.a[0]), Math.abs(b.a[1])) > 0.5) && ((b.c === c && b.d === d) || (b.c === n && (b.d + 2) % 4 === d))); } // 지금 길을 막고 있는 문
  // ── 경첩에 달린 문짝 ── a[0], a[1]은 두 짝이 벌어진 각도, w는 도는 빠르기. 몸, 손, 주먹, 던져진 몬스터가 모두 같은 식으로 문을 돌린다
  leaf(q, j) { // 문짝 j의 경첩 자리 p, 문짝 방향 e, 여는 쪽 방향 n (모두 지도 좌표 [x, z])
    const s = j ? -1 : 1, a = q.a[j], c = Math.cos(a), k = Math.sin(a), W = q.d % 2 ? (u, n) => [n, -u] : (u, n) => [u, n], p = W(-LEAF.P * s, 0); return { s, p: [p[0] + q.x, p[1] + q.z], e: W(s * c, k), n: W(-s * k, c) };
  }
  leafAngle(q, j, x, z) { const s = j ? -1 : 1, dx = x - q.x, dz = z - q.z, ax = q.d % 2, u = ax ? -dz : dx, n = ax ? dx : dz; return clamp(Math.atan2(n, s * u + LEAF.P), -LEAF.max, LEAF.max); } // 이 자리를 가리키려면 문짝이 몇 도 벌어져야 하나
  own(q) { q.mine = true; q.drv = 0.3; q.net = null; } // 이 문은 지금 내 화면이 움직인다
  hitLeaves(p, r) { // 몸과 문짝이 서로 밀어낸다. 경첩에서 먼 곳을 밀수록 잘 돈다
    let hit = false; this.soft = 0; const me = p === G.me, give = me ? LEAF.body : p.bot !== undefined && p.parts ? (isHost() && p.bot ? 0.75 : 0) : p.type && isHost() ? clamp((MOBS[p.type]?.size || 0) / 260, 0.2, 0.85) : 0;
    for (const q of this.gates) { if (q.k !== 'push' || q.broken || Math.abs(p.x - q.x) > 3.4 || Math.abs(p.z - q.z) > 3.4) continue;
      for (let j = 0; j < 2; j++) { const f = this.leaf(q, j), dx = p.x - f.p[0], dz = p.z - f.p[1], t = clamp(dx * f.e[0] + dz * f.e[1], 0, LEAF.L), h = dx * f.n[0] + dz * f.n[1], cx = dx - f.e[0] * t, cz = dz - f.e[1] * t, d = Math.hypot(cx, cz), pen = r + 0.09 - d; if (pen <= 0) continue; hit = true; const g = h >= 0 ? 1 : -1, nx = d > 1e-3 ? cx / d : f.n[0] * g, nz = d > 1e-3 ? cz / d : f.n[1] * g;
        const along = Math.abs(nx * f.n[0] + nz * f.n[1]), k = Math.abs(q.a[j]) >= LEAF.max - 0.01 && q.a[j] * g < 0 ? 0 : give * along * (0.2 + 0.8 * (t / LEAF.L)); if (k > 0.02 && pen > 0.002) { const da = (-g * pen * k) / Math.max(t, 0.5), w = clamp(da / 0.034, -LEAF.spin, LEAF.spin); q.a[j] = clamp(q.a[j] + da, -LEAF.max, LEAF.max); if (w * q.w[j] < 0 || Math.abs(w) > Math.abs(q.w[j])) q.w[j] = w * 0.8; if (me) q.auto = null; this.own(q); } p.x += nx * pen * (1 - k); p.z += nz * pen * (1 - k); this.soft = Math.max(this.soft, k); } } return hit;
  }
  stepDoors(dt) {
    if (dt <= 0) return; for (const q of this.gates) { if (q.k !== 'push' || q.broken) continue; const v = near(q.x, q.z); q.drv -= dt;
      if (q.net && !(q.drv > 0)) { const k = 1 - Math.exp(-dt * 14); for (let j = 0; j < 2; j++) { q.a[j] = lerp(q.a[j], q.net[j], k); q.w[j] = 0; } if (Math.abs(q.a[0] - q.net[0]) + Math.abs(q.a[1] - q.net[1]) < 0.01) { q.a = [...q.net]; q.net = null; } continue; } if (q.auto && (q.auto.t -= dt) <= 0) q.auto = null;
      for (let j = 0; j < 2; j++) { const was = q.a[j]; if (q.auto) q.w[j] += ((q.auto.a[j] - q.a[j]) * 42 - q.w[j] * 10) * dt; if (!q.w[j]) continue; q.w[j] = clamp(q.w[j], -LEAF.spin, LEAF.spin); q.a[j] += q.w[j] * dt; q.w[j] *= Math.exp(-dt * LEAF.drag); q.w[j] -= clamp(q.w[j], -0.35 * dt, 0.35 * dt);
        if (Math.abs(q.a[j]) > LEAF.max) { q.a[j] = clamp(q.a[j], -LEAF.max, LEAF.max); if (Math.abs(q.w[j]) > 2) { Snd.play('thud', v * 0.8); Fx.burst(q.x, 0.2, q.z, this.theme.floor[0], 6, 2); } q.w[j] *= -0.25; }
        if (!was && Math.abs(q.w[j]) > 0.2) Snd.play('step', v); if (Math.abs(q.a[j]) < 0.035 && Math.abs(q.w[j]) < 0.5 && !(q.drv > 0.2)) { if (was) Snd.play('step', v); q.a[j] = q.w[j] = 0; } }
      if (q.mine && !(q.drv > 0)) { if (Math.abs(q.w[0]) + Math.abs(q.w[1]) > 0.08 || q.auto) q.drv = 0.1; else { q.mine = false; q.w = [0, 0]; if (Net.on) fire('door', q.i, r2(q.a[0]), r2(q.a[1])); } } } // 멈춘 자리를 모두에게 한 번 더 알린다
  }
  layGates(edges, r) { // 여닫는 나무문과 드는 쇠창살을 번갈아 놓는다. 누구나 열 수 있어서 길이 끊기지 않는다. 보스 층에는 없다
    if (this.boss) return; const no = new Set([this.start, this.exit, this.center, this.rest ? this.id(this.rx, this.M - 1) : -1]), used = new Set(), n = Math.round(edges.length * GATE.share * (this.theme.block ? 0.5 : 1)), same = (l, c, d) => l.some((b) => b.c === c && b.d === d);
    for (const [c, d] of shuffle(edges, r)) { if (this.gates.length >= n) break; const q = this.nb(c, d); if ([c, q].some((k) => no.has(k) || used.has(k) || this.traps.has(k)) || same(this.blocks, c, d) || same(this.hurdles, c, d)) continue; used.add(c); used.add(q); const [x, z] = this.xz(c); this.gates.push({ i: this.gates.length, k: this.gates.length % 2 ? 'lift' : 'push', c, d, x: x + DX[d] * CS / 2, z: z + DZ[d] * CS / 2, o: 0, a: [0, 0], w: [0, 0], drv: 0, open: false, grab: 0 }); }
  }
  carve(r) {
    if (this.line) { const row = this.line === 'row', n = this.cells; for (let i = 0; i < n - 1; i++) this.link(row ? i : this.id(1, i), row ? 1 : 0); return; } // 한붓그리기처럼 갈림길 없는 한 줄
    const N = this.N, seen = new Uint8Array(N * N), st = [Math.floor(r() * N * N)]; seen[st[0]] = 1;
    while (st.length) {
      const c = st[st.length - 1], o = shuffle([0, 1, 2, 3], r).filter((d) => { const n = this.nb(c, d); return n >= 0 && n < N * N && !seen[n]; });
      if (!o.length) { st.pop(); continue; } const n = this.nb(c, o[0]); this.link(c, o[0]); seen[n] = 1; st.push(n);
    }
    const br = lerp(0.62, 0.36, Math.min(1, this.floor / RAMP)); // 막다른 길 일부를 터서 도망칠 고리를 만든다
    for (let c = 0; c < N * N; c++) if (this.deg(c) === 1 && r() < br) { const o = [0, 1, 2, 3].filter((d) => { const n = this.nb(c, d); return n >= 0 && n < N * N && !this.has(c, d); }); if (o.length) this.link(c, pick(o, r)); }
    for (let k = 0; k < N / 4; k++) { const x = Math.floor(r() * (N - 1)), z = Math.floor(r() * (N - 1)), a = this.id(x, z); this.link(a, 0); this.link(a, 1); this.link(a + 1, 0); this.link(a + N, 1); } // 넓은 방
    const c0 = this.id(N >> 1, N >> 1); if (this.deg(c0) < 2) for (let d = 0; d < 4; d++) this.link(c0, d);
  }
  deg(c) { let n = 0; for (let d = 0; d < 4; d++) n += this.has(c, d); return n; }
  bfs(src, ok, withBlocks) {
    const D = new Float32Array(this.W * this.H).fill(INF), q = [src]; D[src] = 0;
    for (let i = 0; i < q.length; i++) { const c = q[i]; for (let d = 0; d < 4; d++) if (this.has(c, d)) { const n = this.nb(c, d); if (D[n] < INF || (ok && !ok(c, n)) || (withBlocks && (this.blockAt(c, d) || this.gateAt(c, d)))) continue; D[n] = D[c] + 1; q.push(n); } } return D;
  }
  next(c, D) { let b = c, v = D[c]; for (let d = 0; d < 4; d++) if (this.has(c, d)) { const n = this.nb(c, d); if (D[n] < v) { v = D[n]; b = n; } } return b; } // 목적지 거리장을 따라 다음 칸
  aim() { // 보스 층의 뼈 화살표는 아직 안 울린 종 가운데 용암이 먼저 닿을 종을, 다 울리면 출구를 가리킨다
    if (!this.boss) return; const l = this.bells.filter((b) => !b.on).sort((a, b) => this.arrAt(a.x, a.z) - this.arrAt(b.x, b.z)), D = this.bfs(l.length ? l[0].c : this.exit); for (const q of this.signs) { const n = this.next(q[0], D); if (n !== q[0]) q[1] = [0, 1, 2, 3].find((d) => this.has(q[0], d) && this.nb(q[0], d) === n); }
  }
  populate(r) {
    const N = this.N, M = this.M, K = this.cells, T = this.theme, f = this.floor, free = []; for (let c = 0; c < N * M; c++) if (this.valid[c] && c !== this.start && c !== this.exit && c !== this.center) free.push(c);
    const dead = shuffle(free.filter((c) => this.deg(c) === 1 && this.ds[c] > 1), r), rest = shuffle(free.filter((c) => this.deg(c) > 1 && this.ds[c] > 2), r), used = new Set();
    const take = () => { if (dead.length) { const c = dead.shift(); used.add(c); return c; } const i = rest.findIndex((c) => this.deg(c) < 4), c = i < 0 ? undefined : rest.splice(i, 1)[0]; used.add(c); return c; };
    if (this.boss) { const D = this.bfs(this.start), E = this.bfs(this.exit), L = D[this.exit], got = []; for (const k of BELL.at) { let b = -1, bs = -1e9; for (const c of free) { const side = (D[c] + E[c] - L) / 2, v = Math.min(side, BELL.side) - Math.max(0, side - BELL.side) * 3 - Math.abs((D[c] - E[c] + L) / 2 / L - k) * 50; if (v > bs && got.every((g) => this.bfs(g)[c] >= (this.line ? 4 : 7))) { bs = v; b = c; } } got.push(b); } for (const c of got) { used.add(c); const [x, z] = this.xz(c); this.bells.push({ i: this.bells.length, c, x, z, on: false }); } for (const c of got) this.signs.push([c, 0]); let p = this.start; for (const c of [...got, this.exit]) { const Q = this.bfs(c); while (p !== c) { p = this.next(p, Q); if (this.valid[p] === 1 && this.deg(p) >= 3 && p !== this.exit && this.signs.every((q) => q[0] !== p && this.bfs(p)[q[0]] >= BELL.sign)) this.signs.push([p, 0]); } } this.aim(); [dead, rest].forEach((a) => { for (let i = a.length - 1; i >= 0; i--) if (used.has(a[i])) a.splice(i, 1); }); }
    // 보물상자 (4층부터 가끔 미믹)
    const nc = this.line ? LINE.chests : 3 + Math.floor(f / 5) + (this.np > 2 ? 1 : 0) + Math.max(0, (N - 12) >> 2);
    for (let i = 0; i < nc; i++) { const c = take(); if (c === undefined) break; const wall = [0, 1, 2, 3].find((d) => this.deg(c) === 1 ? this.has(c, (d + 2) % 4) : !this.has(c, d)) ?? 0, d = (wall + 2) % 4, [x, z] = this.xz(c), rl = this.rl, loot = [rollLoot(rl, f)]; if (rl() < CHEST.more) loot.push(rollLoot(rl, f)); if (i === 0 && T.block) loot[0] = { k: 'knife' }; this.chests.push({ i, c, x: x - DX[d] * 1.75, z: z - DZ[d] * 1.75, rot: Math.atan2(DX[d], DZ[d]), wall: true, loot, mimic: f >= 4 && i > (this.line ? 2 : 0) && r() < MIMIC[0] + MIMIC[1] * f, open: false }); }
    if (this.line) { const l = this.chests.filter((c) => !c.mimic).sort((a, b) => this.ds[a.c] - this.ds[b.c]); LINE.gift.forEach((k, i) => { if (l[i]) l[i].loot[0] = { k }; }); }
    // 길을 막는 구조물. 칼은 인원수-1개. 그 밖의 물건은 상자에서만 나온다
    const edges = []; for (let c = 0; c < N * M; c++) for (const d of [0, 1]) if (this.has(c, d) && this.valid[this.nb(c, d)] === 1 && c !== this.start && this.nb(c, d) !== this.start) edges.push([c, d]);
    if (T.block) {
      for (const [c, d] of shuffle(edges, r).slice(0, Math.round(edges.length * 0.2))) { const [x, z] = this.xz(c); this.blocks.push({ i: this.blocks.length, c, d, hp: 90, max: 90, x: x + DX[d] * CS / 2, z: z + DZ[d] * CS / 2 }); }
      const [sx, sz] = this.rest ? [this.rx * CS, this.doorZ + 1.6] : this.xz(this.start); for (let i = 0; i < this.np - 1; i++) this.items.push({ id: 'k' + i, it: { k: 'knife' }, x: sx + (i - (this.np - 2) / 2) * 0.8, z: sz + 1.1 });
    }
    // 함정은 한 칸을 통째로 차지한다. 가시 칸끼리는 붙지 않게 떼어 놓아 사이에서 숨을 고를 수 있다
    const floorCells = shuffle(rest, r), lay = (list, n, k, far, more) => { for (const c of floorCells) { if (list.length >= n) break; if (this.traps.has(c) || (far && [0, 1, 2, 3].some((d) => this.has(c, d) && this.traps.has(this.nb(c, d))))) continue; const [x, z] = this.xz(c), q = { k, c, x, z, ...more(c) }; list.push(q); this.traps.set(c, q); } };
    if (T.spikes) lay(this.spikes, Math.round(K * T.spikes), 'spike', true, () => ({ o: r() * 3.2 }));
    if (T.cracks) lay(this.cracks, Math.round(K * CRACK.share), 'crack', false, (c) => { const ns = this.has(c, 0) || this.has(c, 2), ew = this.has(c, 1) || this.has(c, 3), a = ns && ew ? (r() < 0.5 ? 0.785 : -0.785) : ns ? Math.PI / 2 : 0, v = (r() - 0.5) * 1.8, [x, z] = this.xz(c); return { s: Math.sin(a), c: Math.cos(a), x: x + Math.cos(a) * v, z: z - Math.sin(a) * v, o: r() * (CRACK.cold + CRACK.warm + CRACK.hot) }; });
    if (T.hurdle) { const no = new Set([this.start, this.exit, this.center, this.rest ? this.id(this.rx, M - 1) : -1]), l = shuffle(edges, r).filter(([c, d]) => ![c, this.nb(c, d)].some((q) => no.has(q) || this.traps.has(q)) && !this.blocks.some((b) => b.c === c && b.d === d)); for (const [c, d] of l.slice(0, Math.round(edges.length * T.hurdle))) { const [x, z] = this.xz(c); this.hurdles.push({ k: 'bar', c, d, x: x + DX[d] * CS / 2, z: z + DZ[d] * CS / 2 }); } }
    if (T.spring) for (const c of floorCells.slice(0, Math.round(K * 0.14))) { const [x, z] = this.xz(c); this.springs.push({ x: x + (r() - 0.5) * 2, z: z + (r() - 0.5) * 2, sq: 0 }); }
    // 몬스터: 미믹은 상자가 열릴 때 깨어난다
    const cap = this.line ? LINE.max : 24, nm = this.line ? Math.min(LINE.max, Math.round(K * LINE.mobs * (0.85 + this.np * 0.15))) : Math.round(((2.6 + f * 0.65) * (0.8 + this.np * 0.2) + this.tier.mobs) * (T.blast ? BLAST.mobs : this.boss ? 0.6 : 1)), mc = shuffle(free.filter((c) => this.ds[c] >= (this.rest ? 5 : 4) && !this.traps.has(c)), r), put = (type, x, z, more) => { const m = { i: this.mobs.length, type, x, z, ...more }; this.mobs.push(m); return m; }; let packs = 0;
    for (let i = 0; i < nm && this.mobs.length < cap; i++) { const [cx, cz] = this.xz(mc[i % mc.length]), x = cx + (r() - 0.5) * 2, z = cz + (r() - 0.5) * 2; let type = pick(T.mobs, r); if (type === 'imp' && packs >= (this.line ? 1 : 3)) type = pick(T.mobs.filter((k) => k !== 'imp'), r);
      if (type === 'imp') { const [lo, hi] = MOBS.imp.pack, n = lo + Math.floor(r() * (hi - lo + 1)), pack = packs++; for (let k = 0; k < n; k++) put('imp', cx + Math.sin((k / n) * TAU) * 1.1, cz + Math.cos((k / n) * TAU) * 1.1, { pack, hx: cx, hz: cz }); } // 무리와 지정된 구역
      else { if (type === 'scarab') this.nests.push([x, z]); put(type, x, z); } }
    const el = eliteAt(this.seed, f), deep = [...mc].sort((a, b) => this.ds[b] - this.ds[a]); if (el && deep.length) { const [x, z] = this.xz(deep[Math.floor(r() * deep.length * 0.4)]); this.elite = put(el, x, z); }
    if (T.boss) for (const [i, k] of [T.boss].flat().entries()) { const m = deep.filter((c) => this.deg(c) >= 3), at = T.blast ? [0.2, 0.65][i] : 0.4, [x, z] = this.xz((m.length ? m : deep)[Math.floor((m.length || deep.length) * at)]); put(k, x, z); if (k === 'rider') { for (let k = 0; k < 3; k++) put('knight', x, z, { summon: true, dormant: true }); put('steed', x, z, { dormant: true }); } }
    for (const c of this.chests) if (c.mimic) { c.mob = this.mobs.length; put('mimic', c.x, c.z, { dormant: true }); }
    this.layGates(edges, r); if (T.props) this.layProps(r); const [rx, rz] = this.xz(this.restC), off = [-999, -999], ladder = [this.ex * CS, this.final ? -2.1 : 0.55 - CS / 2]; // 휴식터가 없는 1층은 휴식터 물건을 아주 먼 곳에 둔 셈 친다
    this.restPos = this.rest ? { fire: [rx, rz], slime: [rx - 4.6, rz + 0.3], chest: [rx + 4.7, rz + 0.4], ladder, armor: [rx, this.doorZ + 0.5] } : { fire: off, slime: off, chest: off, ladder, armor: off };
    if (this.rest) this.mole = { c: this.restC, x: rx - 4.4, z: rz + 5.3, rot: Math.atan2(4.4, -5.3) }; this.stall = this.rest ? [rx - 2.5, rz + 6.1] : off; // 보물상은 늘 휴식터에서 장사한다. 곁에 강화 재료 좌판을 편다
    if (this.rest) { const rl = this.rl, loot = [{ k: rl() < 0.5 ? 'milk' : 'glue' }]; for (let i = 0; i < (this.np > 2 ? 2 : 1); i++) loot.push(rollLoot(rl, f)); this.chests.push({ i: this.chests.length, c: this.restC, x: rx + 4.7, z: rz + 0.4, rot: -Math.PI / 2, loot, rest: true, open: false }); }
  }
  layProps(r) { // 소품: 길 가운데는 비워 두고 구석과 양옆에만 놓는다. 상자, 문, 함정이 있는 칸은 건너뛴다
    const N = this.N, [k, share] = this.theme.props, D = PROP[k], no = new Set([this.start, this.exit, this.center, this.id(this.rx, this.M - 1), ...this.chests.map((c) => c.c), ...this.signs.map((s) => s[0])]), put = (x, z, more) => this.props.push({ i: this.props.length, k, x, z, hp: D.hp, ...more }), way = (c, d) => this.has(c, d) && this.has(c, d + 2) && !this.has(c, 1 - d) && !this.has(c, 3 - d);
    const l = shuffle(Array.from({ length: N * this.M }, (_, c) => c).filter((c) => this.valid[c] && !no.has(c) && !this.traps.has(c) && ![0, 1, 2, 3].some((d) => this.gateAt(c, d) || this.blockAt(c, d)) && (k !== 'pew' || way(c, 0) || way(c, 1))), r);
    for (const c of l.slice(0, Math.round(l.length * share))) { const [x, z] = this.xz(c); if (k === 'cap') { for (const [a, b] of shuffle([[-1, -1], [1, -1], [-1, 1], [1, 1]], r).slice(0, 1 + (r() < 0.4 ? 1 : 0))) { const s = 0.85 + r() * 0.4, px = x + a * (1.4 + r() * 0.15), pz = z + b * (1.4 + r() * 0.15); if (!this.springs.some((q) => dist2(q.x, q.z, px, pz) < 1.5)) put(px, pz, { s, hue: Math.floor(r() * 3) }); } }
      else { const ax = way(c, 1); for (const v of [-0.8, 0.75]) for (const u of [-1.58, 1.58]) if (r() < 0.88) put(ax ? x + v : x + u, ax ? z + u : z + v, { ax }); } }
  }
  propAt(x, z, R) { return this.props.find((p) => { if (p.gone) return false; const D = PROP[p.k]; if (p.k === 'cap') return dist2(p.x, p.z, x, z) < D.r * p.s + R; const w = p.ax ? D.d : D.w, d = p.ax ? D.w : D.d; return Math.hypot(Math.max(0, Math.abs(x - p.x) - w), Math.max(0, Math.abs(z - p.z) - d)) < R; }); }
  boxes() { // 칸마다 충돌 상자 목록
    const n = this.W * this.H; this.bx = Array.from({ length: n }, () => []); const t = 0.27, h = CS / 2, p = 0.42;
    for (let c = 0; c < n; c++) if (this.valid[c]) { const [x, z] = this.xz(c); for (let d = 0; d < 4; d++) if (!this.has(c, d)) this.bx[c].push(d % 2 ? [x + DX[d] * h - t, z - h, x + DX[d] * h + t, z + h] : [x - h, z + DZ[d] * h - t, x + h, z + DZ[d] * h + t]); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (this.pillar(c, a, b)) this.bx[c].push([x + a * h - p, z + b * h - p, x + a * h + p, z + b * h + p]); }
    const solid = (x, z, r) => { const c = this.cellAt(x, z); if (c >= 0) this.bx[c].push([x - r, z - r, x + r, z + r, 1]); };
    // 상자는 모양대로 네모난 충돌을 쓰고, 벽에 붙은 상자는 뒤쪽을 벽 속까지 채운다. 그래야 상자와 벽 사이 틈에 몸이 끼지 않는다
    for (const c of this.chests) { if (c.gone) continue; const fx = Math.round(Math.sin(c.rot)), fz = Math.round(Math.cos(c.rot)), a = [-0.44 * Math.abs(fz), 0.44 * Math.abs(fz)], b = [-0.44 * Math.abs(fx), 0.44 * Math.abs(fx)], k = c.wall ? 1.75 : 0.32, q = this.cellAt(c.x, c.z); for (const v of [0.32, -k]) { a.push(fx * v); b.push(fz * v); } if (q >= 0) this.bx[q].push([c.x + Math.min(...a), c.z + Math.min(...b), c.x + Math.max(...a), c.z + Math.max(...b), 2]); }
    for (const p of this.props) { if (p.gone) continue; const D = PROP[p.k], w = p.k === 'cap' ? D.r * p.s : p.ax ? D.d : D.w, d = p.k === 'cap' ? w : p.ax ? D.w : D.d; this.bx[this.cellAt(p.x, p.z)].push([p.x - w, p.z - d, p.x + w, p.z + d, p.k === 'cap' ? 1 : 3, 1]); } // 1 둥근 것, 3 낮아서 넘을 수 있는 것
    if (this.mole && !this.armorGone) solid(this.mole.x, this.mole.z, 0.7); for (const b of this.bells) { solid(b.x + 0.6, b.z, 0.12); solid(b.x - 0.6, b.z, 0.12); }
    if (this.rest) { solid(...this.restPos.fire, 0.6); solid(...this.stall, 0.45); if (!this.armorGone) solid(...this.restPos.slime, 0.6); const x = this.rx * CS, d = this.doorZ; for (const s of [-1, 1]) for (const z of [this.M - 1, this.M]) this.bx[this.id(this.rx, z)].push([x + (s < 0 ? -h : DOORW), d - 0.36, x + (s < 0 ? -DOORW : h), d + 0.36]); } // 휴식터 문은 좁은 문틀이라 갑옷씨 하나로 막힌다
  }
  pillar(c, a, b) { // 휴식터 안쪽처럼 사방이 트인 모서리에는 기둥이 없다
    const dx = a > 0 ? 1 : 3, dz = b > 0 ? 0 : 2, n1 = this.nb(c, dx), n2 = this.nb(c, dz); return !(this.has(c, dx) && this.has(c, dz) && n1 >= 0 && n2 >= 0 && this.has(n1, dz) && this.has(n2, dx));
  }
  shut(k, on) { const d = this.doors.find((q) => q.k === k); if (d) d.shut = on; }
  collide(p, r, barrier) { // 원과 상자 충돌. p는 {x,z}. barrier 1: 닫힌 문만 막는다(해골), true: 열린 문도 막는다(몬스터)
    const c = this.cellAt(p.x, p.z); if (c < 0) return; let hit = this.gates.length ? this.hitLeaves(p, r) : false; const x0 = p.x, z0 = p.z;
    const push = (b) => { if (b[4] === 3 && p.y > PROP.pew.h) return; if (b[4] === 1) { const ox = (b[0] + b[2]) / 2, oz = (b[1] + b[3]) / 2, R = (b[2] - b[0]) / 2 + r, dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz) || 1e-3; if (d < R) { const a = Math.atan2(dx, dz) + 0.012; p.x = ox + Math.sin(a) * R; p.z = oz + Math.cos(a) * R; hit = true; } return; } const qx = clamp(p.x, b[0], b[2]), qz = clamp(p.z, b[1], b[3]), dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz); if (d >= r) return; hit = true; if (d > 1e-4) { p.x = qx + (dx / d) * r; p.z = qz + (dz / d) * r; } else { const m = [p.x - b[0], b[2] - p.x, p.z - b[1], b[3] - p.z], k = m.indexOf(Math.min(...m)); if (k === 0) p.x = b[0] - r; else if (k === 1) p.x = b[2] + r; else if (k === 2) p.z = b[1] - r; else p.z = b[3] + r; } };
    for (let k = 0; k < 2; k++) { for (const b of this.bx[c]) push(b); for (let d = 0; d < 4; d++) if (this.has(c, d)) { const bl = this.blockAt(c, d) || this.gateAt(c, d); if (bl && bl.k !== 'push') push(d % 2 ? [bl.x - 0.35, bl.z - CS / 2, bl.x + 0.35, bl.z + CS / 2] : [bl.x - CS / 2, bl.z - 0.35, bl.x + CS / 2, bl.z + 0.35]); } }
    if (p.x !== x0 || p.z !== z0) this.soft = 0; if (barrier === 1 && this.bars.length && p.y < BAR.h && p.legs?.()) { const b = this.barNear(p.x, p.z, BAR.r + r); if (b) { const q = b[0], R = BAR.r + r; if (q.d % 2) p.x = q.x + (p.x < q.x ? -R : R); else p.z = q.z + (p.z < q.z ? -R : R); hit = true; } } // 문턱: 다리가 있으면 뛰어넘어야 하고, 없으면 밑으로 천천히 긴다
    if (barrier) for (const d of this.doors) if ((d.shut || barrier === true) && Math.abs(p.x - d.x) < CS / 2 && Math.abs(p.z - d.z) < r + 0.3) { p.z = d.z + (p.z < d.z ? -1 : 1) * (r + 0.3); hit = true; } return hit;
  }
  ray(x, z, dx, dz, max) { // 카메라용: 벽까지의 거리
    let was = -1; for (let t = 0; t < max; t += 0.12) { const px = x + dx * t, pz = z + dz * t, c = this.cellAt(px, pz); if (c < 0 || !this.valid[c]) return t; if (c !== was) { if (was >= 0 && this.gates.length) for (let d = 0; d < 4; d++) if (this.nb(was, d) === c && this.gateAt(was, d)) return t; was = c; } for (const b of this.bx[c]) if (b[4] !== 3 && px > b[0] - 0.18 && px < b[2] + 0.18 && pz > b[1] - 0.18 && pz < b[3] + 0.18) return t; } return max;
  }
  hit(x, z, dx, dz, max) { // 손으로 짚을 벽: 거리와 바깥쪽 방향 (둥근 물건은 뺀다)
    const c = this.cellAt(x, z); if (c < 0) return null; const l = [...this.bx[c]]; for (let d = 0; d < 4; d++) if (this.has(c, d)) l.push(...this.bx[this.nb(c, d)]); let best = null;
    for (const b of l) { if (b[4]) continue; let t0 = -1e9, t1 = 1e9, nx = 0, nz = 0; for (const [o, d, lo, hi, ax] of [[x, dx, b[0], b[2], 0], [z, dz, b[1], b[3], 1]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { t0 = 1e9; break; } continue; } let a = (lo - o) / d, e = (hi - o) / d; if (a > e) [a, e] = [e, a]; if (a > t0) { t0 = a; nx = ax ? 0 : -Math.sign(d); nz = ax ? -Math.sign(d) : 0; } t1 = Math.min(t1, e); } if (t0 > t1 || t0 < 0 || t0 > max) continue; if (!best || t0 < best.t) best = { t: t0, nx, nz }; } return best;
  }
  // ── 용암: 칸마다 9x9 노드에서 도착 시각을 미리 구해 둔다. 모든 접속자가 같은 값을 얻는다 ──
  initLava() {
    const n = this.W * this.H; this.arr = new Float32Array(n * NODES).fill(INF); const nz = rngOf(this.floor * 131 + this.N); this.cost = new Float32Array(n * NODES); const g = Array.from({ length: 1024 }, () => nz());
    for (let c = 0; c < n; c++) for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) { const X = (c % this.W) * SUB + i, Z = Math.floor(c / this.W) * SUB + j; this.cost[c * NODES + j * NV + i] = 0.62 + 0.76 * (g[(Math.floor(X / 5) * 31 + Math.floor(Z / 5) * 17) & 1023] * 0.65 + g[(Math.floor(X / 2) * 13 + Math.floor(Z / 2) * 37 + 5) & 1023] * 0.35); }
    if (this.rest) for (let c = 0; c < n; c++) if (this.valid[c] === 2) for (let i = 0; i < NODES; i++) this.cost[c * NODES + i] *= 0.5; // 구멍에서 터져 나온 용암은 휴식터를 빨리 메운다
    this.flood(this.rest ? [5, 6].flatMap((j) => [-1, 0, 1].map((i) => [this.center * NODES + j * NV + (NV >> 1) + i, 0])) : [[this.center * NODES + (NODES >> 1), 0]], 1); // 2층부터는 구멍 전체에서 한꺼번에 솟는다
    // 용암이 출구에 닿는 시각은 거리와 빠르기로 정해진다. 맵이 넓어져도 퍼지는 빠르기는 같다
    const L = (this.lead = this.rest ? 1.2 : 12), D = this.arr[this.exit * NODES + (NODES >> 1)], T = D / ((this.line && this.boss ? LINE.pace : LAVA.pace[this.floor - 1]) * (this.boss ? LAVA.boss : LAVA.mul)); this.tExit = L + T; this.speed = (D / T) * 1.3; for (let i = 0; i < this.arr.length; i++) if (this.arr[i] < INF) this.arr[i] = L + T * (this.arr[i] / D) ** 0.8; this.calcLA(); // 갈수록 빨라진다. 2층부터는 갑옷씨가 무너진 순간이 0초다
    if (this.rest) for (let k = 0, q = this.id(this.rx, this.M - 1); k < 40 && this.la[q] < DOOR_SLACK; k++) { this.slow(1.04); this.calcLA(); } // 문을 나선 뒤의 여유가 모자란 지도는 용암을 늦춘다
    this.dirty = true;
  }
  flood(src, k, ok) { // 다익스트라
    const A = this.arr, heap = [], up = (i) => { while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, push = (t, n) => { heap.push([t, n]); up(heap.length - 1); };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let s = i; const a = 2 * i + 1, b = a + 1; if (a < heap.length && heap[a][0] < heap[s][0]) s = a; if (b < heap.length && heap[b][0] < heap[s][0]) s = b; if (s === i) break; [heap[s], heap[i]] = [heap[i], heap[s]]; i = s; } } return t; };
    for (const [n, t] of src) { if (t < A[n]) A[n] = t; push(t, n); } const st = CS / SUB;
    while (heap.length) {
      const [t, n] = pop(); if (t > A[n] + 1e-3 && t > (this._now ?? -1)) continue; const c = Math.floor(n / NODES), j = Math.floor((n % NODES) / NV), i = (n % NODES) % NV;
      const rel = (m, w) => { const v = t + w * k; if (v < A[m] - 1e-3) { A[m] = v; push(v, m); } };
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && i + a >= 0 && i + a < NV && j + b >= 0 && j + b < NV) { const m = c * NODES + (j + b) * NV + i + a; rel(m, st * (a && b ? 1.414 : 1) * this.cost[m]); }
      const cross = (d, m) => { if (!this.has(c, d)) return; const q = this.nb(c, d); if (ok && !ok(q)) return; rel(q * NODES + m, 0); };
      if (j === NV - 1) cross(0, i); if (i === NV - 1) cross(1, j * NV); if (j === 0) cross(2, (NV - 1) * NV + i); if (i === 0) cross(3, j * NV + NV - 1);
    }
  }
  calcLA() { // la[칸]: 이 시각 전에만 떠나면 출구에 닿을 수 있다 (용암이 얕게 깔린 몇 초는 뛰어서 건넌다고 본다)
    const n = this.W * this.H, L = (this.la = new Float32Array(n).fill(-1)), at = (c) => this.arr[c * NODES + (NODES >> 1)] + 4, o = [this.exit]; L[this.exit] = at(this.exit);
    while (o.length) { let i = 0; for (let k = 1; k < o.length; k++) if (L[o[k]] > L[o[i]]) i = k; const c = o.splice(i, 1)[0]; for (let d = 0; d < 4; d++) if (this.has(c, d)) { const q = this.nb(c, d); if (this.valid[q] !== 1) continue; const v = Math.min(at(q), L[c] - 1); if (v > L[q] + 0.01) { L[q] = v; if (!o.includes(q)) o.push(q); } } }
  }

  breach(x, z, now) { // 폭탄: 가까운 벽을 트고 용암 길을 다시 계산
    let n = 0; this.broke = []; const c = this.cellAt(x, z); if (c < 0 || this.valid[c] !== 1) return 0;
    for (let d = 0; d < 4; d++) { const q = this.nb(c, d); if (q < 0 || this.valid[q] !== 1 || this.has(c, d)) continue; const [cx, cz] = this.xz(c), wd = Math.abs(d % 2 ? cx + DX[d] * CS / 2 - x : cz + DZ[d] * CS / 2 - z); if (wd < 2.7) { this.link(c, d); n++; this.broke.push([cx + DX[d] * CS / 2, cz + DZ[d] * CS / 2, d]); } }
    if (n) { this.boxes(); const src = [], A = this.arr; for (let d = 0; d < 4; d++) { const q = this.nb(c, d); if (q < 0 || !this.has(c, d)) continue; for (const o of [c, q]) for (let i = 0; i < NODES; i++) if (A[o * NODES + i] < INF) src.push([o * NODES + i, Math.max(A[o * NODES + i], A[o * NODES + i] < now ? now : 0)]); }
      this._now = now; this.flood(src, 1.5 / this.speed, (q) => this.valid[q] === 1); this._now = undefined; this.calcLA(); this.dirty = true; } return n;
  }
  arrAt(x, z) { const c = this.cellAt(x, z); if (c < 0 || !this.valid[c]) return INF; const [cx, cz] = this.xz(c), i = clamp(Math.round(((x - cx) / CS + 0.5) * SUB), 0, SUB), j = clamp(Math.round(((z - cz) / CS + 0.5) * SUB), 0, SUB); return this.arr[c * NODES + j * NV + i]; }
  lavaH(x, z, t) { const a = this.arrAt(x, z); return a >= INF ? -1 : lavaCurve(t - a); }
}

const DOORW = 1.3; // 휴식터 문 너비의 절반
const BAR = { h: 0.42, r: 0.17 }, MIMIC = [0.14, 0.02]; // 문턱의 높이와 두께 절반. 미믹 확률: 기본, 층마다 더하는 몫
const lavaMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uA: { value: 0 }, uFog: { value: new THREE.Color() }, uFar: { value: 40 }, uIce: { value: 0 } },
  vertexShader: `attribute float arr; uniform float uT,uA; varying float vS; varying vec3 vW; varying float vD;
    void main(){ float s=uT-arr; vS=s; float h; if(s<=0.) h=-.12; else if(s<1.) h=mix(-.12,.08,s); else if(s<${CREEP.toFixed(1)}) h=mix(.08,${THIN},(s-1.)/${(CREEP - 1).toFixed(1)}); else {float k=clamp((s-${CREEP.toFixed(1)})/${RISE},0.,1.); h=${THIN}+${(WALLH + 0.05 - THIN).toFixed(2)}*k*k*(3.-2.*k);}
      vec3 p=position; float wob=smoothstep(0.,2.,s)*(1.-smoothstep(${(WALLH - 0.7).toFixed(1)},${WALLH.toFixed(1)},h)); p.y=h+sin(p.x*2.3+uA*1.6)*cos(p.z*1.9-uA*1.2)*.045*wob; vW=p; vec4 m=modelViewMatrix*vec4(p,1.); vD=-m.z; gl_Position=projectionMatrix*m; }`,
  fragmentShader: `uniform float uA,uFar,uIce; uniform vec3 uFog; varying float vS; varying vec3 vW; varying float vD;
    float H(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float N(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(H(i),H(i+vec3(1,0,0)),f.x),mix(H(i+vec3(0,1,0)),H(i+vec3(1,1,0)),f.x),f.y),mix(mix(H(i+vec3(0,0,1)),H(i+vec3(1,0,1)),f.x),mix(H(i+vec3(0,1,1)),H(i+vec3(1,1,1)),f.x),f.y),f.z);}
    void main(){ if(vS<=.02) discard; vec3 p=vW*vec3(.75,1.1,.75)-vec3(0.,uA*.16,0.); float n=N(p+vec3(uA*.05,0.,uA*.07))*.62+N(p*2.3-uA*.1)*.38;
      float hot=smoothstep(.62,.2,n); float edge=1.-smoothstep(0.,1.1,vS); float v=clamp(hot+edge*.8,0.,1.);
      vec3 a=vec3(.33,.018,.02),b=vec3(1.,.12,.012),c=vec3(1.,.5,.05),d=vec3(1.,.9,.42); vec3 col=v<.3?mix(a,b,smoothstep(.12,.3,v)):v<.72?mix(b,c,smoothstep(.45,.72,v)):mix(c,d,smoothstep(.72,1.,v));
      col=mix(col,vec3(.16,.36,.5)+v*vec3(.3,.5,.6),uIce); col=mix(col,uFog+vec3(.25,.05,0.)*(1.-uIce),smoothstep(uFar*.45,uFar*1.15,vD)); gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`, side: THREE.DoubleSide,
});

const lavaSide = lavaMat.clone(); lavaSide.uniforms = lavaMat.uniforms; lavaSide.fragmentShader = lavaMat.fragmentShader.replace('if(vS<=.02) discard;', 'if(vS<-1e6) discard;'); // 옆면은 아래 끝까지 그린다

let _st; function shieldTex() { // 갑옷씨의 마법진
  if (_st) return _st; const c = document.createElement('canvas'); c.width = 512; c.height = 410; const x = c.getContext('2d'), g = x.createRadialGradient(256, 205, 20, 256, 205, 330); g.addColorStop(0, '#4fd6ff18'); g.addColorStop(1, '#4fd6ff90'); x.fillStyle = g; x.fillRect(0, 0, 512, 410); x.strokeStyle = '#c8f6ff'; x.lineJoin = 'round';
  x.lineWidth = 9; x.strokeRect(5, 5, 502, 400); for (const [r, w] of [[178, 8], [150, 4], [70, 5]]) { x.lineWidth = w; x.beginPath(); x.arc(256, 205, r, 0, TAU); x.stroke(); } x.lineWidth = 5; for (const o of [0, Math.PI]) { x.beginPath(); for (let i = 0; i < 4; i++) { const a = o + (i / 3) * TAU - Math.PI / 2; x.lineTo(256 + Math.cos(a) * 150, 205 + Math.sin(a) * 150); } x.stroke(); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, q = 164; x.fillStyle = '#e6fbff'; x.beginPath(); x.arc(256 + Math.cos(a) * q, 205 + Math.sin(a) * q, 5, 0, TAU); x.fill(); } x.beginPath(); x.arc(256, 195, 30, 0, TAU); x.rect(240, 215, 32, 22); x.stroke(); x.fillStyle = '#2c1a3b'; x.beginPath(); x.arc(245, 194, 8, 0, TAU); x.arc(268, 192, 6, 0, TAU); x.fill(); _st = new THREE.CanvasTexture(c); _st.colorSpace = THREE.SRGBColorSpace; return _st;
}

// ── 층 하나의 장면 ──
class FloorView {
  constructor(F) { this.F = F; this.g = new THREE.Group(); this.junk = new Junk(this); this.torches = []; this.souls = new Map(); this.buildStatic(); this.buildLava(); this.buildProps(); }
  buildStatic() {
    if (this.st) { this.g.remove(this.st); this.st.geometry.dispose(); } const F = this.F, T = F.theme, b = new GB(), h = CS / 2, sh = (y) => clamp(0.66 + y * 0.12, 0.6, 1.04), first = !this.torches.length; let r = rngOf(F.floor * 97 + 5); this.glowB = new GB(); const deep = T.water ? T.water + 0.02 : 0;
    const wallSeg = (x, z, d) => { // 울퉁불퉁한 돌을 쌓아 벽 하나를 만든다
      const ax = d % 2, cx = x + DX[d] * h, cz = z + DZ[d] * h; b.add('b', T.trim, [cx, WALLH / 2, cz], ax ? [0.36, WALLH, CS] : [CS, WALLH, 0.36], [0, 0, 0], sh); if (deep) b.add('b', T.trim, [cx, -0.2, cz], ax ? [0.6, 0.42, CS] : [CS, 0.42, 0.6]);
      const rows = 4, rh = WALLH / rows; for (let j = 0; j < rows; j++) { let u = -h + 0.3; const off = j % 2 ? 0.45 : 0; while (u < h - 0.3) { const w = Math.min((u === -h + 0.3 && off ? 0.7 : 1.05) + r() * 0.5, h - 0.3 - u); if (w > 0.25) { const m = u + w / 2, t = 0.5 + r() * 0.13, y = rh * (j + 0.5), hh = rh - 0.07; b.add('b', pick(T.wall, r), ax ? [cx, y, cz + m] : [cx + m, y, cz], ax ? [t, hh, w - 0.07] : [w - 0.07, hh, t], [(r() - 0.5) * 0.02, (r() - 0.5) * 0.025, 0], sh); } u += w; } }
    };
    const pil = new Set();
    for (let c = 0; c < F.W * F.H; c++) if (F.valid[c]) {
      r = rngOf(F.floor * 97 + c * 7919); const [x, z] = F.xz(c), rest = F.valid[c] === 2; // 칸마다 난수를 따로 써서 벽이 부서져도 다른 칸 모양은 그대로다
      const fy = rest ? 0 : -deep; b.add('b', T.trim, [x, fy - 0.14, z], [CS, 0.2, CS]);
      const n = 3, s = CS / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const col = rest ? pick(['#a07a5a', '#94704f', '#ab8462'], r) : T.id === 'gate' && i === 1 && (c % F.W) === (F.W >> 1) ? '#b5414b' : pick(T.floor.slice(0, T.id === 'gate' ? 1 : 2), r); b.add('b', col, [x - h + s * (i + 0.5), fy - 0.03 - r() * 0.03, z - h + s * (j + 0.5)], [s - 0.07, 0.1, s - 0.07], [0, 0, 0], () => 0.9 + r() * 0.03); }
      b.add('b', T.ceil, [x, WALLH + 0.1, z], [CS, 0.2, CS]); if (r() < 0.6) b.add('b', T.trim, [x, WALLH - 0.1, z], r() < 0.5 ? [CS, 0.22, 0.32] : [0.32, 0.22, CS]);
      for (let d = 0; d < 4; d++) if (!F.has(c, d)) { const q = F.nb(c, d); if (d < 2 || q < 0 || !F.valid[q]) wallSeg(x, z, d); }
      for (const [a, e] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (F.pillar(c, a, e)) { const px = x + a * h, pz = z + e * h, k = px + '_' + pz; if (pil.has(k)) continue; pil.add(k); b.add('b', T.wall[0], [px, WALLH / 2, pz], [0.72, WALLH, 0.72], [0, 0, 0], sh); b.add('b', T.trim, [px, 0.16 - deep / 2, pz], [0.9, 0.32 + deep, 0.9]); b.add('b', T.trim, [px, WALLH - 0.2, pz], [0.94, 0.34, 0.94]); }
      const walls = [0, 1, 2, 3].filter((d) => !F.has(c, d) && !(c === F.exit && d === 2)); if (walls.length && (rest ? r() < 0.8 : r() < 0.42 || c === F.start || c === F.exit)) { const d = pick(walls, r); if (first) this.torches.push([x + DX[d] * (h - 0.42), 2.15, z + DZ[d] * (h - 0.42), rest, d]); }
      if (!rest && c !== F.exit) this.decorate(b, c, x, z, walls, r);
    }
    this.torches.forEach((q, i) => { if (!q[5] && F.has(F.cellAt(q[0], q[2]), q[4])) { q[5] = true; if (this.flames) this.flames[i].visible = false; } });
    for (const [x, y, z, , d, gone] of this.torches) { if (gone) continue; b.add('b', '#5a3a22', [x + DX[d] * 0.1, y - 0.22, z + DZ[d] * 0.1], [0.13, 0.42, 0.13], [0.3 * DZ[d], 0, -0.3 * DX[d]]); b.add('c', T.trim, [x, y, z], [0.12, 0.09, 0.12]); }
    if (F.rest) { // 타고 올라온 구멍과 사다리 끝, 갑옷씨가 막고 선 좁은 문
      const [x, z] = F.hole, d = F.doorZ, w = CS / 2 - DOORW, m = DOORW + w / 2; b.add('c', '#160c14', [x, 0.03, z], [0.92, 0.03, 0.92]); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; b.add('b', i % 2 ? '#7b6a78' : '#8d7a88', [x + Math.sin(a) * 1.02, 0.07, z + Math.cos(a) * 1.02], [0.44, 0.16 + r() * 0.08, 0.3], [0, a, 0]); }
      for (const s of [-1, 1]) { b.add('b', '#b5793f', [x + s * 0.32, 0.42, z + 0.55], [0.1, 0.95, 0.1], [0.12, 0, 0]); b.add('b', T.wall[0], [x + s * m, WALLH / 2, d], [w, WALLH, 0.72], [0, 0, 0], sh).add('b', T.trim, [x + s * (DOORW + 0.1), WALLH / 2, d], [0.24, WALLH, 0.84]); } b.add('c', '#d99a5a', [x, 0.6, z + 0.57], [0.045, 0.66, 0.045], [0, 0, Math.PI / 2]).add('b', T.wall[1], [x, 3.2, d], [DOORW * 2, 0.8, 0.7]).add('b', T.trim, [x, 2.78, d], [DOORW * 2 + 0.5, 0.2, 0.86]).add('b', '#4fd6ff', [x, 3.15, d + 0.4], [0.34, 0.34, 0.06], [0, 0, 0.785]);
    }
    const [sx, sz] = F.xz(F.start); if (!F.rest) b.add('b', '#5a3a22', [sx, 0.02, sz - 1.4], [1.3, 0.1, 1.3]).add('b', '#1a1018', [sx, 0.04, sz - 1.4], [1.0, 0.1, 1.0]); if (!F.rest) for (const d of [-1, 1]) b.add('b', '#b5793f', [sx + d * 0.32, 0.4, sz - 1.2], [0.1, 0.9, 0.1], [0.3, 0, 0]);
    const [cx, cz] = F.xz(F.center); if (!F.rest) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.add('l', '#4a2a30', [cx + Math.sin(a) * 1.25, 0.05, cz + Math.cos(a) * 1.25], [0.36, 0.22 + r() * 0.16, 0.3], [a, a, 0]); }
    this.signs = F.boss ? F.signs.map((q) => { const k = mesh([[0, 0, 0, 1.7], [0.3, 0.6, -0.7, 0.95], [-0.3, 0.6, 0.7, 0.95]].flatMap(([u, v, ry, l]) => [['b', '#fff8e6', [u, 0.09, v], [0.15, 0.08, l], [0, ry, 0]], ...[-1, 1].flatMap((e) => [-0.08, 0.08].map((w) => ['s', '#fff8e6', [u + Math.sin(ry) * e * l / 2 + Math.cos(ry) * w, 0.09, v + Math.cos(ry) * e * l / 2 - Math.sin(ry) * w], [0.11, 0.06, 0.11]]))])), [x, z] = F.xz(q[0]); k.position.set(x, 0, z); k.rotation.y = Math.atan2(DX[q[1]], DZ[q[1]]); this.g.add(k); return { k, q }; }) : [];
    if (!F.boss) for (const [c, d] of F.signs) { const [x, z] = F.xz(c), a = Math.atan2(DX[d], DZ[d]), P = (u, v) => [x + Math.cos(a) * u + Math.sin(a) * v, 0.09, z - Math.sin(a) * u + Math.cos(a) * v]; for (const [u, v, ry, l] of [[0, 0, 0, 1.7], [0.3, 0.6, -0.7, 0.95], [-0.3, 0.6, 0.7, 0.95]]) { b.add('b', '#fff8e6', P(u, v), [0.15, 0.08, l], [0, a + ry, 0]); for (const e of [-1, 1]) for (const w of [-0.08, 0.08]) { const q = P(u + Math.sin(ry) * e * l / 2 + Math.cos(ry) * w, v + Math.cos(ry) * e * l / 2 - Math.sin(ry) * w); b.add('s', '#fff8e6', q, [0.11, 0.06, 0.11]); } } }
    for (const q of F.hurdles) this.hurdle(b, q, T, r); for (const q of F.cracks) for (const [u, v, l, a] of this.veins(q)) b.add('b', '#180a0c', this.onCell(q, u, v, 0.022), [l + 0.12, 0.012, 0.3], [0, Math.atan2(q.s, q.c) - Math.PI / 2 + a, 0]);
    if (F.rest) this.restDecor(b, r); this.st = new THREE.Mesh(b.geo(), Mat.world); this.g.add(this.st);
  }
  onCell(q, u, v, y) { return [q.x + u * q.s + v * q.c, y, q.z + u * q.c - v * q.s]; } // 균열 위의 자리: u 균열을 따라, v 가로질러
  veins(q) { // 지그재그 본줄기와 곁가지: [u, v, 길이, 각도]
    const r = rngOf(q.c * 91 + (q.x * 7 + q.z) | 0), l = [], n = 6, step = CRACK.len / n; let v0 = 0; for (let i = 0; i < n; i++) { const v1 = clamp((i % 2 ? -1 : 1) * (0.12 + r() * 0.3), -0.45, 0.45), u = -CRACK.len / 2 + step * (i + 0.5), a = Math.atan2(v1 - v0, step); l.push([u, (v0 + v1) / 2, Math.hypot(step, v1 - v0), a]); if (r() < 0.75) { const s = r() < 0.5 ? -1 : 1; l.push([u + 0.12, v1 + s * 0.24, 0.5, s * (0.8 + r() * 0.5)]); } v0 = v1; } return l;
  }
  hurdle(b, q, T, r) { // 문턱: 구역마다 다른 재료로 낮게 가로막는다
    const ax = q.d % 2, id = T.id, P = (u, y, v = 0) => (ax ? [q.x + v, y, q.z + u] : [q.x + u, y, q.z + v]), S = (u, y, v) => (ax ? [v, y, u] : [u, y, v]), roll = ax ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2];
    if (id === 'church') { b.add('b', '#7a4a2e', P(0, 0.36), S(CS - 0.6, 0.1, 0.24)).add('b', '#5a3422', P(0, 0.05), S(CS - 0.6, 0.1, 0.3)); for (let i = -4; i <= 4; i++) b.add('c', '#d8a53c', P(i * 0.5, 0.2), [0.045, 0.26, 0.045]); }
    else if (id === 'jail' || id === 'sewer') { for (const y of [0.16, 0.38]) b.add('c', id === 'jail' ? '#8b84a0' : '#8a9a5a', P(0, y), [0.055, CS - 0.6, 0.055], roll); for (let i = -2; i <= 2; i++) b.add('c', '#5c5470', P(i * 1.05, 0.21), [0.05, 0.44, 0.05]); }
    else if (id === 'mush' || id === 'glow') { b.add('c', id === 'glow' ? '#4a5f78' : '#9a6a48', P(0, 0.2), [0.19, CS - 0.5, 0.19], roll); for (let i = 0; i < 4; i++) (id === 'glow' ? this.glowB : b).add('h', pick(id === 'glow' ? GLOWS : ['#ff9be0', '#ffd977'], r), P(-1.8 + i * 1.2 + r() * 0.3, 0.38), [0.13, 0.1, 0.13]); }
    else if (id === 'ice' || id === 'crystal') for (let i = 0; i < 9; i++) b.add('k', pick(id === 'ice' ? ['#e6fbff', '#a6e3fb'] : ['#c9b8ff', '#9fd8ff'], r), P(-2 + i * 0.5, 0.2, (r() - 0.5) * 0.16), [0.24, 0.42 + r() * 0.1, 0.2], [(r() - 0.5) * 0.5, r() * 3, (r() - 0.5) * 0.5]);
    else if (id === 'sand') { b.add('c', '#c99e5c', P(0, 0.21), [0.21, CS - 0.7, 0.21], roll); for (const u of [-1.4, 0.1, 1.5]) b.add('c', '#a5713a', P(u, 0.21), [0.235, 0.12, 0.235], roll); }
    else { b.add('b', T.trim, P(0, 0.13), S(CS - 0.5, 0.26, 0.3)); for (let i = 0; i < 5; i++) b.add('b', pick(T.wall, r), P(-1.8 + i * 0.9, 0.33), S(0.84, 0.16, 0.36), [0, (r() - 0.5) * 0.06, 0]); }
  }
  decorate(b, c, x, z, walls, r) {
    const h = CS / 2 - 0.35, id = this.F.theme.id, cor = [[-1, -1], [1, -1], [-1, 1], [1, 1]], [a, e] = pick(cor, r), px = x + a * (h - 0.45), pz = z + e * (h - 0.45), g = this.glowB, wd = walls.length ? pick(walls, r) : -1, wx = x + DX[wd] * h, wz = z + DZ[wd] * h, u = (r() - 0.5) * 3, ax = wd % 2;
    if (id === 'jail') { if (r() < 0.45) { b.add('c', BONE, [px, 0.08, pz], [0.05, 0.6, 0.05], [Math.PI / 2, 0, r() * 3]).add('s', BONE, [px + 0.2, 0.14, pz + 0.12], 0.16).add('s', DARK, [px + 0.13, 0.17, pz + 0.02], 0.05); } if (wd >= 0 && r() < 0.4) for (let i = 0; i < 4; i++) b.add('t', '#5c5470', [wx + (ax ? 0 : u), 2.9 - i * 0.17, wz + (ax ? u : 0)], [0.09, 0.11, 0.1], [0, i % 2 ? Math.PI / 2 : 0, 0]); }
    if (id === 'vine') { if (wd >= 0) for (let i = 0; i < 5; i++) { const o = u + (r() - 0.5) * 1.6, l = 0.7 + r() * 1.7; b.add('c', '#4d8a3f', [wx + (ax ? 0 : o), WALLH - l / 2, wz + (ax ? o : 0)], [0.045, l, 0.045]); for (let k = 0; k < l * 3; k++) b.add('l', r() < 0.5 ? '#6fbf4d' : '#58a645', [wx + (ax ? -DX[wd] * 0.06 : o + (r() - 0.5) * 0.24), WALLH - k * 0.33 - 0.2, wz + (ax ? o + (r() - 0.5) * 0.24 : -DZ[wd] * 0.06)], [0.13, 0.07, 0.13], [r(), r() * 3, r()]); } if (r() < 0.4) { b.add('q', '#c4693f', [px, 0.22, pz], [0.26, 0.44, 0.26], [Math.PI, 0, 0]); for (let k = 0; k < 6; k++) b.add('l', '#6fbf4d', [px + Math.sin(k) * 0.2, 0.62 + (k % 3) * 0.14, pz + Math.cos(k) * 0.2], [0.2, 0.09, 0.2], [k, k, 0]); b.add('l', '#ff8fb0', [px, 1.0, pz], 0.12); } }
    if (id === 'web') { if (r() < 0.6) { b.add('b', '#c08a52', [px, 0.35, pz], 0.7, [0, r(), 0]).add('b', '#8a5a34', [px, 0.35, pz], [0.74, 0.1, 0.74], [0, 0, 0]); if (r() < 0.5) b.add('b', '#d39c60', [px, 0.92, pz], 0.46, [0, r() * 2, 0]); } }
    if (id === 'ice') { if (r() < 0.55) for (let i = 0; i < 3; i++) (g || b).add('k', pick(['#d8f6ff', '#a6e3fb', '#7fcdf0'], r), [px + (i - 1) * 0.3, 0.4 + r() * 0.2, pz + (r() - 0.5) * 0.4], [0.2, 0.9 + r() * 0.6, 0.2], [(r() - 0.5) * 0.5, r(), (r() - 0.5) * 0.5]); for (let i = 0; i < 4; i++) if (r() < 0.6) b.add('k', '#e6fbff', [x + (r() - 0.5) * 4, WALLH - 0.25, z + (r() - 0.5) * 4], [0.09, 0.5 + r() * 0.5, 0.09], [Math.PI, 0, 0]); }
    if (id === 'mush') { if (r() < 0.65) for (let i = 0; i < 3; i++) { const s = 0.5 + r() * 0.8, qx = px + (r() - 0.5) * 0.8, qz = pz + (r() - 0.5) * 0.8; b.add('q', '#f5dcc4', [qx, 0.25 * s, qz], [0.1 * s, 0.5 * s, 0.1 * s]); (g || b).add('h', pick(['#5ff0c0', '#ff9be0', '#ffd977'], r), [qx, 0.46 * s, qz], [0.32 * s, 0.26 * s, 0.32 * s]); } }
    if (id === 'sand') { if (r() < 0.5) b.add('s', '#f0d59b', [px, -0.02, pz], [0.9, 0.35, 0.8]); if (r() < 0.35) b.add('q', '#c4693f', [px, 0.32, pz], [0.22, 0.6, 0.22]).add('c', '#8a4526', [px, 0.64, pz], [0.16, 0.07, 0.16]); if (wd >= 0 && r() < 0.4) b.add('b', '#4f9c8f', [wx + (ax ? 0 : u), 1.7, wz + (ax ? u : 0)], ax ? [0.1, 0.8, 0.6] : [0.6, 0.8, 0.1]).add('s', '#ffd24a', [wx + (ax ? 0 : u), 1.8, wz + (ax ? u : 0)], [0.16, 0.16, 0.16]); }
    if (id === 'forge') { if (r() < 0.45) { b.add('b', '#4a4650', [px, 0.2, pz], [0.4, 0.4, 0.34]).add('b', '#6a6672', [px, 0.48, pz], [0.72, 0.18, 0.36], [0, r(), 0]); if (r() < 0.5) (g || b).add('b', '#ff8a3c', [px, 0.6, pz], [0.34, 0.05, 0.08], [0, r() * 2, 0]); } if (wd >= 0 && r() < 0.5) for (let i = 0; i < 3; i++) b.add('c', '#8a8794', [wx + (ax ? 0 : u + (i - 1) * 0.34), 2.0, wz + (ax ? u + (i - 1) * 0.34 : 0)], [0.03, 1.1 + r() * 0.4, 0.03]).add('k', '#b9b6c4', [wx + (ax ? 0 : u + (i - 1) * 0.34), 2.75, wz + (ax ? u + (i - 1) * 0.34 : 0)], [0.09, 0.3, 0.09]); }
    if (id === 'crystal') { if (r() < 0.6) for (let i = 0; i < 4; i++) (g || b).add('k', pick(['#c9b8ff', '#9fd8ff', '#ffc4f0'], r), [px + (i - 1.5) * 0.26, 0.45 + r() * 0.3, pz + (r() - 0.5) * 0.5], [0.17, 0.9 + r() * 0.9, 0.17], [(r() - 0.5) * 0.7, r(), (r() - 0.5) * 0.7]); if (wd >= 0 && r() < 0.5) for (let i = 0; i < 3; i++) (g || b).add('k', pick(['#c9b8ff', '#9fd8ff'], r), [wx + (ax ? -DX[wd] * 0.1 : u + (i - 1) * 0.3), 1.9 + r() * 0.7, wz + (ax ? u + (i - 1) * 0.3 : -DZ[wd] * 0.1)], [0.12, 0.6, 0.12], [ax ? 0 : -DZ[wd] * 1.1, 0, ax ? DX[wd] * 1.1 : 0]); }
    if (id === 'thorn') { if (r() < 0.6) { for (let k = 0; k < 7; k++) b.add('c', '#4b3a44', [px + Math.sin(k * 2.1) * 0.24, 0.32 + (k % 3) * 0.12, pz + Math.cos(k * 2.1) * 0.24], [0.04, 0.8, 0.04], [Math.sin(k) * 0.9, k, Math.cos(k * 1.7) * 0.9]).add('l', k % 3 ? '#5d7a4a' : '#4c6840', [px + Math.sin(k * 1.4) * 0.34, 0.3 + (k % 4) * 0.13, pz + Math.cos(k * 1.4) * 0.34], [0.19, 0.12, 0.19], [k, k, 0]); b.add('l', '#d2455e', [px, 0.86, pz], 0.12); } if (wd >= 0 && r() < 0.5) for (let i = 0; i < 4; i++) { const o = u + (i - 1.5) * 0.3, l = 0.8 + r() * 1.4; b.add('c', '#4b3a44', [wx + (ax ? 0 : o), WALLH - l / 2, wz + (ax ? o : 0)], [0.05, l, 0.05]).add('k', '#6b5a64', [wx + (ax ? -DX[wd] * 0.08 : o), WALLH - l * 0.6, wz + (ax ? o : -DZ[wd] * 0.08)], [0.05, 0.16, 0.05], [0.8, r() * 3, 0.8]); } }
    if (id === 'hall') { if (wd >= 0) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.add('b', i % 2 ? '#2a2340' : '#352b52', [wx + (ax ? 0 : s * (1.2 + i * 0.3)), 2 - i * 0.12, wz + (ax ? s * (1.2 + i * 0.3) : 0)], ax ? [0.1 + i * 0.03, 3.1 - i * 0.3, 0.3] : [0.3, 3.1 - i * 0.3, 0.1 + i * 0.03]); if (r() < 0.45) { b.add('c', '#2a2340', [px, 0.3, pz], [0.2, 0.6, 0.2]); for (let i = 0; i < 3; i++) { const y = 0.7 + (i % 2) * 0.12, a = i * 2.1; b.add('c', '#d8cff0', [px + Math.sin(a) * 0.12, y, pz + Math.cos(a) * 0.12], [0.05, 0.24, 0.05]); (g || b).add('k', '#c9a8ff', [px + Math.sin(a) * 0.12, y + 0.2, pz + Math.cos(a) * 0.12], [0.04, 0.14, 0.04]); } } }
    if (id === 'sewer') { if (wd >= 0 && r() < 0.6) { const y = 1.5 + r(); b.add('c', '#7d8a66', [wx, y, wz], [0.42, 0.34, 0.42], ax ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]).add('c', '#1c2418', [wx - DX[wd] * 0.06, y, wz - DZ[wd] * 0.06], [0.32, 0.32, 0.32], ax ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]); for (let i = 0; i < 4; i++) b.add('l', '#7bab4f', [wx - DX[wd] * 0.1 + (ax ? 0 : (i - 1.5) * 0.14), y - 0.4 - i * 0.2, wz - DZ[wd] * 0.1 + (ax ? (i - 1.5) * 0.14 : 0)], [0.1, 0.24, 0.1]); } if (r() < 0.5) for (let i = 0; i < 4; i++) b.add('l', pick(['#5f8f3e', '#7bab4f', '#4c7a34'], r), [px + (r() - 0.5) * 0.9, -0.08, pz + (r() - 0.5) * 0.9], [0.34, 0.1, 0.3], [0, r() * 3, 0]); }
    if (id === 'ember') { if (r() < 0.55) for (let i = 0; i < 6; i++) (i % 3 ? b : g || b).add('l', i % 3 ? '#2c1a1e' : pick(['#ff6a2a', '#ffb04a'], r), [px + (r() - 0.5) * 0.7, 0.14 + (i % 2) * 0.16, pz + (r() - 0.5) * 0.7], [0.26, 0.2, 0.26], [r() * 3, r() * 3, 0]); if (wd >= 0 && r() < 0.45) { b.add('b', '#2f1c22', [wx, 0.9, wz], ax ? [0.5, 1.8, 1.7] : [1.7, 1.8, 0.5]); (g || b).add('b', '#ff5a1e', [wx - DX[wd] * 0.22, 0.75, wz - DZ[wd] * 0.22], ax ? [0.1, 0.8, 1.0] : [1.0, 0.8, 0.1]).add('b', '#ffc04a', [wx - DX[wd] * 0.25, 0.55, wz - DZ[wd] * 0.25], ax ? [0.1, 0.36, 0.7] : [0.7, 0.36, 0.1]); } }
    if (id === 'glow') { // 벽에 층층이 돋은 선반버섯, 천장에서 늘어진 빛줄기, 바닥의 꼬마버섯
      if (wd >= 0 && r() < 0.75) for (let i = 0; i < 5; i++) { const o = u + (r() - 0.5) * 1.5, y = 0.7 + r() * 2.1, s = 0.16 + r() * 0.2; (g || b).add('h', pick(GLOWS, r), [wx + (ax ? 0 : o), y, wz + (ax ? o : 0)], [s, s * 0.5, s]); b.add('c', '#8fa8c0', [wx + (ax ? 0 : o), y - 0.02, wz + (ax ? o : 0)], [s * 0.9, 0.04, s * 0.9]); }
      for (let i = 0; i < 5; i++) if (r() < 0.55) { const X = x + (r() - 0.5) * 4, Z = z + (r() - 0.5) * 4, l = 0.25 + r() * 0.75; b.add('c', '#4a6d95', [X, WALLH - l / 2, Z], [0.012, l, 0.012]); (g || b).add('s', pick(GLOWS, r), [X, WALLH - l, Z], 0.035 + r() * 0.025); }
      if (r() < 0.6) for (let i = 0; i < 4; i++) { const s = 0.08 + r() * 0.1, X = px + (r() - 0.5) * 0.9, Z = pz + (r() - 0.5) * 0.9; b.add('c', '#cfe3ee', [X, s, Z], [s * 0.3, s * 2, s * 0.3]); (g || b).add('h', pick(GLOWS, r), [X, s * 1.9, Z], [s, s * 0.8, s]); } }
    if (id === 'church') { // 붉은 양탄자, 색유리 창, 촛대
      const F = this.F, ns = F.has(c, 0) && F.has(c, 2), ew = F.has(c, 1) && F.has(c, 3); if (ns !== ew) b.add('b', '#8e2f45', [x, 0.014, z], ns ? [1.5, 0.02, CS] : [CS, 0.02, 1.5]);
      if (wd >= 0 && r() < 0.7) { const s = r() < 0.5 ? -1 : 1, o = s * 1.3, G = pick([['#ff6b7a', '#ffd24a', '#5fb8ff'], ['#7ae08a', '#5fb8ff', '#c08bff'], ['#ffb04a', '#ff6b7a', '#c08bff']], r), at = (v, y, k = 0) => [wx - DX[wd] * k + (ax ? 0 : o + v), y, wz - DZ[wd] * k + (ax ? o + v : 0)], S = (w, h, t) => (ax ? [t, h, w] : [w, h, t]); b.add('b', '#2c2438', at(0, 1.75), S(1.16, 1.9, 0.12)).add('c', '#2c2438', at(0, 2.7), [0.58, 0.12, 0.58], ax ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]); for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) (g || b).add('b', G[(i + j) % 3], at((i - 0.5) * 0.5, 1.05 + j * 0.45, 0.05), S(0.44, 0.39, 0.06)); (g || b).add('c', G[2], at(0, 2.74, 0.05), [0.34, 0.06, 0.34], ax ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]); }
      if (r() < 0.35) { b.add('c', '#b98a3a', [px, 0.05, pz], [0.2, 0.08, 0.2]).add('c', '#d8a53c', [px, 0.62, pz], [0.035, 1.15, 0.035]).add('b', '#d8a53c', [px, 1.18, pz], [0.56, 0.05, 0.05]); for (const q of [-0.25, 0, 0.25]) { b.add('c', '#fff3dc', [px + q, 1.3 + (q ? 0 : 0.08), pz], [0.04, 0.22, 0.04]); (g || b).add('k', '#ffd24a', [px + q, 1.48 + (q ? 0 : 0.08), pz], [0.035, 0.14, 0.035]); } } }
    if (this.F.theme.void) { // 공허: 떠다니는 돌조각, 천장과 벽에 박힌 별, 금이 가서 새는 빛
      const V = ['#c08bff', '#5ff0e0', '#ff8fe0', '#fff3ff']; for (let i = 0; i < 6; i++) if (r() < 0.7) (g || b).add('s', pick(V, r), [x + (r() - 0.5) * 4.4, WALLH - 0.04, z + (r() - 0.5) * 4.4], 0.025 + r() * 0.035);
      if (wd >= 0) for (let i = 0; i < 4; i++) { const o = u + (r() - 0.5) * 1.8, y = 0.5 + r() * 2.6; (g || b).add('l', pick(V, r), [wx - DX[wd] * 0.3 + (ax ? 0 : o), y, wz - DZ[wd] * 0.3 + (ax ? o : 0)], [0.05 + r() * 0.05, 0.12 + r() * 0.14, 0.05 + r() * 0.05], [r() * 3, r() * 3, 0]); }
      if (r() < 0.55) for (let i = 0; i < 3; i++) b.add('l', pick(this.F.theme.wall, r), [px + (r() - 0.5) * 0.7, 2.5 + r() * 0.7, pz + (r() - 0.5) * 0.7], [0.16 + r() * 0.16, 0.12 + r() * 0.1, 0.16 + r() * 0.16], [r() * 3, r() * 3, 0]); }
    if (id === 'gate') { if (wd >= 0) { b.add('b', '#b5414b', [wx + (ax ? 0 : 0), 1.9, wz], ax ? [0.08, 2.0, 1.0] : [1.0, 2.0, 0.08]).add('b', '#ffd24a', [wx, 2.1, wz], ax ? [0.12, 0.4, 0.4] : [0.4, 0.4, 0.12], [ax ? 0.785 : 0, 0, ax ? 0 : 0.785]); } if (r() < 0.25) b.add('b', '#7d86a5', [px, 0.3, pz], [0.6, 0.6, 0.6]).add('q', '#98a2c0', [px, 0.95, pz], [0.24, 0.7, 0.2]).add('c', '#98a2c0', [px, 1.45, pz], [0.16, 0.26, 0.16]); }
  }
  restDecor(b, r) {
    const F = this.F, [x, z] = F.restPos.fire; for (const [q, w, c] of [[4.6, 4.6, '#7d4f86'], [3.8, 3.8, '#a56fae'], [3.2, 3.2, '#7d4f86']]) b.add('c', c, [x, 0.022 + (4.6 - q) * 0.012, z], [q / 1.55, 0.02, w / 1.55]);
    for (const a of [0.9, 2.3, 3.9, 5.4]) b.add('c', '#8a5a34', [x + Math.sin(a) * 2.15, 0.2, z + Math.cos(a) * 2.15], [0.2, 1.1, 0.2], [Math.PI / 2, 0, a + Math.PI / 2]);
    for (let i = 0; i < 7; i++) { const s = 0.5 + r() * 0.35, sx = i % 2 ? 1 : -1; b.add('b', pick(['#c08a52', '#b07a45'], r), [x + sx * (6.2 - r() * 0.4), s / 2, z + (r() - 0.5) * 11], s, [0, r(), 0]); }
    for (let i = 0; i < 12; i++) b.add('b', pick(['#ff7a59', '#4fc3f7', '#ffd24a', '#b98cff'], r), [x - 6.6 + i * 1.2, 3.1 - Math.sin((i / 11) * Math.PI) * 0.35, z + 3.4], [0.32, 0.36, 0.03], [0, 0, 0.785]);
  }
  buildLava() {
    const F = this.F, cells = []; for (let c = 0; c < F.W * F.H; c++) if (F.valid[c]) cells.push(c); this.lc = cells; const n = cells.length, P = new Float32Array(n * NODES * 3), I = [];
    cells.forEach((c, k) => { const [x, z] = F.xz(c); for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) { const q = (k * NODES + j * NV + i) * 3; P[q] = x + (i / SUB - 0.5) * CS; P[q + 2] = z + (j / SUB - 0.5) * CS; } for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) { const a = k * NODES + j * NV + i; I.push(a, a + NV, a + 1, a + 1, a + NV, a + NV + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); this.la = new THREE.BufferAttribute(new Float32Array(n * NODES), 1); g.setAttribute('arr', this.la); g.setIndex(I); this.lava = new THREE.Mesh(g, lavaMat); this.lava.frustumCulled = false; this.g.add(this.lava);
  }
  // 옆 칸보다 용암이 늦게 닿은 곳(방금 터진 벽)은 두 수면의 높이가 달라 속이 빈 판처럼 보인다. 그 사이를 용암 벽으로 메운다
  skirt() {
    if (this.sk) { this.g.remove(this.sk); this.sk.geometry.dispose(); this.sk = null; } const F = this.F, A = F.arr, P = [], T = [], edge = [(i) => (NV - 1) * NV + i, (j) => j * NV + NV - 1], opp = [(i) => i, (j) => j * NV];
    for (const c of this.lc) { const [x, z] = F.xz(c); for (const d of [0, 1]) if (F.has(c, d)) { const q = F.nb(c, d); if (q < 0 || !F.valid[q]) continue; let df = 0; for (let i = 0; i < NV; i++) df = Math.max(df, Math.abs(A[c * NODES + edge[d](i)] - A[q * NODES + opp[d](i)])); if (df < 0.25) continue; const v = (i, far) => { const u = (i / SUB - 0.5) * CS; P.push(d ? x + CS / 2 : x + u, 0, d ? z + u : z + CS / 2); T.push(far ? A[q * NODES + opp[d](i)] : A[c * NODES + edge[d](i)]); }; for (let i = 0; i < SUB; i++) { v(i, 0); v(i + 1, 0); v(i, 1); v(i, 1); v(i + 1, 0); v(i + 1, 1); } } }
    if (!P.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('arr', new THREE.Float32BufferAttribute(T, 1)); this.sk = new THREE.Mesh(g, lavaSide); this.sk.frustumCulled = false; this.g.add(this.sk);
  }
  syncLava() { this.skirt(); const A = this.F.arr; this.lc.forEach((c, k) => { for (let i = 0; i < NODES; i++) this.la.array[k * NODES + i] = A[c * NODES + i]; }); this.la.needsUpdate = true; this.F.dirty = false; }
  buildProps() {
    const F = this.F, g = this.g; if (this.glowB.p.length) g.add(new THREE.Mesh(this.glowB.geo(), Mat.glow));
    this.flames = this.torches.map(([x, y, z, rest]) => { const a = rest ? '#4fd6ff' : F.theme.torch, m = mesh([['k', a, [0, 0.22, 0], [0.11, 0.38, 0.11]], ['s', a, [0, 0.05, 0], [0.11, 0.1, 0.11]], ['s', '#fffbe0', [0, 0.05, 0.03], [0.06, 0.09, 0.1]]], Mat.glow, false); m.position.set(x, y + 0.05, z); g.add(m); return m; });
    this.chests = F.chests.map((c) => { const k = chestRig(c.rest); k.g.position.set(c.x, 0, c.z); k.g.rotation.y = c.rot; g.add(k.g); return k; });
    this.gates = F.gates.map((q) => { const k = gateRig(q, F.theme); k.g.position.set(q.x, 0, q.z); k.g.rotation.y = q.d % 2 ? Math.PI / 2 : 0; g.add(k.g); return k; });
    this.blocks = F.blocks.map((b) => { const r = rngOf(b.i + 9), ax = b.d % 2, L = [[], [], [], []], vine = F.theme.block === 'vine'; // 덩굴 또는 거미줄: 밑동 하나와 위쪽 세 조각. 뜯을 때마다 한 조각씩 떨어진다
      if (vine) { for (let i = 0; i < 9; i++) { const u = -2.2 + i * 0.55, c = i % 2 ? '#4d8a3f' : '#3f7a3a', a = (r() - 0.5) * 0.4, z = (r() - 0.5) * 0.3; L[0].push(['c', c, [u, 0.28, z], [0.1, 0.6, 0.1], [0, 0, a]]); L[1 + Math.floor(i / 3)].push(['c', c, [u, 2.1, z], [0.085, 3.1, 0.085], [0, 0, a * 0.7]]); } const leaf = (x, y) => ['l', pick(['#6fbf4d', '#58a645', '#86d35c'], r), [x, y, (r() - 0.5) * 0.5], [0.25, 0.12, 0.22], [r() * 3, r() * 3, r() * 3]]; for (let i = 0; i < 12; i++) L[0].push(leaf((r() - 0.5) * 4.5, 0.05 + r() * 0.4)); for (let k = 0; k < 3; k++) { for (let i = 0; i < 13; i++) L[k + 1].push(leaf(-1.5 + k * 1.5 + (r() - 0.5) * 1.6, 0.7 + r() * 2.8)); L[k + 1].push(['l', '#ff8fb0', [-1.5 + k * 1.5 + (r() - 0.5), 1 + r() * 2, 0.25], 0.13]); } }
      else { for (let i = 0; i < 9; i++) L[0].push(['l', '#f6f0ea', [-2.1 + i * 0.52, 0.16, (r() - 0.5) * 0.2], [0.32, 0.2 + r() * 0.2, 0.2]]); for (const y of [0.3, 0.5]) L[0].push(['b', '#fffaf5', [0, y, 0], [4.6, 0.035, 0.035], [0, 0, (y - 0.4) * 0.5]]); for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU, k = 1 + Math.floor(i / 5), n = a + TAU / 30; L[k].push(['b', '#f6f0ea', [Math.cos(a) * 1.25, 1.85 + Math.sin(a) * 1.05, 0], [0.035, 2.5, 0.035], [0, 0, Math.atan2(Math.sin(a) * 1.05, Math.cos(a) * 1.25) - Math.PI / 2]]); for (let q = 1; q < 6; q++) { const R = q * 0.44; L[k].push(['b', '#fffaf5', [Math.cos(n) * R, 1.85 + Math.sin(n) * R * 0.84, 0], [0.03, R * 0.44, 0.03], [0, 0, n]]); } } }
      const m = grp(...L.map((l) => mesh(l, Mat.toon, vine))); m.position.set(b.x, 0, b.z); m.rotation.y = ax ? Math.PI / 2 : 0; m.userData.sh = 0; g.add(m); return m; });
    const near5 = Array.from({ length: 25 }, (_, i) => [((i % 5) - 2) * 0.92, (Math.floor(i / 5) - 2) * 0.92]), cone = F.spikes.length && mesh(near5.map(([x, z]) => ['k', '#dfe6ee', [x, 0.36, z], [0.15, 0.82, 0.15]])), pad = F.spikes.length && new THREE.Mesh(new GB().list([['b', T2(F.theme), [0, 0.03, 0], [4.56, 0.05, 4.56]], ...[-1, 1].flatMap((s) => [['b', '#e0a53a', [s * 2.2, 0.045, 0], [0.12, 0.04, 4.5]], ['b', '#e0a53a', [0, 0.045, s * 2.2], [4.5, 0.04, 0.12]]]), ...near5.map(([x, z]) => ['c', '#241318', [x, 0.055, z], [0.2, 0.03, 0.2]])]).geo(), Mat.world);
    this.spikes = F.spikes.map((s) => { const m = cone.clone(), p = pad.clone(); m.position.set(s.x, 0, s.z); p.position.set(s.x, 0, s.z); g.add(m, p); return m; }); // 테두리까지 한 칸이 전부 가시다
    if (F.cracks.length) { // 균열: 데이는 폭만큼의 바탕과 그 위의 갈라진 줄기가 함께 달아오른다
      const V = F.cracks.map((q) => this.veins(q)), n = V.reduce((a, l) => a + l.length, 0), box = new THREE.BoxGeometry(1, 1, 1), mk = (k, o) => { const m = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ transparent: o < 1, opacity: o, depthWrite: o === 1 }), k); m.frustumCulled = false; g.add(m); return m; }, o = new THREE.Object3D(); this.band = mk(F.cracks.length, 0.55); this.vein = mk(n, 1); let k = 0;
      F.cracks.forEach((q, i) => { const a = Math.atan2(q.s, q.c) - Math.PI / 2; o.position.set(q.x, 0.026, q.z); o.rotation.set(0, a, 0); o.scale.set(CRACK.len - 0.2, 0.006, CRACK.half * 2); o.updateMatrix(); this.band.setMatrixAt(i, o.matrix); this.band.setColorAt(i, new THREE.Color('#2a1014')); for (const [u, v, l, e] of V[i]) { o.position.set(...this.onCell(q, u, v, 0.035)); o.rotation.set(0, a + e, 0); o.scale.set(l, 0.014, 0.15); o.updateMatrix(); this.vein.setMatrixAt(k, o.matrix); this.vein.setColorAt(k++, new THREE.Color('#3a1512')); } }); this.vn = V.map((l) => l.length);
    }
    for (const [x, z] of F.nests) { const l = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; l.push(['c', i % 2 ? '#8a5a34' : '#b07a45', [Math.sin(a) * 0.85, 0.08 + (i % 3) * 0.05, Math.cos(a) * 0.85], [0.05, 0.7, 0.05], [Math.PI / 2, 0, a + 1.3 + (i % 3) * 0.2]]); } const m = mesh([...l, ['c', '#6b4a30', [0, 0.02, 0], [0.8, 0.03, 0.8]]]); m.position.set(x, 0, z); g.add(m); } // 집게 풍뎅이의 보금자리
    if (F.theme.water) { const s = F.N * CS, s2 = F.M * CS; this.water = new THREE.Mesh(new THREE.PlaneGeometry(s, s2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: F.theme.wcol || '#4f8a6c', transparent: true, opacity: 0.6, depthWrite: false })); this.water.position.set(s / 2 - CS / 2, -0.04, s2 / 2 - CS / 2); g.add(this.water); }
    this.springs = F.springs.map((s) => { const m = mesh([['q', '#ffe9c9', [0, 0.14, 0], [0.3, 0.3, 0.3]], ['h', F.theme.id === 'glow' ? '#35c8ff' : '#ff5d6c', [0, 0.26, 0], [0.72, 0.36, 0.72]], ['s', '#fff', [0.3, 0.5, 0.2], [0.14, 0.05, 0.14]], ['s', '#fff', [-0.25, 0.52, -0.2], [0.16, 0.05, 0.16]], ['s', '#fff', [-0.1, 0.55, 0.36], [0.1, 0.05, 0.1]]]); m.position.set(s.x, 0, s.z); g.add(m); return m; });
    this.props = F.props.map((p) => { const m = p.k === 'cap' ? capRig(p) : pewRig(p); m.position.set(p.x, 0, p.z); g.add(m); return m; });
    this.bells = F.bells.map((b) => { const k = bellRig(); k.g.position.set(b.x, 0, b.z); g.add(k.g); return k; });
    if (F.mole) { this.mole = moleRig(); this.mole.g.position.set(F.mole.x, 0, F.mole.z); this.mole.g.rotation.y = F.mole.rot; g.add(this.mole.g); const s = mesh([['b', '#8a5a34', [0, 0.32, 0], [0.9, 0.62, 0.56]], ['b', '#d8455a', [0, 0.65, 0], [1, 0.07, 0.66]], ['b', '#fff1d0', [0, 0.65, 0], [0.3, 0.08, 0.68]], ['b', '#7d8794', [-0.28, 0.74, 0.02], [0.24, 0.1, 0.15], [0, 0.4, 0]], ['l', '#b9c6d6', [0.02, 0.76, 0.04], [0.12, 0.1, 0.1], [1, 2, 0]], ['l', '#8a6cff', [0.3, 0.77, 0], [0.12, 0.12, 0.12]], ['s', '#ffe36b', [0.34, 0.83, 0.06], 0.04]]); s.position.set(F.stall[0], 0, F.stall[1]); s.rotation.y = Math.PI; g.add(s); }
    const R = F.restPos; if (F.rest) { // 갑옷씨는 문을 막고 서서, 구멍 위에 결계를 펴 용암을 누르고 있다
      this.armor = armorRig(); this.armor.g.position.set(R.armor[0], 0, R.armor[1]); g.add(this.armor.g); this.well = mesh([['c', '#ff6a2a', [0, 0, 0], [0.86, 0.02, 0.86]], ['c', '#ffc04a', [0, 0.012, 0], [0.5, 0.02, 0.5]]], Mat.glow, false); this.well.position.set(F.hole[0], 0.055, F.hole[1]);
      this.shield = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.32), new THREE.MeshBasicMaterial({ map: shieldTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false })); this.shield.rotation.x = -Math.PI / 2; this.shield.rotation.z = Math.PI; this.shield.position.set(F.hole[0], 0.24, F.hole[1]); g.add(this.well, this.shield);
      this.fire = fireRig(); this.fire.g.position.set(R.fire[0], 0, R.fire[1]); this.slime = slimeRig(); this.slime.g.position.set(R.slime[0], 0, R.slime[1]); this.slime.g.rotation.y = Math.PI / 2; this.goo = gooMesh(); this.holo = new THREE.Group(); this.holo.position.set(R.slime[0], 1.55, R.slime[1]); g.add(this.fire.g, this.slime.g, this.goo, this.holo); }
    if (!F.final) { const l = (this.ladder = ladderMesh()); l.position.set(R.ladder[0], F.boss ? 2.5 : 0, R.ladder[1]); l.rotation.x = -0.07; const h = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 1.3), new THREE.MeshBasicMaterial({ color: '#4fd6ff' })); h.position.set(R.ladder[0], WALLH - 0.04, R.ladder[1] + 0.2); g.add(l, h); }
    else { // 성문과 바깥 햇빛
      this.gate = mesh([...[-2, -1.2, -0.4, 0.4, 1.2, 2].map((x) => ['c', '#5c6284', [x, 1.75, 0], [0.1, 3.5, 0.1]]), ...[0.6, 1.7, 2.8].map((y) => ['b', '#454b6b', [0, y, 0], [4.5, 0.16, 0.14]])]); this.gate.position.set(F.ex * CS, 0, -1.5); const sun = mesh([['c', '#fff6cf', [0, 1.8, 0], [2.1, 0.1, 2.1], [Math.PI / 2, 0, 0]], ['c', '#ffffff', [0, 1.8, -0.06], [1.6, 0.1, 1.7], [Math.PI / 2, 0, 0]], ['b', '#fff6cf', [0, 0.5, 0], [4.2, 2.4, 0.1]], ['b', '#fff', [0, 0.5, -0.06], [3.2, 2.4, 0.1]]], Mat.glow, false); sun.rotation.y = Math.PI; sun.position.set(R.ladder[0], 0, R.ladder[1] - 0.05); g.add(this.gate, sun); }
  }
  tear(b, by) { // 길막이가 찢어진다: 뜯긴 몫만큼 조각이 되어 뜯은 사람 쪽으로 쏟아진다
    this.F.rebar(); const m = this.blocks[b.i], k = b.hp / b.max, ax = b.d % 2, vine = this.F.theme.block === 'vine', side = by && (ax ? by.x < b.x : by.z < b.z) ? -1 : 1; m.userData.sh = 1;
    const bit = (u, y, v = 1) => { const n = side * rnd(0.6, 3.6) * v, t = rnd(-1.6, 1.6), q = vine ? vineBit() : webBit(); this.junk.add(q.m, q.h, [b.x + (ax ? side * 0.4 : u), y, b.z + (ax ? u : side * 0.4)], ax ? [n, rnd(0.5, 3.6), t] : [t, rnd(0.5, 3.6), n]); };
    const u0 = by ? clamp(ax ? by.z - b.z : by.x - b.x, -1.9, 1.9) : rnd(-1.9, 1.9); for (let i = 0; i < JUNK.bit; i++) bit(u0 + rnd(-0.4, 0.4), b.low ? 0.4 : rnd(0.9, 1.9));
    m.children.forEach((c, i) => { if (!c.userData.off && k <= [0, 0.9, 0.72, RIP.low][i]) { c.userData.off = 1; c.visible = false; for (let j = 0; j < JUNK.tear; j++) if (i) bit(-1.5 + (i - 1) * 1.5 + rnd(-0.7, 0.7), rnd(0.6, 3)); else bit(rnd(-2, 2), rnd(0.2, 0.6)); } });
  }
  rubble(bx, bz) { // 폭탄에 터진 벽은 돌덩이로 쪼개져 폭탄 반대쪽으로 쏟아진다
    const W = this.F.theme.wall; for (const [x, z, d] of this.F.broke) { const ax = d % 2, n = Math.sign(ax ? x - bx : z - bz) || 1; for (let i = 0; i < JUNK.wall; i++) { const big = i < JUNK.wall * 0.6, s = big ? [rnd(0.5, 0.85), rnd(0.34, 0.55), rnd(0.32, 0.46)] : [rnd(0.16, 0.3), rnd(0.14, 0.26), rnd(0.16, 0.3)], u = rnd(-1.9, 1.9), v = n * rnd(1.5, 7), t = rnd(-2.4, 2.4), m = mesh([['b', pick(W), [0, 0, 0], s], ...(big ? [['b', this.F.theme.trim, [0, s[1] * 0.32, 0], [s[0] * 0.8, s[1] * 0.4, s[2] * 1.04]]] : [])], Mat.world, false); this.junk.add(m, s.map((q) => q / 2), ax ? [x, rnd(0.3, 3.2), z + u] : [x + u, rnd(0.3, 3.2), z], ax ? [v, rnd(0, 4.5), t] : [t, rnd(0, 4.5), v]); } }
  }
  smash(q, bx, bz) { // 폭탄 곁의 문은 부서진다
    this.gates[q.i].g.children.forEach((c) => (c.visible = !!c.userData.keep)); const ax = q.d % 2, n = Math.sign(ax ? q.x - bx : q.z - bz) || 1, iron = q.k === 'lift'; for (let i = 0; i < 12; i++) { const s = iron ? [0.1, rnd(0.7, 1.5), 0.1] : [rnd(0.25, 0.45), rnd(0.6, 1.4), 0.12], u = rnd(-1.9, 1.9), v = n * rnd(2, 7), t = rnd(-2, 2), m = mesh([['b', iron ? '#6b7390' : pick(['#a8713f', '#95632f']), [0, 0, 0], s]]); this.junk.add(m, s.map((k) => k / 2), ax ? [q.x, rnd(0.6, 2.6), q.z + u] : [q.x + u, rnd(0.6, 2.6), q.z], ax ? [v, rnd(1, 5), t] : [t, rnd(1, 5), v]); }
  }
  hitProp(p) { const m = this.props[p.i]; m.userData.sq = 1; Snd.play(p.k === 'cap' ? 'squish' : 'hit', near(p.x, p.z)); Fx.burst(p.x, 0.8, p.z, p.k === 'cap' ? GLOWS[p.hue] : '#a8713f', 6, 2.6); }
  breakProp(p) { // 빛버섯은 빛 조각으로, 의자는 널빤지로 흩어진다
    this.props[p.i].visible = false; const v = near(p.x, p.z), cap = p.k === 'cap'; Snd.play(cap ? 'gasp' : 'break', v); if (cap) { Snd.play('magic', v * 0.6); for (let i = 0; i < 40; i++) { const a = rnd(TAU), q = rnd(1, 4.5); Fx.one(p.x, rnd(0.5, 1.4), p.z, pick([GLOWS[p.hue], '#ffffff']), Math.sin(a) * q, rnd(0, 3), Math.cos(a) * q, rnd(0.5, 1.1), rnd(0.05, 0.12), 2); } }
    for (let i = 0; i < 8; i++) { const h = cap ? [0.14, 0.07, 0.14] : [rnd(0.2, 0.45), 0.04, 0.09], m = cap ? mesh([['h', GLOWS[p.hue], [0, -0.05, 0], [0.18, 0.14, 0.18]]], Mat.glow) : mesh([['b', pick(['#7a4a2e', '#8f5a38']), [0, 0, 0], h.map((q) => q * 2)]]), a = rnd(TAU), q = rnd(1, 3.6); this.junk.add(m, h, [p.x + rnd(-0.2, 0.2), rnd(0.3, 1.2), p.z + rnd(-0.2, 0.2)], [Math.sin(a) * q, rnd(1, 4), Math.cos(a) * q]); }
  }
  stepGates(dt, t) { // 나무문은 놓은 자리에 그대로 있고, 쇠창살은 쿵 내려앉는다
    this.F.gates.forEach((q, i) => { const k = this.gates[i]; if (q.broken) return; if (q.k === 'push') { k.l.rotation.y = -q.a[0]; k.r.rotation.y = q.a[1]; return; } q.grab -= dt; if (!q.open && !(q.grab > 0) && q.o > 0) { const was = q.o; q.o = Math.max(0, q.o - dt * 3); if (!q.o && was > 0) { Snd.play('thud', near(q.x, q.z)); Fx.burst(q.x, 0.1, q.z, this.F.theme.floor[0], 8, 2); } } const e = 1 - Math.exp(-dt * (q.open ? 5 : 16));
      k.a = lerp(k.a, q.open ? 2.75 : q.o * GATE.rise, e); k.l.position.y = k.a; k.l.rotation.z = !q.open && q.grab > 0 ? Math.sin(t * 29) * 0.006 : 0; });
  }
  tick(dt, t) { // 움직이는 지형: 가시, 균열, 떨어지는 덩굴 조각, 사다리, 물, 보스 층의 화살표
    for (const { k, q } of this.signs) { const a = Math.atan2(DX[q[1]], DZ[q[1]]) - k.rotation.y, e = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(e) > 0.01) { k.rotation.y += e * Math.min(1, dt * 5); k.position.y = Math.abs(e) * 0.12; } }
    for (const m of this.props) { const u = m.userData; if (u.sq > 0) { u.sq = Math.max(0, u.sq - dt * 2.4); const q = Math.sin(u.sq * 18) * u.sq; m.rotation.z = q * 0.12; m.scale.set(1 + q * 0.06, 1 - q * 0.08, 1 + q * 0.06); } }
    const F = this.F; this.spikes.forEach((m, i) => (m.position.y = -0.86 + spikeUp(F.spikes[i]) * 0.86)); this.stepGates(dt, t); this.junk.step(dt);
    if (this.band) { const c = tickC; let k = 0; F.cracks.forEach((q, i) => { const h = G.freeze > 0 ? 0 : crackHot(q), f = h >= 1 ? 0.86 + Math.sin(t * 9 + i) * 0.14 : h; c.set('#2a1014').lerp(tickD.set(h >= 1 ? '#ff5a1e' : '#c23a16'), f); this.band.setColorAt(i, c); c.set('#3a1512').lerp(tickD.set(h >= 1 ? '#ffe07a' : '#ff6a2a'), f); for (let j = 0; j < this.vn[i]; j++) this.vein.setColorAt(k++, c); if (h > 0.3 && Math.random() < dt * (h >= 1 ? 7 : 3) && dist2(q.x, q.z, G.me.x, G.me.z) < 14) { const u = rnd(-2.2, 2.2), [x, , z] = this.onCell(q, u, rnd(-0.5, 0.5), 0); Fx.one(x, 0.08, z, h >= 1 ? pick(['#ffd24a', '#ff8a2c']) : '#8a7a78', 0, h >= 1 ? rnd(1.2, 3) : 0.7, 0, 0.6, h >= 1 ? 0.07 : 0.1, 0); } }); this.band.instanceColor.needsUpdate = this.vein.instanceColor.needsUpdate = true; }
    if (this.ladder && F.boss) this.ladder.position.y = G.gateOpen ? Math.max(0, this.ladder.position.y - dt * 2.4) : 2.5; if (this.water) this.water.position.y = -0.04 + Math.sin(t * 1.3) * 0.012;
  }
}
// ── 부술 수 있는 소품 ──
const GLOWS = ['#4fffd0', '#5fc8ff', '#c79bff'];
Mat.halo = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending });
function capRig(p) { // 사람 키만 한 빛버섯. 바닥에 빛이 번진다
  const s = p.s, c = GLOWS[p.hue], halo = mesh([['c', c, [0, 0.04, 0], [1.05 * s, 0.01, 1.05 * s]], ['c', c, [0, 0.05, 0], [0.62 * s, 0.01, 0.62 * s]]], Mat.halo, false);
  return grp(mesh([['q', '#d6e8f2', [0, 0.55 * s, 0], [0.25 * s, 1.1 * s, 0.25 * s]], ['c', '#9fb9cc', [0, 1.1 * s, 0], [0.6 * s, 0.05, 0.6 * s]], ['t', '#eef8ff', [0, 0.86 * s, 0], [0.22 * s, 0.22 * s, 0.2], [Math.PI / 2, 0, 0]]]), mesh([['h', c, [0, 1.1 * s, 0], [0.68 * s, 0.5 * s, 0.68 * s]], ...[[0.3, 0.3, 0.2], [-0.28, 0.34, 0.24], [0.02, 0.46, -0.16], [-0.1, 0.3, -0.42], [0.4, 0.22, -0.25]].map(([x, y, z]) => ['s', '#ffffff', [x * s, (1.1 + y) * s, z * s], [0.09 * s, 0.05 * s, 0.09 * s]])], Mat.glow), halo);
}
function pewRig(p) { // 성당의 긴 의자
  const D = PROP.pew, W = D.w * 2, m = mesh([['b', '#8f5a38', [0, 0.4, 0.04], [W, 0.07, 0.42]], ['b', '#7a4a2e', [0, 0.66, -0.2], [W, 0.46, 0.06]], ['b', '#a86e45', [0, 0.91, -0.2], [W + 0.04, 0.06, 0.1]], ...[-1, 1].map((s) => ['b', '#5a3422', [s * (D.w - 0.04), 0.3, 0], [0.08, 0.6, 0.46]])]); m.rotation.y = p.ax ? Math.PI / 2 : 0; return m;
}
// ── 미는 문과 드는 쇠창살 ──
function gateRig(q, T) {
  const g = new THREE.Group(), top = mesh([['b', T.trim, [0, 3.28, 0], [CS - 0.7, 0.66, 0.5]], ['b', T.wall[0], [0, 3.3, 0], [CS - 1.5, 0.4, 0.58]]], Mat.world, false); top.userData.keep = 1; g.add(top);
  if (q.k === 'push') { // 두 짝 나무문. 손자국 난 놋쇠판을 밀거나 쇠 손잡이를 당긴다
    const leaf = (s) => { const p = new THREE.Group(), W = 2.07, l = []; for (let i = 0; i < 4; i++) l.push(['b', i % 2 ? '#a8713f' : '#95632f', [s * (0.26 + i * 0.517), 1.47, 0], [0.49, 2.86, 0.13]]); for (const y of [0.5, 2.4]) { l.push(['b', '#5a5468', [s * W / 2, y, 0], [W, 0.17, 0.2]]); for (let i = 0; i < 4; i++) for (const z of [-0.1, 0.1]) l.push(['s', '#8f89a3', [s * (0.26 + i * 0.517), y, z], [0.05, 0.05, 0.03]]); } for (const z of [-1, 1]) l.push(['c', '#d9dfec', [s * 1.32, 1.22, z * 0.17], [0.04, 0.62, 0.04]], ...[0.96, 1.48].map((y) => ['c', '#8f97b0', [s * 1.32, y, z * 0.11], [0.03, 0.14, 0.03], [Math.PI / 2, 0, 0]]), ['b', '#d8a53c', [s * 1.72, 1.22, z * 0.075], [0.42, 0.56, 0.04]], ['s', '#8a6420', [s * 1.72, 1.18, z * 0.095], [0.09, 0.1, 0.015]], ...[-0.09, -0.03, 0.03, 0.09].map((x) => ['s', '#8a6420', [s * 1.72 + x, 1.33, z * 0.095], [0.022, 0.07, 0.015]])); p.add(mesh(l)); p.position.x = -s * 2.09; g.add(p); return p; };
    return { g, l: leaf(1), r: leaf(-1), a: 0 };
  }
  const l = []; for (let i = -4; i <= 4; i++) l.push(['c', '#6b7390', [i * 0.49, 1.52, 0], [0.062, 2.7, 0.062]], ['k', '#8f97b0', [i * 0.49, 0.1, 0], [0.09, 0.2, 0.09], [Math.PI, 0, 0]]); for (const y of [0.32, 1.7, 2.6]) l.push(['b', '#4f5670', [0, y, 0], [4.15, 0.13, 0.15]]); l.push(['c', '#d8a53c', [0, 0.95, 0], [0.075, 4.1, 0.075], [0, 0, Math.PI / 2]], ...[-1.2, -0.4, 0.4, 1.2].map((x) => ['c', '#a8432f', [x, 0.95, 0], [0.1, 0.44, 0.1], [0, 0, Math.PI / 2]]));
  const m = mesh(l), p = grp(m); g.add(p); return { g, l: p, a: 0 };
}

// ── 조각: 찢어진 덩굴과 거미줄, 부서진 벽과 문. 바닥에 구르고 벽에 튕기며, 걷어차이고 주먹에 날아간다 ──
// 저마다의 화면에서 따로 움직이는 볼거리라 판정에는 영향을 주지 않는다. 층을 넘어가면 모두 사라진다
const vineBit = () => { const L = rnd(0.4, 0.85), leaf = Math.random() < 0.3; return leaf ? { m: mesh([['l', pick(['#6fbf4d', '#58a645', '#86d35c']), [0, 0, 0], [0.24, 0.1, 0.2]], ['l', '#58a645', [0.16, 0.05, 0.05], [0.16, 0.08, 0.14], [0.4, 1, 0]]]), h: [0.24, 0.1, 0.2] } : { m: mesh([['c', pick(['#4d8a3f', '#3f7a3a']), [0, 0, 0], [0.08, L, 0.08]], ['l', '#6fbf4d', [0.12, L * 0.2, 0], [0.15, 0.07, 0.12], [0.4, 0, 0.5]], ['l', '#86d35c', [-0.1, -L * 0.25, 0.05], [0.14, 0.07, 0.12], [0, 1, -0.5]]]), h: [0.12, L / 2, 0.1] }; };
const webBit = () => { const L = rnd(0.35, 0.7); return { m: mesh([['b', '#fffaf5', [0, 0, 0], [0.045, L, 0.045]], ['b', '#f6f0ea', [0, L * 0.15, 0], [L * 0.8, 0.04, 0.04], [0, 0, 0.4]], ['b', '#fffaf5', [0, -L * 0.2, 0], [L * 0.6, 0.04, 0.04], [0, 0.6, -0.5]], ['l', '#f1ece6', [0, -L * 0.3, 0], [0.12, 0.1, 0.12]]]), h: [0.14, L / 2, 0.1] }; };
const _jq = new THREE.Quaternion(), _jv = new V3(), _ja = new V3();
class Junk {
  constructor(V) { this.V = V; this.l = []; }
  add(m, h, p, v) { // m 모양, h 절반 크기, p 자리, v 빠르기
    m.position.set(...p); m.rotation.set(rnd(TAU), rnd(TAU), rnd(TAU)); m.updateMatrix(); this.V.g.add(m); const c = { m, h, r: Math.max(0.1, (h[0] + h[1] + h[2]) / 3), x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], w: new V3(rnd(-9, 9), rnd(-6, 6), rnd(-9, 9)), z0: 0, burn: 0 }; this.l.push(c); if (this.l.length > JUNK.max) this.del(this.l[0]); return c;
  }
  del(c) { this.V.g.remove(c.m); c.m.geometry.dispose(); this.l.splice(this.l.indexOf(c), 1); }
  clear() { for (const c of [...this.l]) this.del(c); }
  kick(c, x, y, z) { c.vx = x; c.vy = Math.max(c.vy, y); c.vz = z; c.w.set(rnd(-10, 10), rnd(-6, 6), rnd(-10, 10)); c.z0 = 0; }
  punch(b, d, pow) { for (const c of this.l) if (Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) < c.r + 0.3) this.kick(c, d.x * 7 * pow + rnd(-1, 1), 2 + d.y * 4 * pow, d.z * 7 * pow + rnd(-1, 1)); }
  blast(x, z) { for (const c of this.l) { const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1; if (d < 4 && c.z0 > 0.1) this.kick(c, (dx / d) * (9 - d * 2), rnd(2, 6), (dz / d) * (9 - d * 2)); } }
  step(dt) {
    if (dt <= 0) return; const F = this.V.F, pushers = [...[...G.sk.values()].filter((s) => s.up).map((s) => [s.x, s.z, s.y, s.y + s.top(), s.rad(), Math.hypot(s.vx, s.vz) || s.sp, s.yaw]), ...G.mobs.filter((m) => m.hp > 0 && !m.dormant && !m.held && !(m.fg & FG.hid)).map((m) => [m.x, m.z, (m.yy || 0) + (MOBS[m.type].lo || 0), (m.yy || 0) + mobTop(m), MOBS[m.type].r, m.fly ? 8 : m.sp || 0, m.yaw])];
    for (const c of [...this.l]) {
      for (const [x, z, y0, y1, r, sp] of pushers) { const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1e-3; if (d < r + c.r && c.y + c.r > y0 && c.y - c.r < y1) { const v = Math.max(0.5, sp * 0.95) / (0.7 + c.r); if (c.vx * dx + c.vz * dz < v * d * 0.6) this.kick(c, (dx / d) * v + rnd(-0.4, 0.4), Math.min(2.4, sp * 0.3), (dz / d) * v + rnd(-0.4, 0.4)); } }
      const wet = G.freeze > 0 ? 0 : F.lavaH(c.x, c.z, G.lavaT); if (wet > 0.05 && c.y - c.r < wet) { c.burn += dt; c.y = Math.max(c.y, wet); c.vy = Math.max(c.vy, 0); c.m.scale.setScalar(Math.max(0.05, 1 - c.burn / 1.4)); c.m.position.set(c.x, c.y, c.z); if (Math.random() < dt * 9) Fx.one(c.x, c.y + 0.1, c.z, pick(['#ffd24a', '#ff8a2c']), rnd(-0.5, 0.5), rnd(1, 2.4), rnd(-0.5, 0.5), 0.6, 0.06, 1); if (c.burn > 1.3) this.del(c); continue; }
      if (c.z0 > 0.4) continue; c.vy -= JUNK.g * dt; const x = (c.x += c.vx * dt), z = (c.z += c.vz * dt); c.y += c.vy * dt;
      if (F.collide(c, Math.min(c.r, 0.3))) { const nx = c.x - x, nz = c.z - z, l = nx * nx + nz * nz, d = l > 1e-8 ? (c.vx * nx + c.vz * nz) / l : 0; if (d < 0) { c.vx -= d * nx * 1.4; c.vz -= d * nz * 1.4; } }
      for (const o of this.l) if (o !== c) { const dx = c.x - o.x, dy = c.y - o.y, dz = c.z - o.z, R = (c.r + o.r) * 0.8; if (Math.abs(dx) > R || Math.abs(dy) > R || Math.abs(dz) > R) continue; const d = Math.hypot(dx, dy, dz) || 1e-3; if (d < R) { const k = (R - d) / d, q = o.z0 > 0.4 ? 0.5 : 0.25; c.x += dx * k * q; c.z += dz * k * q; c.y += Math.max(0, dy) * k * q; c.vx += dx * k * 2; c.vz += dz * k * 2; if (dy > 0 && c.vy < 0) c.vy *= 0.6; } } // 서로 겹치지 않게 밀어내 쌓인다
      const w = c.w.length(); if (w > 0.01) c.m.quaternion.premultiply(_jq.setFromAxisAngle(_jv.copy(c.w).multiplyScalar(1 / w), Math.min(1.2, w * dt))).normalize();
      const e = c.m.matrix.makeRotationFromQuaternion(c.m.quaternion).elements, up = [e[1], e[5], e[9]], hh = Math.abs(up[0]) * c.h[0] + Math.abs(up[1]) * c.h[1] + Math.abs(up[2]) * c.h[2], y0 = -F.wade(c.x, c.z);
      if (c.y - hh <= y0) { c.y = y0 + hh; if (c.vy < -1.8) { if (c.vy < -4 && c.r > 0.2) Snd.play('step', near(c.x, c.z) * 0.6); c.vy *= -0.32; c.vx *= 0.75; c.vz *= 0.75; c.w.multiplyScalar(0.6); } else { c.vy = 0; const k = Math.exp(-dt * 5); c.vx *= k; c.vz *= k; let i = 0; for (let j = 1; j < 3; j++) if (Math.abs(up[j]) / c.h[j] > Math.abs(up[i]) / c.h[i]) i = j; const s = Math.sign(up[i]); _ja.set(e[i * 4] * s, e[i * 4 + 1] * s, e[i * 4 + 2] * s).cross(UPY); c.w.multiplyScalar(Math.exp(-dt * 14)).addScaledVector(_ja, dt * 110); if (Math.hypot(c.vx, c.vz) < 0.12 && _ja.length() < 0.04) c.z0 += dt; else c.z0 = 0; } }
      c.m.position.set(c.x, c.y, c.z);
    }
  }
}
const T2 = (T) => new THREE.Color(T.floor[1]).multiplyScalar(0.72).getStyle(), tickC = new THREE.Color(), tickD = new THREE.Color();
