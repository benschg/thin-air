// The moving air: what the sun, the shade and the wind make of a mountain. Worked out from the heights, the light and what grows
// there; nothing is placed by hand.
//  1. the sun warms the ground, by its angle, the shade and the kind of ground. shade, snow and water cool the air above them
// 2. warm air climbs the slopes in a layer of 20 to 200 m (Zardi and Whiteman 2013) and gathers on the way, like water running
// uphill
// 3. where the ground bends away it lets go and rises as a thermal: width and strength over the height after Lenschow, the shape
// from the side after Allen (NASA, 2006), the strength by the heat that was gathered (plume law)
//  4. cold air runs down the other way. what rises comes down again, most of it over cold ground
// 5. the wind is pushed over the land as a flow without whirls would be (linear, in waves), it is weaker in the valleys and
// behind the mountains, and rough there
import { SIZE, FSIZE, FOFF } from './courses.js';
import { clamp, mix, sst, rng } from './math.js';
import { vn3 } from './noise.js';
import { LOOK } from './look.js';
import { best, keep } from './start.js';
const N = 256,
  D = 48,
  OFF = (SIZE - N * D) / 2,
  M = 160,
  I0 = (N - M) / 2,
  X0 = OFF + I0 * D,
  NZ = 24,
  TOP = 2400,
  KA = 4.2,
  // the square it is worked out on (12 km), the part that is kept (7.7 km), and its levels above the ground
  EK = Math.exp(KA) - 1;
const zOf = k => (TOP * (Math.exp((KA * k) / (NZ - 1)) - 1)) / EK,
  kOf = z => (Math.log(1 + (z / TOP) * EK) / KA) * (NZ - 1);
// the wind above the crests: where it comes from and how fast, m/s. the one thing that is assumed and not worked out: a quiet day
// with the usual direction
export const BLOWS = {
  churfirsten: [210, 3.5],
  eiger: [310, 3],
  lauterbrunnen: [290, 5],
  matterhorn: [265, 6],
  everest: [275, 7],
  maunakea: [75, 6.5],
  ridge: [230, 5],
  rift: [200, 3.5],
  fjord: [300, 7],
};
// ---------- what the air is made from: small maps of the land. on the thread that has the land
const gather = L => {
  const n = N * N,
    H = new Float32Array(n),
    S = new Float32Array(n),
    G = new Float32Array(n),
    K = [0, 1, 2, 3].map(() => new Float32Array(n)),
    C = new Float32Array(n),
    [sx, sy, sz] = L.sun,
    look = LOOK[L.c.name],
    real = look.kind === 3,
    desert = look.kind === 1,
    wet = L.c.water,
    cv = L.cover,
    A = 1048576;
  // sun: how much light falls on a square metre as seen from above. zero in the shade
  const put = (x, z, h, gx, gz, lit, w) => {
    const i = Math.floor((x - OFF) / D),
      j = Math.floor((z - OFF) / D);
    if (i < 0 || j < 0 || i >= N || j >= N) return;
    const o = j * N + i;
    C[o] += w;
    H[o] += h * w;
    G[o] += w * Math.min(3, Math.sqrt(1 + gx * gx + gz * gz));
    if (lit) S[o] += w * clamp(sy - gx * sx - gz * sz, 0, 2.6);
    if (h < wet + 0.6) {
      K[3][o] += w;
      return;
    }
    if (x >= 0 && z >= 0 && x < SIZE && z < SIZE) {
      const c = ((z / 6) | 0) * 1024 + ((x / 6) | 0);
      if (real) {
        const s = cv[A + c] / 255;
        K[1][o] += w * s;
        K[2][o] += ((w * cv[2 * A + c]) / 255) * (1 - s);
        K[0][o] += ((w * cv[c]) / 255) * (1 - s);
        return;
      }
    }
    const s = real ? 0 : sst(look.snow - 150, look.snow + 250, h);
    K[1][o] += w * s;
    K[0][o] += w * (1 - s) * (desert ? 0.08 : 0.65) * sst(2.2, 0.7, Math.hypot(gx, gz));
  };
  const run = (H, Sh, n, cell, off, step, from, to, skip) => {
    const q = 2 * step * cell;
    for (let j = Math.max(step, from); j < Math.min(n - step, to); j += step)
      for (let i = Math.max(step, from); i < Math.min(n - step, to); i += step) {
        const x = off + i * cell,
          z = off + j * cell;
        if (skip && x >= 0 && z >= 0 && x < SIZE && z < SIZE) continue;
        const o = j * n + i,
          h = H[o];
        put(x, z, h, (H[o + step] - H[o - step]) / q, (H[o + step * n] - H[o - step * n]) / q, h >= Sh[o] - 0.5, 1);
      }
  };
  const nn = Math.round(Math.sqrt(L.H.length)),
    cell = SIZE / nn;
  run(L.H, L.S, nn, cell, 0, Math.max(1, Math.round(9 / cell)), 0, nn);
  const nf = Math.round(Math.sqrt(L.F.length)),
    fc = FSIZE / nf,
    f0 = Math.floor((OFF - FOFF) / fc);
  run(L.F, L.Sf, nf, fc, FOFF, 1, f0 - 2, f0 + Math.ceil((N * D) / fc) + 4, true);
  for (let o = 0; o < n; o++) {
    const c = 1 / (C[o] || 1);
    H[o] *= c;
    S[o] *= c;
    G[o] *= c;
    for (const k of K) k[o] *= c;
  }
  // the woods of an imagined place are known by their trees
  if (!real && !desert && L.trees)
    for (let i = 0; i < L.trees.length; i += 8) {
      const a = Math.floor((L.trees[i] - OFF) / D),
        b = Math.floor((L.trees[i + 2] - OFF) / D),
        o = b * N + a;
      K[2][o] = Math.min(1, K[2][o] + 0.045);
    }
  return { name: L.c.name, sun: [...L.sun], H, S, G, K, floor: Math.max(L.c.floor, L.c.water), line: [...L.path.at(0)] };
};
// ---------- small helpers on the square
const blur = (a, r, n = N) => {
  const t = new Float32Array(a.length),
    o = new Float32Array(a.length),
    w = [];
  let s = 0;
  const R = Math.ceil(r * 2.5);
  for (let k = -R; k <= R; k++) {
    const v = Math.exp((-k * k) / (2 * r * r));
    w.push(v);
    s += v;
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let k = -R; k <= R; k++) v += w[k + R] * a[j * n + clamp(i + k, 0, n - 1)];
      t[j * n + i] = v / s;
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let k = -R; k <= R; k++) v += w[k + R] * t[clamp(j + k, 0, n - 1) * n + i];
      o[j * n + i] = v / s;
    }
  return o;
};
const fft2 = (() => {
  const n = N,
    lg = Math.log2(n),
    rev = new Uint16Array(n),
    cs = new Float64Array(n / 2),
    sn = new Float64Array(n / 2);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < lg; b++) r |= ((i >> b) & 1) << (lg - 1 - b);
    rev[i] = r;
  }
  for (let i = 0; i < n / 2; i++) {
    cs[i] = Math.cos((2 * Math.PI * i) / n);
    sn[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const a = new Float64Array(n),
    b = new Float64Array(n);
  const one = (R, I, o, st, sg) => {
    for (let i = 0; i < n; i++) {
      const k = o + rev[i] * st;
      a[i] = R[k];
      b[i] = I[k];
    }
    for (let m = 2; m <= n; m *= 2) {
      const h = m / 2,
        q = n / m;
      for (let s = 0; s < n; s += m)
        for (let k = 0; k < h; k++) {
          const c = cs[k * q],
            d = sg * sn[k * q],
            x = a[s + k + h] * c - b[s + k + h] * d,
            y = a[s + k + h] * d + b[s + k + h] * c;
          a[s + k + h] = a[s + k] - x;
          b[s + k + h] = b[s + k] - y;
          a[s + k] += x;
          b[s + k] += y;
        }
    }
    for (let i = 0; i < n; i++) {
      R[o + i * st] = a[i];
      I[o + i * st] = b[i];
    }
  };
  return (R, I, sg) => {
    for (let j = 0; j < n; j++) one(R, I, j * n, 1, sg);
    for (let i = 0; i < n; i++) one(R, I, i, n, sg);
  };
})();
// ---------- the air
export class Wind {
  // a land, or what gather() took from one
  constructor(q) {
    const g = q.K ? q : gather(q);
    this.name = g.name;
    this.t = 0;
    const n = N * N,
      { H, S, G, K } = g,
      Hs = blur(H, 1.1),
      Hw = blur(H, 2.6),
      air = h => 1.2 * Math.exp(-Math.max(0, h) / 8500);
    // 1. watts that go into the air. light through the air by thickness (Meinel), then by the ground: light it throws back, water
    // it dries off, warmth it sends away
    const Q = (this.Q = new Float32Array(n)),
      el = Math.max(0.06, g.sun[1]);
    for (let o = 0; o < n; o++) {
      const h = H[o],
        am = Math.exp(-Math.max(0, h) / 8000) / el,
        I = 1353 * Math.pow(0.7, Math.pow(am, 0.678)),
        [v, s, w, l] = [K[0][o], K[1][o], K[2][o], K[3][o]],
        r = Math.max(0, 1 - s - w - l),
        bare = r * (1 - 0.75 * v),
        grass = r * 0.75 * v;
      const cold = sst(3200, 6000, h),
        day = I * S[o] + 60,
        gain = bare * mix(0.44, 0.26, cold) + grass * 0.29 + w * 0.23 + s * 0.03 + l * 0.015,
        loss = (bare * 30 + grass * 26 + w * 20 + s * 42 + l * 18 + 35 * cold) * mix(1, G[o], 0.5);
      Q[o] = (day * gain - loss) / (1005 * air(h));
    } // K m/s
    // 2. uphill and downhill. what lies lower comes first
    const id = new Uint32Array(n);
    for (let o = 0; o < n; o++) id[o] = o;
    const key = Float32Array.from(Hs, (h, o) => h + (o % 7) * 1e-3);
    id.sort((a, b) => key[a] - key[b]);
    const A = D * D,
      up = new Float32Array(n),
      dn = new Float32Array(n),
      ru = new Float32Array(n),
      rd = new Float32Array(n),
      let_ = new Float32Array(n),
      NB = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ];
    const go = (o, q, rise, to, dir, keep_) => {
      const i = o % N,
        j = (o / N) | 0;
      let s = 0;
      const W = [];
      for (const [a, b] of NB) {
        const x = i + a,
          z = j + b;
        if (x < 0 || z < 0 || x >= N || z >= N) continue;
        const p = z * N + x,
          d = ((Hs[p] - Hs[o]) * dir) / (a && b ? D * 1.414 : D);
        if (d > 0.01) {
          const w = Math.pow(d, 1.6);
          W.push(p, w);
          s += w;
        }
      }
      if (!s) return false;
      for (let k = 0; k < W.length; k += 2) {
        const p = W[k],
          w = W[k + 1] / s;
        to[p] += q * w * keep_;
        const r = rise[o] + Math.abs(Hs[p] - Hs[o]);
        rise[p] = Math.max(rise[p], r * Math.min(1, w * 2));
      }
      return true;
    };
    const T0 = 290,
      g_ = 9.81 / T0;
    for (let k = 0; k < n; k++) {
      const o = id[k],
        q = Math.max(0, up[o] + Q[o] * A);
      up[o] = q;
      if (q <= 0) continue;
      const bend = Math.max(0, (Hs[o] - Hw[o]) / 70),
        out = clamp(0.05 + bend * 0.55, 0, 0.92);
      if (!go(o, q * (1 - out), ru, up, 1, Q[o] < 0 ? 0.8 : 0.97)) {
        let_[o] += q;
      } else let_[o] += q * out;
    }
    for (let k = n - 1; k >= 0; k--) {
      const o = id[k],
        q = Math.max(0, dn[o] - Q[o] * A);
      dn[o] = q;
      if (q > 0) go(o, q, rd, dn, -1, 0.93);
    }
    // 3. where it lets go: the strongest places first, each with some room round it
    const wet = g.floor,
      near = [];
    for (let j = I0 + 2; j < I0 + M - 2; j++)
      for (let i = I0 + 2; i < I0 + M - 2; i++) {
        let s = 0;
        for (let b = -3; b <= 3; b++)
          for (let a = -3; a <= 3; a++) if (a * a + b * b <= 10) s += let_[(j + b) * N + i + a] * (1 - 0.06 * (a * a + b * b));
        near.push([s, i, j]);
      }
    near.sort((a, b) => b[0] - a[0]);
    const hs = Float32Array.from(H).sort(),
      crest = hs[(n * 0.985) | 0],
      R = rng(7),
      T = (this.T = []);
    for (const [s, i, j] of near) {
      if (T.length >= 150) break;
      const F = g_ * s * 0.16;
      if (F < 12) break;
      const x = OFF + (i + 0.5) * D + (R() - 0.5) * 30,
        z = OFF + (j + 0.5) * D + (R() - 0.5) * 30;
      const w = Math.min(7, 0.8 * Math.cbrt(F));
      if (w < 1.1) break;
      const room = 230 + w * 28;
      if (T.some(q => Math.hypot(q.x - x, q.z - z) < room)) continue;
      const y = Hs[j * N + i],
        zi = clamp(crest + 250 + w * 110 - y, 450, 2300);
      T.push({ x, z, y, zi, w, k: clamp(Math.sqrt(w / 3), 0.8, 1.5), ph: R() * 6.283, per: 45 + R() * 50 });
    }
    // 5. the wind over the land. first what a smooth flow does, wave by wave: along the ground it follows the slope, higher up
    // only the large shapes are felt
    const [from, U] = BLOWS[g.name] || [260, 5],
      az = from / 57.29578,
      ux = -Math.sin(az) * U,
      uz = Math.cos(az) * U;
    this.U = [ux, uz];
    const fr = new Float64Array(n),
      fi = new Float64Array(n);
    let mean = 0;
    for (let o = 0; o < n; o++) mean += Hw[o] / n;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const e = Math.min(i, j, N - 1 - i, N - 1 - j);
        fr[j * N + i] = (Hw[j * N + i] - mean) * sst(0, 22, e);
      }
    fft2(fr, fi, -1);
    const LZ = [0, 60, 160, 360, 760, 1600],
      NL = LZ.length,
      WU = LZ.map(() => new Float32Array(n)),
      WV = LZ.map(() => new Float32Array(n)),
      WW = LZ.map(() => new Float32Array(n)),
      wave = k => ((k > N / 2 ? k - N : k) * 2 * Math.PI) / (N * D);
    for (let l = 0; l < NL; l++) {
      const Ar = new Float64Array(n),
        Ai = new Float64Array(n),
        Br = new Float64Array(n),
        Bi = new Float64Array(n);
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const o = j * N + i,
            kx = wave(i),
            kz = wave(j),
            k = Math.hypot(kx, kz);
          if (!k) continue;
          const e = Math.exp(-k * LZ[l]),
            c = (kx * ux + kz * uz) * e,
            a = fr[o] * c,
            b = fi[o] * c;
          Ar[o] = (kx * a - kz * b) / k;
          Ai[o] = (kx * b + kz * a) / k;
          Br[o] = -b;
          Bi[o] = a;
        }
      fft2(Ar, Ai, 1);
      fft2(Br, Bi, 1);
      for (let o = 0; o < n; o++) {
        const w = Br[o] / n,
          m = 0.85 * U;
        WU[l][o] = clamp(Ar[o] / n, -0.6 * U, 0.6 * U);
        WV[l][o] = clamp(Ai[o] / n, -0.6 * U, 0.6 * U);
        WW[l][o] = w / Math.sqrt(1 + (w / m) ** 2);
      }
    }
    // behind the mountains, seen from the wind: whatever lies lower than this is in their lee
    const lee = new Float32Array(n).fill(-1e4),
      dx = -ux / U,
      dz = -uz / U,
      X = Math.abs(dx) > Math.abs(dz),
      k_ = X ? dz / Math.abs(dx) : dx / Math.abs(dz),
      dir = (X ? dx : dz) > 0 ? 1 : -1,
      fall = (0.2 * D) / Math.max(Math.abs(dx), Math.abs(dz));
    for (let a = 0; a < N; a++) {
      const m = dir > 0 ? N - 1 - a : a,
        q = m + dir;
      if (q < 0 || q >= N) continue;
      for (let c = 0; c < N; c++) {
        const t = clamp(c + k_, 0, N - 1.001),
          i = t | 0,
          f = t - i,
          p = X ? i * N + q : q * N + i,
          r = X ? p + N : p + 1;
        lee[X ? c * N + m : m * N + c] = Math.max(Hw[p], lee[p]) * (1 - f) + Math.max(Hw[r], lee[r]) * f - fall;
      }
    }
    // 2b and 4. speed and depth of the layer on the slopes
    const sU = new Float32Array(n),
      sX = new Float32Array(n),
      sZ = new Float32Array(n),
      sD = new Float32Array(n),
      cos = new Float32Array(n);
    for (let j = 1; j < N - 1; j++)
      for (let i = 1; i < N - 1; i++) {
        const o = j * N + i,
          gx = (Hs[o + 1] - Hs[o - 1]) / (2 * D),
          gz = (Hs[o + N] - Hs[o - N]) / (2 * D),
          t = Math.hypot(gx, gz),
          c = 1 / Math.sqrt(1 + t * t),
          s = t * c;
        cos[o] = c;
        const a = 1.4 * Math.cbrt(((g_ * up[o]) / D) * s),
          b = 1.35 * Math.cbrt(((g_ * dn[o]) / D) * s),
          u = 3.6 * Math.tanh(a / 3.6) - 3.8 * Math.tanh(b / 3.8);
        sU[o] = u;
        sX[o] = t > 1e-4 ? (gx / t) * u * c : 0;
        sZ[o] = t > 1e-4 ? (gz / t) * u * c : 0;
        sD[o] = u > 0 ? clamp(30 + 0.13 * ru[o], 30, 170) : clamp(10 + 0.05 * rd[o], 10, 90);
      }
    const bX = blur(sX, 0.8),
      bZ = blur(sZ, 0.8),
      bD = blur(sD, 1.2),
      lw = new Float32Array(n);
    // what has gone up comes down again somewhere, over cold ground rather than warm
    const cold = blur(
      Float32Array.from(Q, q => sst(0.22, -0.06, q) + 0.12),
      4,
    );
    let sum = 0,
      flux = 0,
      cells = 0;
    for (let j = I0; j < I0 + M; j++)
      for (let i = I0; i < I0 + M; i++) {
        sum += cold[j * N + i];
        cells++;
      }
    for (const t of T) {
      const r = this.wide(0.25, t);
      flux += 0.45 * t.w * Math.PI * r * r;
    }
    for (let o = 0; o < n; o++) lw[o] = Math.min(1.8, ((2.6 * flux) / (A * sum)) * cold[o]);
    this.sinks = flux / (A * cells);
    // all of it on the levels above the ground
    const V = (this.V = new Float32Array(M * M * NZ * 4)),
      Hg = (this.Hg = new Float32Array(M * M));
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) Hg[j * M + i] = Hs[(j + I0) * N + i + I0];
    const Z = Array.from({ length: NZ }, (_, k) => zOf(k)),
      lv = Z.map(z => {
        let l = 0;
        while (l < NL - 2 && z > LZ[l + 1]) l++;
        return [l, clamp((z - LZ[l]) / (LZ[l + 1] - LZ[l]), 0, 1)];
      });
    for (let j = 0; j < M; j++)
      for (let i = 0; i < M; i++) {
        const o = (j + I0) * N + i + I0,
          h = Hs[o],
          gx = (Hs[o + 1] - Hs[o - 1]) / (2 * D),
          gz = (Hs[o + N] - Hs[o - N]) / (2 * D),
          d = bD[o],
          top = Math.max(300, crest + 350 - h);
        for (let k = 0; k < NZ; k++) {
          const z = Z[k],
            y = h + z,
            [l, f] = lv[k],
            b = l + 1,
            q = ((k * M + j) * M + i) * 4;
          const shel = mix(0.3, 1, sst(wet, mix(wet, crest, 0.85), y)),
            back = sst(lee[o] + 90, lee[o] - 60, y),
            s = shel * (1 - 0.5 * back) * clamp(Math.log(1 + (z + 6) / 2) / 3.6, 0.3, 1);
          let u = (ux + mix(WU[l][o], WU[b][o], f)) * s,
            v = (uz + mix(WV[l][o], WV[b][o], f)) * s,
            w = mix(WW[l][o], WW[b][o], f) * s * (1 - 0.3 * back);
          // close to the ground the wind can only go along it
          const lo = sst(45, 0, z);
          if (lo > 0) {
            const along = clamp(u * gx + v * gz, -U, U);
            w = mix(w, along, lo * 0.8);
          }
          // the layer on the slope: fastest a third of the way out, gone at its upper edge
          const r = (z * cos[o]) / (d * 0.33),
            pr = r * Math.exp(1 - r) * 0.65 + 0.35 * Math.exp(-r * r * 0.6),
            e = pr;
          u += bX[o] * e;
          v += bZ[o] * e;
          w += (bX[o] * gx + bZ[o] * gz) * e;
          w -= lw[o] * sst(20, 220, z) * sst(top * 1.25, top * 0.6, z);
          V[q] = u;
          V[q + 1] = w;
          V[q + 2] = v;
          V[q + 3] = back * U * shel * 0.2 + Math.abs(sU[o]) * e * 0.1 + 0.1;
        }
      }
    this.index();
    delete this.Q_;
    this.map = { let_, up, dn };
  }
  // which thermals reach into which square of 256 m
  index() {
    const L = (this.L = Array.from({ length: 30 * 30 }, () => []));
    this.T.forEach((t, k) => {
      const u = this.lean(t);
      t.lx = u[0];
      t.lz = u[1];
      const e = [0, t.zi],
        x = e.map(q => t.x + this.off(t, q) * t.lx),
        z = e.map(q => t.z + this.off(t, q) * t.lz),
        r = 2 * this.wide(0.6, t);
      for (let j = Math.floor((Math.min(...z) - r - X0) / 256); j <= Math.floor((Math.max(...z) + r - X0) / 256); j++)
        for (let i = Math.floor((Math.min(...x) - r - X0) / 256); i <= Math.floor((Math.max(...x) + r - X0) / 256); i++)
          if (i >= 0 && j >= 0 && i < 30 && j < 30) L[j * 30 + i].push(k);
    });
  }
  // half its width, m. s: how far up it is, 0..1
  wide(s, t) {
    return Math.max(48, 0.102 * Math.cbrt(s) * (1 - 0.25 * s) * t.zi * t.k);
  }
  // the wind bends it over, less than it would carry a balloon off: warm air keeps following from below
  lean(t) {
    const o = [0, 0, 0, 0];
    this.grid(t.x, t.y + 260, t.z, o);
    const k = 0.28 / (t.w * 0.7 + 1.2);
    return [clamp(o[0] * k, -0.8, 0.8), clamp(o[2] * k, -0.8, 0.8)];
  }
  off(t, h) {
    return h < 400 ? h : 400 + (h - 400) * 0.45;
  }
  // wind, slopes and lee, without the thermals: east, up, south, roughness
  grid(x, y, z, o) {
    const a = clamp((x - X0) / D - 0.5, 0, M - 1.001),
      b = clamp((z - X0) / D - 0.5, 0, M - 1.001),
      i = a | 0,
      j = b | 0,
      u = a - i,
      v = b - j,
      g = this.Hg,
      q = j * M + i,
      h = (g[q] * (1 - u) + g[q + 1] * u) * (1 - v) + (g[q + M] * (1 - u) + g[q + M + 1] * u) * v,
      l = clamp(kOf(clamp(y - h, 0, TOP)), 0, NZ - 1.001),
      k = l | 0,
      w = l - k,
      V = this.V,
      p = (k * M * M + q) * 4,
      A = (1 - u) * (1 - v),
      B = u * (1 - v),
      C = (1 - u) * v,
      E = u * v,
      r = M * 4,
      s = M * M * 4;
    for (let c = 0; c < 4; c++) {
      const e = p + c;
      o[c] =
        (V[e] * A + V[e + 4] * B + V[e + r] * C + V[e + r + 4] * E) * (1 - w) +
        (V[e + s] * A + V[e + s + 4] * B + V[e + s + r] * C + V[e + s + r + 4] * E) * w;
    }
    return h;
  }
  // the thermals there. adds to o
  lift(x, y, z, t, o) {
    const i = Math.floor((x - X0) / 256),
      j = Math.floor((z - X0) / 256);
    if (i < 0 || j < 0 || i >= 30 || j >= 30) return;
    for (const k of this.L[j * 30 + i]) {
      const q = this.T[k],
        h = y - q.y,
        s = h / q.zi;
      if (s <= 0 || s >= 1) continue;
      const f = this.off(q, h),
        dx = x - q.x - q.lx * f,
        dz = z - q.z - q.lz * f,
        r2 = this.wide(s, q),
        d = Math.hypot(dx, dz) / r2;
      if (d >= 2) continue;
      const c = Math.cbrt(s),
        st = Math.max(-0.06, (c * (1 - 1.1 * s)) / 0.457) * (1 + 0.22 * Math.sin((t * 6.283) / q.per + q.ph)) * q.w;
      let w = st / (1 + Math.pow(Math.abs(1.5265 * d - 0.0176), 3.6054));
      if (d > 1) w *= 1 - sst(1, 1.35, d);
      const ring = d > 1 ? Math.sin(Math.PI * d) * 0.5236 * (0.3 + 0.9 * sst(0.3, 0.9, s)) : 0;
      o[1] += w + ring * Math.max(0, st) * 0.55;
      // air comes in from the sides while it still gathers speed, and spreads at the top
      const dw = st / (3 * h + 60) - (st * 1.1) / q.zi / (1 - 1.1 * Math.min(s, 0.85)),
        e = -0.5 * dw * (d < 1 ? 1 : 1 / (d * d)) * (1 - sst(1.3, 2, d));
      o[0] += dx * e + q.lx * w * 0.6;
      o[2] += dz * e + q.lz * w * 0.6;
      o[3] += 0.28 * st * Math.exp(-(((d - 0.95) / 0.35) ** 2));
    }
  }
  // the speed of the air at a place, m/s. rough: with the gusts in it. pass o to save the garbage
  at(p, t = 0, rough = true, o = [0, 0, 0, 0]) {
    const [x, y, z] = p;
    this.grid(x, y, z, o);
    const e = 1 + 0.12 * Math.sin(t * 0.13 + x * 0.0021 + z * 0.0027);
    o[0] *= e;
    o[1] *= e;
    o[2] *= e;
    this.lift(x, y, z, t, o);
    if (rough) {
      const a = o[3] * 2.6,
        q = t * 0.35;
      o[0] += (vn3(x / 38 + q, y / 38, z / 38) - 0.5) * a;
      o[1] += (vn3(x / 33 + 40, y / 33 + q, z / 33) - 0.5) * a;
      o[2] += (vn3(x / 38 + 80, y / 38, z / 38 + q) - 0.5) * a;
    }
    const w = o[1];
    o[1] = w / Math.pow(1 + (w / 6.5) ** 4, 0.25);
    return o;
  }
}
// ---------- getting it: beside the picture where there is somebody to do it
const own = typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope;
export const windOf = L => {
  if (L.wind) {
    if (!(L.wind instanceof Wind)) Object.setPrototypeOf(L.wind, Wind.prototype);
    return Promise.resolve(L.wind);
  }
  return (L.wind_ ??= new Promise(ok => {
    const g = gather(L),
      here = () => ok((L.wind = new Wind(g)));
    let w;
    try {
      w = new Worker(import.meta.url, { type: 'module', name: 'wind' });
    } catch {
      return here();
    }
    w.onmessage = m => {
      w.terminate();
      ok((L.wind = Object.setPrototypeOf(m.data, Wind.prototype)));
    };
    w.onerror = () => {
      w.terminate();
      here();
    };
    w.postMessage(g);
  }));
};
if (own && globalThis.name === 'wind')
  onmessage = e => {
    const w = new Wind(e.data);
    postMessage(w, [w.V.buffer]);
  };
// how much of it the player wants: 0 still air, 1 subtle, 2 strong. remembered. the menu of the headset may use the same
let level = null;
const AIRS = ['off', 'subtle', 'strong'];
export const air = {
  get level() {
    return (level ??= clamp(best('air') ?? 1, 0, 2));
  },
  set level(v) {
    level = ((v % 3) + 3) % 3;
    keep('air', level);
  },
  get name() {
    return AIRS[this.level];
  },
  next() {
    this.level = this.level + 1;
    return this.name;
  },
};
