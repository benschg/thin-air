// The canopy once he has landed: a cloth of 377 points that loses its air, comes down, lies over the ground as it is there, and
// moves a little in the wind until it lies still.
// Every step moves the points, then puts lengths, lines and ground right, and takes the speed from what came out of it (position
// based, after Müller and others, 2006). It cannot blow up, and it makes no garbage.
import { clamp, mix, sst } from './math.js';
import { vn3, bump } from './noise.js';
import { NU, NV, ROWS, still } from './canopy.js';
import { houseField, groundAt, GROUND } from './ragdoll.js';
import { LAID, WORDS } from './laid.js';
// the ground as it is drawn: the map, the rock that stands out of it, and on the screen (not in the headset) the last small bumps
// too. see micro() in wgsl.js
export const drawn = { micro: true };
export const surf = (L, x, z) => {
  const h = L.h(x, z),
    e = 1.5,
    a = (L.h(x - e, z) - L.h(x + e, z)) / (2 * e),
    b = (L.h(x, z - e) - L.h(x, z + e)) / (2 * e),
    ny = 1 / Math.hypot(a, 1, b);
  return h + rough(L, x, h, z, ny) / ny;
};
const rough = (L, x, h, z, ny) => {
  let d = bump(x, h, z, ny, L.rough);
  if (drawn.micro)
    d +=
      mix(0.3, 0.11, sst(0.55, 0.85, ny)) *
      (vn3(x / 1.9, h / 1.9, z / 1.9) * 0.72 + vn3(x / 0.61 + 3.7, h / 0.61 + 3.7, z / 0.61 + 3.7) * 0.28 - 0.5);
  return d;
};
// the same to the centimetre also where it is not even, for somebody standing on it: with the slopes the shader reads off the map
// (slope() in wgsl.js), and the bumps standing out along them and not straight up. where the rock hangs over it is lower than drawn
const lean = (L, i, j) => {
  const o = j * L.N + i,
    H = (a, b) => L.H[o + b * L.N + a],
    x = (H(-1, 0) - H(1, 0)) * 2 + H(-1, 1) + H(-1, -1) - H(1, 1) - H(1, -1),
    z = (H(0, -1) - H(0, 1)) * 2 + H(1, -1) + H(-1, -1) - H(1, 1) - H(-1, 1),
    l = Math.hypot(x, 8 * L.cell, z);
  return [x / l, z / l];
};
export const exact = (L, x, z) => {
  let a = x,
    b = z,
    y = 0,
    off = 0;
  for (let k = 0; k < 8; k++) {
    const u = a / L.cell,
      v = b / L.cell,
      i = Math.floor(u),
      j = Math.floor(v);
    if (i < 1 || j < 1 || i > L.N - 3 || j > L.N - 3) return surf(L, x, z);
    const [p, q] = [0, 1].map(e => [0, 1].map(d => lean(L, i + d, j + e)));
    const [nx, nz] = [0, 1].map(e => mix(mix(p[0][e], p[1][e], u - i), mix(q[0][e], q[1][e], u - i), v - j)),
      ny = Math.sqrt(Math.max(0.02, 1 - nx * nx - nz * nz)),
      h = L.h(a, b),
      d = rough(L, a, h, b, ny);
    y = h + ny * d;
    const ex = x - a - nx * d,
      ez = z - b - nz * d;
    off = Math.hypot(ex, ez);
    if (off < 0.004) return y;
    a += ex * 0.8;
    b += ez * 0.8;
  }
  return y - off;
};
const N = NU * NV,
  STEP = 1 / 120,
  id = (i, j) => i * NV + j;
// which points hold together: a, b, how long, and what for (0 weave, 1 slanting, 2 shape: only while there is air in it)
const net = (() => {
  const G = still(),
    A = [],
    B = [],
    R = [],
    K = [],
    d = (a, b) => Math.hypot(G[a * 4] - G[b * 4], G[a * 4 + 1] - G[b * 4 + 1], G[a * 4 + 2] - G[b * 4 + 2]),
    put = (a, b, k) => {
      A.push(a);
      B.push(b);
      R.push(d(a, b));
      K.push(k);
    };
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NV; j++) {
      if (i + 1 < NU) put(id(i, j), id(i + 1, j), 0);
      if (j + 1 < NV) put(id(i, j), id(i, j + 1), 0);
      if (i + 1 < NU && j + 1 < NV) (i + j) % 2 ? put(id(i, j), id(i + 1, j + 1), 1) : put(id(i + 1, j), id(i, j + 1), 1);
    }
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NV; j++) {
      if (i + 4 < NU && j % 3 === 0) put(id(i, j), id(i + 4, j), 2);
      if (j + 3 < NV && i % 2 === 0) put(id(i, j), id(i, j + 3), 2);
    }
  return { A: Uint16Array.from(A), B: Uint16Array.from(B), R: Float64Array.from(R), K: Uint8Array.from(K), n: A.length };
})();
export const RIBS = [0, 4, 8, 12, 16, 20, 24, 28],
  TAIL = [1, 4, 8, 11, 17, 20, 24, 27]; // the ribs that carry lines, and where the brake lines hold the trailing edge
export class Cloth {
  // G: the shape it has now, as seen from o, turned into the world. links: four places, the ends of the risers: front left, front
  // right, back left, back right. rest: how long the lines are, for every rib and group
  constructor(L, X, v, links, rest, brakes, toggles, wind) {
    this.L = L;
    this.X = X;
    this.O = new Float64Array(N * 3);
    this.V = new Float64Array(N * 3);
    for (let k = 0; k < N; k++) {
      this.V[k * 3] = v[0];
      this.V[k * 3 + 1] = v[1];
      this.V[k * 3 + 2] = v[2];
    }
    this.H = new Float64Array(N * 4);
    this.at = new Float64Array(N * 2).fill(1e9);
    this.mu = new Float32Array(N);
    this.soft = new Float32Array(N);
    this.n = new Float32Array(N * 3);
    this.f = new Float32Array(NU).fill(1);
    this.low = new Uint8Array(N);
    this.links = links;
    this.rest = rest;
    this.brakes = brakes;
    this.toggles = toggles;
    this.wind = wind;
    this.t = 0;
    this.over = 0;
    this.calm = 0;
    this.asleep = false;
    this.reel = 0;
    this.pc = null;
    this.body = null;
    this.taut = 1;
    this.onGround = 0;
    this.speed = 9;
    this.turn = 0;
    this.wet = false;
    // trees and houses that may be in the way
    const x = X[0],
      z = X[2];
    this.trees = [];
    if (!L.bush)
      for (const o of L.around(x, z)) {
        const T = L.trees;
        if (Math.hypot(T[o] - x, T[o + 2] - z) < 15) this.trees.push(o);
      }
    this.homes = [];
    const H = L.houses;
    for (let o = 0; o < H.length; o += 6) if (Math.abs(H[o] - x) < 34 && Math.abs(H[o + 1] - z) < 34) this.homes.push(o);
    for (let k = 0; k < N; k++) this.feel(k);
  }
  // the ground under a point, as a flat piece of it
  feel(k) {
    const L = this.L,
      X = this.X,
      x = X[k * 3],
      z = X[k * 3 + 2],
      o = k * 4,
      e = 0.6,
      h = surf(L, x, z);
    this.H[o] = h + this.soft[k];
    this.H[o + 1] = (surf_(L, x + e, z) - surf_(L, x - e, z)) / (2 * e);
    this.H[o + 2] = (surf_(L, x, z + e) - surf_(L, x, z - e)) / (2 * e);
    this.H[o + 3] = 0;
    this.at[k * 2] = x;
    this.at[k * 2 + 1] = z;
    if (this.turn < 2 || (k & 7) === 0) {
      const ny = 1 / Math.hypot(this.H[o + 1], 1, this.H[o + 2]);
      const g = h < L.c.water ? 'water' : groundAt(L, x, h, z, ny);
      this.mu[k] = g === 'water' ? 0.3 : (GROUND[g] || GROUND.grass).mu;
      /* it lies on the blades, not between them */ this.soft[k] = g === 'grass' ? 0.05 : 0;
      this.H[o] = h + this.soft[k];
    }
  }
  step(dt) {
    this.over += dt;
    let n = 0;
    while (this.over >= STEP - 1e-9) {
      this.over -= STEP;
      if (++n > 6) {
        this.over = 0;
        break;
      }
      if (!this.asleep) this.small(STEP);
    }
  }
  small(h) {
    const { X, O, V, H, at, n: M, f, low, L } = this,
      W = this.wind,
      t = (this.t += h),
      sea = L.c.water,
      { A, B, R, K } = net;
    this.turn++;
    // a few points a step look at the ground again, the others go by what they know
    for (let k = this.turn & 3; k < N; k += 4)
      if (Math.abs(X[k * 3] - at[k * 2]) + Math.abs(X[k * 3 + 2] - at[k * 2 + 1]) > 0.12) this.feel(k);
    // which way the cloth faces
    for (let i = 0; i < NU; i++)
      for (let j = 0; j < NV; j++) {
        const a = id(Math.max(0, i - 1), j) * 3,
          b = id(Math.min(NU - 1, i + 1), j) * 3,
          c = id(i, Math.max(0, j - 1)) * 3,
          d = id(i, Math.min(NV - 1, j + 1)) * 3,
          ux = X[b] - X[a],
          uy = X[b + 1] - X[a + 1],
          uz = X[b + 2] - X[a + 2],
          vx = X[d] - X[c],
          vy = X[d + 1] - X[c + 1],
          vz = X[d + 2] - X[c + 2],
          x = vy * uz - vz * uy,
          y = vz * ux - vx * uz,
          z = vx * uy - vy * ux,
          l = Math.sqrt(x * x + y * y + z * z) || 1,
          o = id(i, j) * 3;
        M[o] = x / l;
        M[o + 1] = y / l;
        M[o + 2] = z / l;
      }
    // the cells keep their air as long as wind blows into the noses and the lines hold them. on the ground it goes out quickly
    for (let i = 0; i < NU; i++) {
      const a = id(i, 0) * 3,
        b = id(i, 4) * 3,
        x = X[a] - X[b],
        y = X[a + 1] - X[b + 1],
        z = X[a + 2] - X[b + 2],
        l = Math.sqrt(x * x + y * y + z * z) || 1,
        q = ((V[a] - W[0]) * x + (V[a + 1] - W[1]) * y + (V[a + 2] - W[2]) * z) / l,
        down = low[id(i, 1)] + low[id(i, 6)] + low[id(i, 11)];
      const keep = sst(1.5, 5, q) * this.taut;
      f[i] *= Math.exp(-h * (mix(1.5, 0.05, keep) + down * 1.3));
    }
    let fast = 0,
      ground = 0;
    const gu = vn3(t * 0.9, 3.3, 7.7) - 0.35,
      gs = Math.hypot(W[0], W[2]);
    for (let k = 0; k < N; k++) {
      const o = k * 3,
        i = (k / NV) | 0,
        j = k - i * NV,
        y = X[o + 1] - H[k * 4];
      // the wind is weak right above the ground, and it comes in puffs. in the open cloth it finds something to hold on to
      const p = mix(0.22, 1, sst(0.05, 2.2, y)) * (1 + 0.7 * gu),
        q = (vn3(X[o] * 0.55 + t * 1.7, t * 2.1, X[o + 2] * 0.55) - 0.5) * (1.1 + gs * 0.5) * sst(-0.02, 0.25, y + 0.1);
      const vx = V[o] - W[0] * p,
        vy = V[o + 1] - W[1] * p * 0.5 - q * 0.9,
        vz = V[o + 2] - W[2] * p;
      const nx = M[o],
        ny = M[o + 1],
        nz = M[o + 2],
        u = vx * nx + vy * ny + vz * nz,
        a = u < 0 ? -u : u,
        c = u * (1 - 1 / (1 + 3.4 * a * h)),
        s = 1 / (1 + (0.35 + 0.05 * Math.abs(vx * nz - vz * nx)) * h);
      V[o] -= c * nx + (vx - u * nx) * (1 - s);
      V[o + 1] -= c * ny + (vy - u * ny) * (1 - s) + 9.81 * h;
      V[o + 2] -= c * nz + (vz - u * nz) * (1 - s);
      // the front edge catches the wind and beats
      if (j < 3 && gs > 1 && y < 0.4 && !this.reel)
        V[o + 1] +=
          Math.max(0, Math.sin(t * (9 + (i % 5)) + i * 1.9) * (vn3(i * 0.31, t * 1.3, 4) - 0.42)) * gs * 13 * h * (3 - j) * 0.5;
      const sp = Math.sqrt(V[o] * V[o] + V[o + 1] * V[o + 1] + V[o + 2] * V[o + 2]);
      if (sp > 24) {
        const m = 24 / sp;
        V[o] *= m;
        V[o + 1] *= m;
        V[o + 2] *= m;
      }
      for (let c = 0; c < 3; c++) {
        O[o + c] = X[o + c];
        X[o + c] += V[o + c] * h;
      }
    }
    for (let it = 0; it < 4; it++) {
      for (let c = 0; c < net.n; c++) {
        const a = A[c] * 3,
          b = B[c] * 3,
          x = X[b] - X[a],
          y = X[b + 1] - X[a + 1],
          z = X[b + 2] - X[a + 2],
          d = Math.sqrt(x * x + y * y + z * z) || 1e-6,
          r = R[c],
          full = (f[(A[c] / NV) | 0] + f[(B[c] / NV) | 0]) * 0.5,
          k = K[c];
        // cloth cannot be pulled longer, but it folds as it likes
        const s = k === 2 ? (d < r ? 0.3 : 0.5) * full * full : d > r ? (k ? 0.35 : 0.5) : (k ? 0.04 : 0.03) + 0.42 * full * full;
        if (s < 0.002) continue;
        const m = ((d - r) / d) * s;
        X[a] += x * m;
        X[a + 1] += y * m;
        X[a + 2] += z * m;
        X[b] -= x * m;
        X[b + 1] -= y * m;
        X[b + 2] -= z * m;
      }
      this.hold();
      this.lay(it === 3);
    }
    for (let k = 0; k < N; k++) {
      const o = k * 3;
      for (let c = 0; c < 3; c++) {
        V[o + c] = (X[o + c] - O[o + c]) / h;
        if (!(Math.abs(V[o + c]) < 1e3)) {
          X[o + c] = O[o + c];
          V[o + c] = 0;
        }
      }
      if (low[k]) {
        ground++;
        const m = this.mu[k],
          w = X[o + 1] < sea + 0.1,
          g = Math.exp(-h * (w ? 1.4 : 7 + 26 * m * (1 + this.reel)));
        V[o] *= g;
        V[o + 2] *= g;
        if (V[o + 1] > 0) V[o + 1] *= 0.9;
      }
      const sp = V[o] * V[o] + V[o + 1] * V[o + 1] + V[o + 2] * V[o + 2];
      if (sp > fast) fast = sp;
    }
    this.onGround = ground / N;
    this.speed = Math.sqrt(fast);
    this.calm = ground > N * 0.93 && fast < 0.25 ? this.calm + h : 0;
    if (this.calm > 1.2 || t > 40) this.asleep = true;
  }
  // the lines: they only pull
  hold() {
    const { X, links, rest } = this;
    let far = 0;
    for (let r = 0; r < 8; r++)
      for (let g = 0; g < 4; g++) {
        const l = links[(g < 2 ? 0 : 2) + (r < 4 ? 0 : 1)],
          o = id(RIBS[r], ROWS[g]) * 3,
          x = X[o] - l[0],
          y = X[o + 1] - l[1],
          z = X[o + 2] - l[2],
          d = Math.sqrt(x * x + y * y + z * z) || 1,
          m = rest[r * 4 + g] * (1 - 0.16 * this.reel * (g > 1 ? 1.4 : 0.5));
        if (d > m) {
          far++;
          const s = ((m - d) / d) * 0.55;
          X[o] += x * s;
          X[o + 1] += y * s;
          X[o + 2] += z * s;
        }
      }
    for (let r = 0; r < 8; r++) {
      const l = this.toggles[r < 4 ? 0 : 1],
        o = id(TAIL[r], NV - 1) * 3,
        x = X[o] - l[0],
        y = X[o + 1] - l[1],
        z = X[o + 2] - l[2],
        d = Math.sqrt(x * x + y * y + z * z) || 1,
        m = this.brakes[r];
      if (d > m) {
        const s = ((m - d) / d) * 0.4;
        X[o] += x * s;
        X[o + 1] += y * s;
        X[o + 2] += z * s;
      }
    }
    this.taut = mix(this.taut, sst(3, 16, far), 0.1);
    // in a tree its middle is caught in the branches, the rest hangs down round them
    for (const S of this.snag || [])
      for (let a = -2; a <= 2; a++)
        for (let b = -3; b <= 3; b += 2) {
          const o = id(S.i + a, S.j + b) * 3,
            x = X[o] - S.p[0],
            y = X[o + 1] - S.p[1],
            z = X[o + 2] - S.p[2],
            d = Math.sqrt(x * x + y * y + z * z) || 1,
            m = 0.2 + Math.abs(a) * 0.26 + Math.abs(b) * 0.13 + 3.4 * Math.exp(-this.t * 1.7);
          if (d > m) {
            const s = ((m - d) / d) * 0.12;
            X[o] += x * s;
            X[o + 1] += y * s;
            X[o + 2] += z * s;
          }
        }
  }
  // what it falls on: him, trees, houses, ground, water
  lay(last) {
    const { X, H, at, low, L } = this,
      sea = L.c.water,
      b = this.body;
    for (let k = 0; k < N; k++) {
      const o = k * 3;
      if (b) {
        const y = clamp(X[o + 1], b[1], b[1] + b[3]),
          x = X[o] - b[0],
          q = X[o + 1] - y,
          z = X[o + 2] - b[2],
          d = x * x + q * q + z * z;
        if (d < 0.09) {
          const m = 0.3 / Math.sqrt(d + 1e-9);
          X[o] = b[0] + x * m;
          X[o + 1] = y + q * m;
          X[o + 2] = b[2] + z * m;
        }
      }
      for (const a of this.trees) {
        const T = L.trees,
          s = T[a + 3],
          y = X[o + 1] - T[a + 1],
          h = 17 * s;
        if (y < 0.8 || y > h) continue;
        const x = X[o] - T[a],
          z = X[o + 2] - T[a + 2],
          d = Math.hypot(x, z) || 1e-6,
          r = (this.thick || 0.16) * h * (1 - y / h);
        if (d < r) {
          const m = Math.min(0.03, (r - d) * 0.2) / d;
          X[o] += x * m;
          X[o + 2] += z * m;
          X[o + 1] += (this.O[o + 1] - X[o + 1]) * 0.75;
        }
      }
      if (last)
        for (const a of this.homes) {
          const q = houseField(L, a, X[o], X[o + 1], X[o + 2]);
          if (q[0] < 0.03 && q[0] > -1.2) {
            const m = 0.03 - q[0];
            X[o] += q[1][0] * m;
            X[o + 1] += q[1][1] * m;
            X[o + 2] += q[1][2] * m;
          }
        }
      const g = H[k * 4] + (X[o] - at[k * 2]) * H[k * 4 + 1] + (X[o + 2] - at[k * 2 + 1]) * H[k * 4 + 2],
        y = Math.max(
          g + 0.02,
          sea > g ? sea + 0.02 + 0.025 * Math.sin(X[o] * 1.3 + this.t * 1.6) * Math.sin(X[o + 2] * 1.1 - this.t * 1.3) : -1e9,
        );
      low[k] = X[o + 1] <= y + 0.03 ? 1 : 0;
      if (X[o + 1] < y) X[o + 1] = y;
    }
  }
  // which squares of the ground it covers, for the grass (laid.js). whatever hangs higher than a blade does not count
  laid() {
    if (this.onGround < 0.03) return null;
    const o = (this.map ||= new Float32Array(WORDS)),
      b = (this.bits ||= new Uint32Array(o.buffer, 16)),
      X = this.X,
      H = this.H,
      w = 0.2;
    if (this.asleep && o[3]) return o;
    let x = 0,
      z = 0;
    for (let k = 0; k < N; k += 6) {
      x += X[k * 3];
      z += X[k * 3 + 2];
    }
    const n = Math.ceil(N / 6),
      x0 = Math.round(x / n / w - LAID / 2) * w,
      z0 = Math.round(z / n / w - LAID / 2) * w;
    o[0] = x0;
    o[1] = z0;
    o[2] = w;
    o[3] = 1;
    b.fill(0);
    const dot = (x, z) => {
      const a = ((x - x0) / w) | 0,
        c = ((z - z0) / w) | 0;
      if (a >= 0 && c >= 0 && a < LAID && c < LAID) {
        const i = c * LAID + a;
        b[i >> 5] |= 1 << (i & 31);
      }
    };
    for (let i = 0; i < NU - 1; i++)
      for (let j = 0; j < NV - 1; j++) {
        const a = id(i, j),
          c = id(i + 1, j),
          d = id(i, j + 1),
          e = id(i + 1, j + 1);
        if (Math.min(X[a * 3 + 1] - H[a * 4], X[e * 3 + 1] - H[e * 4]) > 0.42) continue;
        for (const u of [0, 0.5, 1])
          for (const v of [0, 0.5, 1]) {
            const p = (1 - u) * (1 - v),
              q = u * (1 - v),
              r = (1 - u) * v,
              s = u * v;
            dot(
              X[a * 3] * p + X[c * 3] * q + X[d * 3] * r + X[e * 3] * s,
              X[a * 3 + 2] * p + X[c * 3 + 2] * q + X[d * 3 + 2] * r + X[e * 3 + 2] * s,
            );
          }
      }
    return o;
  }
  // its middle, for whoever wants to look at it
  mid(o = [0, 0, 0]) {
    const X = this.X;
    o[0] = o[1] = o[2] = 0;
    for (let k = 0; k < N; k += 7) for (let c = 0; c < 3; c++) o[c] += X[k * 3 + c];
    const n = Math.ceil(N / 7);
    o[0] /= n;
    o[1] /= n;
    o[2] /= n;
    return o;
  }
}
const surf_ = (L, x, z) => L.h(x, z);
