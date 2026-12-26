// Finds a line where there is no slope to follow: the way over the map is given, and the points it must go through at a certain
// height.
// What is looked for is only the height of the start and how the suit is held along the way. Same result file as build/line.mjs.
//   node build/aim.mjs <place> <work folder> <number> [seconds]
import fs from 'node:fs';
import { Flyer } from '../src/flight.js';
import { clamp, mix, rng } from '../src/math.js';
import { PLANS } from './plans.mjs';
const [, , place, work, NO = '0', SEC = '40'] = process.argv,
  W = `${work}/${place.split('_')[0]}/`,
  TO = place.includes('_') ? `${process.env.OUT || W}/${place}_` : W + 'line',
  N = 2048,
  C = 3,
  S = new Float32Array(fs.readFileSync(W + 'surf.f32').buffer);
const at = (x, z) => {
  x = clamp(x / C, 0, N - 1.01);
  z = clamp(z / C, 0, N - 1.01);
  const i = x | 0,
    j = z | 0,
    u = x - i,
    v = z - j,
    o = j * N + i;
  return (S[o] * (1 - u) + S[o + 1] * u) * (1 - v) + (S[o + N] * (1 - u) + S[o + N + 1] * u) * v;
};
// way: over the map. hit: [x, z, height over the ground, weight]. up: height of the start, from and to
const PLAN = {
  maunakea: {
    way: [
      [4290, 3860],
      [4060, 3530],
      [3800, 3150],
      [3482, 2737],
      [3170, 2618],
      [2822, 2574],
      [2540, 2420],
      [2220, 2140],
      [1800, 1800],
      [1300, 1500],
    ],
    hit: [
      [3482, 2737, 115, 0.4],
      [3170, 2618, 105, 0.3],
      [2822, 2574, 34, 4],
      [2620, 2480, 38, 1.5],
    ],
    up: [4750, 5350],
    out: [2440, 2340],
  },
  ...PLANS,
}[place];
// the way as a smooth curve, a point every 5 m
const P = PLAN.way,
  L = [];
{
  const cr = (a, b, c, d, t) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const raw = [];
  for (let i = 0; i < P.length - 1; i++)
    for (let k = 0; k < 200; k++) {
      const q = [
        P[i - 1] || P[i].map((v, j) => 2 * v - P[i + 1][j]),
        P[i],
        P[i + 1],
        P[i + 2] || P[i + 1].map((v, j) => 2 * v - P[i][j]),
      ];
      raw.push([0, 1].map(j => cr(q[0][j], q[1][j], q[2][j], q[3][j], k / 200)));
    }
  let d = 0;
  L.push(raw[0]);
  for (let i = 1; i < raw.length; i++) {
    const l = Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    d += l;
    if (d >= 5) {
      L.push(raw[i]);
      d -= 5;
    }
  }
}
const find = (x, z) => {
    let b = 0,
      e = 1e9;
    L.forEach((p, i) => {
      const d = Math.hypot(p[0] - x, p[1] - z);
      if (d < e) {
        e = d;
        b = i;
      }
    });
    return b;
  },
  HIT = PLAN.hit.map(h => ({ i: find(h[0], h[1]), y: h[2], w: h[3] })),
  OUT = find(...PLAN.out),
  K = 11,
  h0 = Math.atan2(L[6][0] - L[0][0], L[0][1] - L[6][1]),
  DT = 1 / 20;
const run = (g, keep) => {
  const f = new Flyer([L[0][0], g[0], L[0][1]], h0),
    ctl = [],
    tr = [];
  let k = 0,
    cost = 0,
    H = 0,
    best = null,
    near = 0;
  for (let t = 0; t < 95; t++) {
    const v = f.speed,
      a = L[Math.min(L.length - 1, k + Math.round((12 + v * 1.1) / 5))],
      dx = a[0] - f.p[0],
      dz = a[1] - f.p[2];
    let e = Math.atan2(dx, -dz) - f.heading;
    while (e > Math.PI) e -= 6.2832;
    while (e < -Math.PI) e += 6.2832;
    const need = (2 * v * v * Math.sin(e)) / Math.max(20, Math.hypot(dx, dz)),
      b = t < 2 ? 0 : clamp((need / (7.5 + 0.005 * v * v)) * 1.1, -1, 1),
      u = clamp((k / OUT) * (K - 3), 0, K - 1.001),
      q = t < 2 ? 0.3 : clamp(mix(g[1 + (u | 0)], g[2 + Math.min(K - 2, u | 0)], u % 1), -0.75, 1);
    ctl.push([b, q]);
    if (keep) tr.push([...f.p]);
    for (let i = 0; i < 20; i++) {
      f.step(DT, b, q, { d: f.p[1] - at(f.p[0], f.p[2]), n: [0, 1, 0] });
      const x = f.p[0],
        z = f.p[2];
      while (k < L.length - 1 && Math.hypot(L[k + 1][0] - x, L[k + 1][1] - z) < Math.hypot(L[k][0] - x, L[k][1] - z)) k++;
      const hd = f.p[1] - at(x, z),
        s = Math.hypot(f.v[0], f.v[2]) || 1,
        rx = (-f.v[2] / s) * 13,
        rz = (f.v[0] / s) * 13,
        m = Math.min(hd, f.p[1] - at(x + rx, z + rz), f.p[1] - at(x - rx, z - rz));
      if (m < 14) cost += (14 - m) ** 2 * 0.12 + 1;
      if (hd < 3) return { c: cost + 4e3 + (HIT.length - H) * 3e3 + (OUT - k), ctl, tr };
      while (H < HIT.length && k >= HIT[H].i) {
        const h = HIT[H],
          o = Math.hypot(x - L[h.i][0], z - L[h.i][1]);
        cost += h.w * (Math.abs(hd - h.y) + o * 0.8);
        H++;
      }
      if (H && hd < 45) near++;
    }
    const g_ = f.p[1] - at(f.p[0], f.p[2]);
    if (H === HIT.length && k > OUT) {
      const w = Math.max(0, 92 - g_) * 3 + Math.max(0, g_ - 170) + Math.max(0, 24 - f.speed) * 4;
      if (!best || w < best.w) best = { w, t: t + 1 };
      if (t + 1 - best.t > 5 || w === 0) break;
    }
  }
  if (!best) return { c: cost + (HIT.length - H) * 3e3 + (OUT - k) * 3 + 2e3, ctl, tr };
  return { c: cost + best.w - near * 0.05, ctl: ctl.slice(0, best.t), tr, t: best.t, w: best.w, near: near / 20, f };
};
const R = rng(+NO * 77 + 5),
  gs = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R()),
  t0 = Date.now();
let top = null;
for (let round = 0; Date.now() - t0 < SEC * 1000; round++) {
  let m = [mix(...PLAN.up, R()), ...Array.from({ length: K }, () => 0.25 + gs() * 0.3)],
    s = [200, ...Array(K).fill(0.35)],
    b = null;
  for (let it = 0; it < 45 && Date.now() - t0 < SEC * 1000; it++) {
    const A = [];
    for (let i = 0; i < 120; i++) {
      const g = m.map((v, j) => (j ? clamp(v + gs() * s[j], -0.75, 1) : clamp(v + gs() * s[0], ...PLAN.up)));
      const r = run(g);
      A.push({ g, c: r.c });
    }
    if (b) A.push(b);
    A.sort((x, y) => x.c - y.c);
    b = A[0];
    const E = A.slice(0, 16);
    m = m.map((_, j) => E.reduce((a, e) => a + e.g[j], 0) / 16);
    s = s.map((v, j) =>
      Math.max(j ? 0.012 : 3, 0.25 * v + 0.75 * Math.sqrt(E.reduce((a, e) => a + (e.g[j] - m[j]) ** 2, 0) / 16) * 1.25),
    );
  }
  if (!top || b.c < top.c) top = b;
}
const r = run(top.g, true),
  T = r.ctl.length;
fs.writeFileSync(
  `${TO}${NO}.json`,
  JSON.stringify({
    v: r.c,
    start: [L[0][0], top.g[0], L[0][1]].map(v => +v.toFixed(2)),
    heading: h0 * 57.2958,
    ctl: r.ctl,
    P: r.tr,
  }),
);
console.log(
  place,
  NO,
  `from ${top.g[0] | 0} m, cost ${r.c.toFixed(1)}, ${T} s, near the ground ${r.near} s, end ${r.w?.toFixed(1)}`,
  'nose',
  top.g
    .slice(1)
    .map(v => v.toFixed(2))
    .join(' '),
  '\n   air',
  r.tr.map(p => (p[1] - at(p[0], p[2])) | 0).join(' '),
);
