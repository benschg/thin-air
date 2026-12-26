// Carves the natural arches: node build/arch.mjs [place]   needs what build/terrain.mjs has made
// Each one is a distance field: a wall of rock that weather has eaten through, built in beds, split by joints, with rock fallen
// from it. From that come the nets the graphics card draws, with the light worked into every corner, and the coarse field the
// flight feels. The coarse things go to the end of assets/<place>/things.bin, the finest net to arch.bin (see src/arch.js)
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { COURSES, linesOf, wayOf } from '../src/courses.js';
import { Land, lin } from '../src/land.js';
import { soft } from '../src/gpu.js';
import { bump } from '../src/noise.js';
import { clamp, mix, sst, rng } from '../src/math.js';
import { FORMS } from './arches.mjs';
import { pack, split } from '../src/arch.js';
const ROOT = new URL('../assets/', import.meta.url),
  read = f => new Uint8Array(zlib.gunzipSync(fs.readFileSync(new URL(f, ROOT)))),
  place = name => {
    const c = COURSES.find(c => c.name === name),
      base = JSON.parse(fs.readFileSync(new URL(name + '/path.json', ROOT), 'utf8')),
      [near, far, cover, things] = ['near', 'far', 'cover', 'things'].map(k => read(`${name}/${k}.bin`));
    return new Land(c, near, far, cover, split(things)[0], wayOf(c, linesOf(c)[0], base, null));
  };
// ---------- chance
const h3 = (x, y, z) => {
  let h = (Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f)) | 0;
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 8) / 16777216;
};
const G = new Float32Array(256 * 3);
{
  const R = rng(5);
  for (let i = 0; i < 256; i++) {
    const y = R() * 2 - 1,
      a = R() * 6.2832,
      q = Math.sqrt(1 - y * y);
    G.set([q * Math.cos(a), y, q * Math.sin(a)], i * 3);
  }
}
// soft noise in space, about -.6 to .6
export const gn = (x, y, z) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z),
    u = x - i,
    v = y - j,
    w = z - k,
    a = u * u * u * (u * (u * 6 - 15) + 10),
    b = v * v * v * (v * (v * 6 - 15) + 10),
    c = w * w * w * (w * (w * 6 - 15) + 10),
    d = (p, q, r) => {
      const o = ((h3(i + p, j + q, k + r) * 256) | 0) * 3;
      return G[o] * (u - p) + G[o + 1] * (v - q) + G[o + 2] * (w - r);
    },
    e = d(0, 0, 0) * (1 - a) + d(1, 0, 0) * a,
    f = d(0, 1, 0) * (1 - a) + d(1, 1, 0) * a,
    g = d(0, 0, 1) * (1 - a) + d(1, 0, 1) * a,
    h = d(0, 1, 1) * (1 - a) + d(1, 1, 1) * a;
  return (e * (1 - b) + f * b) * (1 - c) + (g * (1 - b) + h * b) * c;
};
// distance to the nearest of scattered points
const cell = (x, y, z) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  let d = 9;
  for (let c = -1; c <= 1; c++)
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++) {
        const p = i + a,
          q = j + b,
          r = k + c,
          e = (p + h3(p, q, r) - x) ** 2 + (q + h3(p, q, r + 977) - y) ** 2 + (r + h3(p, q, r + 1999) - z) ** 2;
        if (e < d) d = e;
      }
  return Math.sqrt(d);
};
// which layer a height lies in, layers of uneven thickness: its number, how far to its lower and its upper edge, 0..1
const layer = (y, s) => {
  let j = Math.floor(y);
  const e = k => k + 0.72 * (h3(k, s, 1) - 0.5);
  if (y < e(j)) j--;
  else if (y >= e(j + 1)) j++;
  return [j, y - e(j), e(j + 1) - y];
};
const smin = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  },
  smax = (a, b, k) => -smin(-a, -b, k);
// the soft picture the shaders colour the canyon with, so that the hard beds stand out exactly where they are pale
const TZ = soft(256),
  tz = (u, v, c) => {
    u = u * 256 - 0.5;
    v = v * 256 - 0.5;
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      t = (x, y) => TZ[((y & 255) * 256 + (x & 255)) * 4 + c] / 255;
    return (t(i, j) * (1 - a) + t(i + 1, j) * a) * (1 - b) + (t(i, j + 1) * (1 - a) + t(i + 1, j + 1) * a) * b;
  };
// ---------- the rock of one arch. everything in its own space: x across the line, y up from the line, z along it
const rock = (L, a, F) => {
  const c = Math.cos(a.yaw),
    s = Math.sin(a.yaw),
    [lo, hi] = F.box,
    X = (x, z) => a.p[0] + x * c - z * s,
    Z = (x, z) => a.p[2] + x * s + z * c;
  // the ground, a point every half metre: how high, how level
  const gc = 0.5,
    gx = Math.ceil((hi[0] - lo[0]) / gc) + 5,
    gz = Math.ceil((hi[2] - lo[2]) / gc) + 5,
    GH = new Float32Array(gx * gz),
    GN = new Float32Array(gx * gz),
    WY = new Float32Array(gx * gz);
  for (let j = 0; j < gz; j++)
    for (let i = 0; i < gx; i++) {
      const x = lo[0] + (i - 2) * gc,
        z = lo[2] + (j - 2) * gc,
        u = X(x, z),
        w = Z(x, z),
        h = L.h(u, w),
        n = L.n(u, w)[1],
        o = j * gx + i;
      GH[o] = h + bump(u, h, w, n, L.rough) / Math.max(n, 0.35) - a.p[1];
      GN[o] = n;
      // how the beds rise and fall
      WY[o] = F.kind === 1 ? (tz(u / 310, w / 310, 0) - 0.5) * 16 + (tz(u / 2300, w / 2300, 1) - 0.5) * 60 : 0;
    }
  const at = (A, x, z) => lin2(A, gx, gz, (x - lo[0]) / gc + 2, (z - lo[2]) / gc + 2),
    ground = (x, y, z) => (y - at(GH, x, z)) * at(GN, x, z);
  // hard and soft beds: how far they stand out, m, by height. a table, a point every 5 cm
  const y0 = a.p[1] + lo[1] - 60,
    BN = Math.ceil((hi[1] - lo[1] + 120) / 0.05),
    BED = new Float32Array(BN);
  for (let i = 0; i < BN; i++) {
    const y = y0 + i * 0.05,
      pale = sst(0.45, 0.72, tz(0.13, y / 170, 0)),
      dark = sst(0.56, 0.78, tz(0.71, y / 41, 1)),
      [j1, a1, b1] = layer(y / 5.6, 3),
      [j2, a2, b2] = layer(y / 1.5, 4),
      [j3, a3, b3] = layer(y / 0.52, 5),
      e = (lo, hi, w) => sst(0, w, lo) * sst(0, w * 0.6, hi);
    BED[i] =
      (pale * 0.9 - dark * 1.1) * F.beds[0] +
      (h3(j1, 7, 1) - 0.5) * F.beds[1] * e(a1 * 5.6, b1 * 5.6, 0.5) +
      (h3(j2, 7, 2) - 0.5) * F.beds[2] * e(a2 * 1.5, b2 * 1.5, 0.28) +
      (h3(j3, 7, 3) - 0.5) * F.beds[3] * e(a3 * 0.52, b3 * 0.52, 0.12);
  }
  const bedAt = y => BED[clamp(Math.round((y - y0) / 0.05), 0, BN - 1)];
  // fallen rock: blocks with flat sides
  const R = rng(F.seed),
    blocks = (F.blocks || []).flatMap(([bx, bz, rad, n, r0, r1]) =>
      Array.from({ length: n }, () => {
        const q = Math.sqrt(R()) * rad,
          t = R() * 6.2832,
          x = bx + Math.cos(t) * q * 1.3,
          z = bz + Math.sin(t) * q,
          r = mix(r0, r1, R() ** 2.6),
          C = [];
        const A = R() * 6.28,
          T = (R() - 0.5) * 1.1,
          B = R() * 6.28,
          ax = [Math.sin(T) * Math.cos(B), Math.cos(T), Math.sin(T) * Math.sin(B)],
          e1 = nrm3(cr(ax, [Math.cos(A), 0.1, Math.sin(A)])),
          e2 = cr(ax, e1);
        for (const [v, d] of [
          [ax, 0.5 + 0.3 * R()],
          [e1, 0.7 + 0.35 * R()],
          [e2, 0.75 + 0.35 * R()],
        ])
          C.push([...v, d * r], [...v.map(x => -x), d * r * (0.8 + 0.3 * R())]);
        for (let k = 0; k < 4; k++) {
          const v = nrm3([R() - 0.5, R() - 0.3, R() - 0.5]);
          C.push([...v, r * (0.72 + 0.25 * R())]);
        }
        return { x, z, y: at(GH, x, z) + r * (0.12 + 0.3 * R()), r, C };
      }),
    );
  const sc = F.scars.map(q => ({ ...q, m: Math.min(...q.r) })),
    ju = F.joints;
  // everything but the ground. o: receives how fresh the surface is
  const body = (x, y, z, o) => {
    // the whole wall is a little bent and never twice as thick
    const w1 = gn(x / 37 + 11, y / 37, z / 37 + F.seed),
      w2 = gn(x / 31, y / 31 + 5, z / 31 - F.seed),
      zb = z - F.bend(x) - w1 * 5,
      yb = y + w2 * 3.5,
      xb = x + w1 * 3;
    let t = F.thick(x, y) + w2 * 3,
      side = Math.abs(zb) - t;
    side *= 0.94;
    const top = (yb - F.top(xb)) * 0.8,
      b0 = smax(side, top, F.round);
    if (b0 > 7) return b0;
    let h = F.hole(xb, yb, zb);
    let d = smax(b0, -h, F.lip),
      fr = sst(-3.5, 0.5, -h - b0) * sst(2.5, -1, b0);
    // no hollow is as round as it is written down
    const wo = 1 + gn(x / 12 + 2, y / 10, z / 12) * 0.55 + gn(x / 5.2, y / 4.4 + 9, z / 5.2) * 0.22;
    for (const q of sc) {
      const u = (x - q.p[0]) / q.r[0],
        v = (y - q.p[1]) / q.r[1],
        w = (zb - q.p[2]) / q.r[2],
        e = (Math.sqrt(u * u + v * v + w * w) * wo - 1) * q.m,
        cut = q.top != null ? Math.max(e, y - q.top - w1 * 2) : e;
      if (-cut > d) {
        d = smax(d, -cut, 0.5);
        fr = Math.max(fr, sst(1.2, 0, d + cut));
      }
    }
    if (d > 6 || d < -7) return d;
    // seen from below the rock is smooth: it breaks along the arch, and no bed juts out there
    const up = clamp((F.hole(xb, yb + 0.7) - F.hole(xb, yb - 0.7)) / 1.4, 0, 1),
      vault = sst(-2.5, 0.5, -h - b0) * up * up,
      crown = sst(-3, 1, top - side) * F.worn,
      calm = 1 - F.calm * vault - 0.6 * crown;
    // beds, joints, blocks, weather
    const Y = y + a.p[1] + at(WY, x, z) + (F.dip ? x * F.dip[0] + z * F.dip[1] : 0),
      f1 = gn(x / 24, y / 24, z / 24),
      f2 = gn(x / 9.5 + 3, y / 9.5, z / 9.5),
      f3 = gn(x / 4.1, y / 4.1 + 7, z / 4.1),
      am = clamp(0.75 + f1 * 1.6 + f2 * 0.7, 0.15, 1.6),
      old = 1 - 0.45 * fr;
    let r = (f1 * 3.4 + f2 * 1.5) * old * calm + f3 * 0.62 * calm;
    r -= bedAt(Y + f3 * 0.35) * am * old * (1 - 0.9 * vault);
    const [bj, ba, bb] = layer((Y + f2 * 1.2) / ju.bed, 11);
    let cut = 0;
    ju.sets.forEach(([ang, gap, deep, step, lean = 0.06], n) => {
      const u = (x * Math.cos(ang) + z * Math.sin(ang) + (y * lean + f1 * 3.2)) / gap,
        [i, l0, l1] = layer(u, 20 + n),
        e = Math.min(l0, l1) * gap,
        k = h3(i + (l1 < l0 ? 1 : 0), n, 31),
        through = sst(-0.15, 0.2, gn(i * 3.7 + 0.5, y / 19, n * 5 + z / 40) + (k - 0.45) * 0.6);
      r += (h3(i, bj, 40 + n) - 0.5) * step * am * calm;
      const wd = 0.25 + 1.1 * k * k;
      cut = Math.max(cut, deep * k * through * Math.exp(-((e / wd) ** 2)));
    });
    // and none runs right through the edge of the opening
    r += cut * (1 - 0.8 * vault) * (1 - 0.7 * crown) * (0.2 + 0.8 * sst(0.5, 7, h));
    // the edge between two beds of blocks is open too
    r += ju.gap * Math.exp(-((Math.min(ba, bb) * ju.bed * 2.2) ** 2)) * sst(-0.1, 0.25, f2) * (1 - vault);
    if (Math.abs(d + r) < 2.5) {
      r += gn(x / 1.7, y / 1.2, z / 1.7) * 0.3 + gn(x / 0.8, y / 0.6, z / 0.8) * 0.13;
      // pockets the wind has hollowed out in the soft beds
      if (F.pits > 0) {
        const q = sst(0.1, 0.32, f2 + gn(x / 15 + 40, y / 7, z / 15) * 0.9) * (1 - fr);
        if (q > 0) r += F.pits * q * sst(0.52, 0.2, cell(x / 2.3, y / 1.7, z / 2.3));
      }
    }
    if (o) o.fresh = fr;
    // whatever has come off on both sides: in the middle the wall holds
    const core = Math.max(Math.abs(zb) - 1.6, 3.4 - h, top + 4) + f3 * 0.7;
    return smin(d + r * sst(7, 4.5, Math.abs(d)), core, 1);
  };
  const pile = (x, y, z) => {
    let d = 1e3;
    for (const q of blocks) {
      const u = x - q.x,
        v = y - q.y,
        w = z - q.z;
      if (u * u + v * v + w * w > (q.r * 1.8 + 2) ** 2) continue;
      let e = -1e9;
      for (const p of q.C) e = smax(e, u * p[0] + v * p[1] + w * p[2] - p[3], 0.18 * q.r);
      if (e < d) d = e;
    }
    return d < 2 ? d + gn(x / 1.6, y / 1.1, z / 1.6) * 0.3 + gn(x / 0.7, y / 0.6, z / 0.7) * 0.1 : d;
  };
  // the field: rock and ground grow into each other, and away from the rock the skin of rubble dives under the ground
  const melt = (r, g, k) => {
    const h = Math.max(k - Math.abs(r - g), 0) / k;
    return Math.min(r, g) - h * h * k * 0.25 + 0.4 * Math.max(0, r - g - k * 0.55);
  };
  const field = (x, y, z, o) => {
    const g = ground(x, y, z);
    if (o) o.up = g;
    if (g < -4) return g < -8 ? -8 : Math.min(-1, g);
    let r = body(x, y, z, o);
    const foot = r < 14 && g < 14 ? melt(r, g, 9 + 3 * gn(x / 9, 3, z / 9)) : r < g ? r : Math.max(g, r * 0.5);
    let d = foot;
    if (blocks.length) {
      const p = pile(x, y, z);
      if (p < 6) d = Math.min(d, g < 3 && p < 3 ? melt(p, g, 1.6) : p);
    }
    return d;
  };
  return { field, ground, X, Z, at: (x, z) => at(GH, x, z), blocks, body };
};
const lin2 = (A, w, h, x, y) => {
  x = clamp(x, 0, w - 1.001);
  y = clamp(y, 0, h - 1.001);
  const i = x | 0,
    j = y | 0,
    u = x - i,
    v = y - j,
    o = j * w + i;
  return (A[o] * (1 - u) + A[o + 1] * u) * (1 - v) + (A[o + w] * (1 - u) + A[o + w + 1] * u) * v;
};
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  nrm3 = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(x => x / l);
  };
// ---------- a net over the surface, one corner for every cell it passes
const sample = (f, lo, hi, c) => {
  const [nx, ny, nz] = lo.map((a, i) => Math.ceil((hi[i] - a) / c) + 1),
    V = new Float32Array(nx * ny * nz);
  let o = 0;
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[o++] = f(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c);
  // what hangs in the air by itself has fallen down long ago: only what holds on to the ground counts
  const on = new Uint8Array(V.length),
    Q = new Int32Array(V.length),
    sy = nx,
    sz = nx * ny;
  let q = 0;
  const go = o => {
    if (V[o] < 0 && !on[o]) {
      on[o] = 1;
      Q[q++] = o;
    }
  };
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) go(k * sz + i);
  for (let e = 0; e < q; e++) {
    const o = Q[e],
      i = o % nx,
      j = ((o / nx) | 0) % ny,
      k = (o / sz) | 0;
    if (i) go(o - 1);
    if (i < nx - 1) go(o + 1);
    if (j) go(o - sy);
    if (j < ny - 1) go(o + sy);
    if (k) go(o - sz);
    if (k < nz - 1) go(o + sz);
  }
  for (let i = 0; i < V.length; i++) if (V[i] < 0 && !on[i]) V[i] = c;
  return { V, nx, ny, nz, lo, c };
};
const net = ({ V, nx, ny, nz, lo, c }) => {
  const id = new Int32Array(V.length).fill(-1),
    P = [],
    I = [],
    sy = nx,
    sz = nx * ny,
    O = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1],
    E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7],
    g = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = k * sz + j * sy + i;
        let m = 0;
        for (let b = 0; b < 8; b++) {
          g[b] = V[o + O[b]];
          if (g[b] < 0) m |= 1 << b;
        }
        if (!m || m === 255) continue;
        let n = 0,
          x = 0,
          y = 0,
          z = 0;
        for (let e = 0; e < 24; e += 2) {
          const a = E[e],
            b = E[e + 1];
          if (((m >> a) & 1) === ((m >> b) & 1)) continue;
          const t = g[a] / (g[a] - g[b]);
          x += (a & 1) + ((b & 1) - (a & 1)) * t;
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          n++;
        }
        id[o] = P.length / 3;
        P.push(lo[0] + (i + x / n) * c, lo[1] + (j + y / n) * c, lo[2] + (k + z / n) * c);
      }
  const quad = (a, b, c, d, s) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // along the shorter diagonal
    const q = (i, j) => (P[i * 3] - P[j * 3]) ** 2 + (P[i * 3 + 1] - P[j * 3 + 1]) ** 2 + (P[i * 3 + 2] - P[j * 3 + 2]) ** 2;
    const t = q(a, c) <= q(b, d) ? [a, b, c, a, c, d] : [b, c, d, b, d, a];
    if (s) I.push(...t);
    else I.push(t[0], t[2], t[1], t[3], t[5], t[4]);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = k * sz + j * sy + i,
          a = V[o] < 0;
        if (a !== V[o + 1] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], a);
        if (a !== V[o + sy] < 0) quad(id[o - 1 - sz], id[o - 1], id[o], id[o - sz], a);
        if (a !== V[o + sz] < 0) quad(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], a);
      }
  return { P: new Float32Array(P), I: new Uint32Array(I) };
};
// what lies below the ground is not kept
const above = ({ P, I }, ground, deep) => {
  const n = P.length / 3,
    on = new Uint8Array(n),
    to = new Int32Array(n).fill(-1),
    Q = [];
  for (let i = 0; i < n; i++) on[i] = ground(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) > -deep ? 1 : 0;
  const J = [];
  for (let i = 0; i < I.length; i += 3)
    if (on[I[i]] || on[I[i + 1]] || on[I[i + 2]])
      for (let m = 0; m < 3; m++) {
        const v = I[i + m];
        if (to[v] < 0) {
          to[v] = Q.length / 3;
          Q.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
        }
        J.push(to[v]);
      }
  return { P: new Float32Array(Q), I: new Uint32Array(J) };
};
// true distances on a coarse grid: exact next to the surface, from there outwards point by point
const far = ({ V, nx, ny, nz, lo, c }, step) => {
  const [mx, my, mz] = [nx, ny, nz].map(n => Math.ceil((n - 1) / step) + 1),
    D = new Float32Array(mx * my * mz).fill(1e3),
    S = new Int8Array(D.length),
    C = c * step,
    v = (i, j, k) => V[(clamp(k, 0, nz - 1) * ny + clamp(j, 0, ny - 1)) * nx + clamp(i, 0, nx - 1)];
  for (let k = 0, o = 0; k < mz; k++)
    for (let j = 0; j < my; j++)
      for (let i = 0; i < mx; i++, o++) {
        const x = i * step,
          y = j * step,
          z = k * step,
          f = v(x, y, z);
        S[o] = f < 0 ? -1 : 1;
        // the nearest change of sign among the fine points around
        let e = 1e3;
        const r = step + 1;
        if (Math.abs(f) < C * 1.8)
          for (let b = -r; b <= r; b++)
            for (let g = -r; g <= r; g++)
              for (let a = -r; a <= r; a++) {
                const w = v(x + a, y + g, z + b);
                if (w < 0 === f < 0) continue;
                const t = Math.max(0, Math.hypot(a, b, g) * c - Math.min(Math.abs(w), c));
                if (t < e) e = t;
              }
        if (e < 1e3) D[o] = e;
      }
  const at = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= mx || j >= my || k >= mz ? 1e3 : D[(k * my + j) * mx + i]);
  for (let n = 0; n < 16; n++) {
    const a = n & 1,
      b = n & 2,
      g = n & 4;
    for (let k = 0; k < mz; k++)
      for (let j = 0; j < my; j++)
        for (let i = 0; i < mx; i++) {
          const x = a ? mx - 1 - i : i,
            y = b ? my - 1 - j : j,
            z = g ? mz - 1 - k : k,
            o = (z * my + y) * mx + x,
            q = [
              Math.min(at(x - 1, y, z), at(x + 1, y, z)),
              Math.min(at(x, y - 1, z), at(x, y + 1, z)),
              Math.min(at(x, y, z - 1), at(x, y, z + 1)),
            ].sort((a, b) => a - b);
          let d = q[0] + C;
          if (d > q[1]) {
            d = (q[0] + q[1] + Math.sqrt(Math.max(0, 2 * C * C - (q[0] - q[1]) ** 2))) / 2;
            if (d > q[2]) {
              const s = q[0] + q[1] + q[2];
              d = (s + Math.sqrt(Math.max(0, s * s - 3 * (q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - C * C)))) / 3;
            }
          }
          if (d < D[o]) D[o] = d;
        }
  }
  for (let i = 0; i < D.length; i++) D[i] *= S[i];
  return { D, n: [mx, my, mz], lo, c: C };
};
// ---------- light, worked out once: how much of the sky a corner sees, whether the sun reaches it past the rock, and how much
// light comes back to it from what lies in the sun around
const light = (L, a, K, B, { P, N }) => {
  const n = P.length / 3,
    out = new Uint8Array(n * 4),
    {
      D,
      n: [mx, my, mz],
      lo,
      c,
    } = B,
    hi = [lo[0] + (mx - 1) * c, lo[1] + (my - 1) * c, lo[2] + (mz - 1) * c],
    C = Math.cos(a.yaw),
    Z = Math.sin(a.yaw),
    S = L.sun,
    sun = [S[0] * C + S[2] * Z, S[1], -S[0] * Z + S[2] * C];
  // land far around, a point every 4 m
  const W = 161,
    wc = 4,
    H = new Float32Array(W * W),
    U = new Float32Array(W * W);
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++) {
      const x = (i - 80) * wc,
        z = (j - 80) * wc,
        u = K.X(x, z),
        w = K.Z(x, z);
      H[j * W + i] = L.h(u, w) - a.p[1];
      U[j * W + i] = lin(L.S, L.N, u / L.cell, w / L.cell) - a.p[1];
    }
  const wide = (A, x, z) => lin2(A, W, W, x / wc + 80, z / wc + 80);
  const f = (x, y, z) => {
    const u = (x - lo[0]) / c,
      v = (y - lo[1]) / c,
      w = (z - lo[2]) / c;
    if (u < 0 || v < 0 || w < 0 || u >= mx - 1 || v >= my - 1 || w >= mz - 1) return 1e3;
    const i = u | 0,
      j = v | 0,
      k = w | 0,
      p = u - i,
      q = v - j,
      r = w - k,
      o = (k * my + j) * mx + i,
      m = (o, t) => D[o] * (1 - t) + D[o + 1] * t,
      e = o => m(o, p) * (1 - q) + m(o + mx, p) * q;
    return e(o) * (1 - r) + e(o + mx * my) * r;
  };
  const box = (x, y, z) => Math.max(lo[0] - x, x - hi[0], lo[1] - y, y - hi[1], lo[2] - z, z - hi[2], 0);
  // does rock stand between here and the sun? softly
  const shade = (x, y, z, s) => {
    let t = 0.5,
      v = 1;
    for (let i = 0; i < 60; i++) {
      const X = x + s[0] * t,
        Y = y + s[1] * t,
        Q = z + s[2] * t,
        b = box(X, Y, Q),
        d = b > 0 ? b + 0.5 : f(X, Y, Q);
      if (b > 0 && i > 3 && t > 6) return v;
      if (d < 0.02) return 0;
      v = Math.min(v, (d * 45) / t);
      t += clamp(d * 0.9, 0.35, 12);
      if (t > 300) break;
    }
    return v;
  };
  const RAYS = 48,
    dirs = Array.from({ length: RAYS }, (_, i) => {
      const u = (i + 0.5) / RAYS,
        p = i * 2.39996323,
        r = Math.sqrt(u);
      return [r * Math.cos(p), r * Math.sin(p), Math.sqrt(1 - u)];
    });
  for (let i = 0; i < n; i++) {
    const N_ = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]],
      p = [0, 1, 2].map(k => P[i * 3 + k] + N_[k] * 0.45),
      T = nrm3(cr(Math.abs(N_[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N_)),
      Q = cr(N_, T),
      tw = h3(i, 3, 9) * 6.2832,
      ct = Math.cos(tw),
      st = Math.sin(tw);
    let sky = 0,
      bo = 0;
    for (const q of dirs) {
      const u = q[0] * ct - q[1] * st,
        v = q[0] * st + q[1] * ct,
        d = [0, 1, 2].map(k => T[k] * u + Q[k] * v + N_[k] * q[2]);
      let t = 0.5,
        hit = 0;
      for (let m = 0; m < 48; m++) {
        const x = p[0] + d[0] * t,
          y = p[1] + d[1] * t,
          z = p[2] + d[2] * t,
          g = y - wide(H, x, z),
          b = box(x, y, z),
          e = Math.min(g * 0.6, b > 0 ? b + 1 : f(x, y, z));
        if (g < 0 || e < 0.05) {
          hit = g < 0.6 ? 1 : 2;
          if (y > wide(U, x, z) - 1) {
            // it lies in the sun. how squarely?
            const e2 = 1.5,
              nn =
                hit === 1
                  ? nrm3([
                      wide(H, x - e2 * 2, z) - wide(H, x + e2 * 2, z),
                      e2 * 4,
                      wide(H, x, z - e2 * 2) - wide(H, x, z + e2 * 2),
                    ])
                  : nrm3([f(x + 1, y, z) - f(x - 1, y, z), f(x, y + 1, z) - f(x, y - 1, z), f(x, y, z + 1) - f(x, y, z - 1)]),
              l = nn[0] * sun[0] + nn[1] * sun[1] + nn[2] * sun[2];
            if (l > 0) bo += l * shade(x + nn[0], y + nn[1], z + nn[2], sun);
          }
          break;
        }
        t += Math.max(0.4, e);
        if (t > 320 || y > 260) break;
      }
      if (!hit) sky++;
    }
    out[i * 4] = (sky / RAYS) * 255;
    out[i * 4 + 1] = shade(p[0], p[1], p[2], sun) * 255;
    out[i * 4 + 2] = clamp((bo / RAYS) * 2, 0, 1) * 255;
    out[i * 4 + 3] = 0;
  }
  // the shade it throws on the ground, a point every metre and a half
  const sx = sun[0] / Math.hypot(sun[0], sun[2]),
    sz = sun[2] / Math.hypot(sun[0], sun[2]);
  return { out, shade, sx, sz };
};
const dress = (K, { P, I }) => {
  const n = P.length / 3,
    N = new Float32Array(n * 3),
    E = new Float32Array(n * 2),
    e = 0.22,
    o = {};
  for (let i = 0; i < n; i++) {
    const [x, y, z] = P.subarray(i * 3, i * 3 + 3),
      g = nrm3([
        K.field(x + e, y, z) - K.field(x - e, y, z),
        K.field(x, y + e, z) - K.field(x, y - e, z),
        K.field(x, y, z + e) - K.field(x, y, z - e),
      ]);
    N.set(g, i * 3);
    o.fresh = 0;
    K.field(x, y, z, o);
    E[i * 2] = o.up;
    E[i * 2 + 1] = o.fresh;
  }
  // the net's own lean as well, or fine edges come out softer than they are
  const M = new Float32Array(n * 3);
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = I.subarray(i, i + 3),
      s = (p, q) => [0, 1, 2].map(k => P[p * 3 + k] - P[q * 3 + k]),
      m = cr(s(b, a), s(c, a));
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) M[v * 3 + k] += m[k];
  }
  for (let i = 0; i < n; i++) {
    const m = nrm3([...M.subarray(i * 3, i * 3 + 3)]);
    N.set(nrm3([0, 1, 2].map(k => N[i * 3 + k] + m[k])), i * 3);
  }
  return { P, I, N, E };
};
const crew = (part, name, k, m, B, n = 3) =>
  Promise.all(
    Array.from({ length: n }, (_, i) => {
      const N = m.P.length / 3,
        a = Math.floor((i * N) / n) * 3,
        b = Math.floor(((i + 1) * N) / n) * 3;
      return hand([part, name, k, { P: m.P.slice(a, b), N: m.N.slice(a, b) }, B]);
    }),
  ).then(L => Uint8Array.from(Buffer.concat(L)));
const make = async (name, k, quick) => {
  const T0 = Date.now(),
    say = (...q) => console.log(`${name} ${k}`, ((Date.now() - T0) / 1000).toFixed(1) + ' s', ...q),
    L = place(name),
    a = L.arches[k],
    F = FORMS[name][k](gn, smin, smax),
    K = rock(L, a, F),
    [lo, hi] = F.box,
    fine = quick ? 0.8 : 0.4,
    V = sample(K.field, lo, hi, fine);
  say('field', V.V.length);
  const B = far(V, quick ? 2 : 4);
  say('distances', B.n.join('x'));
  const nets = [];
  for (const [i, s] of [V, sample(K.field, lo, hi, 0.8), sample(K.field, lo, hi, 1.7)].entries()) {
    const m = dress(K, above(net(s), K.ground, i > 1 ? 1.2 : 0.5));
    m.lit = i > 1 ? light(L, a, K, B, m).out : await crew('light', name, k, m, B, i ? 1 : 4);
    say('net', i, m.P.length / 3, 'corners', m.I.length / 3, 'triangles');
    nets.push(m);
  }
  // the shade on the ground around, a point every 1.5 m, in the world's own directions
  const { shade } = light(L, a, K, B, { P: [], N: [] }),
    c = Math.cos(a.yaw),
    s = Math.sin(a.yaw),
    S = L.sun,
    sun = [S[0] * c + S[2] * s, S[1], -S[0] * s + S[2] * c],
    cell_ = 1.5,
    reach = 330,
    w = Math.ceil((reach * 2) / cell_),
    M = new Uint8Array(w * w);
  let x0 = w,
    x1 = 0,
    z0 = w,
    z1 = 0;
  const ox = Math.floor((a.p[0] - reach) / cell_),
    oz = Math.floor((a.p[2] - reach) / cell_);
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++) {
      const X = (ox + i + 0.5) * cell_,
        Z = (oz + j + 0.5) * cell_,
        dx = X - a.p[0],
        dz = Z - a.p[2],
        q = [dx * c + dz * s, L.h(X, Z) - a.p[1] + 0.6, -dx * s + dz * c],
        // straight to the box first
        t = enter(q, sun, lo, hi);
      if (t === null) continue;
      const v = 1 - shade(q[0] + sun[0] * t, q[1] + sun[1] * t, q[2] + sun[2] * t, sun);
      if (v > 0.02) {
        M[j * w + i] = v * 255;
        x0 = Math.min(x0, i);
        x1 = Math.max(x1, i);
        z0 = Math.min(z0, j);
        z1 = Math.max(z1, j);
      }
    }
  const sw = x1 - x0 + 1,
    sh = z1 - z0 + 1,
    m = new Uint8Array(sw * sh);
  for (let j = 0; j < sh; j++) m.set(M.subarray((z0 + j) * w + x0, (z0 + j) * w + x0 + sw), j * sw);
  say('shade', sw, sh);
  // how much room there is along the line
  {
    let least = 1e9,
      where = 0;
    for (let q = -60; q <= 60; q += 1) {
      const p = L.path.at(a.s + q),
        dx = p[0] - a.p[0],
        dz = p[2] - a.p[2],
        d = K.body(dx * c + dz * s, p[1] - a.p[1], -dx * s + dz * c);
      if (d < least) {
        least = d;
        where = q;
      }
    }
    say('room along the line', least.toFixed(1), 'at', where);
  }
  return { nets, field: B, shade: { x: (ox + x0) * cell_, z: (oz + z0) * cell_, w: sw, h: sh, cell: cell_, m } };
};
const enter = (p, d, lo, hi) => {
  let a = 0,
    b = 1e9;
  for (let k = 0; k < 3; k++) {
    const u = (lo[k] - p[k]) / d[k],
      v = (hi[k] - p[k]) / d[k];
    a = Math.max(a, Math.min(u, v));
    b = Math.min(b, Math.max(u, v));
  }
  return a > b ? null : a;
};
const hand = workerData =>
  new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData, resourceLimits: { maxOldGenerationSizeMb: 12000 } });
    w.on('message', ok);
    w.on('error', no);
  });
if (!isMainThread) {
  const [part, name, k, ...more] = workerData;
  if (part === 'make') parentPort.postMessage(await make(name, k, ...more));
  else {
    const L = place(name),
      a = L.arches[k];
    parentPort.postMessage(light(L, a, rock(L, a, FORMS[name][k](gn, smin, smax)), more[1], more[0]).out);
  }
} else if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const [only, one] = process.argv.slice(2),
    quick = process.env.QUICK === '1';
  for (const name of Object.keys(FORMS)) {
    if (only && only !== name) continue;
    const A = await Promise.all(FORMS[name].map((_, k) => hand(['make', name, k, quick])));
    const things = split(read(name + '/things.bin'))[0],
      put = (f, b) => {
        const z = zlib.gzipSync(b, { level: 9 });
        fs.writeFileSync(new URL(`${name}/${f}`, ROOT), z);
        console.log(name, f, (z.length / 1e6).toFixed(2), 'MB');
      },
      { base, rest } = pack(things, A);
    put('things.bin', base);
    put('arch.bin', rest);
  }
}
