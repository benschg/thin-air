// The flight path in the air: the chosen line as a thin ribbon, from the edge to the finish and on down to the landing place.
// When he has lost it, or does not have it in view, a second piece bends from where he is to it.
// gpu.js and gl.js draw both. L on the keyboard or a row in the settings of the headset puts it away
import { mad, mul, sub, len, nrm, mix, mix3, clamp, sst } from './math.js';
import { best, keep } from './records.js';
// does he want it? remembered, one setting for the screen and the headset
let shown = null;
export const path = {
  only: null, // the flight school shows it or not, whatever he wants
  get on() {
    return this.only ?? (shown ??= best('path') !== false);
  },
  set on(v) {
    shown = !!v;
    keep('path', shown);
  },
  get name() {
    return this.on ? 'on' : 'off';
  },
  next() {
    this.on = !this.on;
    return this.name;
  },
};
export const HEAD = 2,
  BACK = 24,
  MOST = 1000; // rows of numbers before the points, points of the piece that leads back, points of the line at most
// the ribbon hangs a little below the line itself: whoever flies exactly on the line has it below his eyes and not in them
const DOWN = 2;
// what never changes while the line stays the same: x, y, z and metres along it. after the finish an even bend down to the
// landing place, clear of the ground
export const ribbon = L => {
  const P = L.path;
  if (L.ribbon_?.P === P) return L.ribbon_;
  const F = L.finish,
    Q = L.spot,
    far = Q ? Math.hypot(...Q.map((v, i) => v - P.at(F)[i])) : 0,
    step = Math.max(8, (F + far * 1.2) / (MOST - 4)),
    o = [],
    n = Math.ceil(F / step);
  for (let i = 0; i <= n; i++) {
    const s = (F * i) / n,
      p = P.at(s);
    o.push(p[0], p[1] - DOWN, p[2], s);
  }
  if (Q) {
    const a = P.at(F),
      d = P.dir(F),
      b = mad(a, d, far * 0.45),
      m = Math.max(4, Math.ceil(far / step));
    b[1] = Math.max(b[1], Q[1] + far * 0.2);
    let s = F,
      w = [a[0], a[1] - DOWN, a[2]];
    for (let i = 1; i <= m; i++) {
      const t = i / m,
        p = [0, 1, 2].map(k => a[k] * (1 - t) * (1 - t) + 2 * b[k] * t * (1 - t) + Q[k] * t * t);
      p[1] = Math.max(p[1] - DOWN * (1 - t), L.h(p[0], p[2]) + 0.6 + 16 * Math.min(t, 1 - t));
      s += Math.hypot(p[0] - w[0], p[1] - w[1], p[2] - w[2]);
      o.push(...p, s);
      w = p;
    }
  }
  return (L.ribbon_ = { P, n: o.length / 4, o: new Float32Array(o) });
};
// how much of the line ahead lies in a level view from the eye, as a length in the picture. soft at the borders, so that nothing
// jumps
const inView = (r, L, eye) => {
  const { c, f } = eye;
  let m = 0,
    was = null;
  for (let s = r.s + 30; s <= Math.min(L.finish, r.s + 2700); s += 30) {
    const p = L.path.at(s),
      v = [p[0] - c[0], p[1] - DOWN - c[1], p[2] - c[2]],
      z = v[0] * f[0] + v[2] * f[2],
      q = z > 15 ? [(v[2] * f[0] - v[0] * f[2]) / z, -v[1] / z] : null;
    if (q && was) m += Math.hypot(q[0] - was[0], q[1] - was[1]) * sst(0.95, 0.75, q[1]) * sst(0.9, 0.7, Math.abs(q[0]));
    was = q;
  }
  return m;
};
// what changes with every picture: [points of the line, how far along he is, how well he is on it, how much of it all shows],
// [points of the piece that leads to it, how much of that shows, where the finish is, 1 when he is past it], and the points of
// that piece.
// it leads back when he has lost the line, from ahead of him where he flies to. eye: in the headset one looks level ahead ({c:
// from where, f: which way}), and a line that drops steeply is below the picture: then it comes down to it from the middle of the
// view. a bit of both gives a piece in between
export const wayNow = (r, L, much = 1, eye = null) => {
  const o = (r.back_ ??= new Float32Array((HEAD + BACK) * 4)),
    w = r.way,
    f = r.me,
    P = L.path,
    past = r.done !== null,
    fly = r.phase === 'fly' && !past,
    lost = fly ? sst(0.12, 0.85, w.show) : 0,
    down = fly && eye ? sst(0.18, 0.06, inView(r, L, eye)) : 0,
    on = Math.max(lost, down);
  o.set([ribbon(L).n, r.s, past ? 0 : w.k, much, BACK, on * much, L.finish, past ? 1 : 0]);
  if (on <= 0) return o;
  const v = Math.max(f.speed, 1),
    k = lost / (lost + down),
    s = Math.min(L.finish, r.s + mix(130, 26 + clamp(130 + 2.6 * Math.hypot(w.side, w.up), 190, 460), k)),
    b = P.at(s),
    e = P.dir(s);
  let a = mad(f.p, f.v, 26 / v),
    u = mul(f.v, 1 / v);
  a[1] -= DOWN;
  b[1] -= DOWN;
  if (eye) {
    const q = mad(eye.c, eye.f, 42);
    q[1] -= 21;
    a = mix3(q, a, k);
    u = nrm(mix3(eye.f, u, k));
  }
  const l = len(sub(b, a)) * 1.1;
  for (let i = 0; i < BACK; i++) {
    const t = i / (BACK - 1),
      h = t * t * (3 - 2 * t),
      x = t * (1 - t) * (1 - t) * l,
      y = t * t * (t - 1) * l,
      q = [0, 1, 2].map(j => a[j] * (1 - h) + b[j] * h + u[j] * x + e[j] * y);
    q[1] = Math.max(q[1], L.h(q[0], q[2]) + 3);
    o.set([...q, t], (HEAD + i) * 4);
  }
  return o;
};
