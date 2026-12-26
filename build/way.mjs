// Lays a line through a narrow place, where build/line.mjs is too coarse a net: a guide drawn by hand is flown by the rival's own
// hand (pilot in src/flight.js, same forces as the game) on the 1 m ground, and its points are moved about at random as long as
// the flight gets better.
// node build/way.mjs <place or place_line> <work folder> [seed] [seconds] [file to go on from]
// writes <work folder>/<place>/way<seed>.json
// better: close to the ground and to the tree tops, but never too close; deep between the walls of the gorge, and there in the
// middle; calm hands
import fs from 'node:fs';
import { clamp, sst, rng, wrap } from '../src/math.js';
const [, , place, work, SEED = '1', SEC = '50', FROM] = process.argv,
  W = `${work}/${place.split('_')[0]}/`,
  f32 = n => {
    const b = fs.readFileSync(W + n);
    return new Float32Array(b.buffer, b.byteOffset, b.length / 4);
  };
// start: the edge to jump from, end: [z where it is over, lowest and highest room below there, the point it should look at],
// gorge: its axis from (x,z) to (x,z), its half width, deep: metres below the lower rim, side: metres of air to every wall. air:
// [least room on the open slope, the same in the first 9 seconds, near enough, much too far]
const PLAN = {
  churfirsten: {
    start: [5400, 1888],
    heading: 215,
    gorge: [5394, 2889, 5722, 3200, 75],
    deep: 36,
    side: 30,
    air: [18, 34, 24, 84],
    end: [3930, 118, 165, 5840, 4180],
    guide: [
      [5395, 2110, 1912],
      [5387, 2040, 1950],
      [5386, 1990, 2005],
      [5390, 1950, 2080],
      [5396, 1915, 2150],
      [5394, 1880, 2225],
      [5384, 1840, 2305],
      [5370, 1780, 2395],
      [5352, 1705, 2495],
      [5338, 1635, 2595],
      [5334, 1565, 2695],
      [5350, 1505, 2790],
      [5395, 1445, 2878],
      [5452, 1390, 2940],
      [5517, 1335, 3000],
      [5582, 1285, 3060],
      [5645, 1230, 3118],
      [5698, 1170, 3185],
      [5725, 1110, 3265],
    ],
    tails: [
      [
        [5730, 1040, 3360],
        [5722, 970, 3460],
        [5717, 905, 3560],
        [5722, 850, 3660],
        [5735, 800, 3760],
        [5755, 755, 3860],
        [5785, 690, 3990],
        [5820, 620, 4120],
        [5850, 560, 4240],
      ],
      [
        [5690, 1040, 3360],
        [5625, 970, 3440],
        [5580, 905, 3530],
        [5590, 845, 3640],
        [5650, 790, 3745],
        [5720, 745, 3850],
        [5790, 690, 3980],
        [5820, 620, 4120],
        [5850, 560, 4240],
      ],
      [
        [5765, 1055, 3350],
        [5830, 1000, 3425],
        [5880, 940, 3515],
        [5890, 880, 3620],
        [5870, 820, 3730],
        [5840, 765, 3840],
        [5820, 700, 3970],
        [5830, 620, 4120],
        [5850, 560, 4240],
      ],
    ],
  },
  // beside the gorge, not through it: along its left rim and off the edge of the wall
  churfirsten_rim: {
    start: [5400, 1888],
    heading: 215,
    air: [27, 40, 38, 110],
    end: [3930, 118, 165, 5840, 4180],
    guide: [
      [5395, 2110, 1912],
      [5387, 2040, 1950],
      [5386, 1995, 2005],
      [5390, 1958, 2080],
      [5400, 1925, 2150],
      [5410, 1885, 2230],
      [5420, 1840, 2315],
      [5425, 1785, 2405],
      [5430, 1720, 2500],
      [5440, 1655, 2600],
      [5460, 1590, 2700],
      [5485, 1530, 2800],
      [5520, 1475, 2890],
      [5570, 1425, 2970],
      [5635, 1380, 3045],
      [5710, 1340, 3120],
      [5785, 1295, 3200],
      [5840, 1215, 3290],
      [5870, 1130, 3380],
      [5880, 1045, 3470],
      [5870, 965, 3560],
      [5850, 885, 3660],
      [5830, 815, 3760],
      [5820, 760, 3850],
      [5830, 715, 3940],
      [5850, 640, 4100],
      [5860, 580, 4230],
    ],
  },
}[place];
const N = 6144,
  M = 2048,
  G = f32('fine.f32'),
  nr = f32('near.f32'),
  sf = f32('surf.f32');
// the top of everything: the fine ground and what the coarse survey saw standing on it
const T = new Float32Array(N * N);
for (let j = 0, o = 0; j < N; j++)
  for (let i = 0; i < N; i++, o++) {
    const x = Math.min(i / 3, M - 1.01),
      z = Math.min(j / 3, M - 1.01),
      a = x | 0,
      b = z | 0,
      u = x - a,
      v = z - b,
      q = b * M + a,
      c = k => Math.max(0, sf[k] - nr[k]);
    const w = (c(q) * (1 - u) + c(q + 1) * u) * (1 - v) + (c(q + M) * (1 - u) + c(q + M + 1) * u) * v;
    T[o] = G[o] + (w > 1.5 ? w : 0);
  }
const lin = H => (x, z) => {
    x = clamp(x, 0, N - 1.01);
    z = clamp(z, 0, N - 1.01);
    const i = x | 0,
      j = z | 0,
      u = x - i,
      v = z - j,
      o = j * N + i;
    return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + N] * (1 - u) + H[o + N + 1] * u) * v;
  },
  top = lin(T),
  gnd = lin(G);
const S0 = [PLAN.start[0], gnd(...PLAN.start) + 3.2, PLAN.start[1]],
  H0 = PLAN.heading / 57.2958,
  OFF = [0, -6, 6, -12, 12, -18, 18, -25, 25, -34, 34, -46, 46];
const [gx, gz, hx, hz, gw] = PLAN.gorge || [0, 0, 1, 1, 0],
  [A0, A1, A2, A3] = PLAN.air,
  GL = Math.hypot(hx - gx, hz - gz),
  gu = (hx - gx) / GL,
  gv = (hz - gz) / GL;
// how high the lower one of the two rims stands, every 4 m along the gorge
const RIM = [];
for (let s = 0; s <= GL; s += 4) {
  const r = [-1, 1].map(k => {
    let m = -1e9;
    for (let o = 0; o <= gw; o += 1.5) m = Math.max(m, gnd(gx + gu * s - gv * o * k, gz + gv * s + gu * o * k));
    return m;
  });
  RIM.push(Math.min(...r));
}
const spline = P => {
  const o = [],
    Q = [S0, S0, ...P, P.at(-1)];
  for (let i = 1; i < Q.length - 2; i++) {
    const [a, b, c, d] = [Q[i - 1], Q[i], Q[i + 1], Q[i + 2]],
      n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / 8));
    for (let k = 0; k < n; k++) {
      const t = k / n,
        t2 = t * t,
        t3 = t2 * t,
        w = [(1 - t) ** 3 / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6];
      o.push([0, 1, 2].map(e => a[e] * w[0] + b[e] * w[1] + c[e] * w[2] + d[e] * w[3]));
    }
  }
  const X = [],
    Y = [],
    Z = [];
  let d = 0;
  for (let i = 1; i < o.length; i++) {
    const a = o[i - 1],
      b = o[i],
      l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    d += l;
    while (d >= 4) {
      d -= 4;
      const t = 1 - d / l;
      X.push(a[0] + (b[0] - a[0]) * t);
      Y.push(a[1] + (b[1] - a[1]) * t);
      Z.push(a[2] + (b[2] - a[2]) * t);
    }
  }
  return [X, Y, Z];
};
const DT = 1 / 20,
  kb = Math.exp(-4.4 * DT),
  kq = Math.exp(-4.2 * DT);
// one flight. gives what it costs, or with `rec` the flight itself
const fly = (P, rec) => {
  const [X, Y, Z] = spline(P),
    n = X.length;
  let [x, y, z] = S0,
    vx = Math.sin(H0) * 3.5,
    vy = 0.6,
    vz = -Math.cos(H0) * 3.5,
    op = 0,
    bk = 0,
    qq = 0.25,
    k = 0,
    c = 0,
    b = 0,
    q = 0.25,
    pb = 0,
    pq = 0.25,
    t = 0,
    m = 1e9,
    where = 0,
    deep = 0,
    dn = 0,
    vm = 0,
    tight = 1e9;
  const R = [[x, y, z, 0]],
    I = [];
  let near = 0,
    cnt = 0;
  for (let i = 0; i < 20 * 110; i++) {
    const v = Math.hypot(vx, vy, vz) || 0.01;
    if (i % 2 === 0) {
      let bd = 1e18,
        bk_ = k;
      for (let e = Math.max(0, k - 3); e < Math.min(n, k + 14); e++) {
        const d = (X[e] - x) ** 2 + (Z[e] - z) ** 2 + 0.15 * (Y[e] - y) ** 2;
        if (d < bd) {
          bd = d;
          bk_ = e;
        }
      }
      k = bk_;
      const e = Math.min(n - 1, k + Math.round((14 + v * 0.95) / 4)),
        dx = X[e] - x,
        dz = Z[e] - z,
        want = Math.atan2(dx, -dz),
        er = wrap(want - Math.atan2(vx, -vz)),
        D = Math.hypot(dx, dz),
        need = (2 * v * v * Math.sin(er)) / Math.max(D, 20),
        can = 7.5 + 0.005 * v * v;
      b = clamp((need / can) * 1.15, -1, 1);
      q = clamp((Math.atan2(vy, Math.hypot(vx, vz)) - Math.atan2(Y[e] - y, D)) * 3.4, -1, 1);
    }
    // Flyer.step in plain numbers
    const fx = vx / v,
      fy = vy / v,
      fz = vz / v,
      vv = v * v;
    op = Math.min(1, op + DT / 2.2);
    bk = b * 1.12 + (bk - b * 1.12) * kb;
    qq = q + (qq - q) * kq;
    const ii = qq < 0 ? 0 : 1,
      tt = qq < 0 ? qq + 1 : qq,
      w = 0.12 + 0.88 * op;
    let cl = ii ? 0.0043 + (0.0013 - 0.0043) * tt : 0.0082 + (0.0043 - 0.0082) * tt,
      cd = ii ? 0.0016 + (0.00098 - 0.0016) * tt : 0.0027 + (0.0016 - 0.0027) * tt;
    const h0 = y - gnd(x, z),
      eg = sst(16, 2, h0) * op;
    cd *= 1 - 0.42 * eg;
    cl *= 1 + 0.14 * eg;
    let ux = -fx * fy,
      uy = 1 - fy * fy,
      uz = -fz * fy;
    const ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
    ux /= ul;
    uy /= ul;
    uz /= ul;
    const rx = fy * uz - fz * uy,
      ry = fz * ux - fx * uz,
      rz = fx * uy - fy * ux,
      sn = Math.sin(bk),
      side = sn * (7.5 + 0.005 * vv) * w * sst(8, 30, v),
      L = cl * vv * w * Math.pow(Math.cos(bk), 0.45),
      Dg = cd * vv * (0.45 + 0.55 * w) * (1 + 0.3 * sn * sn);
    vx += (ux * L + rx * side - fx * Dg) * DT;
    vy += (-9.81 + uy * L + ry * side - fy * Dg) * DT;
    vz += (uz * L + rz * side - fz * Dg) * DT;
    x += vx * DT;
    y += vy * DT;
    z += vz * DT;
    t += DT;
    vm = Math.max(vm, v);
    if (rec) {
      R.push([x, y, z, t]);
      if (i % 20 === 0) I.push([x, y, z, v, b, q]);
    }
    if (i % 4 === 3) {
      const l = Math.hypot(vx, vz) || 1,
        px = -vz / l,
        pz = vx / l;
      let nd = 1e9;
      for (const o of OFF) {
        const h = y - top(x + px * o, z + pz * o),
          d = h <= 0 ? Math.abs(o) : Math.hypot(o, h);
        if (o === 0 && h <= 0 && t > 4.5) {
          nd = 0;
          break;
        }
        if (d < nd) nd = d;
      }
      if (t < 4.5) {
        nd = y - gnd(x, z);
        if (t < 1.2) nd = Math.max(nd, 1);
        c += nd < 1 ? 60 : t > 1.6 ? (Math.max(0, 24 - nd) / 6) ** 2 : 0;
      } else {
        const s = (x - gx) * gu + (z - gz) * gv,
          a = Math.abs((x - gx) * -gv + (z - gz) * gu),
          ing = s > 15 && s < GL && a < gw;
        if (nd < m) {
          m = nd;
          where = s;
        }
        cnt++;
        near += nd < 34;
        if (nd < 10) c += 30 + (10 - nd) * 8;
        if (ing) {
          c += (Math.max(0, PLAN.side - nd) / 4) ** 2 * 3;
          const de = RIM[Math.min(RIM.length - 1, (s / 4) | 0)] - y,
            want = PLAN.deep * sst(15, 120, s) * (1 - sst(GL * 0.7, GL, s) * 0.8);
          c +=
            (Math.max(0, want - de) / 14) ** 2 * 1.4 +
            (Math.max(0, de - want - 12) / 12) ** 2 * 1.2 * (1 - sst(GL * 0.6, GL * 0.85, s));
          deep += de;
          dn++;
          if (nd < tight) tight = nd;
        } else c += (Math.max(0, (t < 9 ? A1 : t < 14 ? A0 + 5 : A0) - nd) / 4) ** 2 * (t < 9 ? 3 : 1.6) + sst(A2, A3, nd) * 1.7;
      }
      c +=
        (Math.max(0, vy - 0.5) / 3) ** 2 * 0.5 +
        (Math.max(0, x - 5930, 250 - x, 250 - z) / 20) ** 2 +
        Math.abs(b) * 0.22 +
        (b - pb) ** 2 * 1.6 +
        (q - pq) ** 2 * 0.8 +
        (Math.max(0, q - 0.86) * 10) ** 2 * 0.5 +
        (Math.max(0, Math.abs(b) - 0.72) * 6) ** 2 +
        (Math.max(0, v - 69) / 3) ** 2 * 0.5;
      pb = b;
      pq = q;
      if (nd <= 0) {
        c += 90;
        if (y < gnd(x, z) - 60) {
          c += 600 + (PLAN.end[0] - z) * 2;
          break;
        }
      }
    }
    if (z > PLAN.end[0]) break;
  }
  const g = y - gnd(x, z);
  c +=
    (Math.max(0, PLAN.end[1] - g) / 6) ** 2 +
    (Math.max(0, g - PLAN.end[2]) / 10) ** 2 +
    (wrap(Math.atan2(PLAN.end[3] - x, -(PLAN.end[4] - z)) - Math.atan2(vx, -vz)) * 4) ** 2;
  if (z < PLAN.end[0]) c += 500;
  return rec
    ? {
        R,
        I,
        T: t,
        c,
        m,
        where,
        deep: deep / dn,
        tight,
        vm,
        near: near / cnt,
        end: [x, y, z],
        g,
        v: [vx, vy, vz],
        st: { x, y, z, vx, vy, vz, bk, qq },
      }
    : c;
};
const R = rng(+SEED * 97 + 3),
  gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.2832 * R());
let P = FROM
    ? JSON.parse(fs.readFileSync(FROM)).guide
    : [...PLAN.guide, ...(PLAN.tails?.[+(process.env.TAIL || 0)] || [])].map(p => [...p]),
  c = fly(P),
  t0 = Date.now(),
  n = 0,
  best = c,
  BP = P,
  temp = +(process.env.TEMP || (FROM ? 0.6 : 6));
const first = c;
while (Date.now() - t0 < +SEC * 1000) {
  const f = (Date.now() - t0) / (+SEC * 1000),
    Q = P.map(p => [...p]),
    i = (R() * P.length) | 0,
    w = 1 + ((R() * 4) | 0),
    s = (R() < 0.3 ? 14 : 4) * (1 - 0.75 * f),
    d = [gauss() * s, gauss() * s, gauss() * s * 0.5];
  for (let k = -w; k <= w; k++)
    if (Q[i + k]) {
      const m = 1 - Math.abs(k) / (w + 1);
      for (const a of [0, 1, 2]) Q[i + k][a] += d[a] * m;
    }
  const e = fly(Q);
  n++;
  if (e < c || R() < Math.exp((c - e) / (temp * (1 - f) ** 2 + 0.02))) {
    P = Q;
    c = e;
    if (c < best) {
      best = c;
      BP = P;
    }
  }
}
const r = fly(BP, true);
fs.writeFileSync(
  `${W}${place.includes('_') ? place.split('_')[1] : 'way'}${SEED}.json`,
  JSON.stringify({
    guide: BP.map(p => p.map(v => +v.toFixed(1))),
    start: S0,
    heading: PLAN.heading,
    time: r.T,
    flight: r.R.map(p => p.map(v => +v.toFixed(2))),
    end: r.st,
  }),
);
console.log(
  place,
  'seed',
  SEED,
  'tail',
  process.env.TAIL || 0,
  `${n} flights, cost ${first.toFixed(0)} -> ${best.toFixed(1)}; ${r.T.toFixed(1)} s, closest ${r.m.toFixed(1)} m at ${r.where | 0}, ${PLAN.gorge ? `in the gorge ${r.deep.toFixed(0)} m below the rim, closest there ${r.tight.toFixed(1)}, ` : ''}near ${(r.near * 100).toFixed(0)}%, top speed ${(r.vm * 3.6).toFixed(0)}, end ${r.end.map(v => v | 0)} with ${r.g | 0} m`,
);
if (process.env.SHOW)
  for (const [x, y, z, v, b, q] of r.I)
    console.log(
      x | 0,
      y | 0,
      z | 0,
      'v',
      (v * 3.6) | 0,
      'b',
      b.toFixed(2),
      'q',
      q.toFixed(2),
      'top',
      (y - top(x, z)) | 0,
      'ground',
      (y - gnd(x, z)) | 0,
    );
