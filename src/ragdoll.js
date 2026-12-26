// After a crash: the pilot without strength. Eleven stiff parts, one for each bone of pose.js, hang together at the joints and
// are pushed about by whatever they meet:
// ground, water, tree trunks, houses, arches. Every small step first moves the parts, then puts joints and contacts right, and
// takes the speed from what came out of it (after Müller and others, "Detailed Rigid Body Simulation with Extended Position
// Based Dynamics", 2020). That way it cannot blow up, however hard the hit is.
import { clamp, mm } from './math.js';
import { pose } from './pose.js';
import { bump } from './noise.js';
import { archField } from './things.js';
import { domeField } from './works.js';
const STEP = 1 / 480,
  G = 9.81;
// what the ground is made of. mu: friction, e: how much it throws back, drag: what sliding costs besides (1/s), roll: what
// turning over costs (1/s)
export const GROUND = {
  deck: { mu: 0.55, e: 0.15, drag: 0.25, roll: 2 },
  grass: { mu: 0.62, e: 0.12, drag: 0.62, roll: 3.2 },
  rock: { mu: 0.55, e: 0.26, drag: 0.22, roll: 1.8 },
  scree: { mu: 0.8, e: 0.12, drag: 1.05, roll: 3.6 },
  sand: { mu: 0.72, e: 0.08, drag: 0.9, roll: 3.6 },
  snow: { mu: 0.15, e: 0.04, drag: 0.36, roll: 3 },
  water: { mu: 0.14, e: 0.16, drag: 1.3, roll: 2.2 },
  house: { mu: 0.5, e: 0.2, drag: 0.3, roll: 2 },
  tree: { mu: 0.4, e: 0.15, drag: 0.3, roll: 2 },
  arch: { mu: 0.55, e: 0.25, drag: 0.2, roll: 1.8 },
  dome: { mu: 0.25, e: 0.2, drag: 0.1, roll: 1.5 },
};
export const groundAt = (L, x, y, z, ny) => {
  const c = L.c;
  if (L.raft && L.afloat(x, z)) return 'deck';
  if (c.real) {
    const i = clamp((z / 6) | 0, 0, 1023) * 1024 + clamp((x / 6) | 0, 0, 1023),
      veg = L.cover[i] / 255,
      snow = L.cover[1048576 + i] / 255;
    return snow > 0.45 && ny > 0.45 ? 'snow' : ny < 0.64 ? 'rock' : veg > 0.38 ? 'grass' : 'scree';
  }
  if (c.name === 'rift') return ny < 0.62 ? 'rock' : 'sand';
  if (y > (c.name === 'fjord' ? 1400 : 2050) && ny > 0.5) return 'snow';
  return ny < 0.62 ? 'rock' : 'grass';
};
// how far a point is from the walls and the roof of a house, and which way is out. o: where its six numbers begin
export const houseField = (L, o, px, py, pz) => {
  const H = L.houses,
    x = px - H[o],
    z = pz - H[o + 1],
    l = H[o + 2] / 2,
    w = H[o + 3] / 2,
    t = H[o + 4],
    c = Math.cos(H[o + 5]),
    s = Math.sin(H[o + 5]),
    a = x * c + z * s,
    b = -x * s + z * c,
    y = py - L.h(H[o], H[o + 1]),
    k = (0.38 * t) / w,
    m = 1 / Math.hypot(1, k);
  const da = Math.abs(a) - l,
    db = Math.abs(b) - w,
    dr = (y - t + k * Math.abs(b)) * m,
    sa = a < 0 ? -1 : 1,
    sb = b < 0 ? -1 : 1;
  return dr >= da && dr >= db
    ? [dr, [-sb * k * m * s, m, sb * k * m * c]]
    : da > db
      ? [da, [sa * c, 0, sa * s]]
      : [db, [-sb * s, 0, sb * c]];
};
// the nearest house, if there is one within reach
export const houseAt = (L, p, reach = 14) => {
  const H = L.houses;
  let best = 1e9,
    n = null;
  for (let o = 0; o < H.length; o += 6) {
    if (Math.abs(H[o] - p[0]) > reach + 12 || Math.abs(H[o + 1] - p[2]) > reach + 12) continue;
    const q = houseField(L, o, ...p);
    if (q[0] < best) {
      best = q[0];
      n = q[1];
    }
  }
  return { d: best, n };
};
// ---------- the parts. each: from, to, thickness, weight. and the joints: which part hangs on which, where, and how far it can
// bend
const flip = p => [-p[0], p[1], p[2]],
  unit = a => {
    const l = Math.hypot(...a);
    return a.map(v => v / l);
  };
const parts = J => {
  const waist = [0, 0.02, -0.1],
    P = [
      [[0, 0, 0.14], waist, 0.17, 13],
      [waist, [0, 0.03, -0.5], 0.16, 27],
      [J.neck, J.head, 0.16, 6],
    ],
    Q = [
      { p: 0, c: 1, at: waist, max: 0.55 },
      { p: 1, c: 2, at: J.neck, max: 0.65 },
    ],
    // points that can touch something: part, place in the resting body, thickness
    T = [
      [0, [0.12, 0.01, 0.1], 0.1],
      [0, [-0.12, 0.01, 0.1], 0.1],
      [1, [0.15, 0.02, -0.42], 0.1],
      [1, [-0.15, 0.02, -0.42], 0.1],
      [1, [0, 0.12, -0.28], 0.09],
      [1, [0, -0.03, -0.2], 0.1],
      [2, J.head, 0.14],
    ];
  for (const s of [1, -1]) {
    const o = s > 0 ? 0 : 4,
      q = s > 0 ? p => p : flip,
      sh = q(J.sh),
      el = q(J.el),
      wr = q(J.wr),
      tip = q(J.tip),
      hip = q(J.hip),
      kn = q(J.kn),
      an = q(J.an),
      toe = q(J.toe);
    P[3 + o] = [sh, el, 0.08, 2.8];
    P[4 + o] = [el, tip, 0.07, 2.2];
    P[5 + o] = [hip, kn, 0.1, 8.5];
    P[6 + o] = [kn, toe, 0.08, 4.8];
    // the cloth between arm and leg keeps the arm from going far over the head
    const arm = unit(el.map((v, i) => v - sh[i])),
      leg = unit(kn.map((v, i) => v - hip[i]));
    Q.push(
      { p: 1, c: 3 + o, at: sh, axis: arm, mid: unit([arm[0], arm[1] - 0.25, arm[2] + 0.22]), cone: 1.1, tw: 0.7 },
      { p: 3 + o, c: 4 + o, at: el, hinge: [0, s, 0], lo: -0.4, hi: 1.9 },
      { p: 0, c: 5 + o, at: hip, axis: leg, mid: unit([leg[0], leg[1] - 0.42, leg[2]]), cone: 0.85, tw: 0.45 },
      { p: 5 + o, c: 6 + o, at: kn, hinge: [-1, 0, 0], lo: -0.05, hi: 2.1 },
    );
    T.push([3 + o, el, 0.06], [4 + o, wr, 0.05], [4 + o, tip, 0.045], [5 + o, kn, 0.075], [6 + o, an, 0.06], [6 + o, toe, 0.05]);
  }
  return { P, Q, T };
};
export class Doll {
  // body: how the pilot lay in the air. p, v: where he was and how fast. w: how he was turning, rad/s
  constructor(L, J, body, p, v, w = [0, 0, 0]) {
    const { P, Q, T } = parts(J),
      n = (this.n = P.length);
    this.L = L;
    this.J = Q;
    this.X = new Float64Array(n * 3);
    this.V = new Float64Array(n * 3);
    this.W = new Float64Array(n * 3);
    this.Q = new Float64Array(n * 4);
    this.X0 = new Float64Array(n * 3);
    this.Q0 = new Float64Array(n * 4);
    this.V0 = new Float64Array(n * 3);
    this.com = P.map(([a, b]) => a.map((x, i) => (x + b[i]) / 2));
    this.im = P.map(q => 1 / q[3]);
    this.iI = P.map(
      ([a, b, r, m], i) => 1 / (m * (Math.hypot(...a.map((x, k) => x - b[k])) ** 2 / 12 + r * r * 0.6) * (i > 2 ? 1.5 : 1)),
    );
    this.cloth = P.map((_, i) => (i > 2 ? 0.0052 : 0.0026));
    for (const j of Q) {
      j.a = j.at.map((x, i) => x - this.com[j.p][i]);
      j.b = j.at.map((x, i) => x - this.com[j.c][i]);
    }
    this.T = T.map(([b, at, r]) => ({
      b,
      r,
      a: at.map((x, i) => x - this.com[b][i]),
      n: [0, 1, 0],
      d: 9,
      o: [0, 0, 0],
      k: 'grass',
      on: false,
      ln: 0,
      pre: 0,
      nn: [0, 1, 0],
    }));
    const M = body.model([0, 0, 0]),
      B = pose(J, body.p);
    for (let k = 0; k < n; k++) {
      const m = body.now ? body.now[k] : mm(M, B[k]),
        c = this.com[k];
      for (let i = 0; i < 3; i++) this.X[k * 3 + i] = m[i] * c[0] + m[4 + i] * c[1] + m[8 + i] * c[2] + m[12 + i] + p[i];
      this.Q.set(quat(m), k * 4);
    }
    for (let k = 0; k < n; k++) {
      const r = [0, 1, 2].map(i => this.X[k * 3 + i] - p[i]);
      this.V.set([v[0] + w[1] * r[2] - w[2] * r[1], v[1] + w[2] * r[0] - w[0] * r[2], v[2] + w[0] * r[1] - w[1] * r[0]], k * 3);
      this.W.set(w, k * 3);
    }
    this.top = Math.max(65, Math.hypot(...v) + 4);
    this.t = 0;
    this.calm = 0;
    this.rest = false;
    this.asleep = false;
    this.air = 0;
    this.wet = 0;
    this.hitT = -1;
    this.slideT = 0;
    this.near = [];
    this.homes = [];
    this.nearT = -1;
    this.R = Array.from({ length: n }, () => new Float64Array(9));
    this.pos = [0, 0, 0];
    this.vel = [...v];
    // the last step of the flight may have ended a little inside the rock: back the way he came until nothing is in there any
    // more
    this.about();
    const sp = Math.hypot(...v) || 1,
      back = v.map(x => (-x / sp) * 0.1);
    for (let i = 0; i < 24; i++) {
      if (this.deepest() > 0) break;
      for (let k = 0; k < n * 3; k++) this.X[k] += back[k % 3];
    }
    for (let i = 0; i < 6; i++) {
      const d = this.deepest();
      if (d > -0.01) break;
      const m = this.low.n;
      for (let k = 0; k < n * 3; k++) this.X[k] -= m[k % 3] * (d - 0.01);
    }
    this.turn();
    this.where();
  }
  // which trees and houses are close enough to matter
  about() {
    const L = this.L,
      x = this.X[3],
      y = this.X[4],
      z = this.X[5],
      v = Math.hypot(this.V[3], this.V[5]),
      r = 4 + v * 0.12;
    this.near.length = 0;
    for (const o of L.around(x, z)) {
      const T = L.trees;
      if (Math.abs(T[o] - x) < r && Math.abs(T[o + 2] - z) < r && y < T[o + 1] + 18 * T[o + 3] + 3) this.near.push(o);
    }
    this.homes.length = 0;
    const H = L.houses;
    for (let o = 0; o < H.length; o += 6) if (Math.abs(H[o] - x) < 22 + r && Math.abs(H[o + 1] - z) < 22 + r) this.homes.push(o);
    this.arch = L.arches.filter(a => Math.hypot(a.p[0] - x, a.p[2] - z) < 110);
    this.dome = L.domes.filter(a => Math.hypot(a[0] - x, a[2] - z) < 80);
    this.nearT = this.t + 0.08;
  }
  // the ground under a point as a flat piece: how far off, which way is out. good for one step of the game
  feel(q) {
    const L = this.L,
      [x, y, z] = this.at(q.b, q.a),
      h = L.h(x, z);
    q.o = [x, y, z];
    if (y - h > 9) {
      q.d = 9;
      q.n = [0, 1, 0];
    } else {
      const n = L.n(x, z);
      q.d = (y - h) * n[1] - (L.raft && L.afloat(x, z) ? 0 : bump(x, h, z, n[1], L.rough));
      q.n = n;
      q.k = groundAt(L, x, h, z, n[1]);
    }
    for (const a of this.arch) {
      const c = Math.cos(a.yaw),
        s = Math.sin(a.yaw),
        f = (x, y, z) => {
          const dx = x - a.p[0],
            dz = z - a.p[2];
          return archField(dx * c + dz * s, y - a.p[1], -dx * s + dz * c, a.seed);
        },
        d = f(x, y, z);
      if (d < q.d) {
        const e = 0.3,
          g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)],
          l = Math.hypot(...g) || 1;
        q.d = d;
        q.n = g.map(v => v / l);
        q.k = 'arch';
      }
    }
    for (const a of this.dome) {
      const [d, n] = domeField([x, y, z], a);
      if (d < q.d) {
        q.d = d;
        q.n = n;
        q.k = 'dome';
      }
    }
    for (const o of this.homes) {
      const [d, n] = houseField(L, o, x, y, z);
      if (d < q.d && d > -3) {
        q.d = d;
        q.n = n;
        q.k = 'house';
      }
    }
  }
  deepest() {
    let d = 9;
    for (const q of this.T) {
      this.feel(q);
      let e = q.d - q.r,
        n = q.n;
      for (const o of this.near) {
        const w = this.trunk(o, q.o);
        if (w && w[0] - q.r < e) {
          e = w[0] - q.r;
          n = [w[1], 0, w[2]];
        }
      }
      if (e < d) {
        d = e;
        this.low = { n };
      }
    }
    return d;
  }
  trunk(o, p) {
    const T = this.L.trees,
      s = T[o + 3],
      y = p[1] - T[o + 1];
    if (this.L.bush || y < -1 || y > 14 * s) return null;
    const x = p[0] - T[o],
      z = p[2] - T[o + 2],
      r = Math.hypot(x, z) || 1e-6;
    return [r - 0.017 * 17 * s * (1 - (0.045 * y) / s), x / r, z / r];
  }
  // ---------- small tools. a place on a part, given from its middle, in the world
  rotv(k, a) {
    const Q = this.Q,
      o = k * 4,
      x = Q[o],
      y = Q[o + 1],
      z = Q[o + 2],
      w = Q[o + 3],
      tx = 2 * (y * a[2] - z * a[1]),
      ty = 2 * (z * a[0] - x * a[2]),
      tz = 2 * (x * a[1] - y * a[0]);
    return [a[0] + w * tx + y * tz - z * ty, a[1] + w * ty + z * tx - x * tz, a[2] + w * tz + x * ty - y * tx];
  }
  at(k, a) {
    const r = this.rotv(k, a);
    return [r[0] + this.X[k * 3], r[1] + this.X[k * 3 + 1], r[2] + this.X[k * 3 + 2]];
  }
  spin(k, x, y, z) {
    const Q = this.Q,
      o = k * 4,
      a = Q[o],
      b = Q[o + 1],
      c = Q[o + 2],
      d = Q[o + 3];
    const A = a + 0.5 * (x * d + y * c - z * b),
      B = b + 0.5 * (y * d + z * a - x * c),
      C = c + 0.5 * (z * d + x * b - y * a),
      D = d - 0.5 * (x * a + y * b + z * c);
    const l = 1 / Math.sqrt(A * A + B * B + C * C + D * D);
    Q[o] = A * l;
    Q[o + 1] = B * l;
    Q[o + 2] = C * l;
    Q[o + 3] = D * l;
  }
  // moves a part by a push p at r
  push(k, r, x, y, z) {
    const m = this.im[k],
      i = this.iI[k],
      X = this.X,
      o = k * 3;
    X[o] += x * m;
    X[o + 1] += y * m;
    X[o + 2] += z * m;
    this.spin(k, i * (r[1] * z - r[2] * y), i * (r[2] * x - r[0] * z), i * (r[0] * y - r[1] * x));
  }
  yields(k, r, x, y, z) {
    const a = r[1] * z - r[2] * y,
      b = r[2] * x - r[0] * z,
      c = r[0] * y - r[1] * x;
    return this.im[k] + this.iI[k] * (a * a + b * b + c * c);
  }
  // turns two parts against each other, the light one more
  twist(j, x, y, z) {
    const a = this.iI[j.p],
      b = this.iI[j.c],
      s = 1 / (a + b);
    this.spin(j.c, x * b * s, y * b * s, z * b * s);
    this.spin(j.p, -x * a * s, -y * a * s, -z * a * s);
  }
  joint(j) {
    const X = this.X,
      a = this.rotv(j.p, j.a),
      b = this.rotv(j.c, j.b),
      p = j.p * 3,
      c = j.c * 3;
    let x = X[p] + a[0] - X[c] - b[0],
      y = X[p + 1] + a[1] - X[c + 1] - b[1],
      z = X[p + 2] + a[2] - X[c + 2] - b[2];
    const l = Math.hypot(x, y, z);
    if (l < 1e-7) return;
    x /= l;
    y /= l;
    z /= l;
    const k = l / (this.yields(j.p, a, x, y, z) + this.yields(j.c, b, x, y, z));
    this.push(j.p, a, -x * k, -y * k, -z * k);
    this.push(j.c, b, x * k, y * k, z * k);
  }
  // nothing bends the wrong way
  limit(j) {
    const Q = this.Q,
      p = j.p * 4,
      c = j.c * 4,
      a = -Q[p],
      b = -Q[p + 1],
      e = -Q[p + 2],
      w = Q[p + 3],
      x = Q[c],
      y = Q[c + 1],
      z = Q[c + 2],
      s = Q[c + 3];
    let rx = w * x + a * s + b * z - e * y,
      ry = w * y - a * z + b * s + e * x,
      rz = w * z + a * y - b * x + e * s,
      rw = w * s - a * x - b * y - e * z;
    if (rw < 0) {
      rx = -rx;
      ry = -ry;
      rz = -rz;
      rw = -rw;
    }
    const go = (x, y, z, k) => {
      const v = this.rotv(j.p, [x * k, y * k, z * k]);
      this.twist(j, v[0], v[1], v[2]);
    };
    if (j.max) {
      const l = Math.hypot(rx, ry, rz),
        t = 2 * Math.atan2(l, rw);
      if (t > j.max) go(rx / l, ry / l, rz / l, j.max - t);
      return;
    }
    const u = j.hinge || j.axis,
      d = rx * u[0] + ry * u[1] + rz * u[2];
    let t = 2 * Math.atan2(d, rw);
    if (t > Math.PI) t -= 2 * Math.PI;
    if (t < -Math.PI) t += 2 * Math.PI;
    // what is left when the turn about the axis is taken out
    const tl = Math.hypot(d, rw) || 1,
      tw = rw / tl,
      tx = (-u[0] * d) / tl,
      ty = (-u[1] * d) / tl,
      tz = (-u[2] * d) / tl,
      sx = rw * tx + rx * tw + ry * tz - rz * ty,
      sy = rw * ty - rx * tz + ry * tw + rz * tx,
      sz = rw * tz + rx * ty - ry * tx + rz * tw,
      sw = rw * tw - rx * tx - ry * ty - rz * tz;
    const turned = v => {
        const x = 2 * (sy * v[2] - sz * v[1]),
          y = 2 * (sz * v[0] - sx * v[2]),
          z = 2 * (sx * v[1] - sy * v[0]);
        return [v[0] + sw * x + sy * z - sz * y, v[1] + sw * y + sz * x - sx * z, v[2] + sw * z + sx * y - sy * x];
      },
      v = turned(u);
    if (j.hinge) {
      const l = Math.hypot(sx, sy, sz),
        f = 2 * Math.atan2(l, Math.abs(sw)) * (sw < 0 ? -1 : 1);
      if (Math.abs(f) > 0.1) go(sx / l, sy / l, sz / l, Math.sign(f) * 0.1 - f);
      const m = clamp(t, j.lo, j.hi) - t;
      if (m) go(v[0], v[1], v[2], m);
    } else {
      const m = j.mid,
        co = clamp(v[0] * m[0] + v[1] * m[1] + v[2] * m[2], -1, 1),
        f = Math.acos(co);
      if (f > j.cone) {
        const x = v[1] * m[2] - v[2] * m[1],
          y = v[2] * m[0] - v[0] * m[2],
          z = v[0] * m[1] - v[1] * m[0],
          l = Math.hypot(x, y, z) || 1;
        go(x / l, y / l, z / l, f - j.cone);
      }
      const q = clamp(t, -j.tw, j.tw) - t;
      if (q) go(v[0], v[1], v[2], q);
    }
  }
  // ---------- a step of the game. on(what, where, speed, ground, how hard) tells what is to be heard and seen
  step(dt, on) {
    if (this.asleep || !(dt > 0)) return;
    this.t += dt;
    if (this.t > this.nearT) this.about();
    const N = Math.max(1, Math.ceil(dt / STEP - 1e-6)),
      h = dt / N,
      T = this.T;
    for (const q of T) this.feel(q);
    let hard = 0,
      where = null,
      touch = false,
      leaves = 0;
    for (let s = 0; s < N; s++) {
      const r = this.small(h);
      if (r.hard > hard) {
        hard = r.hard;
        where = r.q;
      }
      touch = touch || r.touch;
      leaves = Math.max(leaves, r.leaves);
    }
    this.turn();
    this.where();
    const sp = Math.hypot(...this.vel);
    this.air = touch ? 0 : this.air + dt;
    const sea = this.L.c.water - this.pos[1];
    if (sea > -0.35) {
      if (!this.wet) on?.('splash', this.pos, this.vel, 'water', Math.min(1, sp / 30));
      this.wet += dt;
    }
    if (on) {
      if (hard > 2.6 && this.t - this.hitT > 0.1) {
        this.hitT = this.t;
        on('hit', where.o, this.vel, where.kk, Math.min(1, hard / 17));
      } else if (touch && sp > 5) {
        this.slideT -= dt * sp;
        if (this.slideT < 0) {
          this.slideT = 1.6;
          on(
            'slide',
            this.T.find(q => q.on)?.o || this.pos,
            this.vel,
            this.T.find(q => q.on)?.kk || 'grass',
            Math.min(1, sp / 30),
          );
        }
      }
      if (leaves > 5 && this.t - (this.leafT ?? -1) > 0.16) {
        this.leafT = this.t;
        on('leaves', this.pos, this.vel, 'tree', Math.min(1, leaves / 40));
      }
      if (this.wet > 0.05 && sp > 9 && sea > -0.6) {
        this.slideT -= dt * sp;
        if (this.slideT < 0) {
          this.slideT = 2.4;
          on('spray', this.pos, this.vel, 'water', Math.min(1, sp / 40));
        }
      }
    }
    // still for a moment: at rest. still for longer: nothing more to work out
    const still =
      (touch || this.wet > 0) &&
      (!this.wet || this.wet > 1.6) &&
      sp < (this.wet ? 1.1 : 0.45) &&
      this.busy() < (this.wet ? 3 : 1.2);
    this.calm = still ? this.calm + dt : 0;
    if (this.calm > 0.4) this.rest = true;
    if (this.calm > 1.6 && !this.wet) this.asleep = true;
  }
  busy() {
    let m = 0;
    for (let k = 0; k < 3; k++) m = Math.max(m, Math.hypot(this.W[k * 3], this.W[k * 3 + 1], this.W[k * 3 + 2]));
    return m;
  }
  small(h) {
    const { X, V, W, Q, X0, Q0, V0, T, n, L } = this,
      sea = L.c.water,
      skip = (this.skip = sea > -1e3 && Math.hypot(V[3], V[5]) > 12),
      tired = Math.max(0, this.t - 7) * 0.35;
    let leaves = 0;
    for (let k = 0; k < n; k++) {
      const o = k * 3,
        sp = Math.hypot(V[o], V[o + 1], V[o + 2]);
      let f = 1 / (1 + h * this.cloth[k] * sp),
        g = G,
        r = 0.35;
      // branches brake, and the more so the faster it goes
      for (const t of this.near) {
        const A = L.trees,
          s = A[t + 3],
          y = X[o + 1] - A[t + 1],
          H = 17 * s * (A[t + 5] && L.bush ? 0.24 : 1);
        if (y < 0.5 || y > H) continue;
        const q = Math.hypot(X[o] - A[t], X[o + 2] - A[t + 2]),
          R = L.bush ? 2.2 * s : 0.19 * 17 * s * (1 - y / H);
        if (q < R) {
          f /= 1 + h * (1.1 + 0.085 * sp);
          r = 2.5;
          leaves = Math.max(leaves, sp);
        }
      }
      // water: whoever comes in fast and flat skips over it (see touch), then it brakes and carries him for a while, and then he
      // sinks slowly
      const d = sea - X[o + 1];
      if (d > -0.05 && !skip) {
        const in_ = clamp((d + 0.05) / 0.25, 0, 1);
        f /= 1 + h * in_ * (1.6 + 0.06 * sp);
        g = G * (1 - in_ * (this.wet < 3.2 ? 1.05 + 0.9 * Math.min(1.2, Math.max(0, d)) : 0.955));
        r = 3.5;
      }
      V[o] *= f;
      V[o + 1] = V[o + 1] * f - g * h;
      V[o + 2] *= f;
      const w = 1 / (1 + h * r);
      W[o] *= w;
      W[o + 1] *= w;
      W[o + 2] *= w;
      for (let i = 0; i < 3; i++) {
        V0[o + i] = V[o + i];
        X0[o + i] = X[o + i];
        X[o + i] += V[o + i] * h;
      }
      for (let i = 0; i < 4; i++) Q0[k * 4 + i] = Q[k * 4 + i];
      this.spin(k, W[o] * h, W[o + 1] * h, W[o + 2] * h);
    }
    // how fast each point comes in, before anything stops it
    for (const q of T) {
      q.ln = 0;
      q.on = false;
      q.pre = 0;
      q.mu = null;
    }
    for (let i = 0; i < 3; i++) {
      for (const j of this.J) {
        this.limit(j);
        this.joint(j);
      }
      for (const q of T) this.touch(q);
    }
    for (let k = 0; k < n; k++) {
      const o = k * 3,
        p = k * 4;
      for (let i = 0; i < 3; i++) V[o + i] = (X[o + i] - X0[o + i]) / h;
      const a = -Q0[p],
        b = -Q0[p + 1],
        c = -Q0[p + 2],
        d = Q0[p + 3],
        x = Q[p],
        y = Q[p + 1],
        z = Q[p + 2],
        w = Q[p + 3];
      const rx = w * a + x * d + y * c - z * b,
        ry = w * b - x * c + y * d + z * a,
        rz = w * c + x * b - y * a + z * d,
        rw = w * d - x * a - y * b - z * c;
      const s = (rw < 0 ? -2 : 2) / h;
      W[o] = rx * s;
      W[o + 1] = ry * s;
      W[o + 2] = rz * s;
    }
    // contacts again, for the speed: friction, a little bounce, and nobody is thrown out faster than he came in
    let hard = 0,
      at = null,
      any = false;
    for (const q of T)
      if (q.on) {
        any = true;
        const k = q.b,
          o = k * 3,
          m = q.nn,
          g = GROUND[q.kk],
          r = this.rotv(k, q.a);
        for (let i = 0; i < 3; i++) r[i] -= m[i] * q.r;
        const v = () => [
            V[o] + W[o + 1] * r[2] - W[o + 2] * r[1],
            V[o + 1] + W[o + 2] * r[0] - W[o] * r[2],
            V[o + 2] + W[o] * r[1] - W[o + 1] * r[0],
          ],
          kick = (x, y, z) => {
            const a = this.im[k],
              b = this.iI[k];
            V[o] += x * a;
            V[o + 1] += y * a;
            V[o + 2] += z * a;
            W[o] += b * (r[1] * z - r[2] * y);
            W[o + 1] += b * (r[2] * x - r[0] * z);
            W[o + 2] += b * (r[0] * y - r[1] * x);
          };
        let a = v(),
          vn = a[0] * m[0] + a[1] * m[1] + a[2] * m[2];
        const pre = q.pre;
        if (-pre > hard && q.b < 7) {
          hard = -pre;
          at = q;
        }
        const want = pre < -1 ? -pre * g.e : 0,
          top = Math.max(want, pre),
          e = vn < want ? want - vn : vn > top ? top - vn : 0;
        if (e) {
          const w = e / this.yields(k, r, m[0], m[1], m[2]);
          kick(m[0] * w, m[1] * w, m[2] * w);
          a = v();
          vn = a[0] * m[0] + a[1] * m[1] + a[2] * m[2];
        }
        const x = a[0] - m[0] * vn,
          y = a[1] - m[1] * vn,
          z = a[2] - m[2] * vn,
          t = Math.hypot(x, y, z);
        if (t > 1e-5) {
          const u = x / t,
            b = y / t,
            c = z / t,
            w = Math.min((g.mu * (1 + tired) * q.ln) / h, t / this.yields(k, r, u, b, c));
          kick(-u * w, -b * w, -c * w);
        }
        const f = 1 / (1 + h * (g.drag + tired * (m[1] > 0.6 ? 1 : 0))),
          s = 1 / (1 + h * (g.roll + tired * 2));
        V[o] *= f;
        V[o + 1] *= f;
        V[o + 2] *= f;
        W[o] *= s;
        W[o + 1] *= s;
        W[o + 2] *= s;
      }
    // joints are slack, but not without any friction. and there is a limit to everything
    const c = 1 - Math.exp(-6 * h);
    for (const j of this.J) {
      const a = this.iI[j.p],
        b = this.iI[j.c],
        s = c / (a + b),
        p = j.p * 3,
        q = j.c * 3;
      for (let i = 0; i < 3; i++) {
        const d = (W[q + i] - W[p + i]) * s;
        W[q + i] -= d * b;
        W[p + i] += d * a;
      }
    }
    for (let k = 0; k < n; k++) {
      const o = k * 3,
        a = Math.hypot(V[o], V[o + 1], V[o + 2]),
        b = Math.hypot(W[o], W[o + 1], W[o + 2]),
        x = k > 2 ? 26 : 16;
      if (a > this.top) {
        const f = this.top / a;
        V[o] *= f;
        V[o + 1] *= f;
        V[o + 2] *= f;
      }
      if (b > x) {
        const f = x / b;
        W[o] *= f;
        W[o + 1] *= f;
        W[o + 2] *= f;
      }
    }
    return { hard, q: at, touch: any, leaves };
  }
  touch(q) {
    const k = q.b,
      r = this.rotv(k, q.a),
      X = this.X,
      o = k * 3,
      x = r[0] + X[o],
      y = r[1] + X[o + 1],
      z = r[2] + X[o + 2],
      m = q.n,
      d = q.d + (x - q.o[0]) * m[0] + (y - q.o[1]) * m[1] + (z - q.o[2]) * m[2] - q.r;
    if (d < 0) this.out(q, r, m, d, q.k);
    const sea = this.L.c.water - y + q.r * 0.6;
    if (sea > 0 && this.skip && q.n[1] * q.d > 0) this.out(q, r, [0, 1, 0], -sea, 'water');
    for (const t of this.near) {
      const w = this.trunk(t, [x, y, z]);
      if (w && w[0] < q.r) this.out(q, this.rotv(k, q.a), [w[1], 0, w[2]], w[0] - q.r, 'tree');
    }
  }
  out(q, r, m, d, kind) {
    const k = q.b,
      o = k * 3,
      V = this.V0,
      W = this.W,
      l = -d / this.yields(k, r, m[0], m[1], m[2]);
    if (!q.on) {
      q.on = true;
      q.nn = m;
      q.kk = kind;
      q.pre =
        (V[o] + W[o + 1] * r[2] - W[o + 2] * r[1]) * m[0] +
        (V[o + 1] + W[o + 2] * r[0] - W[o] * r[2]) * m[1] +
        (V[o + 2] + W[o] * r[1] - W[o + 1] * r[0]) * m[2];
    }
    q.ln += l;
    this.push(k, r, m[0] * l, m[1] * l, m[2] * l);
  }
  // ---------- for the picture. how every part is turned
  turn() {
    for (let k = 0; k < this.n; k++) {
      const o = k * 4,
        Q = this.Q,
        x = Q[o],
        y = Q[o + 1],
        z = Q[o + 2],
        w = Q[o + 3],
        R = this.R[k];
      R[0] = 1 - 2 * (y * y + z * z);
      R[1] = 2 * (x * y + z * w);
      R[2] = 2 * (x * z - y * w);
      R[3] = 2 * (x * y - z * w);
      R[4] = 1 - 2 * (x * x + z * z);
      R[5] = 2 * (y * z + x * w);
      R[6] = 2 * (x * z + y * w);
      R[7] = 2 * (y * z - x * w);
      R[8] = 1 - 2 * (x * x + y * y);
    }
  }
  // where he is: the middle of the resting body. and how fast, all of him together
  where() {
    const R = this.R[0],
      c = this.com[0],
      X = this.X;
    for (let i = 0; i < 3; i++) this.pos[i] = X[i] - R[i] * c[0] - R[3 + i] * c[1] - R[6 + i] * c[2];
    let m = 0,
      v = [0, 0, 0];
    for (let k = 0; k < this.n; k++) {
      const w = 1 / this.im[k];
      m += w;
      for (let i = 0; i < 3; i++) v[i] += this.V[k * 3 + i] * w;
    }
    this.vel = v.map(x => x / m);
  }
  // the eleven bones as pose.js gives them, for a pilot who is drawn at p. from the hips outwards, so that no joint ever gapes
  bones(p) {
    const T = [],
      O = [];
    T[0] = [p[0], p[1], p[2]];
    for (const j of this.J) {
      const A = this.R[j.p],
        B = this.R[j.c],
        a = j.at,
        t = T[j.p],
        o = [0, 0, 0];
      for (let i = 0; i < 3; i++)
        o[i] = t[i] + (A[i] - B[i]) * a[0] + (A[3 + i] - B[3 + i]) * a[1] + (A[6 + i] - B[6 + i]) * a[2];
      T[j.c] = o;
    }
    for (let k = 0; k < this.n; k++) {
      const R = this.R[k],
        t = T[k];
      O[k] = new Float32Array([R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, t[0], t[1], t[2], 1]);
    }
    return O;
  }
  // which way head and back point
  get head() {
    const R = this.R[1];
    return [-R[6], -R[7], -R[8]];
  }
  get back() {
    const R = this.R[1];
    return [R[3], R[4], R[5]];
  }
  // for tests: the widest gap in a joint, and how deep the deepest point is in the ground, metres
  gap() {
    let g = 0;
    for (const j of this.J) {
      const a = this.at(j.p, j.a),
        b = this.at(j.c, j.b);
      g = Math.max(g, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
    return g;
  }
}
const quat = m => {
  const a = m[0],
    b = m[5],
    c = m[10],
    t = a + b + c;
  let x, y, z, w;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    w = s / 4;
    x = (m[6] - m[9]) / s;
    y = (m[8] - m[2]) / s;
    z = (m[1] - m[4]) / s;
  } else if (a > b && a > c) {
    const s = Math.sqrt(1 + a - b - c) * 2;
    w = (m[6] - m[9]) / s;
    x = s / 4;
    y = (m[4] + m[1]) / s;
    z = (m[8] + m[2]) / s;
  } else if (b > c) {
    const s = Math.sqrt(1 + b - a - c) * 2;
    w = (m[8] - m[2]) / s;
    x = (m[4] + m[1]) / s;
    y = s / 4;
    z = (m[9] + m[6]) / s;
  } else {
    const s = Math.sqrt(1 + c - a - b) * 2;
    w = (m[1] - m[4]) / s;
    x = (m[8] + m[2]) / s;
    y = (m[9] + m[6]) / s;
    z = s / 4;
  }
  const l = Math.hypot(x, y, z, w);
  return [x / l, y / l, z / l, w / l];
};
