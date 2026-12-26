// Shapes made on the spot: trees, shrubs, stones, the rock arches and the parachute. Every mesh is {v: Float32Array, i:
// Uint32Array}.
import { rng, sst, nrm, sub, cross } from './math.js';
import { vn3 } from './noise.js';
const TAU = Math.PI * 2;
// ---------- trees, one unit tall. 8 numbers a point: place, normal, place in the picture of a twig (u < 0: bark)
export const shrub = l => {
  const R = rng(9),
    V = [],
    I = [],
    n = [90, 34][l];
  for (let k = 0; k < n; k++) {
    const a = R() * TAU,
      e = Math.acos(1 - R() * 0.95),
      r = 0.1 + 0.03 * R(),
      c = [Math.cos(a) * Math.sin(e) * r, 0.035 + Math.cos(e) * 0.13, Math.sin(a) * Math.sin(e) * r],
      N = nrm([c[0], c[1] * 0.8 + 0.02, c[2]]),
      X = nrm(cross([0, 1, 0.01], N)),
      Y = cross(N, X),
      w = (0.055 + 0.03 * R()) * (l ? 1.5 : 1),
      t = R() * TAU,
      b = V.length / 8;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const p = [0, 1, 2].map(
        i =>
          c[i] +
          (X[i] * Math.cos(t) + Y[i] * Math.sin(t)) * u * w +
          (Y[i] * Math.cos(t) - X[i] * Math.sin(t)) * v * w * 1.4 +
          N[i] * (R() - 0.5) * 0.03,
      );
      V.push(p[0], Math.max(0.004, p[1]), p[2], ...N, 0.5 + u * 0.5, 0.5 + v * 0.5);
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { v: new Float32Array(V), i: new Uint32Array(I) };
};
// a twig full of needles, drawn into a picture. green: how light, alpha: where it is
export const twig = (w, h) => {
  const c = new OffscreenCanvas(w, h),
    g = c.getContext('2d'),
    R = rng(3);
  g.lineCap = 'round';
  const needle = (x, y, a, l) => {
    const k = Math.floor(60 + R() * 150);
    g.strokeStyle = `rgb(${(k * 0.7) | 0},${k},${(k * 0.5) | 0})`;
    g.lineWidth = (w / 512) * (3.0 + R() * 2.4);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  };
  const spray = (x0, y0, a, L, d) => {
    const n = Math.ceil(L / (h * 0.0052));
    for (let k = 0; k < n; k++) {
      const t = k / n,
        x = x0 + Math.cos(a) * L * t,
        y = y0 + Math.sin(a) * L * t,
        l = w * 0.062 * (1 - t * 0.45) * (0.7 + R() * 0.6);
      for (const s of [-1, 1]) needle(x, y, a + s * (0.62 + R() * 0.5), l);
    }
    g.strokeStyle = 'rgb(60,48,34)';
    g.lineWidth = (w / 512) * (d ? 4 : 8);
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x0 + Math.cos(a) * L, y0 + Math.sin(a) * L);
    g.stroke();
  };
  for (let k = 0; k < 19; k++) {
    const t = k / 19,
      y = h * (0.99 - t * 0.9),
      L = w * 0.5 * (1 - Math.pow(t, 1.7) * 0.8) * (0.72 + R() * 0.3);
    for (const s of [-1, 1]) spray(w / 2, y - R() * h * 0.02, -Math.PI / 2 + s * (0.98 - 0.25 * t + R() * 0.14), L, 1);
  }
  spray(w / 2, h * 0.99, -Math.PI / 2, h * 0.95, 0);
  return c;
};
// ---------- stones: a ball cut by planes and worn down
const ball = n => {
  const t = (1 + Math.sqrt(5)) / 2;
  let P = [
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ].map(nrm),
    F = [
      [0, 11, 5],
      [0, 5, 1],
      [0, 1, 7],
      [0, 7, 10],
      [0, 10, 11],
      [1, 5, 9],
      [5, 11, 4],
      [11, 10, 2],
      [10, 7, 6],
      [7, 1, 8],
      [3, 9, 4],
      [3, 4, 2],
      [3, 2, 6],
      [3, 6, 8],
      [3, 8, 9],
      [4, 9, 5],
      [2, 4, 11],
      [6, 2, 10],
      [8, 6, 7],
      [9, 8, 1],
    ];
  for (let k = 0; k < n; k++) {
    const m = new Map(),
      mid = (a, b) => {
        const q = a < b ? a * 65536 + b : b * 65536 + a;
        if (!m.has(q)) {
          m.set(q, P.length);
          P.push(nrm(P[a].map((x, i) => x + P[b][i])));
        }
        return m.get(q);
      };
    F = F.flatMap(([a, b, c]) => {
      const x = mid(a, b),
        y = mid(b, c),
        z = mid(c, a);
      return [
        [a, x, z],
        [b, y, x],
        [c, z, y],
        [x, y, z],
      ];
    });
  }
  return { P, F };
};
const skin = (P, F) => {
  const N = P.map(() => [0, 0, 0]);
  for (const f of F) {
    const n = cross(sub(P[f[1]], P[f[0]]), sub(P[f[2]], P[f[0]]));
    for (const i of f) for (let k = 0; k < 3; k++) N[i][k] += n[k];
  }
  const v = new Float32Array(P.length * 6);
  P.forEach((p, i) => {
    v.set(p, i * 6);
    v.set(nrm(N[i]), i * 6 + 3);
  });
  return { v, i: new Uint32Array(F.flat()) };
};
export const stone = (seed, l) => {
  const R = rng(seed * 77 + 5),
    C = Array.from({ length: 11 }, () => {
      const a = R() * TAU,
        y = R() * 1.7 - 0.7,
        q = Math.sqrt(Math.max(0, 1 - y * y));
      return [[Math.cos(a) * q, y, Math.sin(a) * q], 0.52 + R() * 0.34];
    }),
    { P, F } = ball([4, 2, 1][l]),
    S = [1, 0.72 + R() * 0.2, 0.8 + R() * 0.3];
  return skin(
    P.map(p => {
      let r = 1;
      for (const [n, d] of C) {
        const k = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
        if (k > 0.05) r = Math.min(r, d / k);
      }
      r =
        r * 0.93 +
        0.05 +
        (vn3(p[0] * 2.6 + seed * 9, p[1] * 2.6, p[2] * 2.6) - 0.5) * 0.22 +
        (vn3(p[0] * 7, p[1] * 7 + seed, p[2] * 7) - 0.5) * 0.08;
      return p.map((x, i) => x * r * S[i]);
    }),
    F,
  );
};
// ---------- an arch of rock to fly through. own space: x across the line, y up from the line, z along it. below 0 is inside the
// rock
export const HOLE = [17, 19];
export const archField = (x, y, z, seed = 0) => {
  const w =
      (vn3(x / 21 + seed, y / 21, z / 21) - 0.5) * 13 +
      (vn3(x / 8, y / 8 + seed, z / 8) - 0.5) * 5 +
      (vn3(x / 3.1, y / 3.1, z / 3.1) - 0.5) * 1.5,
    q = y / HOLE[1],
    hole = (Math.hypot(x / HOLE[0], q > 0 ? q : q * 0.18) - 1) * Math.min(...HOLE),
    thick = Math.abs(z) - (9 + 4 * sst(10, 45, Math.abs(x))),
    top = y - (40 + 9 * Math.cos(x / 26) - 0.012 * x * x),
    side = Math.abs(x) - 62;
  const body = Math.max(thick, top, side),
    k = 6,
    h = Math.max(k - Math.abs(body + hole), 0) / k,
    d = Math.max(body, -hole) + h * h * k * 0.25;
  return Math.max(d * 0.8 + w * 0.42 * sst(-2, 9, Math.abs(hole) + 2), -(hole - 1.2));
};
// surface nets
const net = (f, lo, hi, c) => {
  const N = lo.map((a, i) => Math.ceil((hi[i] - a) / c) + 1),
    [nx, ny, nz] = N,
    V = new Float32Array(nx * ny * nz),
    at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[at(i, j, k)] = f(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c);
  const id = new Int32Array(V.length).fill(-1),
    P = [],
    F = [],
    E = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const g = [];
        for (let b = 0; b < 8; b++) g.push(V[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]);
        let n = 0,
          s = [0, 0, 0];
        for (const [a, b] of E)
          if (g[a] < 0 !== g[b] < 0) {
            const t = g[a] / (g[a] - g[b]);
            for (let m = 0; m < 3; m++) s[m] += ((a >> m) & 1) + (((b >> m) & 1) - ((a >> m) & 1)) * t;
            n++;
          }
        if (n) {
          id[at(i, j, k)] = P.length;
          P.push([lo[0] + (i + s[0] / n) * c, lo[1] + (j + s[1] / n) * c, lo[2] + (k + s[2] / n) * c]);
        }
      }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = V[at(i, j, k)] < 0,
          q = (...o) => {
            const v = o.map(x => id[x]);
            a ? F.push([v[0], v[1], v[2]], [v[0], v[2], v[3]]) : F.push([v[0], v[2], v[1]], [v[0], v[3], v[2]]);
          };
        if (a !== V[at(i + 1, j, k)] < 0) q(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k));
        if (a !== V[at(i, j + 1, k)] < 0) q(at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1));
        if (a !== V[at(i, j, k + 1)] < 0) q(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k));
      }
  return skin(P, F);
};
export const arch = seed => net((x, y, z) => archField(x, y, z, seed), [-64, -34, -20], [64, 54, 20], 1.15);
