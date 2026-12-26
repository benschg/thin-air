// Finds a line down a real mountain, for places where the land cannot be made to fit. Looks for cliffs to jump from, then flies
// thousands of suits at once from there, second by second, with the game's own physics, and keeps those that stay close to the
// ground.
//   node build/line.mjs <place> <work folder> [exit number] [seconds]     writes <work folder>/<place>/line<exit>.json
// further lines of a place (build/plans.mjs) are asked for as <place>_<id> and go to <place>_<id>_<exit>.json there, or in the
// folder named in OUT
import fs from 'node:fs';
import { Flyer } from '../src/flight.js';
import { clamp, sst, rng } from '../src/math.js';
import { carve } from './ledge.mjs';
import { PLANS } from './plans.mjs';
const [, , place, work, NO = '0', SEC = '45'] = process.argv,
  W = `${work}/${place.split('_')[0]}/`,
  OUT = place.includes('_') ? `${process.env.OUT || W}/${place}_` : W + 'line',
  N = 2048,
  C = 3,
  G = new Float32Array(fs.readFileSync(W + 'near.f32').buffer),
  S_ = new Float32Array(fs.readFileSync(W + 'surf.f32').buffer);
const in_ = H => (x, z) => {
    x = clamp(x / C, 0, N - 1.01);
    z = clamp(z / C, 0, N - 1.01);
    const i = x | 0,
      j = z | 0,
      u = x - i,
      v = z - j,
      o = j * N + i;
    return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + N] * (1 - u) + H[o + N + 1] * u) * v;
  },
  at = in_(S_); // the top of the woods
// from: where to look for exits [x0,z0,x1,z1], low: the height of the valley, to: which way it should go (x,z per metre), time:
// seconds wanted
const PLAN = {
  churfirsten: {
    from: [4700, 1500, 5500, 1950],
    low: 419,
    to: [0, 0.3],
    end: 215,
    time: 90,
    pull: 0.003,
    off: [380, 380, 5700, 5760],
  },
  eiger: { from: [1900, 4300, 3500, 5700], low: 1000, to: [0.2, -0.5], end: 260, time: 95, off: [400, 420, 5750, 5800] },
  lauterbrunnen: {
    from: [3300, 3900, 5700, 5720],
    low: 800,
    to: [-0.15, -1],
    end: 290,
    time: 88,
    pull: 0.006,
    off: [400, 400, 5750, 5760],
  },
  matterhorn: { from: [420, 4700, 1500, 5740], low: 1950, to: [0.6, -0.35], end: 1000, time: 95, off: [330, 400, 5750, 5760] },
  everest: {
    ledge: [
      [4290, 3450, 270],
      [4230, 3450, 285],
      [4330, 3400, 290],
      [4200, 3500, 270],
      [4380, 3420, 280],
      [4250, 3400, 300],
    ],
    soft: 0.62,
    low: 5290,
    to: [-0.9, 0.1],
    end: 360,
    time: 76,
    min: 55,
    air: 80,
    guide: [
      [4250, 3450, 5],
      [4000, 3480, 70],
      [3400, 3450, 40],
      [2850, 3050, 32],
      [2350, 2700, 32],
      [1850, 2600, 45],
      [1300, 2700, 110],
    ],
    wide: [50, 420, 7],
    leg: 4,
    go: 0.02,
    off: [390, 390, 5750, 5750],
  },
  ...PLANS,
}[place];
const exits = [];
if (PLAN.ledge) for (const [x, z, h] of PLAN.ledge) exits.push({ x, z, h, y: at(x, z), v: 0 });
else {
  const c = [];
  for (let z = PLAN.from[1]; z < PLAN.from[3]; z += 9)
    for (let x = PLAN.from[0]; x < PLAN.from[2]; x += 9)
      for (let h = 0; h < 360; h += 15) {
        const a = h / 57.2958,
          dx = Math.sin(a),
          dz = -Math.cos(a),
          y = at(x, z);
        let m = 1e9;
        for (const [r, need] of [
          [9, 18],
          [21, 34],
          [36, 66],
          [60, 96],
          [90, 118],
          [140, 150],
          [200, 196],
        ])
          m = Math.min(m, (y - at(x + dx * r, z + dz * r) - need * (PLAN.soft || 1)) / need);
        if (m > 0) c.push({ x, z, h, y, v: Math.min(m, 1.2) + (y - PLAN.low) / 900 + (dx * PLAN.to[0] + dz * PLAN.to[1]) * 0.5 });
      }
  c.sort((a, b) => b.v - a.v);
  const clear = e => {
    if (!PLAN.sure) return true;
    const f = new Flyer([e.x, e.y + 3.2, e.z], e.h / 57.2958);
    let m = 99;
    for (let i = 0; i < 150; i++) {
      f.step(1 / 20, 0, 0.3, { d: f.p[1] - at(f.p[0], f.p[2]), n: [0, 1, 0] });
      if (i > 20) m = Math.min(m, f.p[1] - at(f.p[0], f.p[2]));
    }
    return m > PLAN.sure;
  }; // straight on for some seconds without touching anything
  for (const e of c) {
    if (exits.length > 30) break;
    if (!exits.some(q => Math.hypot(q.x - e.x, q.z - e.z) < (PLAN.sure ? 90 : 150)) && clear(e)) exits.push(e);
  }
}
if (NO === 'list') {
  exits.slice(0, 14).forEach((e, i) => console.log(i, e.x, e.z, 'heading', e.h, 'height', e.y | 0, e.v.toFixed(2)));
  process.exit();
}
const X = exits[+NO];
if (!X) {
  console.log('no exit', NO);
  process.exit();
}
if (PLAN.soft) for (const H of [G, S_]) carve(H, X.x, X.y, X.z, X.h);
const R = rng(+NO * 31 + 7),
  DT = 1 / 20,
  SUB = 20,
  [ox0, oz0, ox1, oz1] = PLAN.off,
  t0 = Date.now(),
  kb = Math.exp(-4.4 * DT),
  kq = Math.exp(-4.2 * DT);
// Flyer.step in plain numbers (same forces, no arrays made). s: place, speed, bank, pitch, open
const step = (s, b, q, d) => {
  let vx = s[3],
    vy = s[4],
    vz = s[5];
  const vv = vx * vx + vy * vy + vz * vz,
    v = Math.sqrt(vv) || 0.01,
    fx = vx / v,
    fy = vy / v,
    fz = vz / v;
  s[8] = Math.min(1, s[8] + DT / 2.2);
  const bk = (s[6] = b * 1.12 + (s[6] - b * 1.12) * kb),
    qq = (s[7] = q + (s[7] - q) * kq),
    i = qq < 0 ? 0 : 1,
    t = qq < 0 ? qq + 1 : qq,
    o = s[8],
    w = 0.12 + 0.88 * o;
  let cl = i ? 0.0043 + (0.0013 - 0.0043) * t : 0.0082 + (0.0043 - 0.0082) * t,
    cd = i ? 0.0016 + (0.00098 - 0.0016) * t : 0.0027 + (0.0016 - 0.0027) * t;
  let e = clamp((d - 16) / -14, 0, 1);
  e = e * e * (3 - 2 * e) * o;
  cd *= 1 - 0.42 * e;
  cl *= 1 + 0.14 * e;
  let ux = -fx * fy,
    uy = 1 - fy * fy,
    uz = -fz * fy;
  const ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
  ux /= ul;
  uy /= ul;
  uz /= ul;
  const rx = fy * uz - fz * uy,
    ry = fz * ux - fx * uz,
    rz = fx * uy - fy * ux;
  const sn = Math.sin(bk);
  let g = clamp((v - 8) / 22, 0, 1);
  g = g * g * (3 - 2 * g);
  const side = sn * (7.5 + 0.005 * vv) * w * g,
    L = cl * vv * w * Math.pow(Math.cos(bk), 0.45),
    D = cd * vv * (0.45 + 0.55 * w) * (1 + 0.3 * sn * sn);
  let ay = -9.81 + uy * L + ry * side - fy * D;
  if (d < 13 && vy < 0) ay -= vy * (q > 0.7 ? 1.6 : 4.6) * (1 - Math.max(0, d) / 13) ** 2;
  s[3] = vx += (ux * L + rx * side - fx * D) * DT;
  s[4] = vy += ay * DT;
  s[5] = vz += (uz * L + rz * side - fz * D) * DT;
  s[0] += vx * DT;
  s[1] += vy * DT;
  s[2] += vz * DT;
};
const f0 = new Flyer([X.x, X.y + 3.2, X.z], X.h / 57.2958);
let B = [{ f: Float64Array.of(...f0.p, ...f0.v, 0, 0.25, 0), c: 0, b: 0, q: 0.3, prev: null, t: 0, near: 0 }],
  best = null;
const val = s => s.c - (s.g || 0) * (PLAN.go || 0.03) - (s.f[0] * PLAN.to[0] + s.f[2] * PLAN.to[1]) * (PLAN.pull || 0.008);
// is the way out open? straight on for some seconds, and there is still air below
const open = s => {
  const f = s.f.slice();
  for (let i = 0; i < (PLAN.air ? 38 : 130); i++) {
    const h = f[1] - at(f[0], f[2]);
    if (h < 22) return false;
    step(f, 0, 0.24, 99);
  }
  return true;
};
// the guide: how far off it, and how far along
const mixv = (a, b, t) => a + (b - a) * t,
  GD = PLAN.guide?.map(g => [g[0], at(g[0], g[1]) + g[2], g[1]]),
  GL = [0];
if (GD)
  for (let i = 1; i < GD.length; i++)
    GL.push(GL[i - 1] + Math.hypot(GD[i][0] - GD[i - 1][0], GD[i][1] - GD[i - 1][1], GD[i][2] - GD[i - 1][2]));
const off = (x, y, z) => {
  let d = 1e9,
    s = 0;
  for (let i = 1; i < GD.length; i++) {
    const a = GD[i - 1],
      b = GD[i],
      l = GL[i] - GL[i - 1],
      t = clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / l / l, 0, 1),
      e = Math.hypot(x - mixv(a[0], b[0], t), y - mixv(a[1], b[1], t), z - mixv(a[2], b[2], t));
    if (e < d) {
      d = e;
      s = GL[i - 1] + t * l;
    }
  }
  return [d, s];
};
const LOG = [];
for (let k = 0; k < 150 && B.length && Date.now() - t0 < +SEC * 1000; k++) {
  const O = new Map();
  for (const s of B)
    for (const db of [-1.2, -0.5, 0, 0.5, 1.2])
      for (const q of k < 2 ? [0.3] : PLAN.guide ? [-0.7, -0.35, 0, 0.35, 0.9] : [-0.35, 0, 0.35, 0.8]) {
        if (k < 2 && db) continue;
        const b = clamp(s.b + db + (R() - 0.5) * 0.2, -1, 1),
          f = s.f.slice();
        let c = 0,
          dead = false,
          nr = 0;
        for (let i = 0; i < SUB; i++) {
          step(f, b, q, f[1] - at(f[0], f[2]));
          if (i % 4 === 3) {
            const l = Math.sqrt(f[3] * f[3] + f[5] * f[5]) || 1,
              rx = -f[5] / l,
              rz = f[3] / l,
              h = f[1] - at(f[0], f[2]),
              a = f[1] - at(f[0] + rx * 13, f[2] + rz * 13),
              e = f[1] - at(f[0] - rx * 13, f[2] - rz * 13),
              m = Math.min(h, a, e);
            if ((k > 4 && m < 7.5) || (k < 5 && h < -7)) {
              dead = true;
              break;
            }
            if (k > 4) {
              const nd = Math.min(
                h,
                Math.hypot(13, Math.max(a, 0)),
                Math.hypot(13, Math.max(e, 0)),
                Math.hypot(27, Math.max(0, f[1] - at(f[0] + rx * 27, f[2] + rz * 27))),
                Math.hypot(27, Math.max(0, f[1] - at(f[0] - rx * 27, f[2] - rz * 27))),
              );
              c += sst(22, 80, nd) + sst(60, 300, nd) * 0.7 + sst(13, 8, m) * 0.8;
              nr += nd < 34;
            }
          }
        }
        if (PLAN.goal && !dead && f[1] < PLAN.goal[1 + 1] + (Math.hypot(f[0] - PLAN.goal[0], f[2] - PLAN.goal[1]) - 900) / 3)
          dead = true;
        if (dead || f[0] < ox0 || f[2] < oz0 || f[0] > ox1 || f[2] > oz1) continue;
        const v = Math.hypot(f[3], f[4], f[5]);
        c += Math.abs(b - s.b) * 0.25 + Math.abs(b) * 0.1 + Math.abs(q - s.q) * 0.3 + (v < 30 && k > 6 ? 1 : 0);
        const n = { f, c: s.c + c, b, q, prev: s, t: s.t + 1, near: s.near + nr };
        if (GD) {
          const [d, g] = off(f[0], f[1], f[2]);
          const [w0, w1, w2] = PLAN.wide || [12, 200, 14];
          n.c += sst(w0, w1, d) * w2 + d * 0.02;
          n.g = g;
        }
        const over = f[1] - PLAN.low;
        if (n.t > (PLAN.min || 62) && (!GD || n.g > GL[PLAN.leg]) && over < PLAN.end) {
          const g = f[1] - at(f[0], f[2]);
          if (g > (PLAN.air || 105) && g < 260 && open(n)) {
            const w = (n.c / n.t) * 70 + Math.abs(PLAN.time - n.t) * 0.6;
            if (!best || w < best.v) best = { ...n, v: w };
          }
        }
        const key =
            ((((f[0] / 40) | 0) * 160 + ((f[2] / 40) | 0)) * 260 + ((f[1] / 13) | 0) + 20) * 17 +
            Math.round(Math.atan2(f[3], -f[5]) * 2.5) +
            8 +
            (PLAN.guide ? ((v / 9) | 0) * 1e9 : 0),
          o = O.get(key);
        if (!o || n.c < o.c) O.set(key, n);
      }
  if (k % 8 === 0) {
    const a = [...O.values()],
      m = a.reduce((p, s) => ((s.g || 0) > (p?.g || 0) ? s : p), a[0]);
    LOG.push(
      `${k}s:${O.size}:${a.reduce((a, s) => Math.min(a, s.f[1]), 1e9) | 0}` +
        (GD && m ? `(${m.g | 0}@${(m.f[1] - at(m.f[0], m.f[2])) | 0},${Math.hypot(m.f[3], m.f[4], m.f[5]) | 0}m/s)` : ''),
    );
  }
  // the best of them, but not all from one place
  const per = new Map(),
    L = [...O.values()];
  for (const s of L) s.w = val(s);
  L.sort((a, b) => a.w - b.w);
  B = [];
  for (const s of L) {
    const q = (((s.f[0] / 300) | 0) * 30 + ((s.f[2] / 300) | 0)) * 60 + ((s.f[1] / 80) | 0),
      m = per.get(q) || 0;
    if (m < 60) {
      per.set(q, m + 1);
      B.push(s);
      if (B.length >= 6000) break;
    }
  }
}
if (!best) {
  console.log(place, NO, 'nothing found', LOG.join(' '));
  process.exit();
}
const S = [];
for (let s = best; s; s = s.prev) S.push(s);
S.reverse();
const ctl = S.slice(1).map(s => [s.b, s.q]),
  P = S.map(s => [...s.f.slice(0, 3)].map(v => +v.toFixed(1)));
fs.writeFileSync(`${OUT}${NO}.json`, JSON.stringify({ v: best.v, start: [...f0.p], heading: X.h, ctl, P }));
console.log(
  place,
  NO,
  `from ${X.y | 0} m`,
  'seconds',
  best.t,
  'score',
  best.v.toFixed(1),
  'near',
  (best.near / best.t / 5).toFixed(2),
  'end',
  [...best.f.slice(0, 3)].map(v => v | 0).join(),
  best.g ? `along ${best.g | 0} of ${GL.at(-1) | 0}` : '',
  'gaps',
  P.filter((_, i) => i % 5 === 0)
    .map(p => (p[1] - at(p[0], p[2])) | 0)
    .join(' '),
);
