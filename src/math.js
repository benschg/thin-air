// Small vector and matrix helpers. World: metres, x east, y up, z south. Heading h looks along (sin h, 0, -cos h).
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
  mix = (a, b, t) => a + (b - a) * t,
  sst = (a, b, x) => {
    x = clamp((x - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = a => Math.hypot(a[0], a[1], a[2]);
export const nrm = a => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const damp = (a, b, rate, dt) => mix(b, a, Math.exp(-rate * dt)),
  damp3 = (a, b, rate, dt) => mix3(b, a, Math.exp(-rate * dt));
export const wrap = a => {
  a = (a + Math.PI) % (2 * Math.PI);
  return a < 0 ? a + Math.PI : a - Math.PI;
};
// column-major 4x4
const m4 = () => {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};
export const mm = (a, b, o = new Float32Array(16)) => {
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};
export const basis = (X, Y, Z, P) =>
  new Float32Array([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, P[0], P[1], P[2], 1]);
export const xfp = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];
export const xfv = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2],
];
export const rotAxis = (a, t) => {
  const [x, y, z] = nrm(a),
    c = Math.cos(t),
    s = Math.sin(t),
    k = 1 - c;
  return new Float32Array([
    c + x * x * k,
    y * x * k + z * s,
    z * x * k - y * s,
    0,
    x * y * k - z * s,
    c + y * y * k,
    z * y * k + x * s,
    0,
    x * z * k + y * s,
    y * z * k - x * s,
    c + z * z * k,
    0,
    0,
    0,
    0,
    1,
  ]);
};
const trans = p => {
  const m = m4();
  m[12] = p[0];
  m[13] = p[1];
  m[14] = p[2];
  return m;
};
// rotation of a point set about pivot
export const rotAt = (p, a, t) => mm(mm(trans(p), rotAxis(a, t)), trans(mul(p, -1)));
// camera: rows from right, up, forward. reversed depth, no far plane
export const viewProj = (c, R, U, F, fx, fy, near = 0.12, jx = 0, jy = 0) => {
  const d = v => -dot(v, c),
    o = new Float32Array(16),
    row = (i, a) => {
      for (let j = 0; j < 4; j++) o[j * 4 + i] = a[j];
    };
  const r = [...R, d(R)],
    u = [...U, d(U)],
    f = [...F, d(F)];
  row(
    0,
    r.map((x, i) => x * fx + f[i] * jx),
  );
  row(
    1,
    u.map((x, i) => x * fy + f[i] * jy),
  );
  row(2, [0, 0, 0, near]);
  row(3, f);
  return o;
};
export const ortho = (c, L, half, back, front) => {
  const Z = mul(L, -1),
    X = nrm(cross(Z, Math.abs(Z[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])),
    Y = cross(X, Z),
    o = new Float32Array(16),
    row = (i, a) => {
      for (let j = 0; j < 4; j++) o[j * 4 + i] = a[j];
    },
    d = v => -dot(v, c),
    k = 1 / (back + front);
  row(0, [...mul(X, 1 / half), d(X) / half]);
  row(1, [...mul(Y, 1 / half), d(Y) / half]);
  row(2, [...mul(Z, k), (d(Z) + back) * k]);
  row(3, [0, 0, 0, 1]);
  return o;
};
export const halton = (i, b) => {
  let f = 1,
    r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};
export const rng = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// is a ball in the picture? x y z relative to the camera c, r: its radius, w h: half the picture, one metre away
export const inView = (c, [w, h], x, y, z, r) => {
  const f = x * c.F[0] + y * c.F[1] + z * c.F[2];
  if (f < -r) return false;
  const a = Math.abs(x * c.R[0] + y * c.R[1] + z * c.R[2]),
    b = Math.abs(x * c.U[0] + y * c.U[1] + z * c.U[2]);
  return a - f * w < r * Math.hypot(1, w) && b - f * h < r * Math.hypot(1, h);
};
