// Makes the pilot: every part of him is sculpted out of distance fields, the suit is then put under pressure like real cloth
// until it creases, and all of it becomes one mesh with bone weights.
// node build/pilot.mjs writes assets/pilot.bin (three levels of detail), pilot_lite.bin (for a headset on its own) and
// pilot.json. Needs one package: npm install meshoptimizer
// Rest pose: lying flat in the air, x right, y up out of the back, z toward the feet. The seams have the same formulas in
// src/wgsl.js and src/glsl.js (PILOT).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { clamp, mix, sst, nrm, dot, cross, sub } from '../src/math.js';
import { vn3 } from '../src/noise.js';
export const J = {
  pelvis: [0, 0, 0.1],
  chest: [0, 0.02, -0.36],
  neck: [0, 0.045, -0.58],
  head: [0, 0.085, -0.76],
  sh: [0.185, 0.025, -0.455],
  el: [0.475, 0.005, -0.365],
  wr: [0.735, -0.01, -0.235],
  tip: [0.88, -0.02, -0.15],
  hip: [0.1, 0, 0.13],
  kn: [0.235, 0.0, 0.54],
  an: [0.355, 0.02, 0.95],
  toe: [0.4, -0.015, 1.17],
};
const { hypot, abs, max, min, sqrt, sin, cos, exp, PI, round, floor } = Math;
const smin = (a, b, k) => {
    const h = max(k - abs(a - b), 0) / k;
    return min(a, b) - h * h * k * 0.25;
  },
  smax = (a, b, k) => -smin(-a, -b, k);
const seg = (p, a, b, ra, rb = ra) => {
  const bx = b[0] - a[0],
    by = b[1] - a[1],
    bz = b[2] - a[2],
    px = p[0] - a[0],
    py = p[1] - a[1],
    pz = p[2] - a[2],
    t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return hypot(px - bx * t, py - by * t, pz - bz * t) - mix(ra, rb, t);
};
const ell = (p, c, r) => {
  const x = (p[0] - c[0]) / r[0],
    y = (p[1] - c[1]) / r[1],
    z = (p[2] - c[2]) / r[2],
    k = hypot(x, y, z),
    g = hypot(x / r[0], y / r[1], z / r[2]);
  return g < 1e-6 ? -min(...r) : (k * (k - 1)) / g;
};
const box = (x, y, z, h, r) => {
  x = abs(x) - h[0] + r;
  y = abs(y) - h[1] + r;
  z = abs(z) - h[2] + r;
  return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r;
};
const poly = (x, y, V) => {
  let d = 1e9,
    s = 1;
  for (let i = 0, j = V.length - 1; i < V.length; j = i++) {
    const ex = V[j][0] - V[i][0],
      ey = V[j][1] - V[i][1],
      wx = x - V[i][0],
      wy = y - V[i][1],
      t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9), 0, 1);
    d = min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    const a = y >= V[i][1],
      b = y < V[j][1],
      c = ex * wy > ey * wx;
    if ((a && b && c) || (!a && !b && !c)) s = -s;
  }
  return s * sqrt(d);
};
const curve = (P, x) => {
  let i = 0;
  while (i < P.length - 2 && P[i + 1][0] < x) i++;
  const a = P[i],
    b = P[i + 1],
    t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
  return mix(a[1], b[1], t);
};
// ---------- the cut of the suit, seen from above
const LE = [
  [0, -0.535],
  [0.1, -0.54],
  [0.17, -0.53],
  [0.25, -0.508],
  [0.36, -0.472],
  [0.475, -0.428],
  [0.6, -0.362],
  [0.7, -0.302],
  [0.77, -0.255],
  [0.805, -0.225],
];
const TE = [
  [0.372, 0.875],
  [0.414, 0.755],
  [0.47, 0.615],
  [0.54, 0.455],
  [0.612, 0.3],
  [0.682, 0.145],
  [0.752, 0.0],
  [0.8, -0.105],
];
const LT = [
  [0, 0.985],
  [0.08, 0.988],
  [0.16, 0.998],
  [0.25, 1.014],
  [0.33, 1.034],
  [0.385, 1.047],
];
export const ribA = (X, z) => (X + 0.05 * z - 0.25) / 0.085,
  legX = z => 0.062 + 0.309 * z,
  ribL = (X, z) => X / legX(z) / 0.4 + 0.5; // whole numbers are seams
const dip = u => {
  const f = u - floor(u);
  return sin(PI * f);
};
const dense = (P, f) => {
  const o = [];
  for (let i = 0; i < P.length - 1; i++)
    for (let k = 0; k < 12; k++) {
      const t = k / 12;
      o.push(f([mix(P[i][0], P[i + 1][0], t), mix(P[i][1], P[i + 1][1], t)]));
    }
  o.push(f(P.at(-1)));
  return o;
};
const ARM = [
  ...dense(LE, p => p),
  ...dense(TE, p => [
    p[0] - 0.0065 * dip(ribA(p[0], p[1])) * sst(-0.09, 0, p[1]),
    p[1] - 0.003 * dip(ribA(p[0], p[1])),
  ]).reverse(),
  [0.3, 0.8],
  [0.1, 0.3],
  [0, 0.1],
];
const LEG = [
  [-0.08, 0.12],
  [0.1, 0.16],
  [0.22, 0.5],
  [0.34, 0.9],
  ...dense(LT, p => [p[0], p[1] - 0.008 * dip(ribL(p[0], p[1]))]).reverse(),
  [-0.08, 0.988],
];
const flat = V => {
  const h = 0.003,
    x0 = -0.12,
    z0 = -0.72,
    nx = 390,
    nz = 690,
    D = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) D[j * nx + i] = poly(x0 + i * h, z0 + j * h, V);
  return (x, z) => {
    const u = clamp((x - x0) / h, 0, nx - 1.001),
      v = clamp((z - z0) / h, 0, nz - 1.001),
      i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      o = j * nx + i;
    return mix(mix(D[o], D[o + 1], a), mix(D[o + nx], D[o + nx + 1], a), b);
  };
};
const dArm = flat(ARM),
  dLeg = flat(LEG);
// thickness of a wing profile along its chord, 1 at the thickest
const foil = c => {
  c = clamp(c, 0, 1);
  return 10 * (0.2969 * sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c);
};
const cell = u => {
  const f = 2 * (u - floor(u)) - 1;
  return sqrt(max(0, 1 - f * f));
};
// ---------- the body
const torso = q =>
  smin(
    smin(ell(q, [0, 0.018, -0.35], [0.178, 0.112, 0.215]), ell(q, [0, 0.004, -0.08], [0.145, 0.092, 0.2]), 0.1),
    smin(
      smin(ell(q, [0.05, 0.022, 0.105], [0.112, 0.092, 0.145]), ell(q, [0, -0.004, 0.06], [0.158, 0.092, 0.15]), 0.09),
      ell(q, [0.115, 0.032, -0.43], [0.105, 0.085, 0.1]),
      0.07,
    ),
    0.08,
  );
const neck = q => seg(q, [0, 0.045, -0.5], [0, 0.062, -0.66], 0.066, 0.058);
const armS = q =>
  smin(
    smin(seg(q, J.sh, J.el, 0.062, 0.05), ell(q, [0.205, 0.03, -0.448], [0.082, 0.07, 0.07]), 0.04),
    smin(seg(q, J.el, [0.6, -0.003, -0.302], 0.049, 0.047), seg(q, [0.6, -0.003, -0.302], J.wr, 0.046, 0.036), 0.03),
    0.03,
  );
const legS = q =>
  smin(
    smin(seg(q, J.hip, J.kn, 0.09, 0.062), ell(q, [0.165, 0.012, 0.33], [0.082, 0.082, 0.17]), 0.05),
    smin(seg(q, J.kn, J.an, 0.058, 0.043), ell(q, [0.285, 0.034, 0.7], [0.056, 0.055, 0.135]), 0.05),
    0.04,
  );
const wingA = q => {
  const X = q[0],
    z = q[2],
    d = dArm(X, z),
    a = curve(LE, X),
    b = X > 0.372 ? curve(TE, X) : 0.92,
    L = max(b - a, 0.04),
    c = (z - a) / L,
    u = ribA(X, z),
    inn = sst(0.02, 0.075, z - a),
    bulge = mix(1, 0.76 + 0.24 * cell(u), inn),
    t = 0.0042 + min(0.06, 0.058 * L ** 0.9) * foil(c) * bulge,
    yc = 0.006 + 0.02 * sin(PI * clamp(c * 1.15, 0, 1)) * min(1, L / 0.7);
  const v = (abs(q[1] - yc) - t) * 0.88;
  return max(d, v) > 0 ? hypot(max(d, 0), max(v, 0)) : max(d, v);
};
const wingL = q => {
  const X = q[0],
    z = q[2],
    d = dLeg(X, z),
    b = curve(LT, X),
    c = clamp((z - 0.1) / (b - 0.1), 0, 1),
    t = 0.0042 + 0.043 * foil(mix(0.12, 1, c)) * (0.74 + 0.26 * cell(ribL(X, z))),
    yc = 0.004 + 0.01 * sst(0.5, 1, c),
    v = (abs(q[1] - yc) - t) * 0.88;
  return max(d, v) > 0 ? hypot(max(d, 0), max(v, 0)) : max(d, v);
};
// air comes in through mouths under the front edge
export const MOUTH = [
  [0.376, -0.385, 0.032, 0.019],
  [0.461, -0.352, 0.032, 0.019],
  [0.546, -0.307, 0.03, 0.017],
  [0.052, 0.262, 0.036, 0.024],
];
const mouths = q => {
  let d = 1;
  for (const [x, z, a, b] of MOUTH) d = min(d, ell(q, [x, -0.075, z], [a, 0.05, b]));
  return d;
};
const suitF = p => {
  const q = [abs(p[0]), p[1], p[2]];
  let d = smin(smin(torso(q), neck(q), 0.045), armS(q), 0.045);
  d = smin(d, wingA(q), 0.03);
  d = smin(d, smin(legS(q), wingL(q), 0.014), 0.024);
  d = smin(d, abs(hypot(hypot(q[0], q[1] - 0.055) - 0.068, q[2] + 0.575) - 0.0) - 0.013, 0.012); // collar
  d = smin(d, seg(q, [0.3515, 0.0185, 0.935], [0.3575, 0.0205, 0.957], 0.0515, 0.0505), 0.008); // cuff at the ankle
  if (p[1] < 0.02) d = smax(d, -smax(mouths(q), -(q[1] + 0.2), 0.01) * 0.6, 0.006);
  return d;
};
// ---------- what he wears and carries
// webbing lies on the body: a shell round it, cut to a ribbon
const body = q => smin(torso(q), smin(neck(q), armS(q), 0.045), 0.045);
const strapF = p => {
  const q = [abs(p[0]), p[1], p[2]],
    d = abs(body(q) - 0.0125) - 0.0036,
    z = q[2],
    front = q[1] < 0.03,
    xc = 0.089 + 0.029 * sst(-0.42, -0.06, z) * sst(0.05, 0.0, q[1]);
  let r = smax(d, abs(q[0] - xc) - 0.0215, 0.003);
  r = smax(r, front ? z + 0.055 : z + 0.4, 0.004);
  let b = smax(abs(body(q) - 0.014) - 0.003, abs(z + 0.335) - 0.0125, 0.003);
  b = smax(b, q[0] - 0.1, 0.003);
  b = smax(b, q[1] + 0.02, 0.004);
  const buckle = smax(abs(body(q) - 0.0175) - 0.0042, box(q[0] - 0.088, 0, z + 0.335, [0.026, 1, 0.02], 0.006), 0.003);
  return min(r, b, q[1] < 0 ? buckle : 1);
};
const packF = p => {
  const X = abs(p[0]),
    z = p[2],
    y = p[1],
    k = clamp((z + 0.5) / 0.53, 0, 1),
    w = mix(0.128, 0.098, k),
    top = 0.186 + 0.02 * sin(PI * clamp((z + 0.52) / 0.56, 0, 1)) - 0.03 * sst(-0.36, -0.5, z) - 0.0 * k;
  const mid = (top + 0.075) / 2,
    h = (top - 0.075) / 2;
  let d = box(X, y - mid, z + 0.235, [w, h, 0.262], 0.03);
  d = smax(d, (y - top - 0.004 + X * X * 1.25) * 0.96, 0.016);
  // the flap over the pin, tucked in with its tongue, and the two side flaps that meet under it
  const lid = max(
      poly(X, z, [
        [-0.2, -0.5],
        [0.106, -0.5],
        [0.1, -0.27],
        [0.05, -0.165],
        [0.04, -0.075],
        [0.03, -0.066],
        [-0.2, -0.066],
      ]),
    ),
    up = y - (top - X * X * 1.25);
  d = smin(d, smax(smax(lid, up - 0.0072, 0.004), -(up + 0.02), 0.004), 0.0025);
  if (lid > 0.004) d = smax(d, -max(abs(X - 0.0008) - 0.0016, -(up + 0.005)), 0.002);
  d = smax(d, -max(abs(z - 0.0 - 0.055 * X) - 0.0015, -(up + 0.005)), 0.002);
  // stiff yoke to the shoulders
  d = smin(d, smax(abs(body([X, y, z]) - 0.012) - 0.009, box(X - 0.075, 0, z + 0.475, [0.046, 1, 0.075], 0.03), 0.01), 0.012);
  return d;
};
// the pocket under the pack with the little parachute in it, and its handle
const pocketF = p => box(p[0], p[1] - 0.128, p[2] - 0.045, [0.08, 0.026, 0.034], 0.022);
const handleF = p =>
  min(
    seg(p, [0.052, 0.16, 0.052], [0.108, 0.156, 0.052], 0.0095, 0.0095),
    box(p[0] - 0.078, p[1] - 0.152, p[2] - 0.035, [0.01, 0.0035, 0.02], 0.003),
  );
// helmet: shell, chin guard, a mouth for the visor, ribs that lead the air away
const HC = [0, 0.1, -0.765];
const shellF = q => {
  let d = ell(q, HC, [0.121, 0.134, 0.152]);
  d = smin(d, ell(q, [0, 0.012, -0.832], [0.09, 0.066, 0.096]), 0.07);
  d = smax(d, -(q[1] + 0.052 + 0.1 * (q[2] + 0.7)), 0.012);
  return d;
};
const slot = q => {
  const a = Math.atan2(q[0], -(q[2] + 0.745)),
    y = q[1] - 0.102 - 0.006 * cos(a * 2);
  return box(a * 0.125, y, 0, [0.15, 0.0475 - 0.01 * sst(0.5, 1.25, a), 1], 0.036);
};
const helmF = p => {
  const q = [abs(p[0]), p[1], p[2]];
  let d = shellF(q);
  const s = q[2] < -0.74 ? slot(q) : 1;
  d = smin(d, smax(d - 0.0035, abs(s) - 0.004, 0.003), 0.002);
  d = smax(d, -smax(s + 0.0015, -(d + 0.013), 0.002), 0.002); // the cut-out, 12 mm deep, with a raised rim
  const r = smax(abs(q[0] - 0.043 - 0.02 * (q[2] + 0.75)) - 0.01, -(q[1] - 0.1), 0.01);
  d = smin(d, smax(d - 0.0065 * sst(-0.9, -0.74, q[2]), r, 0.012), 0.01); // two ribs over the crown
  for (const [x, w] of [
    [0.08, 0.013],
    [0.018, 0.011],
  ]) {
    const v = box(q[0] - x, (q[1] - 0.135) * 0.9, 0, [w, 0.0065, 1], 0.004);
    if (q[2] > -0.72) d = smax(d, -smax(v, -(d + 0.01), 0.002), 0.002);
  }
  // breathing holes in the chin guard
  d = smax(d, -smax(box(q[0] - 0.03, q[1] - 0.012, 0, [0.014, 0.006, 1], 0.004), q[2] > -0.86 ? 1 : -(d + 0.01), 0.002), 0.002);
  return min(d, smax(abs(shellF(q) - 0.004) - 0.0045, hypot(q[1] - 0.106, q[2] + 0.752) - 0.021, 0.003));
};
const visorF = p => {
  const q = [abs(p[0]), p[1], p[2]];
  return q[2] > -0.735 ? 0.1 : smax(shellF(q) + 0.0035, slot(q) - 0.006, 0.004);
};
const camF = p => {
  const x = p[0],
    y = p[1] - 0.259,
    z = p[2] + 0.792;
  let d = box(x, y, z, [0.0205, 0.015, 0.0118], 0.0035);
  d = smin(d, box(x + 0.0085, y - 0.0015, z + 0.0125, [0.0095, 0.0095, 0.0035], 0.0025), 0.0015);
  d = min(
    d,
    box(x, y + 0.0165, z, [0.009, 0.005, 0.0085], 0.002),
    smax(abs(shellF([abs(x), p[1], p[2]]) - 0.0065) - 0.006, hypot(x, z) - 0.021, 0.003),
  );
  return d;
};
const lensF = p => smax(hypot(p[0] + 0.0085, p[1] - 0.2605) - 0.0068, abs(p[2] + 0.8075) - 0.0022, 0.001);
// a hand closed round the grip at the tip of the wing. f outward along the arm, a along the grip
const F = nrm(sub(J.wr, J.el)),
  A = nrm([-F[2], 0, F[0]]),
  U = cross(A, F),
  Q = [J.wr[0] + F[0] * 0.088, -0.024, J.wr[2] + F[2] * 0.088],
  hand = (f, y, a) => [
    Q[0] + F[0] * f + U[0] * y + A[0] * a,
    Q[1] + F[1] * f + U[1] * y + A[1] * a,
    Q[2] + F[2] * f + U[2] * y + A[2] * a,
  ];
const FG = [0, 1, 2, 3].map(i => {
  const a = -0.031 + i * 0.0205,
    l = [0.94, 1.04, 1, 0.86][i],
    r = [0.0108, 0.0112, 0.0108, 0.0098][i];
  return [
    [-0.016, 0.031, a * 0.94],
    [0.0235 * l, 0.0255, a],
    [0.0345 * l, -0.004, a],
    [0.0195 * l, -0.0265, a],
    [-0.001, -0.0265, a],
  ]
    .map(q => hand(...q))
    .concat([r]);
});
const TH = [
    [-0.058, 0.004, -0.03],
    [-0.03, -0.013, -0.046],
    [0.004, -0.024, -0.047],
    [0.028, -0.017, -0.04],
  ].map(q => hand(...q)),
  P0 = hand(-0.08, 0.004, 0),
  P1 = hand(-0.036, 0.014, -0.018),
  P2 = hand(-0.036, 0.012, 0.02);
const gloveF = p => {
  const q = [abs(p[0]), p[1], p[2]];
  if (hypot(q[0] - Q[0], q[1] - Q[1], q[2] - Q[2]) > 0.2) return 0.1;
  let d = smin(seg(q, P0, P1, 0.031, 0.024), seg(q, P0, P2, 0.031, 0.023), 0.02);
  d = smin(d, seg(q, hand(-0.03, 0.021, -0.026), hand(-0.03, 0.019, 0.028), 0.0165, 0.015), 0.018);
  let g = 1;
  for (const f of FG) {
    const r = f[5];
    let e = smin(seg(q, f[0], f[1], r * 1.12, r * 1.06), seg(q, f[1], f[2], r * 1.06, r), 0.006);
    e = smin(e, seg(q, f[2], f[3], r, r * 0.95), 0.006);
    e = smin(e, seg(q, f[3], f[4], r * 0.95, r * 0.86), 0.005);
    g = smin(g, e, 0.0045);
  }
  d = smin(d, g, 0.012);
  d = smin(
    d,
    smin(
      seg(q, TH[0], TH[1], 0.015, 0.0135),
      smin(seg(q, TH[1], TH[2], 0.013, 0.0118), seg(q, TH[2], TH[3], 0.0118, 0.0098), 0.006),
      0.008,
    ),
    0.012,
  );
  // cuff with its strap, and a stiff pad over the knuckles
  const w = (q[0] - J.wr[0]) * F[0] + (q[1] - J.wr[1]) * F[1] + (q[2] - J.wr[2]) * F[2],
    r = hypot(...[0, 1, 2].map(i => q[i] - J.wr[i] - F[i] * w));
  d = smin(d, smax(abs(r - 0.037) - 0.0042, abs(w + 0.012) - 0.03, 0.004), 0.006);
  d = smin(d, smax(abs(r - 0.0405) - 0.0034, abs(w - 0.004) - 0.0095, 0.002), 0.002);
  return smin(d, smax(d - 0.0032, seg(q, hand(-0.012, 0.036, -0.03), hand(-0.012, 0.034, 0.03), 0.015), 0.004), 0.002);
};
const gripF = p => {
  const q = [abs(p[0]), p[1], p[2]];
  return min(
    seg(q, hand(-0.002, -0.002, -0.066), hand(-0.014, 0.022, 0.07), 0.015, 0.011),
    seg(q, hand(-0.002, -0.002, -0.07), hand(-0.002, -0.002, -0.066), 0.0165),
  );
};
// a shoe. e along the foot, s out of the sole
const fe = nrm([0.1, -0.62, 0.76]),
  fs_ = nrm(
    sub(
      [0, 1, 0],
      fe.map(v => v * fe[1]),
    ),
  ),
  fx = cross(fs_, fe),
  shoe = q => {
    const d = sub(q, J.an);
    return [dot(d, fx) * 1.08, dot(d, fs_) * 1.08, dot(d, fe) * 1.08];
  };
const outline = (x, e, g = 0) => {
  x -= 0.006 * sst(0, 0.15, e);
  return smin(
    smin(hypot(x, e + 0.026) - 0.0345 - g, seg([x, 0, e], [0, 0, -0.02], [0.001, 0, 0.12], 0.031 + g, 0.04 + g), 0.03),
    smin(hypot(x + 0.001, e - 0.128) - 0.0455 - g, hypot(x - 0.002, e - 0.17) - 0.036 - g, 0.03),
    0.03,
  );
};
const soleF = p => {
  const [x, s, e] = shoe([abs(p[0]), p[1], p[2]]),
    o = outline(x, e, 0.0035),
    lift = 0.01 * sst(0.13, 0.215, e),
    y = s - 0.078 + lift;
  let d = smax(o, abs(y) - 0.0125, 0.005);
  // tread: bars across, a groove along, a cut before the heel
  let v = abs((((e + abs(x) * 0.35 + 0.5) / 0.0185) % 1) - 0.5) * 0.0185 - 0.0026;
  v = min(v, abs(x) - 0.0026, abs(e - 0.034) - 0.0055);
  d = smax(d, -smax(v, -(y - 0.007), 0.0015), 0.0015);
  return d;
};
const shoeF = p => {
  const q = [abs(p[0]), p[1], p[2]],
    [x, s, e] = shoe(q);
  let d = smin(
    seg([x, s, e], [0, -0.012, -0.004], [0, 0.045, -0.014], 0.048, 0.04),
    smin(
      seg([x, s, e], [0, 0.012, 0.02], [0.002, 0.05, 0.11], 0.0455, 0.04),
      seg([x, s, e], [0.002, 0.05, 0.11], [0.003, 0.056, 0.17], 0.04, 0.029),
      0.02,
    ),
    0.03,
  );
  d = smax(d, s - 0.07, 0.008);
  d = smax(d, outline(x, e, 0.004), 0.01);
  // cap over the toes, strap over the instep
  d = smin(d, smax(d - 0.0028, -(e - 0.135), 0.003), 0.002);
  return smin(d, smax(d - 0.004, abs(e - 0.052 + s * 0.25) - 0.0125, 0.002), 0.0015);
};
// ---------- hard parts that only some suits have. a wing on two struts under the chest, its ends turned up
const blade = (z, v, a, c, t) => {
  const k = (z - a) / c,
    h = t * c * foil(k) + 0.0011;
  return max(abs(v) - h, a - z, z - a - c);
};
const foilF = p => {
  const X = abs(p[0]),
    z = p[2],
    y = p[1] + 0.236 - 0.045 * (X / 1.16) ** 2,
    r = 0.075,
    e = 1.13;
  let u = X,
    v = y;
  if (X > e) {
    const dx = X - e,
      dy = r - y;
    if (dy > 0) {
      const a = Math.atan2(dx, dy);
      u = e + r * a;
      v = r - hypot(dx, dy);
    } else {
      u = e + (r * PI) / 2 + y - r;
      v = r - dx;
    }
  }
  const k = u / 1.42,
    c = u < e ? mix(0.305, 0.17, k / 0.796) : mix(0.17, 0.062, clamp((u - e) / 0.29, 0, 1)),
    a = -0.3 + 0.15 * k ** 1.5 + max(0, u - e) * 0.42;
  let d = max(blade(z, v, a, c, 0.062), u - 1.42);
  // struts, each with a foot on the straps of the pack
  const sy = clamp((p[1] + 0.236) / 0.15, 0, 1),
    b = max(blade(z, X - 0.09, mix(-0.262, -0.292, sy), mix(0.135, 0.165, sy), 0.075), p[1] + 0.08, -0.24 - p[1]);
  d = smin(d, b, 0.022);
  return min(d, box(X - 0.09, p[1] + 0.094, z + 0.215, [0.019, 0.011, 0.105], 0.009));
};
// a small wing before each forearm, with a plate at its end, and a fin on each calf
const E0 = [0.612, -0.004, -0.298],
  slatF = p => {
    const q = [abs(p[0]) - E0[0], p[1] - E0[1], p[2] - E0[2]],
      o = (q[0] * F[0] + q[2] * F[2]) / hypot(F[0], F[2]),
      g = q[0] * A[0] + q[2] * A[2],
      y = q[1] - 0.03,
      hs = 0.15,
      c = mix(0.098, 0.07, clamp((o + hs) / hs / 2, 0, 1)),
      a = -0.205 + 0.03 * (o + hs);
    let d = max(blade(g, y - 0.1 * o * o, a, c, 0.075), abs(o) - hs);
    const pc = 0.118,
      pa = -0.205 + 0.03 * hs * 2 - 0.02 + abs(y - 0.008) * 0.55;
    d = min(d, max(blade(g, o - hs, pa, max(0.02, pc - abs(y - 0.008) * 0.9), 0.045), abs(y - 0.008) - 0.062));
    for (const x of [-0.08, 0.07])
      d = min(d, max(blade(g, o - x, -0.165, 0.15, 0.04), abs(y + 0.014 + (g + 0.1) * 0.12) - 0.022));
    const w = hypot(q[1] + 0.002, g);
    return min(d, max(abs(w - 0.0545) - 0.003, abs(abs(o + 0.005) - 0.075) - 0.012));
  };
const calfF = p => {
  const X = abs(p[0]),
    y = p[1],
    z = p[2],
    k = clamp((y - 0.05) / 0.235, 0, 1),
    xc = 0.318 + 0.05 * (z - 0.83),
    c = mix(0.205, 0.085, k ** 0.8),
    a = 0.725 + 0.17 * k ** 1.25;
  const d = max(blade(z, X - xc - 0.045 * k * k, a, c, 0.05), 0.045 - y, y - 0.285 + 0.25 * max(0, 0.1 - (z - a)));
  const s = (z - 0.54) / 0.41,
    r = hypot(X - mix(0.235, 0.355, s), y - 0.02 * s);
  return min(d, max(abs(r - mix(0.066, 0.0535, s)) - 0.003, min(abs(z - 0.775), abs(z - 0.895)) - 0.013));
};
// a tail that lets the air leave the helmet in peace
const tailF = p => {
  const q = [abs(p[0]), p[1], p[2]],
    t = clamp((q[2] + 0.72) / 0.285, 0, 1),
    c = hypot(q[0] / mix(1, 0.62, t), (q[1] - mix(0.118, 0.196, t)) / mix(1, 0.9, t)) - mix(0.112, 0.012, t ** 0.85);
  const d = smin(shellF(q) + 0.004, max(c * 0.7, q[2] + 0.435), 0.05);
  const cr = max(abs(q[0]) - 0.0035 * (1 - t * 0.5) - 0.001, -(q[2] + 0.74), q[1] - mix(0.236, 0.222, t));
  return max(smin(d, max(cr, c * 0.7 - 0.03, q[2] + 0.44), 0.012), -(q[2] + 0.715), -(q[1] - 0.085 - 0.1 * t));
};
// k: 0 suit 1 pack 2 webbing 3 helmet 4 visor 5 black plastic 6 glove 7 shoe 8 handle 9 sole 10 grip 11 lens 12 carbon. x: only
// on suits that have this part, and the bone it sits on. h: size of the grid. n: triangles near, middle, far, headset
const PARTS = [
  {
    k: 0,
    f: suitF,
    h: 0.0045,
    b: [
      [-0.9, -0.16, -0.68],
      [0.9, 0.24, 1.09],
    ],
    n: [150000, 26000, 5000, 4100],
  },
  {
    k: 1,
    f: p => min(packF(p), pocketF(p)),
    h: 0.003,
    b: [
      [-0.16, 0.0, -0.58],
      [0.16, 0.24, 0.1],
    ],
    n: [20000, 3600, 700, 800],
  },
  {
    k: 2,
    f: strapF,
    h: 0.0024,
    b: [
      [-0.18, -0.14, -0.6],
      [0.18, 0.17, -0.03],
    ],
    n: [8000, 1600, 260, 340],
  },
  {
    k: 3,
    f: helmF,
    h: 0.0026,
    b: [
      [-0.145, -0.1, -0.96],
      [0.145, 0.26, -0.59],
    ],
    n: [20000, 3400, 520, 860],
  },
  {
    k: 4,
    f: visorF,
    h: 0.003,
    b: [
      [-0.145, 0.02, -0.96],
      [0.145, 0.18, -0.72],
    ],
    n: [4000, 900, 140, 200],
  },
  {
    k: 5,
    f: camF,
    h: 0.001,
    b: [
      [-0.028, 0.215, -0.822],
      [0.028, 0.28, -0.768],
    ],
    n: [3600, 700, 100, 150],
  },
  {
    k: 11,
    f: lensF,
    h: 0.0007,
    b: [
      [-0.018, 0.2515, -0.812],
      [0.0, 0.2695, -0.803],
    ],
    n: [500, 120, 30, 30],
  },
  {
    k: 6,
    f: gloveF,
    h: 0.0022,
    b: [
      [0.67, -0.075, -0.3],
      [0.9, 0.055, -0.09],
    ],
    n: [9000, 1700, 240, 520],
    two: 1,
  },
  {
    k: 10,
    f: gripF,
    h: 0.0022,
    b: [
      [0.72, -0.05, -0.3],
      [0.86, 0.01, -0.06],
    ],
    n: [1200, 300, 60, 90],
    two: 1,
  },
  {
    k: 7,
    f: shoeF,
    h: 0.0026,
    b: [
      [0.27, -0.18, 0.86],
      [0.48, 0.14, 1.18],
    ],
    n: [6000, 1200, 200, 280],
    two: 1,
  },
  {
    k: 9,
    f: soleF,
    h: 0.0016,
    b: [
      [0.27, -0.14, 0.88],
      [0.48, 0.16, 1.2],
    ],
    n: [12000, 1800, 200, 300],
    two: 1,
  },
  {
    k: 8,
    f: handleF,
    h: 0.002,
    b: [
      [0.03, 0.13, 0.0],
      [0.13, 0.18, 0.075],
    ],
    n: [900, 240, 60, 70],
  },
];
const MORE = [
  {
    k: 12,
    x: 'foil',
    bone: 1,
    f: foilF,
    h: 0.0036,
    b: [
      [-1.26, -0.3, -0.36],
      [1.26, 0.12, 0.12],
    ],
    n: [9000, 900, 0, 620],
  },
  {
    k: 12,
    x: 'fins',
    id: 'fa',
    bone: 4,
    f: slatF,
    h: 0.0026,
    b: [
      [0.4, -0.1, -0.6],
      [0.86, 0.13, -0.12],
    ],
    n: [4200, 420, 0, 260],
    two: 1,
  },
  {
    k: 12,
    x: 'fins',
    id: 'fl',
    bone: 6,
    f: calfF,
    h: 0.0026,
    b: [
      [0.2, -0.09, 0.68],
      [0.46, 0.31, 1.06],
    ],
    n: [2600, 300, 0, 170],
    two: 1,
  },
  {
    k: 3,
    x: 'tail',
    bone: 2,
    f: tailF,
    h: 0.003,
    b: [
      [-0.145, 0.0, -0.76],
      [0.145, 0.27, -0.41],
    ],
    n: [3600, 420, 0, 260],
  },
];
export const EXTRA = ['foil', 'fins', 'tail'];
export const field = p => {
  let d = 1;
  for (const P of PARTS) d = min(d, P.f(p));
  return d;
};
// ---------- weights. bones: 0 pelvis 1 chest 2 head 3 arm 4 forearm 5 thigh 6 shin (right), 7..10 the same on the left
const seg3 = (p, a, b) => max(seg(p, a, b, 0), 0.0);
const weights = (p, k, bone) => {
  const L = p[0] < 0,
    q = [abs(p[0]), p[1], p[2]],
    w = new Array(11).fill(0),
    o = L ? 4 : 0;
  if (bone) {
    w[bone + (bone > 2 ? o : 0)] = 1;
    return w;
  }
  const f = (d, r) => 1 / (max(d - r, 0) + 0.022) ** 3.2;
  if (k === 3 || k === 4 || k === 5 || k === 11) {
    w[2] = 1;
    return w;
  }
  if (k === 1 || k === 8) {
    w[1] = 1;
    return w;
  }
  if (k === 6 || k === 10) {
    w[4 + o] = 1;
    return w;
  }
  if (k === 7 || k === 9) {
    w[6 + o] = 1;
    return w;
  }
  w[0] = f(seg3(q, [0, 0, -0.02], [0, 0, 0.14]), 0.11);
  w[1] = f(seg3(q, [0, 0.02, -0.42], [0, 0.02, -0.16]), 0.13);
  if (k === 2) {
    w[0] *= sst(-0.25, -0.02, p[2]);
    return w;
  }
  w[2] = 0.12 * f(seg3(q, [0, 0.05, -0.62], [0, 0.06, -0.66]), 0.05) * sst(-0.52, -0.62, p[2]);
  const side = sst(-0.02, 0.05, q[0]),
    m = 4 - o,
    leg = sst(-0.09, 0.09, p[0] * (L ? -1 : 1)),
    kn = sst(0.42, 0.62, p[2]),
    up = f(seg3(q, J.sh, J.el), 0.055),
    fo = f(seg3(q, J.el, J.wr), 0.046) * sst(0.36, 0.56, q[0]),
    th = f(seg3(q, J.hip, J.kn), 0.075),
    sh = f(seg3(q, J.kn, J.an), 0.055) * kn;
  w[3 + o] = side * up;
  w[4 + o] = side * fo;
  w[5 + o] = leg * th;
  w[6 + o] = leg * sh;
  w[5 + m] = (1 - leg) * th;
  w[6 + m] = (1 - leg) * sh;
  // the wing closes like a fan round the shoulder: what lies halfway between arm and leg also turns halfway
  const fan = q[0] > 0.17 ? sst(0.0, 0.05, min(armS(q), legS(q), torso(q))) : 0;
  if (fan > 0) {
    const al = Math.atan2(p[2] - J.sh[2], q[0] - J.sh[0]),
      t = clamp((al - 0.42) / 1.0, 0, 1),
      k = mix(t, sst(0, 1, t), 0.5),
      A = up + fo,
      B = w[0] + w[1] + w[5 + o] + w[6 + o] + w[5 + m] + w[6 + m],
      S = w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < 11; i++) {
      const own =
        i === 3 + o
          ? ((1 - k) * up) / A
          : i === 4 + o
            ? ((1 - k) * fo) / A
            : i === 2
              ? 0
              : ((k * w[i]) / B) * (i === 3 + m || i === 4 + m ? 0 : 1);
      w[i] = mix(w[i] / S, own, fan);
    }
  }
  return w;
};
// ---------- a skin round a field: one point in every cell it runs through, then moved onto it exactly. only looks near the skin
const grad = (f, p, e) => [
  f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]),
  f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]),
  f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e]),
];
const skin = ({ f, h, b }) => {
  const S = 8,
    n = [0, 1, 2].map(i => Math.ceil((b[1][i] - b[0][i]) / h / S) * S + 1),
    [nx, ny, nz] = n,
    V = new Float32Array(nx * ny * nz).fill(9),
    at = (i, j, k) => (k * ny + j) * nx + i,
    R = h * S * 0.87 * 1.7 + 0.006;
  for (let c = 0; c < nz - 1; c += S)
    for (let d = 0; d < ny - 1; d += S)
      for (let a = 0; a < nx - 1; a += S) {
        const m = f([b[0][0] + (a + S / 2) * h, b[0][1] + (d + S / 2) * h, b[0][2] + (c + S / 2) * h]);
        const far = abs(m) > R;
        for (let k = 0; k <= S; k++)
          for (let j = 0; j <= S; j++)
            for (let i = 0; i <= S; i++) {
              const o = at(a + i, d + j, c + k);
              if (far) {
                if (V[o] === 9) V[o] = m < 0 ? -8 : 8;
              } else if (abs(V[o]) >= 8) V[o] = f([b[0][0] + (a + i) * h, b[0][1] + (d + j) * h, b[0][2] + (c + k) * h]);
            }
      }
  const id = new Int32Array(nx * ny * nz).fill(-1),
    pos = [],
    idx = [],
    C = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let neg = 0;
        for (let q = 0; q < 8; q++) {
          C[q] = V[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
          neg += C[q] < 0;
        }
        if (!neg || neg === 8) continue;
        let m = 0,
          sx = 0,
          sy = 0,
          sz = 0;
        for (const [u, v] of E12)
          if (C[u] < 0 !== C[v] < 0) {
            const t = C[u] / (C[u] - C[v]);
            sx += (u & 1) + ((v & 1) - (u & 1)) * t;
            sy += ((u >> 1) & 1) + (((v >> 1) & 1) - ((u >> 1) & 1)) * t;
            sz += (u >> 2) + ((v >> 2) - (u >> 2)) * t;
            m++;
          }
        id[at(i, j, k)] = pos.length;
        pos.push([b[0][0] + (i + sx / m) * h, b[0][1] + (j + sy / m) * h, b[0][2] + (k + sz / m) * h]);
      }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = V[at(i, j, k)] < 0,
          quad = (p, q, r, s, g) => {
            const v = [id[p], id[q], id[r], id[s]];
            if (min(...v) < 0) return;
            const d1 = dist2(pos[v[0]], pos[v[2]]),
              d2 = dist2(pos[v[1]], pos[v[3]]),
              T = d1 <= d2 ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
            if (!g) T.reverse();
            for (const t of T) idx.push(v[t]);
          };
        if (a !== V[at(i + 1, j, k)] < 0) quad(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k), a);
        if (a !== V[at(i, j + 1, k)] < 0) quad(at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1), a);
        if (a !== V[at(i, j, k + 1)] < 0) quad(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k), a);
      }
  for (let r = 0; r < 2; r++)
    for (const p of pos) {
      const g = grad(f, p, h * 0.35),
        l = hypot(...g) || 1,
        d = clamp(f(p) / max(l / (h * 0.7), 0.5), -h * 0.6, h * 0.6);
      for (let a = 0; a < 3; a++) p[a] -= (g[a] / l) * d;
    }
  return { pos, idx };
};
const E12 = [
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
  ],
  dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const normals = (P, I, n) => {
  const N = new Float64Array(n * 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3,
      b = I[t + 1] * 3,
      c = I[t + 2] * 3,
      ux = P[b] - P[a],
      uy = P[b + 1] - P[a + 1],
      uz = P[b + 2] - P[a + 2],
      vx = P[c] - P[a],
      vy = P[c + 1] - P[a + 1],
      vz = P[c + 2] - P[a + 2],
      x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    for (const o of [a, b, c]) {
      N[o] += x;
      N[o + 1] += y;
      N[o + 2] += z;
    }
  }
  for (let i = 0; i < n; i++) {
    const l = hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) N[i * 3 + k] /= l;
  }
  return N;
};
// ---------- the cloth. more of it is sewn in than there is room for, in the direction in which real suits crease. air pushes
// from inside, seams and limbs hold it
const cloth = ({ pos, idx }, steps) => {
  const n = pos.length,
    P = new Float64Array(n * 3);
  pos.forEach((p, i) => P.set(p, i * 3));
  const O = P.slice(),
    N = normals(P, idx, n);
  const key = new Float64Array(idx.length);
  let m = 0;
  for (let t = 0; t < idx.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = idx[t + e],
        b = idx[t + ((e + 1) % 3)];
      key[m++] = min(a, b) * n + max(a, b);
    }
  key.sort();
  const ea = [],
    eb = [];
  for (let i = 0; i < m; i++)
    if (!i || key[i] !== key[i - 1]) {
      ea.push(floor(key[i] / n));
      eb.push(key[i] % n);
    }
  const ne = ea.length;
  // hold: how firmly a point is kept where it was. way: along which direction there is too much cloth, and how much
  const hold = new Float64Array(n),
    way = new Float64Array(n * 3),
    puff = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const X = abs(O[i * 3]),
      y = O[i * 3 + 1],
      z = O[i * 3 + 2],
      s = O[i * 3] < 0 ? -1 : 1,
      q = [X, y, z],
      onLeg = X < legX(z) && z > 0.1,
      wing = min(onLeg ? wingL(q) : wingA(q), 1) - min(onLeg ? legS(q) : armS(q), torso(q), legS(q)),
      w = sst(0.012, -0.012, wing),
      u = onLeg ? ribL(X, z) : ribA(X, z),
      step = onLeg ? 0.4 * legX(z) : 0.085,
      sd = abs(u - round(u)) * step,
      ed = onLeg ? -dLeg(X, z) : -dArm(X, z),
      nearA = armS(q),
      nearL = legS(q);
    const W = [0, 0, 0],
      add = (d, a) => {
        const l = hypot(...d) || 1;
        for (let k = 0; k < 3; k++) W[k] += (d[k] / l) * a * (k === 0 ? s : 1);
      };
    if (w > 0.02) {
      const seam = exp(-sd / 0.016);
      add([-0.05, 0, 1], w * (0.075 * seam + 0.014)); // gathers along the ribs
      for (const [c, r, a] of [
        [[0.8, 0, -0.15], 0.48, 0.095],
        [[0.355, 0, 0.93], 0.42, 0.08],
        [[0.2, 0, -0.38], 0.34, 0.06],
      ]) {
        const dx = X - c[0],
          dz = z - c[2],
          l = hypot(dx, dz);
        if (l < r && l > 0.02) add([-dz, 0, dx], w * a * (1 - l / r) ** 1.3);
      }
    } // folds that run out from hand, ankle and shoulder
    if (w < 0.98) {
      const v = 1 - w;
      if (nearA < 0.02 && X > 0.15) {
        const a = sub(X < J.el[0] ? J.el : J.wr, X < J.el[0] ? J.sh : J.el),
          jt = exp(-abs(X - J.el[0]) / 0.08) * 0.11 + 0.055 + exp(-abs(X - 0.22) / 0.06) * 0.07;
        add(a, v * jt);
      } else if (nearL < 0.02 && z > 0.12) {
        const a = sub(z < J.kn[2] ? J.kn : J.an, z < J.kn[2] ? J.hip : J.kn),
          jt =
            exp(-abs(z - J.kn[2]) / 0.09) * 0.12 + 0.055 + exp(-abs(z - 0.88) / 0.06) * 0.09 + exp(-abs(z - 0.16) / 0.08) * 0.08;
        add(a, v * jt);
      } else add([X * 0.8, 0, 1], v * (0.05 + 0.075 * exp(-abs(z + 0.08) / 0.11)));
    }
    way.set(W, i * 3);
    const cuff = (z > 0.915 && X > 0.29) || hypot(X, z + 0.575) < 0.1 || X > 0.745;
    hold[i] = cuff
      ? 0.6
      : max(
          w * 0.45 * sst(0.0045, 0.0015, sd) * sst(-0.0, 0.03, z - curve(LE, X)),
          0.4 * sst(0.01, 0.002, ed) * sst(-0.18, -0.05, z) * w,
          0.0035,
        );
    puff[i] = w;
  }
  // long soft folds across that direction, where cloth lies loose on arms, legs and back. the rest is left to the air
  for (let i = 0; i < n; i++) {
    const o = i * 3,
      g = hypot(way[o], way[o + 1], way[o + 2]);
    if (g < 0.02 || hold[i] > 0.3) continue;
    const p = [O[o], O[o + 1], O[o + 2]],
      d = [way[o] / g, way[o + 1] / g, way[o + 2] / g],
      nz = (f, k) => vn3(p[0] * f + k, p[1] * f + k * 2.3, p[2] * f + k * 0.7) * 2 - 1,
      a = p[0] * d[0] + p[1] * d[1] + p[2] * d[2] + 0.03 * nz(9, 3) + 0.012 * nz(24, 9),
      r = 1 - abs(sin((a * PI) / 0.052)),
      r2 = 1 - abs(sin((a * PI) / 0.031 + 2)),
      k = sst(-0.35, 0.45, nz(13, 17)),
      k2 = sst(-0.2, 0.5, nz(21, 31)),
      h = ((r * r - 0.33) * 0.0088 * k + (r2 * r2 - 0.33) * 0.004 * k2) * min(1, g / 0.085) * mix(1, 0.42, puff[i]);
    for (let q = 0; q < 3; q++) {
      O[o + q] += N[o + q] * h;
      P[o + q] = O[o + q];
    }
  }
  const rest = new Float64Array(ne);
  for (let e = 0; e < ne; e++) {
    const a = ea[e] * 3,
      b = eb[e] * 3,
      d = [0, 1, 2].map(k => O[b + k] - O[a + k]),
      l = hypot(...d) || 1e-6;
    let x = 0;
    for (const o of [a, b]) {
      const g = hypot(way[o], way[o + 1], way[o + 2]);
      if (g > 1e-6) {
        const c = (d[0] * way[o] + d[1] * way[o + 1] + d[2] * way[o + 2]) / l / g;
        x += (g * c * c) / 2;
      }
    }
    rest[e] = l * (1 + x);
  }
  let r = 12345;
  const rnd = () => (r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff - 0.5;
  const no = new Float64Array(n);
  for (let i = 0; i < n; i++) no[i] = rnd();
  const smooth = (A, t, c) => {
    const S = new Float64Array(n),
      C = new Float64Array(n);
    for (let k = 0; k < t; k++) {
      S.fill(0);
      C.fill(0);
      for (let e = 0; e < ne; e++) {
        const a = ea[e],
          b = eb[e];
        S[a] += A[b];
        S[b] += A[a];
        C[a]++;
        C[b]++;
      }
      for (let i = 0; i < n; i++) A[i] += (S[i] / (C[i] || 1) - A[i]) * c;
    }
  };
  {
    const lo = no.map(() => rnd());
    smooth(lo, 60, 0.9);
    smooth(no, 3, 0.8);
    const q = lo.reduce((t, x) => max(t, abs(x)), 1e-9);
    for (let i = 0; i < n; i++) no[i] += (lo[i] / q) * 0.35;
  }
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * no[i] * 0.012 * (1 - min(1, hold[i] * 2));
  const D = [0, 1, 2].map(() => new Float64Array(n)),
    S = [0, 1, 2].map(() => new Float64Array(n)),
    C = new Float64Array(n);
  for (let e = 0; e < ne; e++) {
    C[ea[e]]++;
    C[eb[e]]++;
  }
  for (let q = 0; q < steps; q++) {
    const Nn = q % 20 === 0 ? normals(P, idx, n) : null;
    if (Nn) N.set(Nn);
    for (let i = 0; i < n; i++) {
      const a = puff[i] * 0.00006 + 0.000015;
      for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * a;
    }
    const go = e => {
      const a = ea[e] * 3,
        b = eb[e] * 3,
        x = P[b] - P[a],
        y = P[b + 1] - P[a + 1],
        z = P[b + 2] - P[a + 2],
        l = sqrt(x * x + y * y + z * z) || 1e-9,
        c = ((l - rest[e]) / l) * (l > rest[e] ? 0.42 : 0.3);
      P[a] += x * c;
      P[a + 1] += y * c;
      P[a + 2] += z * c;
      P[b] -= x * c;
      P[b + 1] -= y * c;
      P[b + 2] -= z * c;
    };
    if (q & 1) for (let e = ne - 1; e >= 0; e--) go(e);
    else for (let e = 0; e < ne; e++) go(e);
    // stiffness against bending: the way each point has moved is evened out a little with its neighbours
    const c = q > steps - 12 ? 0.35 : 0.16;
    for (let k = 0; k < 3; k++) {
      const s = S[k],
        d = D[k];
      s.fill(0);
      for (let i = 0; i < n; i++) d[i] = P[i * 3 + k] - O[i * 3 + k];
      for (let e = 0; e < ne; e++) {
        s[ea[e]] += d[eb[e]];
        s[eb[e]] += d[ea[e]];
      }
      for (let i = 0; i < n; i++) d[i] += (s[i] / (C[i] || 1) - d[i]) * c;
    }
    for (let i = 0; i < n; i++) {
      const o = i * 3,
        h = 1 - hold[i];
      const x = D[0][i] * h,
        y = D[1][i] * h,
        z = D[2][i] * h;
      const u = x * N[o] + y * N[o + 1] + z * N[o + 2],
        v = clamp(u, -0.0085, 0.013),
        t = sqrt(max(0, x * x + y * y + z * z - u * u)),
        g = t > 0.006 ? 0.006 / t : 1;
      P[o] = O[o] + (x - u * N[o]) * g + v * N[o];
      P[o + 1] = O[o + 1] + (y - u * N[o + 1]) * g + v * N[o + 1];
      P[o + 2] = O[o + 2] + (z - u * N[o + 2]) * g + v * N[o + 2];
    }
  }
  for (let i = 0; i < n; i++) pos[i] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
};
// how much of the sky a point sees, felt out along its normal
const sky = (p, n, f) => {
  let a = 0,
    w = 1,
    s = 0;
  for (const h of [0.008, 0.018, 0.04, 0.085, 0.17]) {
    a += w * clamp((h - f([p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h])) / h, 0, 1);
    s += w;
    w *= 0.82;
  }
  return clamp(1 - (a / s) * 1.25, 0, 1);
};
if (process.argv[1]?.endsWith('pilot.mjs')) {
  const { MeshoptSimplifier: M } = await import('meshoptimizer');
  await M.ready;
  const T0 = Date.now(),
    quick = process.argv.includes('quick'),
    only = process.argv
      .find(a => /^k=/.test(a))
      ?.slice(2)
      .split(','),
    keepAt = process.env.PILOT_KEEP;
  const vb = [],
    lods = [[], [], [], []],
    more = EXTRA.map(() => [[], [], []]);
  let nv = 0;
  // k=0,6 with PILOT_KEEP=<folder>: only those parts anew, the others as they were last time
  for (const Q of [...PARTS, ...MORE]) {
    const name = `${Q.id || Q.x || Q.k}`,
      file = keepAt && `${keepAt}/pilot_${name}.json`,
      sides = Q.two ? [1, -1] : [1];
    let map,
      keep,
      P,
      NN,
      Fv,
      t0 = Date.now(),
      raw = 0;
    if (only && !only.includes(name)) {
      const o = JSON.parse(fs.readFileSync(file));
      map = new Map(o.map.map((i, j) => [j, j]));
      ({ keep, P, NN, Fv } = o);
    } else {
      const m = skin(quick && Q.k === 0 ? { ...Q, h: 0.0065 } : Q);
      if (Q.k === 0) cloth(m, quick ? 60 : 420);
      const n = m.pos.length;
      raw = m.idx.length / 3;
      P = new Float32Array(n * 3);
      m.pos.forEach((p, i) => P.set(p, i * 3));
      if (Q.k === 0) NN = normals(P, m.idx, n);
      else {
        NN = new Float64Array(n * 3);
        const G = normals(P, m.idx, n);
        m.pos.forEach((p, i) => {
          const g = nrm(grad(Q.f, p, Q.h * 0.45));
          const d = g[0] * G[i * 3] + g[1] * G[i * 3 + 1] + g[2] * G[i * 3 + 2];
          for (let k = 0; k < 3; k++) NN[i * 3 + k] = d > 0.5 ? g[k] : G[i * 3 + k];
        });
      }
      // f: how much a point may shiver, how much sky it sees, how far it is from the trailing edge (1: 5 cm and more), how thin
      // the cloth is there
      Fv = new Float32Array(n * 4);
      const At = new Float32Array(n * 7);
      for (let i = 0; i < n; i++) {
        const p = m.pos[i],
          q = [abs(p[0]), p[1], p[2]],
          N = [NN[i * 3], NN[i * 3 + 1], NN[i * 3 + 2]];
        let fl = 0,
          ed = 1,
          th = 0;
        if (Q.k === 0) {
          const X = q[0],
            z = q[2],
            onLeg = X < legX(z) && z > 0.1,
            lim = min(armS(q), legS(q), torso(q)),
            w = sst(0.0, 0.045, lim);
          ed = clamp(min(onLeg ? -dLeg(X, z) + max(0, 0.7 - z) : -dArm(X, z) + max(0, -0.1 - z), 1) / 0.05, 0, 1);
          if (X < legX(z) && z < 0.7) ed = 1;
          fl = w;
          th = w;
        }
        Fv[i * 4] = fl;
        Fv[i * 4 + 1] = sky(p, N, Q.x ? q => min(field(q), Q.f(q)) : field);
        Fv[i * 4 + 2] = ed;
        Fv[i * 4 + 3] = th;
        At.set([...N, Fv[i * 4 + 1] * 0.5, ed * 0.8, fl * 0.2, 0], i * 7);
      }
      const I = new Uint32Array(m.idx);
      keep = [];
      for (const c of Q.n) {
        if (!c) {
          keep.push(keep.at(-1));
          continue;
        }
        const from = keep[0] || I,
          want = c * 3,
          l = keep.length;
        keep.push(
          from.length <= want
            ? from
            : M.simplifyWithAttributes(
                from,
                P,
                3,
                At,
                7,
                l ? [0.4, 0.4, 0.4, 0.15, 0.08, 0.05, 0] : [0.6, 0.6, 0.6, 0.35, 0.25, 0.1, 0],
                null,
                want,
                l ? 1 : 0.02,
                [],
              )[0],
        );
      }
      map = new Map();
      for (const R of keep) for (const i of R) if (!map.has(i)) map.set(i, map.size);
      if (keepAt) {
        const ids = [...map.keys()],
          get = (A, c) => ids.flatMap(i => Array.from({ length: c }, (_, k) => +A[i * c + k].toFixed(6)));
        fs.writeFileSync(
          file,
          JSON.stringify({
            map: ids.map(() => 0),
            keep: keep.map(R => Array.from(R, i => map.get(i))),
            P: get(P, 3),
            NN: get(NN, 3),
            Fv: get(Fv, 4),
          }),
        );
      }
    }
    for (const s of sides) {
      const O = nv,
        b = Buffer.alloc(map.size * 32);
      for (const [i, j] of map) {
        const o = j * 32,
          p = [P[i * 3] * s, P[i * 3 + 1], P[i * 3 + 2]],
          w = weights(p, Q.k, Q.bone),
          W = w
            .map((x, i) => [x, i])
            .sort((a, b) => b[0] - a[0])
            .slice(0, 4),
          t = W.reduce((t, x) => t + x[0], 0);
        for (let k = 0; k < 3; k++) {
          b.writeFloatLE(p[k], o + k * 4);
          b.writeInt16LE(round(clamp(NN[i * 3 + k] * (k ? 1 : s), -1, 1) * 32767), o + 12 + k * 2);
        }
        b.writeInt16LE(Q.k * 256, o + 18);
        let left = 255;
        W.forEach((x, k) => {
          const v = k === 3 ? left : round((x[0] / t) * 255);
          left -= v;
          b.writeUInt8(clamp(v, 0, 255), o + 20 + k);
          b.writeUInt8(x[1], o + 24 + k);
        });
        for (let k = 0; k < 4; k++) b.writeUInt8(round(clamp(Fv[i * 4 + k], 0, 1) * 255), o + 28 + k);
      }
      vb.push(b);
      keep.forEach((R, l) => {
        for (let t = 0; t < R.length; t += 3) {
          const q = [R[t], R[t + 1], R[t + 2]].map(i => O + map.get(i));
          const to = Q.x ? (l === 2 ? null : more[EXTRA.indexOf(Q.x)][l === 3 ? 2 : l]) : lods[l];
          to?.push(...(s > 0 ? q : [q[0], q[2], q[1]]));
        }
      });
      nv += map.size;
    }
    console.log(
      'part',
      name,
      'raw',
      raw,
      '->',
      keep.map(r => r.length / 3).join(' '),
      ((Date.now() - t0) / 1000).toFixed(1) + ' s',
    );
  }
  // file: points (32 bytes each), then the triangles of each level, then their numbers
  const V = Buffer.concat(vb),
    D = new URL('../assets/', import.meta.url),
    pack = (V, L) =>
      Buffer.concat([
        V,
        ...L.map(l => Buffer.from(new Uint32Array(l).buffer)),
        Buffer.from(new Uint32Array([...L.map(l => l.length), L.length]).buffer),
      ]);
  // after them the hard parts, near and far. the light one keeps only the points it needs, and has one list for both
  const ex = more.flatMap(m => [m[0], m[1]]),
    el = more.flatMap(m => [m[2], m[2]]),
    lm = new Map();
  for (const i of [lods[3], ...more.map(m => m[2])].flat()) if (!lm.has(i)) lm.set(i, lm.size);
  const LV = Buffer.alloc(lm.size * 32);
  for (const [a, b] of lm) V.copy(LV, b * 32, a * 32, a * 32 + 32);
  const LI = [lods[3], ...el].map(l => l.map(i => lm.get(i)));
  const full = zlib.gzipSync(pack(V, [...lods.slice(0, 3), ...ex]), { level: 9 }),
    lite = zlib.gzipSync(pack(LV, LI), { level: 9 });
  fs.writeFileSync(new URL('pilot.bin', D), full);
  fs.writeFileSync(new URL('pilot_lite.bin', D), lite);
  fs.writeFileSync(
    new URL('pilot.json', D),
    JSON.stringify({ nv, ni: lods[0].length, J, lite: { nv: lm.size, ni: LI[0].length } }),
  );
  console.log(
    nv,
    'points',
    lods.map(l => l.length / 3).join(' / '),
    'triangles',
    (full.length / 1e6).toFixed(2),
    'MB, light',
    (lite.length / 1e3) | 0,
    'KB',
    ((Date.now() - T0) / 1000).toFixed(0) + ' s',
  );
}
