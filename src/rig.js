// The pilot on his feet and in his harness: he is told where hands and feet are and which way knees and elbows point, and the
// eleven bones follow (pose.js bends them by angles, for the flight).
import { clamp, mix, add, sub, mul, mad, dot, cross, nrm, len, mm, rotAt, xfp, xfv } from './math.js';
const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1],
  AHEAD = [0, -1, 0],
  unit = nrm,
  flip = p => [-p[0], p[1], p[2]];
export const SOLE = 0.084,
  TOE = 0.13,
  HEEL = 0.05,
  // from the ankle down to the sole, forward to the ball of the foot, back to the heel. ORIGIN: how far the hips lie below the
  // place he is drawn at
  ORIGIN = 0.13;
const across = (a, d) => {
  const k = dot(a, d),
    v = mad(d, a, -k),
    l = len(v);
  return l > 1e-4 ? mul(v, 1 / l) : across(a, Math.abs(a[0]) < 0.7 ? X : Y);
};
// turns the frame (a, b) into the frame (A, B), both of unit length and square to each other, and brings p to P
const turn = (a, b, A, B, p, P) => {
  const c = cross(a, b),
    C = cross(A, B),
    o = new Float32Array(16);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[j * 4 + i] = A[i] * a[j] + B[i] * b[j] + C[i] * c[j];
  for (let i = 0; i < 3; i++) o[12 + i] = P[i] - o[i] * p[0] - o[4 + i] * p[1] - o[8 + i] * p[2];
  o[15] = 1;
  return o;
};
// the shortest turn from a to A
const swing = (a, A) => {
  const v = cross(a, A),
    c = dot(a, A);
  if (c < -0.9995) {
    const p = across(a, Y);
    return [...mul(p, 1), 0];
  }
  const w = Math.sqrt((1 + c) * 2);
  return [v[0] / w, v[1] / w, v[2] / w, w / 2];
};
const turned = (q, v) => {
  const x = 2 * (q[1] * v[2] - q[2] * v[1]),
    y = 2 * (q[2] * v[0] - q[0] * v[2]),
    z = 2 * (q[0] * v[1] - q[1] * v[0]);
  return [v[0] + q[3] * x + q[1] * z - q[2] * y, v[1] + q[3] * y + q[2] * x - q[0] * z, v[2] + q[3] * z + q[0] * y - q[1] * x];
};
// a place between a and b, so that the lengths l1 and l2 fit. out: which way it stands out
export const between = (a, b, l1, l2, out) => {
  const v = sub(b, a),
    d0 = len(v) || 1e-3,
    d = clamp(d0, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9995),
    n = mul(v, 1 / d0),
    k = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, l1 * l1 - k * k)),
    o = across(n, out);
  return [mad(mad(a, n, k), o, h), mad(a, n, d), n];
};
// p: how he holds himself. own space of the body: x to the right, y out of the back, z to the feet
// back [bent forward (-) or backward, to the side, twisted], look [to the right, down (-)], and for each side (r, l) with x to
// the outside:
// hand: the wrist seen from the shoulder, elb: where the elbow points, foot: the ankle seen from the hip, knee: where the knee
// points, toes: how far they are pulled up from being stretched, rad
export const HANG = {
  back: [-0.04, 0, 0],
  look: [0, -0.3],
  hr: [-0.02, -0.14, -0.5],
  hl: [-0.02, -0.14, -0.5],
  er: [0.9, -0.4, 0.3],
  el: [0.9, -0.4, 0.3],
  fr: [-0.01, -0.1, 0.8],
  fl: [0.0, -0.04, 0.83],
  kr: [0.1, -1, 0],
  kl: [0.1, -1, 0],
  tr: 0.25,
  tl: 0.2,
};
// a posture: what differs from HANG. two: the same for both sides
export const posed = o => ({ ...HANG, ...o });
export const two = o => {
  const q = {};
  for (const k in o) q[k + 'r'] = q[k + 'l'] = o[k];
  return q;
};
const LISTS = ['back', 'look', 'hr', 'hl', 'er', 'el', 'fr', 'fl', 'kr', 'kl'];
export const lerp = (a, b, t) => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const o = { tr: mix(a.tr, b.tr, t), tl: mix(a.tl, b.tl, t) };
  for (const k of LISTS) {
    const p = a[k],
      q = b[k],
      v = new Array(p.length);
    for (let i = 0; i < p.length; i++) v[i] = p[i] + (q[i] - p[i]) * t;
    o[k] = v;
  }
  return o;
};
export class Rig {
  constructor(J) {
    this.J = J;
    this.S = [1, -1].map(s => {
      const q = s > 0 ? p => p : flip,
        sh = q(J.sh),
        el = q(J.el),
        wr = q(J.wr),
        hip = q(J.hip),
        kn = q(J.kn),
        an = q(J.an),
        up = unit(sub(el, sh)),
        fo = unit(sub(wr, el)),
        th = unit(sub(kn, hip)),
        shi = unit(sub(an, kn));
      return {
        s,
        sh,
        el,
        wr,
        hip,
        kn,
        an,
        up,
        fo,
        th,
        shi,
        thF: across(th, AHEAD),
        shF: across(shi, AHEAD),
        toe: q([0.1014, -0.6289, 0.7709]),
        lu: len(sub(el, sh)),
        lf: len(sub(wr, el)),
        lt: len(sub(kn, hip)),
        ls: len(sub(an, kn)),
      };
    });
    // how the foot lies when nobody bends it: its angle to the shin
    const a = this.S[0];
    this.rest = Math.atan2(dot(a.toe, a.shF), dot(a.toe, a.shi));
    this.leg = a.lt + a.ls;
    this.feet = [0, 0];
    this.O = null;
  }
  // the two bones of arm i (0: right), so that the wrist comes to w, or as near as the arm is long. c: the chest, out: where the
  // elbow points
  arm(c, i, w, out) {
    const g = this.S[i],
      sh = xfp(c, g.sh),
      [el, wr] = between(sh, w, g.lu, g.lf, out),
      inv = v => [dot(v, [c[0], c[1], c[2]]), dot(v, [c[4], c[5], c[6]]), dot(v, [c[8], c[9], c[10]])],
      u1 = inv(nrm(sub(el, sh))),
      f1 = inv(nrm(sub(wr, el))),
      qu = swing(g.up, u1),
      X1 = turned(qu, g.fo),
      qf = swing(X1, f1),
      mk = (f, p0, P) => {
        const a = xfv(c, f(X)),
          b = xfv(c, f(Y)),
          d = xfv(c, f(Z));
        return new Float32Array([
          ...a,
          0,
          ...b,
          0,
          ...d,
          0,
          P[0] - a[0] * p0[0] - b[0] * p0[1] - d[0] * p0[2],
          P[1] - a[1] * p0[0] - b[1] * p0[1] - d[1] * p0[2],
          P[2] - a[2] * p0[0] - b[2] * p0[1] - d[2] * p0[2],
          1,
        ]);
      };
    return [mk(v => turned(qu, v), g.sh, sh), mk(v => turned(qf, turned(qu, v)), g.el, el)];
  }
  // M: where the hips are and how they are turned. plant: for each foot nothing, or {p: where the ankle has to be, k: how much,
  // toe: which way the foot points}, grip: for each hand nothing or {p, k}. all in the space of M
  solve(M, p, plant = [], grip = []) {
    const B = (this.O = []);
    const J = this.J;
    B[0] = M;
    let c = mm(M, rotAt([0, 0.02, -0.1], X, p.back[0]));
    if (p.back[1]) c = mm(c, rotAt([0, 0.02, -0.1], Y, p.back[1]));
    if (p.back[2]) c = mm(c, rotAt([0, 0.02, -0.1], Z, p.back[2]));
    B[1] = c;
    B[2] = mm(c, mm(rotAt(J.neck, X, p.look[1] + 0.12), rotAt(J.neck, Y, -p.look[0])));
    this.S.forEach((g, i) => {
      const o = i * 4,
        s = g.s,
        m = v => (s > 0 ? v : flip(v));
      // arm: turned as little as possible, so that the cloth on it is not wrung
      {
        const h = i ? p.hl : p.hr,
          e = i ? p.el : p.er,
          sh = xfp(c, g.sh);
        let w = xfp(c, add(g.sh, m(h)));
        const G = grip[i];
        if (G?.k > 0) w = [mix(w[0], G.p[0], G.k), mix(w[1], G.p[1], G.k), mix(w[2], G.p[2], G.k)];
        [B[3 + o], B[4 + o]] = this.arm(c, i, w, xfv(c, m(e)));
      }
      // leg
      {
        const f = i ? p.fl : p.fr,
          k = i ? p.kl : p.kr,
          hip = xfp(M, g.hip);
        let a = xfp(M, add(g.hip, m(f)));
        const q = plant[i];
        if (q?.k > 0) a = [mix(a[0], q.p[0], q.k), mix(a[1], q.p[1], q.k), mix(a[2], q.p[2], q.k)];
        let out = xfv(M, m(k));
        if (q?.knee && q.k > 0) out = nrm(add(mul(out, 1 - q.k), mul(q.knee, q.k)));
        const [kn, an] = between(hip, a, g.lt, g.ls, out),
          A = nrm(sub(kn, hip)),
          D = nrm(sub(an, kn)),
          FA = across(A, out),
          FD = across(D, out);
        B[5 + o] = turn(g.th, g.thF, A, FA, g.hip, hip);
        B[6 + o] = turn(g.shi, g.shF, D, FD, g.kn, kn);
        let t = i ? p.tl : p.tr;
        if (q?.toe && q.k > 0) {
          let w = Math.atan2(dot(q.toe, FD), dot(q.toe, D));
          if (w < -1.6) w += 6.2832;
          t = mix(t, w - this.rest, q.k);
        }
        this.feet[i] = clamp(t, -0.7, 1.4);
      }
    });
    return B;
  }
  // places on the bones that can touch something, with their thickness. calls f(x, y, z, r)
  points(f) {
    const B = this.O;
    for (const [b, p, r] of SPOTS) {
      const m = B[b];
      f(
        m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
        m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
        m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
        r,
      );
    }
  }
  // the same the other way round: how he holds himself, from bones that somebody else has bent (pose.js), in the space of the
  // body
  read(B) {
    const o = { ...HANG, back: [0.05, 0, 0], look: [0, -0.1] },
      inv = (m, v) => [
        m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
        m[4] * v[0] + m[5] * v[1] + m[6] * v[2],
        m[8] * v[0] + m[9] * v[1] + m[10] * v[2],
      ];
    this.S.forEach((g, i) => {
      const k = i * 4,
        m = v => (g.s > 0 ? v : flip(v)),
        sh = xfp(B[1], g.sh),
        el = xfp(B[3 + k], g.el),
        wr = xfp(B[4 + k], g.wr),
        hip = xfp(B[0], g.hip),
        kn = xfp(B[5 + k], g.kn),
        an = xfp(B[6 + k], g.an),
        n = i ? 'l' : 'r';
      o['h' + n] = m(inv(B[1], sub(wr, sh)));
      o['e' + n] = nrm(add(m(inv(B[1], sub(el, mul(add(sh, wr), 0.5)))), [0.02, 0.03, 0]));
      o['f' + n] = m(inv(B[0], sub(an, hip)));
      o['k' + n] = nrm(add(m(inv(B[0], sub(kn, mul(add(hip, an), 0.5)))), [0, -0.02, 0]));
      o['t' + n] = 0;
    });
    return o;
  }
  // the lowest places of a foot: heel and ball, below the sole. o: written into
  foot(i, back, o) {
    const B = this.O[6 + i * 4],
      g = this.S[i],
      t = this.feet[i],
      c = Math.cos(t),
      s = Math.sin(t),
      e = g.toe,
      a = dot(e, g.shi),
      f = dot(e, g.shF),
      k = cross(g.shi, g.shF),
      side = dot(e, k),
      D = xfv(B, g.shi),
      F = xfv(B, g.shF),
      K = xfv(B, k),
      d = add(add(mul(D, a * c - f * s), mul(F, a * s + f * c)), mul(K, side)),
      n = nrm(cross(K, d)),
      an = xfp(B, g.an),
      down = n[1] > 0 ? mul(n, -1) : n;
    const L = back ? -HEEL : TOE;
    o[0] = an[0] + d[0] * L + down[0] * SOLE;
    o[1] = an[1] + d[1] * L + down[1] * SOLE;
    o[2] = an[2] + d[2] * L + down[2] * SOLE;
    return o;
  }
  ankle(i, B = this.O) {
    return xfp(B[6 + i * 4], this.S[i].an);
  }
  wrist(i, B = this.O) {
    return xfp(B[4 + i * 4], this.S[i].wr);
  }
  palm(i, B = this.O) {
    return xfp(B[4 + i * 4], [this.S[i].s * 0.81, -0.045, -0.19]);
  }
  shoulder(i, B = this.O) {
    return xfp(B[1], [this.S[i].s * 0.13, 0.05, -0.5]);
  }
  eyes(B = this.O) {
    return xfp(B[2], [0, 0.04, -0.88]);
  }
}
const SPOTS = [
  [0, [0.12, 0.03, 0.12], 0.12],
  [0, [-0.12, 0.03, 0.12], 0.12],
  [1, [0.13, 0.07, -0.42], 0.13],
  [1, [-0.13, 0.07, -0.42], 0.13],
  [1, [0, 0.12, -0.2], 0.09],
  [2, [0, 0.09, -0.76], 0.15],
  [3, [0.475, 0.005, -0.365], 0.055],
  [7, [-0.475, 0.005, -0.365], 0.055],
  [4, [0.735, -0.01, -0.235], 0.045],
  [8, [-0.735, -0.01, -0.235], 0.045],
  [4, [0.85, -0.02, -0.17], 0.035],
  [8, [-0.85, -0.02, -0.17], 0.035],
  [5, [0.235, 0, 0.54], 0.07],
  [9, [-0.235, 0, 0.54], 0.07],
  [6, [0.355, 0.02, 0.95], 0.07],
  [10, [-0.355, 0.02, 0.95], 0.07],
];
