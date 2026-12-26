// The mountain as a small model that flies along in the headset: the land round the line, the line itself, the player and the
// rival.
import { clamp, mix, sst } from './math.js';
const LONG = 0.5,
  HIGH = 1.12; // the longer side in metres, and how much steeper than the real thing
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)),
  lift3 = (p, o) => [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
// lines: the ways down to show, each {path, finish}. the model is cut so that all of them fit. fine: how many squares along the
// longer side. every corner has a place, a colour and s: how far along the line it belongs, or -1 the land, -2 anything else
export const relief = (L, look, lines = [{ path: L.path, finish: L.finish, spot: L.spot }], fine = 120) => {
  const c = L.c,
    ways = lines.map(({ path, finish, spot }) => ({ spot, ds: path.ds, P: path.P.slice(0, Math.round(finish / path.ds) + 1) })),
    far = (k, f) => f(...ways.flatMap(w => w.P.map(p => p[k]))),
    M = 620;
  let x0 = far(0, Math.min) - M,
    x1 = far(0, Math.max) + M,
    z0 = far(2, Math.min) - M,
    z1 = far(2, Math.max) + M;
  // never much narrower than long, and never over the edge of the map
  const w = x1 - x0,
    d = z1 - z0,
    least = 0.72 * Math.max(w, d),
    e = 30;
  if (w < least) {
    x0 -= (least - w) / 2;
    x1 += (least - w) / 2;
  }
  if (d < least) {
    z0 -= (least - d) / 2;
    z1 += (least - d) / 2;
  }
  x0 = Math.max(e, x0);
  z0 = Math.max(e, z0);
  x1 = Math.min(6144 - e, x1);
  z1 = Math.min(6144 - e, z1);
  const W = x1 - x0,
    D = z1 - z0,
    mx = (x0 + x1) / 2,
    mz = (z0 + z1) / 2,
    k = LONG / Math.max(W, D),
    nx = Math.round(((W * k) / LONG) * fine),
    nz = Math.round(((D * k) / LONG) * fine),
    H = new Float32Array((nx + 1) * (nz + 1));
  let base = 1e9,
    top = -1e9;
  for (let j = 0, o = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++, o++) {
      const h = (H[o] = Math.max(L.h(x0 + (W * i) / nx, z0 + (D * j) / nz), c.water));
      base = Math.min(base, h);
      top = Math.max(top, h);
    }
  const y0 = base - 60,
    at = p => [(clamp(p[0], x0, x1) - mx) * k, (p[1] - y0) * k * HIGH, (clamp(p[2], z0, z1) - mz) * k],
    V = [],
    I = [],
    put = (p, q, s = -2) => {
      V.push([p[0], p[1], p[2], q, s]);
      return V.length - 1;
    };
  // the colour of the land. a real place has its photo for that (in the shader), so only the light is worked out here
  const kind = look.kind,
    rock = kind === 1 ? [0.66, 0.36, 0.22] : [0.56, 0.54, 0.51],
    white = [0.94, 0.96, 1],
    land = (h, up) => {
      if (h <= c.water + 0.4) return [0.24, 0.4, 0.52];
      let q =
        kind === 1
          ? [0.76, 0.52, 0.32]
          : mix3([0.55, 0.5, 0.44], [0.38, 0.5, 0.24], sst(kind === 2 ? 1130 : 2380, kind === 2 ? 830 : 2080, h));
      q = mix3(rock, q, sst(0.52, 0.74, up));
      return look.snow < 9000 ? mix3(q, white, sst(look.snow - 120, look.snow + 200, h) * sst(0.5, 0.66, up)) : q;
    },
    paint = (h, n, lit) => {
      const s = L.sun,
        sun = lit * Math.max(0, n[0] * s[0] + n[1] * s[1] + n[2] * s[2]),
        q = kind === 3 ? [0.62, 0.62, 0.62] : land(h, n[1]),
        sky = 0.4 + 0.6 * n[1],
        back = 0.3 * Math.max(0, 0.7 * n[1] - 0.7 * (n[0] * s[0] + n[2] * s[2]));
      return q.map((v, i) => v * ([0.4, 0.44, 0.52][i] * sky + back + [0.88, 0.81, 0.68][i] * sun));
    };
  // how much of each spot lies in the sun, without hard edges
  const S = new Float32Array(H.length),
    u = W / nx,
    v = D / nz;
  for (let j = 0, o = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++, o++)
      for (const [a, b] of [
        [-0.3, -0.3],
        [0.3, -0.3],
        [-0.3, 0.3],
        [0.3, 0.3],
      ]) {
        const x = x0 + (i + a) * u,
          z = z0 + (j + b) * v;
        if (L.lit([x, L.h(x, z) + 3, z])) S[o] += 0.25;
      }
  const of = (A, i, j) => A[clamp(j, 0, nz) * (nx + 1) + clamp(i, 0, nx)];
  for (let j = 0, o = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++, o++) {
      const x = x0 + (W * i) / nx,
        z = z0 + (D * j) / nz,
        q = (a, b) => of(H, i + a, j + b),
        a = (q(-1, 0) - q(1, 0)) / ((2 * W) / nx),
        b = (q(0, -1) - q(0, 1)) / ((2 * D) / nz),
        l = Math.hypot(a, 1, b);
      let lit = 0;
      for (let f = -1; f < 2; f++) for (let e = -1; e < 2; e++) lit += (of(S, i + e, j + f) * (e ? 1 : 2) * (f ? 1 : 2)) / 16;
      put(at([x, H[o], z]), paint(H[o], [a / l, 1 / l, b / l], lit), -1);
    }
  const id = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) I.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1));
  const ground = I.length;
  // the cut edge: a little earth and rock, then it fades away
  const side = (n, f) => {
    let a = null;
    for (let i = 0; i <= n; i++) {
      const p = V[f(i)],
        o = [
          [0, [0.36, 0.31, 0.26, 1]],
          [0.01, [0.27, 0.24, 0.22, 1]],
          [0.06, [0.12, 0.12, 0.13, 0]],
        ].map(([d, q]) => put([p[0], p[1] - d, p[2]], q));
      if (a) for (let k = 0; k < 2; k++) I.push(a[k], a[k + 1], o[k], o[k], a[k + 1], o[k + 1]);
      a = o;
    }
  };
  side(nx, i => id(i, 0));
  side(nx, i => id(i, nz));
  side(nz, j => id(0, j));
  side(nz, j => id(nx, j));
  const edge = I.length;
  // each line: a thin rope of four sides on a wider dark one, so that it shows on snow and on rock. they lie one after the other:
  // line k from parts[k][0] to parts[k][1]
  const parts = [];
  for (const { ds, P, spot } of ways) {
    const from = I.length,
      fin = P.length - 1;
    for (const [R, down, q, mine] of [
      [0.0036, 0.003, [0.05, 0.06, 0.09]],
      [0.002, 0, [1, 1, 1], 1],
    ]) {
      let was = null;
      for (let i = 0; i <= fin; i += 2) {
        const p = at(P[i]),
          a = at(P[Math.max(0, i - 2)]),
          b = at(P[Math.min(fin, i + 2)]),
          l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1,
          r = [(-(b[2] - a[2]) / l) * R, 0, ((b[0] - a[0]) / l) * R],
          ring = [r, [0, R, 0], [-r[0], 0, -r[2]], [0, -R, 0]].map(o =>
            put(lift3(p, [o[0], o[1] - down, o[2]]), q, mine ? i * ds : -2),
          );
        if (was)
          for (let e = 0; e < 4; e++) {
            const t = (e + 1) % 4;
            I.push(was[e], ring[e], was[t], was[t], ring[e], ring[t]);
          }
        was = ring;
      }
    }
    // with a flag at the finish, to be seen from all sides
    const p = at(P[fin]),
      f = 0.034,
      a = 0.001,
      box = (x, y, w, h, q, z = 0) => {
        const o = [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ].map(v => put(lift3(p, z ? [0, v[1], v[0]] : [v[0], v[1], 0]), q));
        I.push(o[0], o[1], o[2], o[0], o[2], o[3]);
      };
    for (const z of [0, 1]) {
      box(-a, 0, 2 * a, f, [1, 0.97, 0.9], z);
      box(a, f * 0.52, 0.017, f * 0.48, [1, 0.77, 0.42], z);
    }
    if (spot) {
      const o = at([spot[0], L.h(spot[0], spot[2]), spot[2]]),
        n = 16;
      for (const [r0, r1, y, q] of [
        [0.0052, 0.0128, 0.0022, [0.05, 0.06, 0.09]],
        [0.0066, 0.0112, 0.003, [1, 0.45, 0.14]],
      ]) {
        let was = null;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * 6.2832,
            e = [r0, r1].map(r => put([o[0] + Math.cos(a) * r, o[1] + y, o[2] + Math.sin(a) * r], q));
          if (was) I.push(was[0], was[1], e[0], e[0], was[1], e[1]);
          was = e;
        }
      }
    }
    parts.push([from, I.length]);
  }
  const flag = I.length;
  // the head of an arrow, one metre long, that points north
  const arrow = [
    [[0, 0.1, -0.62], 1],
    [[0.42, 0, 0.38], 0.62],
    [[0, 0.26, 0.14], 1],
    [[-0.42, 0, 0.38], 0.8],
    [[0, -0.12, 0.16], 0.4],
  ].map(([p, g]) => put(p, [g, g, g]));
  for (const t of [
    [0, 2, 1],
    [0, 3, 2],
    [0, 1, 4],
    [0, 4, 3],
    [2, 3, 4],
    [2, 4, 1],
  ])
    I.push(...t.map(i => arrow[i]));
  const b = new ArrayBuffer(V.length * 20),
    F = new Float32Array(b),
    U = new Uint8Array(b);
  V.forEach(([x, y, z, q, s], i) => {
    F[i * 5] = x;
    F[i * 5 + 1] = y;
    F[i * 5 + 2] = z;
    F[i * 5 + 4] = s;
    for (let j = 0; j < 3; j++) U[i * 20 + 12 + j] = clamp(q[j], 0, 1) * 255;
    U[i * 20 + 15] = (q[3] ?? 1) * 255;
  });
  return {
    v: F,
    i: new Uint32Array(I),
    ground,
    edge,
    parts,
    flag,
    all: I.length,
    at,
    from: [mx, mz, 1 / k],
    mid: (top - y0) * k * HIGH * 0.5,
    size: [W * k, (top - y0) * k * HIGH, D * k],
  };
};
