// How a wingsuit flies: a point that is held up by its own speed. Used by the game, by the rival, and by the course maker
// (build/terrain.mjs), which flies each line first and then shapes the mountain around it.
import { clamp, mix, add, sub, mad, mul, dot, len, nrm, cross, damp, wrap, sst } from './math.js';
const G = 9.81;
// lift and drag over speed squared (1/m) for the three ways to hold the suit: flared, flat, diving
const POLAR = [
  [0.0082, 0.0027],
  [0.0043, 0.0016],
  [0.0013, 0.00098],
];
// both arms at the body: head first, the way bends down until it is steep and then stays there. down: how steep it is by now,
// 0..1. the drag is small up to 200 km/h and ends the fun at about 320
const STONE = (down, v) => [mix(-0.0125, 0.0009, sst(0.55, 0.98, down)), 0.00045 + 0.00078 * (v / 88) ** 4];
export const polar = q => {
  const i = q < 0 ? 0 : 1,
    t = q < 0 ? q + 1 : q;
  return [mix(POLAR[i][0], POLAR[i + 1][0], t), mix(POLAR[i][1], POLAR[i + 1][1], t)];
};
// what a special suit does differently, as factors (suits.js). the usual ones: 1, so that nothing changes
const USUAL = { lift: 1, drag: 1, turn: 1, lean: 1, stone: 1 };
export class Flyer {
  constructor(p, h, v = 3.5) {
    this.p = [...p];
    this.v = [Math.sin(h) * v, 0.6, -Math.cos(h) * v];
    this.bank = 0;
    this.q = 0.25;
    this.fold = 0;
    this.open = 0;
    this.g = 1;
    this.h = h;
    this.boost = 1;
  }
  get speed() {
    return len(this.v);
  }
  get heading() {
    return Math.atan2(this.v[0], -this.v[2]);
  }
  // bank, pitch: -1..1, right and dive are positive. near: {d: metres to the ground, n: its normal} or nothing
  // fold: 0..1, both arms pulled in to the body. there is no wing left then: what falls is a stone with its head down
  // wind: how the air moves here, m/s, or nothing. what holds the suit is its speed through the air, not over the ground
  step(dt, bank, pitch, near, fold = 0) {
    const u = this.wind ? sub(this.v, this.wind) : this.v,
      v = len(u) || 0.01,
      f = mul(u, 1 / v);
    this.open = clamp(this.open + dt / 2.2, 0, 1); // after the jump the suit takes two seconds to fill with air
    const S = this.suit || USUAL;
    this.bank = damp(this.bank, bank * 1.12, 4.4 * S.lean, dt);
    this.q = damp(this.q, clamp(pitch, -1, 1), 4.2, dt);
    let [cl, cd] = polar(this.q);
    cl *= S.lift;
    cd *= S.drag;
    if (fold > 0 || this.fold > 0) {
      const k = (this.fold = damp(this.fold, fold, fold > this.fold ? 7 : 4.5, dt));
      if (k < 0.002 && !fold) this.fold = 0;
      const [l, d] = STONE(-f[1], v);
      cl = mix(cl, l, k);
      cd = mix(cd, d * S.stone, k);
    }
    const w = 0.12 + 0.88 * this.open,
      vv = v * v;
    // close to the ground the air carries better: less drag, a little more lift. so the low line is the fast line
    if (near) {
      const e = sst(16, 2, near.d) * this.open;
      cd *= 1 - 0.42 * e;
      cl *= 1 + 0.14 * e;
    }
    let up = mad([0, 1, 0], f, -f[1]);
    up = len(up) > 1e-3 ? nrm(up) : [0, 0, 1];
    const right = cross(f, up);
    const s = Math.sin(this.bank),
      L = cl * vv * w * this.boost,
      side = s * (7.5 + 0.005 * vv) * S.turn * w * sst(8, 30, v);
    let a = [0, -G, 0];
    a = mad(a, up, L * Math.pow(Math.cos(this.bank), 0.45));
    a = mad(a, right, side);
    a = mad(a, f, (-cd * vv * (0.45 + 0.55 * w) * (1 + 0.3 * s * s)) / this.boost);
    // the air between belly and slope gives way slowly: it softens a shallow approach, never a steep one
    if (near && near.d < 13) {
      const c = dot(this.v, near.n);
      if (c < 0) a = mad(a, near.n, -c * (pitch > 0.7 ? 1.6 : 4.6) * (1 - Math.max(0, near.d) / 13) ** 2);
    }
    this.g = len(add(a, [0, G, 0])) / G;
    this.v = mad(this.v, a, dt);
    this.p = mad(this.p, this.v, dt);
    this.h = this.heading;
    return this;
  }
}
// a line through the air: points every DS metres, each with the shape of the land round it
export class Path {
  constructor(P, ds) {
    this.P = P;
    this.ds = ds;
    this.n = P.length;
    this.len = (this.n - 1) * ds;
  }
  at(s) {
    const x = clamp(s / this.ds, 0, this.n - 1.001),
      i = Math.floor(x),
      t = x - i,
      a = this.P[i],
      b = this.P[i + 1];
    return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  }
  dir(s) {
    const a = this.at(s - this.ds),
      b = this.at(s + this.ds);
    return nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  }
  // how far along somebody is, searched near where he was. side: metres to the right of the line
  near(p, s, reach = 60) {
    let best = 1e18,
      o = s;
    for (let k = -reach; k <= reach; k += this.ds) {
      const t = clamp(s + k, 0, this.len),
        q = this.at(t),
        d = (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2 + 0.15 * (q[1] - p[1]) ** 2;
      if (d < best) {
        best = d;
        o = t;
      }
    }
    const a = this.at(o),
      f = this.dir(o),
      l = Math.hypot(f[0], f[2]) || 1,
      dx = p[0] - a[0],
      dz = p[2] - a[2],
      along = (dx * f[0] + dz * f[2]) / l;
    return { s: clamp(o + along * l, 0, this.len), side: (dx * -f[2] + dz * f[0]) / l, up: p[1] - a[1] };
  }
}
// steers a flyer along a line. lift: metres above it, side: metres to the right of it
export const pilot = (f, path, s, lift = 0, side = 0) => {
  const v = f.speed,
    L = 14 + v * 0.95,
    t = path.at(s + L),
    d = path.dir(s + L),
    r = nrm([-d[2], 0, d[0]]);
  t[0] += r[0] * side;
  t[2] += r[2] * side;
  t[1] += lift;
  const dx = t[0] - f.p[0],
    dz = t[2] - f.p[2],
    want = Math.atan2(dx, -dz),
    e = wrap(want - f.heading),
    dist = Math.hypot(dx, dz),
    need = ((2 * v * v * Math.sin(e)) / Math.max(dist, 20)) * 1.0,
    can = (7.5 + 0.005 * v * v) * (f.suit?.turn || 1);
  const g1 = Math.atan2(f.v[1], Math.hypot(f.v[0], f.v[2])),
    g0 = Math.atan2(t[1] - f.p[1], dist);
  return [clamp((need / can) * 1.15, -1, 1), clamp((g1 - g0) * 3.4 + (f.trim || 0), -1, 1)];
};
