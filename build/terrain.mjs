// Makes the mountains. For each course: fly the line, raise a landscape round it, let rain wash over it, keep the corridor open,
// plant trees.
// node build/terrain.mjs [name]   writes assets/<name>/{near,far,cover,things}.bin and path.json
import fs from 'node:fs';
import { store } from './store.mjs';
import { fly as lay, ledge, trial, inWay, file } from './fly.mjs';
import { COURSES, FINE, CELL, SIZE, FAR, FCELL, FOFF, DS, linesOf } from '../src/courses.js';
import { Flyer, Path, pilot } from '../src/flight.js';
import { clamp, mix, sst, rng } from '../src/math.js';
const ROOT = new URL('..', import.meta.url),
  ONLY = process.argv[2];
// ---------- gradient noise in the plane
const noise2 = seed => {
  const r = rng(seed),
    p = new Uint8Array(512),
    q = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [q[i], q[j]] = [q[j], q[i]];
  }
  for (let i = 0; i < 512; i++) p[i] = q[i & 255];
  const gx = new Float64Array(256),
    gy = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    gx[i] = Math.cos((i / 256) * 6.28318);
    gy[i] = Math.sin((i / 256) * 6.28318);
  }
  return (x, y) => {
    const X = Math.floor(x),
      Y = Math.floor(y),
      fx = x - X,
      fy = y - Y,
      i = X & 255,
      j = Y & 255,
      u = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
      v = fy * fy * fy * (fy * (fy * 6 - 15) + 10),
      a = p[p[i] + j],
      b = p[p[i + 1] + j],
      c = p[p[i] + j + 1],
      d = p[p[i + 1] + j + 1];
    const n0 = gx[a] * fx + gy[a] * fy,
      n1 = gx[b] * (fx - 1) + gy[b] * fy,
      n2 = gx[c] * fx + gy[c] * (fy - 1),
      n3 = gx[d] * (fx - 1) + gy[d] * (fy - 1),
      e = n0 + (n1 - n0) * u,
      f = n2 + (n3 - n2) * u;
    return (e + (f - e) * v) * 1.45;
  };
};
const kit = seed => {
  const n = noise2(seed),
    fbm = (x, y, o, g = 0.5) => {
      let a = 1,
        s = 0,
        t = 0;
      for (let i = 0; i < o; i++) {
        s += a * n(x + i * 17.3, y - i * 9.1);
        t += a;
        a *= g;
        x *= 2.03;
        y *= 2.03;
      }
      return s / t;
    };
  const ridged = (x, y, o, g = 0.5) => {
    let a = 1,
      s = 0,
      t = 0,
      w = 1;
    for (let i = 0; i < o; i++) {
      let v = 1 - Math.abs(n(x + i * 31.7, y + i * 11.9));
      v *= v;
      s += a * v * w;
      t += a;
      w = clamp(v * 1.6, 0, 1);
      a *= g;
      x *= 2.07;
      y *= 2.07;
    }
    return s / t;
  };
  return { n, fbm, ridged };
};
// ---------- rain: drops run downhill, take soil where they are fast and leave it where they are slow (after H. T. Beyer)
function rain(
  H,
  N,
  drops,
  { seed = 1, cell = 1, keep, flow, soil, inertia = 0.06, cap = 4, dep = 0.28, ero = 0.3, life = 34, evap = 0.018 } = {},
) {
  const R = rng(seed),
    B = [];
  let sw = 0;
  for (let y = -2; y <= 2; y++)
    for (let x = -2; x <= 2; x++) {
      const w = Math.max(0, 2.6 - Math.hypot(x, y));
      if (w) {
        B.push([x, y, w]);
        sw += w;
      }
    }
  const bo = B.map(b => b[1] * N + b[0]),
    bw = B.map(b => b[2] / sw),
    nb = B.length;
  for (let d = 0; d < drops; d++) {
    let x = 4 + R() * (N - 9),
      y = 4 + R() * (N - 9),
      dx = 0,
      dy = 0,
      sp = 1,
      wa = 1,
      se = 0;
    for (let l = 0; l < life; l++) {
      const i = x | 0,
        j = y | 0,
        o = j * N + i,
        u = x - i,
        v = y - j,
        a = H[o],
        b = H[o + 1],
        c = H[o + N],
        e = H[o + N + 1],
        gx = (b - a) * (1 - v) + (e - c) * v,
        gy = (c - a) * (1 - u) + (e - b) * u,
        h = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
      dx = dx * inertia - gx * (1 - inertia);
      dy = dy * inertia - gy * (1 - inertia);
      const q = Math.hypot(dx, dy);
      if (q < 1e-9) break;
      dx /= q;
      dy /= q;
      x += dx;
      y += dy;
      if (x < 3 || y < 3 || x >= N - 4 || y >= N - 4) break;
      if (flow) flow[o] += wa;
      const i2 = x | 0,
        j2 = y | 0,
        o2 = j2 * N + i2,
        u2 = x - i2,
        v2 = y - j2,
        h2 = H[o2] * (1 - u2) * (1 - v2) + H[o2 + 1] * u2 * (1 - v2) + H[o2 + N] * (1 - u2) * v2 + H[o2 + N + 1] * u2 * v2,
        dh = (h2 - h) / cell,
        C = Math.max(-dh, 0.01) * sp * wa * cap * cell;
      if (se > C || dh > 0) {
        const m = dh > 0 ? Math.min(dh * cell, se) : (se - C) * dep;
        se -= m;
        H[o] += m * (1 - u) * (1 - v);
        H[o + 1] += m * u * (1 - v);
        H[o + N] += m * (1 - u) * v;
        H[o + N + 1] += m * u * v;
        if (soil) soil[o] += m;
      } else {
        const m = Math.min((C - se) * ero, -dh * cell) * (keep ? keep[o] : 1);
        for (let k = 0; k < nb; k++) H[o + bo[k]] -= m * bw[k];
        se += m;
        if (soil) soil[o] -= m;
      }
      sp = Math.sqrt(Math.max(0, sp * sp - dh * 3));
      wa *= 1 - evap;
    }
  }
}
// steep loose ground slides until it can hold
const slide = (H, N, cell, talus, it, mask) => {
  for (let k = 0; k < it; k++)
    for (let y = 1; y < N - 1; y++)
      for (let x = 1; x < N - 1; x++) {
        const o = y * N + x,
          h = H[o];
        let lo = 0,
          m = 0;
        for (const q of [1, -1, N, -N]) {
          const d = h - H[o + q];
          if (d > m) {
            m = d;
            lo = q;
          }
        }
        const t = talus * cell * (mask ? mask[o] : 1);
        if (m > t) {
          const s = (m - t) * 0.25;
          H[o] -= s;
          H[o + lo] += s;
        }
      }
};
const cubic = (H, N, x, y) => {
  x = clamp(x, 1, N - 3);
  y = clamp(y, 1, N - 3);
  const i = x | 0,
    j = y | 0,
    u = x - i,
    v = y - j,
    w = t => [
      (1 - t) ** 3 / 6,
      (3 * t * t * t - 6 * t * t + 4) / 6,
      (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6,
      (t * t * t) / 6,
    ],
    a = w(u),
    b = w(v);
  let s = 0;
  for (let r = 0; r < 4; r++) {
    const o = (j - 1 + r) * N + i - 1;
    s += b[r] * (a[0] * H[o] + a[1] * H[o + 1] + a[2] * H[o + 2] + a[3] * H[o + 3]);
  }
  return s;
};
// ---------- the flight that gives the line its heights
function fly(c) {
  // bend: how much farther from the straight way down the line swings than its points say
  const p0 = c.pts[0],
    p1 = c.pts.at(-1),
    l0 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]),
    ux = (p1[0] - p0[0]) / l0,
    uz = (p1[1] - p0[1]) / l0;
  const P = c.pts.map(q => {
      const a = (q[0] - p0[0]) * ux + (q[1] - p0[1]) * uz,
        b = (q[0] - p0[0]) * -uz + (q[1] - p0[1]) * ux,
        B = b * c.bend;
      return [p0[0] + ux * a * c.squeeze - uz * B, p0[1] + uz * a * c.squeeze + ux * B, ...q.slice(2)];
    }),
    cr = (a, b, d, e, t) =>
      0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (-a + 3 * b - 3 * d + e) * t * t * t),
    C = [];
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, d, e] = [P[Math.max(i - 1, 0)], P[i], P[i + 1], P[Math.min(i + 2, P.length - 1)]];
    for (let k = 0; k < 200; k++) {
      const t = k / 200;
      C.push([cr(a[0], b[0], d[0], e[0], t), 0, cr(a[1], b[1], d[1], e[1], t), i + t]);
    }
  }
  const E = [C[0]];
  for (const p of C) {
    const q = E.at(-1),
      l = Math.hypot(p[0] - q[0], p[2] - q[2]);
    if (l >= DS) E.push(p);
  }
  const flat = new Path(E, DS),
    knot = s => {
      const x = clamp(s / DS, 0, E.length - 1.001),
        i = x | 0;
      return mix(E[i][3], E[i + 1][3], x - i);
    },
    par = (k, j) => {
      const i = Math.min(k | 0, P.length - 2),
        t = k - i;
      return mix(P[i][j], P[i + 1][j], t * t * (3 - 2 * t));
    };
  const h0 = Math.atan2(E[4][0] - E[0][0], -(E[4][2] - E[0][2])),
    f = new Flyer([P[0][0], c.top + 2, P[0][1]], h0),
    dt = 1 / 120,
    L = [[...f.p, 0, 0]];
  let s = 0,
    t = 0,
    vm = 0;
  while (t < 200) {
    const n = flat.near([f.p[0], 0, f.p[2]], s);
    s = n.s;
    if (s > flat.len - 60) break;
    const [b] = pilot(
      f,
      {
        at: x => {
          const q = flat.at(x);
          q[1] = f.p[1];
          return q;
        },
        dir: x => flat.dir(x),
      },
      s,
    );
    f.step(dt, b, par(knot(s), 2));
    t += dt;
    vm = Math.max(vm, f.speed);
    const q = L.at(-1);
    if (Math.hypot(f.p[0] - q[0], f.p[1] - q[1], f.p[2] - q[2]) >= DS) L.push([...f.p, knot(s), t]);
  }
  return { path: new Path(L, DS), par, L, t, vm };
}

for (const c of COURSES) {
  if (c.real || (ONLY && c.name !== ONLY)) continue;
  console.time(c.name);
  const K = kit(c.seed),
    { path, par, L, vm } = fly(c),
    end = L.length - 1,
    fin = L.findIndex(p => p[3] >= c.finish) * DS,
    last = L[end];
  console.log(
    `${c.name}: ${(path.len / 1000).toFixed(2)} km, finish at ${fin} m after ${L[fin / DS][4].toFixed(1)} s, down ${(c.top - L[fin / DS][1]).toFixed(0)} m to ${L[fin / DS][1].toFixed(0)} m, end ${last[1].toFixed(0)} m, top speed ${(vm * 3.6).toFixed(0)} km/h`,
  );
  let tight = 1e9;
  for (let i = 20; i < fin / DS; i++) {
    const a = path.dir((i - 4) * DS),
      b = path.dir((i + 4) * DS),
      k = Math.acos(clamp((a[0] * b[0] + a[2] * b[2]) / Math.hypot(a[0], a[2]) / Math.hypot(b[0], b[2]), -1, 1));
    tight = Math.min(tight, (8 * DS) / Math.max(k, 1e-4));
  }
  console.log(`  tightest bend ${tight.toFixed(0)} m, line from ${L[0][0] | 0},${L[0][2] | 0} to ${last[0] | 0},${last[2] | 0}`);
  // the shape beside the line, by how far along it
  const S = L.map(p => [p[1] - par(p[3], 3), par(p[3], 4), par(p[3], 5), par(p[3], 6), par(p[3], 7), par(p[3], 8)]);
  // floors change step by step, but the first drop is a cliff
  for (const q of S) q[0] = Math.max(q[0], c.floor - 12);
  for (let k = 0; k < 6; k++) for (let i = 8; i < end; i++) S[i][0] = (S[i - 1][0] + S[i][0] * 2 + S[i + 1][0]) / 4;
  // nearest point of the line for every cell of a map: distance (signed, right positive) and place
  const field = (N, cell, off, R) => {
    const D = new Float32Array(N * N).fill(1e9),
      I = new Uint16Array(N * N);
    for (let i = 0; i <= end; i++) {
      const p = L[i],
        a = L[Math.max(i - 1, 0)],
        b = L[Math.min(i + 1, end)],
        fx = b[0] - a[0],
        fz = b[2] - a[2],
        x0 = Math.max(0, Math.floor((p[0] - R - off) / cell)),
        x1 = Math.min(N - 1, Math.ceil((p[0] + R - off) / cell)),
        z0 = Math.max(0, Math.floor((p[2] - R - off) / cell)),
        z1 = Math.min(N - 1, Math.ceil((p[2] + R - off) / cell));
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const dx = x * cell + off - p[0],
            dz = z * cell + off - p[2],
            d = Math.hypot(dx, dz),
            o = z * N + x;
          if (d < Math.abs(D[o])) {
            D[o] = dx * -fz + dz * fx >= 0 ? d : -d;
            I[o] = i;
          }
        }
    }
    return { D, I };
  };
  const A = [L[0][0], L[0][2]],
    Z = [L[fin / DS][0], L[fin / DS][2]],
    ax = (() => {
      const x = Z[0] - A[0],
        y = Z[1] - A[1],
        l = Math.hypot(x, y);
      return [x / l, y / l, l];
    })();
  // the land as it would be without the line
  const land = (x, z) => {
    const u = (x - A[0]) * ax[0] + (z - A[1]) * ax[1],
      v = (x - A[0]) * -ax[1] + (z - A[1]) * ax[0],
      wx = K.fbm(x / 5200, z / 5200, 3) * 900,
      wz = K.fbm(x / 5200 + 40, z / 5200 - 20, 3) * 900;
    if (c.name === 'rift') {
      // a high table, cut by canyons, and a plain where the big one ends
      const X = x + wx * 0.8,
        Z_ = z + wz * 0.8,
        tilt = mix(c.top - 60, c.floor + 230, sst(-600, ax[2] * 1.05, u)),
        net = 1 - Math.abs(K.n(X / 3400, Z_ / 3400)),
        net2 = 1 - Math.abs(K.n(X / 1300 + 9, Z_ / 1300)),
        cut = Math.max(sst(0.8, 0.97, net), 0.75 * sst(0.82, 0.98, net2)),
        far = sst(ax[2] * 0.9, ax[2] * 1.7, u + wx * 0.6);
      let h = tilt + 90 * K.fbm(x / 1500, z / 1500, 4);
      h -= cut * (h - c.floor) * 0.82;
      const mesa = sst(0.12, 0.3, K.fbm(x / 1700 + 70, z / 1700, 4));
      return mix(h, c.floor + 40 * K.fbm(x / 900, z / 900, 4) + mesa * 520 * sst(ax[2] * 1.05, ax[2] * 1.5, u), far);
    }
    const vd = Math.abs(u - ax[2] * 1.1 + wx * 0.75 + K.n(v / 4200, 3) * 700),
      val = sst(c.name === 'fjord' ? 520 : 420, c.name === 'fjord' ? 1700 : 3100, vd),
      X = x + wx,
      Z_ = z + wz,
      r = K.ridged(X / 6400, Z_ / 6400, 8, 0.52),
      big = 0.55 + 0.45 * K.fbm(x / 14000 + 3, z / 14000, 2),
      peak = (c.top - c.floor) * (c.name === 'fjord' ? 1.02 : 1.22);
    let h = c.floor + val * peak * (0.1 + 0.95 * Math.pow(r, 1.15)) * (0.7 + big * 0.6);
    if (c.name === 'fjord') {
      const v2 = Math.abs(K.n(x / 7000 + 5, z / 7000 - 8)) * 7000;
      h = mix(c.floor - 60, h, sst(150, 1500, v2));
    }
    return h + val * 30 * K.fbm(x / 300, z / 300, 3);
  };
  // the land with the line in it. returns height and how much the line has to say here
  const carve = (x, z, h, d, i) => {
    const q = S[i],
      a = Math.abs(d),
      far = sst(24, 90, a),
      wob = far * (K.n(x / 95, z / 95) * 17 + K.n(x / 38 + 5, z / 38) * 6),
      w = d < 0 ? q[2] : q[4],
      hh = (d < 0 ? q[3] : q[5]) * (1 + 0.42 * far * K.n(x / 210 + 3, z / 210)),
      fw = q[1],
      e = Math.max(0, a + wob - fw),
      t = clamp(e / w, 0, 1);
    const prof = hh > 0 ? Math.pow(t, 1.45) * (1 + 0.5 * (1 - t) * t) : t * t * (3 - 2 * t) * 0.6 + t * 0.4,
      over = Math.max(0, e - w);
    let y = q[0] + hh * prof + (hh > 0 ? 0.55 : -0.42) * Math.min(over, 320) + a * a * 0.0016 * (a < fw ? 1 : 0);
    if (hh > 0 && t > 0) y += far * Math.min(1, t * 2) * (K.ridged(x / 150, z / 150, 3) - 0.45) * 34 * Math.min(1, hh / 90);
    // past the finish by the sea there is only water: the line digs, but it does not pile up
    if (c.water > -1e3) y = mix(y, Math.min(y, Math.max(h, q[0])), sst(10.9, 11.9, L[i][3]));
    // behind the exit the summit stands, and nothing of the line is felt
    const k = 1 - sst(w * 0.7 + fw + 30, w + fw + 430, a + wob * 2);
    return [mix(h, y, k), k];
  };
  // ---------- the far map
  const F = new Float32Array(FAR * FAR);
  for (let j = 0; j < FAR; j++) for (let i = 0; i < FAR; i++) F[j * FAR + i] = land(i * FCELL + FOFF, j * FCELL + FOFF);
  {
    const { D, I } = field(FAR, FCELL, FOFF, 900);
    for (let j = 0; j < FAR; j++)
      for (let i = 0; i < FAR; i++) {
        const o = j * FAR + i;
        if (D[o] < 1e8) F[o] = carve(i * FCELL + FOFF, j * FCELL + FOFF, F[o], D[o], I[o])[0];
      }
  }
  const soilF = new Float32Array(FAR * FAR);
  rain(F, FAR, 1500000, { seed: c.seed, cell: FCELL, life: 60, cap: c.name === 'rift' ? 2 : 3.2, soil: soilF });
  slide(F, FAR, FCELL, c.name === 'rift' ? 1.5 : 1.05, 4);
  // ---------- the near map: the same land, finer, twice more in the rain
  const strata = (h, x, z) => {
    const T = 74 + 16 * K.n(x / 1900, z / 1900),
      b = h / T + 0.35 * K.fbm(x / 700 + 9, z / 700, 3) + 0.03 * K.n(x / 40, z / 40),
      i = Math.floor(b),
      f = b - i,
      g = f < 0.62 ? f * 0.42 : 0.26 + (f - 0.62) * 1.947;
    return h + (i + g - b) * T;
  };
  let H = null;
  for (const [n, drops] of [
    [1024, 900000],
    [2048, 2200000],
  ]) {
    const cell = SIZE / n,
      G = new Float32Array(n * n),
      { D, I } = field(n, cell, 0, 900);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const o = j * n + i,
          x = i * cell,
          z = j * cell;
        let h = H ? cubic(H, n / 2, i / 2, j / 2) : cubic(F, FAR, (x - FOFF) / FCELL, (z - FOFF) / FCELL);
        if (!H) {
          h += (K.ridged(x / 170 + 3, z / 170, 3) - 0.5) * (c.name === 'rift' ? 16 : 38);
          if (D[o] < 1e8) h = carve(x, z, h, D[o], I[o])[0];
        } else {
          h += K.fbm(x / 21, z / 21, 2) * 2.4;
          if (D[o] < 1e8) {
            const [y, k] = carve(x, z, h, D[o], I[o]);
            h = mix(h, y, k * k * 0.45);
          }
        }
        if (c.name === 'rift') h = mix(h, strata(h, x, z), H ? 0.35 : 0.85);
        G[o] = h;
      }
    H = G;
    const fl = n === 2048 ? (c._fl = new Float32Array(n * n)) : null,
      so = n === 2048 ? (c._so = new Float32Array(n * n)) : null;
    rain(H, n, drops, {
      seed: c.seed + n,
      cell,
      life: c.name === 'rift' ? 26 : 40,
      flow: fl,
      soil: so,
      cap: c.name === 'rift' ? 1.4 : 3,
      ero: c.name === 'rift' ? 0.16 : 0.28,
    });
    if (c.name !== 'rift') slide(H, n, cell, 2.6, 3);
  }
  // seam: the outer rim is the far map again
  for (let j = 0; j < FINE; j++)
    for (let i = 0; i < FINE; i++) {
      const e = Math.min(i, j, FINE - 1 - i, FINE - 1 - j);
      if (e < 120) {
        const o = j * FINE + i;
        H[o] = mix(cubic(F, FAR, (i * CELL - FOFF) / FCELL, (j * CELL - FOFF) / FCELL), H[o], sst(8, 118, e));
      }
    }
  // the corridor stays open: nothing reaches into the air right round the line. the ledge at the start stays as well
  const { D, I } = field(FINE, CELL, 0, 900);
  let cutN = 0;
  for (let o = 0; o < FINE * FINE; o++) {
    if (D[o] > 1e8) continue;
    const a = Math.abs(D[o]),
      i = I[o],
      y = L[i][1],
      k = Math.min(10, Math.max(1.4, i * DS * 0.12)),
      top = y - k + Math.max(0, a - 9) * (i < 20 ? 0.5 : 1.5);
    if (H[o] > top && a < 60) {
      H[o] = top;
      cutN++;
    }
  }
  {
    const [x0, y0, z0] = L[0],
      h = Math.atan2(L[6][0] - x0, -(L[6][2] - z0));
    for (let j = -14; j <= 14; j++)
      for (let i = -14; i <= 14; i++) {
        const X = Math.round(x0 / CELL) + i,
          Zc = Math.round(z0 / CELL) + j,
          dx = X * CELL - x0,
          dz = Zc * CELL - z0,
          al = dx * Math.sin(h) - dz * Math.cos(h),
          r = Math.hypot(dx, dz),
          o = Zc * FINE + X;
        if (al < 1.5 && r < 40) H[o] = mix(y0 - 3.2, H[o], sst(9, 40, r));
        else if (al < 30 && r < 34) H[o] = Math.min(H[o], y0 - 3.2 - Math.max(0, al - 1.5) * 3.4);
      }
  }
  // put the near land into the far map too, so that both agree where one hands over to the other
  for (let j = 0; j < FAR; j++)
    for (let i = 0; i < FAR; i++) {
      const x = (i * FCELL + FOFF) / CELL,
        z = (j * FCELL + FOFF) / CELL;
      if (x > 2 && z > 2 && x < FINE - 3 && z < FINE - 3) {
        let s = 0,
          n = 0;
        for (let b = -3; b <= 3; b++)
          for (let a = -3; a <= 3; a++) {
            const X = Math.round(x) + a,
              Y = Math.round(z) + b;
            if (X >= 0 && Y >= 0 && X < FINE && Y < FINE) {
              s += H[Y * FINE + X];
              n++;
            }
          }
        F[j * FAR + i] = s / n;
      }
    }
  // ---------- what the flight finds
  const at = (x, z) => cubic(H, FINE, x / CELL, z / CELL),
    nor = (x, z) => {
      const e = CELL,
        a = (at(x - e, z) - at(x + e, z)) / (2 * e),
        b = (at(x, z - e) - at(x, z + e)) / (2 * e),
        l = Math.hypot(a, 1, b);
      return [a / l, 1 / l, b / l];
    };
  const sun = [
      Math.sin(c.sun.az / 57.2958) * Math.cos(c.sun.el / 57.2958),
      Math.sin(c.sun.el / 57.2958),
      -Math.cos(c.sun.az / 57.2958) * Math.cos(c.sun.el / 57.2958),
    ],
    lit = p => {
      for (let t = 8; t < 9000; t *= 1.06) {
        const x = p[0] + sun[0] * t,
          y = p[1] + sun[1] * t,
          z = p[2] + sun[2] * t,
          h = x > 0 && z > 0 && x < SIZE && z < SIZE ? at(x, z) : cubic(F, FAR, (x - FOFF) / FCELL, (z - FOFF) / FCELL);
        if (h > y) return 0;
      }
      return 1;
    };
  let low = 1e9,
    sum = 0,
    cnt = 0,
    il = 0;
  const prof = [];
  for (let i = 10; i <= fin / DS; i++) {
    const p = L[i],
      g = p[1] - at(p[0], p[2]);
    let near = 1e9;
    for (let a = 0; a < 16; a++)
      for (const r of [6, 12, 20, 30]) {
        const x = p[0] + Math.cos(a * 0.3927) * r,
          z = p[2] + Math.sin(a * 0.3927) * r;
        near = Math.min(near, Math.hypot(r, Math.max(0, p[1] - at(x, z))));
      }
    near = Math.min(near, g);
    if (i > 40) {
      low = Math.min(low, near);
      sum += near;
      cnt++;
    }
    il += lit(p);
    if (i % 50 === 0) prof.push(`${i * DS}:${g.toFixed(0)}/${near.toFixed(0)}`);
  }
  console.log(
    `  nearest ground ${low.toFixed(1)} m, mean ${(sum / cnt).toFixed(1)} m, in the sun ${((il / (fin / DS - 9)) * 100).toFixed(0)}%, ${cutN} cells cut\n  above/nearest: ${prof.join(' ')}`,
  );
  // ---------- trees and boulders
  const R = rng(c.seed * 7),
    T = [],
    rock = [],
    line = c.name === 'ridge' ? [c.floor - 80, 2150] : c.name === 'fjord' ? [3, 760] : [0, 3000],
    step = c.name === 'rift' ? 9 : 5.6;
  for (let z = 30; z < SIZE - 30; z += step)
    for (let x = 30; x < SIZE - 30; x += step) {
      const X = x + (R() - 0.5) * step * 0.95,
        Z_ = z + (R() - 0.5) * step * 0.95,
        r1 = R(),
        r2 = R(),
        r3 = R(),
        h = at(X, Z_);
      if (h < c.water + 1.5 || h > line[1] + 90) continue;
      const n = nor(X, Z_),
        o = Math.round(Z_ / CELL) * FINE + Math.round(X / CELL),
        d = D[o] < 1e8 ? Math.abs(D[o]) : 1e9,
        i = I[o];
      if (c.name === 'rift') {
        const den = 0.055 * sst(0.8, 0.95, n[1]) * sst(-0.15, 0.3, K.fbm(X / 160, Z_ / 160, 3));
        if (r1 < den && d > 5) T.push([X, h, Z_, 0.5 + r2 * 0.9, r3, 1]);
      } else {
        const alt = sst(line[1] + 80, line[1] - 260, h + K.n(X / 240, Z_ / 240) * 110),
          open = sst(-0.22, 0.12, K.fbm(X / 330 + 60, Z_ / 330, 4)),
          steep = sst(0.66, 0.8, n[1]),
          den = 0.8 * alt * steep * (0.05 + 0.95 * open);
        if (r1 < den) {
          const s = (0.55 + 0.75 * r2 * r2 + 0.25 * alt) * (c.name === 'fjord' ? 0.8 : 1),
            tall = s * 17;
          if (!(d < 46 && h + tall > L[i][1] - 12 + Math.max(0, d - 14) * 0.55)) T.push([X, h, Z_, s, r3, 0]);
        }
      }
      if (r1 > 0.9965 && n[1] > 0.62 && n[1] < 0.95 && h < c.top) {
        const s = 0.7 + 2.6 * r2 ** 4 * 1.6;
        if (!(d < 14)) rock.push([X, h, Z_, s, r3, 2 + Math.floor(r3 * 2.999)]);
      }
    }
  // boulders lie thicker along the line, where they can be seen
  for (let k = 0; k < 2600; k++) {
    const i = 60 + Math.floor(R() * (fin / DS - 60)),
      a = (R() - 0.5) * 150,
      p = L[i],
      f = path.dir(i * DS),
      X = p[0] - f[2] * a,
      Z_ = p[2] + f[0] * a,
      r = R(),
      h = at(X, Z_),
      n = nor(X, Z_);
    if (n[1] < 0.6 || h < c.water) continue;
    const s = 0.35 + 1.9 * r ** 3;
    if (h + s * 1.2 > p[1] - 5 && Math.abs(a) < 14) continue;
    rock.push([X, h, Z_, s, R(), 2 + Math.floor(R() * 2.999)]);
  }
  // ---------- further lines (build/lines/<name>_<id>.json, found on the finished land by build/line.mjs): a ledge to jump from,
  // and no tree or boulder in the way
  const more = linesOf(c)
    .slice(1)
    .map(l => ({ id: l.id, ...lay(JSON.parse(fs.readFileSync(new URL(`build/lines/${c.name}_${l.id}.json`, ROOT))), at, at) }));
  if (more.length) {
    for (const l of more) {
      ledge(l, H, FINE, CELL);
      trial(l.id, l, at);
    }
    const way = inWay(more);
    for (const A of [T, rock]) {
      let k = 0;
      for (const t of A)
        if (
          A === T ? !way.tree(t[0], t[1], t[2], 17 * t[3] * (c.name === 'rift' ? 0.24 : 1)) : !way.stone(t[0], t[1], t[2], t[3])
        )
          A[k++] = t;
      console.log(`  ${A.length - k} ${A === T ? 'trees' : 'boulders'} taken out of the way`);
      A.length = k;
    }
  }
  // ---------- on disk
  const M = 1024,
    cv = new Uint8Array(M * M * 2);
  {
    const fl = c._fl,
      so = c._so;
    for (let j = 0; j < M; j++)
      for (let i = 0; i < M; i++) {
        let f = 0,
          s = 0;
        for (const q of [0, 1, FINE, FINE + 1]) {
          f += fl[j * 2 * FINE + i * 2 + q];
          s += so[j * 2 * FINE + i * 2 + q];
        }
        cv[j * M + i] = clamp(Math.log2(1 + f / 4) * 26, 0, 255);
        cv[M * M + j * M + i] = clamp(128 + s * 14, 0, 255);
      }
  }
  const z = store(c.name, { H, F, cover: cv, things: [...T, ...rock] });
  fs.writeFileSync(
    new URL(`assets/${c.name}/path.json`, ROOT),
    JSON.stringify({
      ds: DS,
      finish: fin,
      len: path.len,
      down: Math.round(c.top - L[fin / DS][1]),
      time: +L[fin / DS][4].toFixed(1),
      line: L.map(p => [+p[0].toFixed(2), +p[1].toFixed(2), +p[2].toFixed(2), +p[3].toFixed(3)]).flat(),
    }),
  );
  for (const l of more) fs.writeFileSync(new URL(`assets/${c.name}/path_${l.id}.json`, ROOT), JSON.stringify(file(l)));
  console.log(`  ${T.length} trees, ${rock.length} boulders, files ${z.join(' + ')} MB`);
  if (process.env.RAW) {
    fs.writeFileSync(`${process.env.RAW}/${c.name}.f32`, Buffer.from(H.buffer));
    fs.writeFileSync(`${process.env.RAW}/${c.name}.far.f32`, Buffer.from(F.buffer));
  }
  console.timeEnd(c.name);
}
