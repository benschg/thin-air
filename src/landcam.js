// The camera from the pull to the end sign, on the screen: from the side while the canopy opens, behind him while he flies it,
// close to the ground when he lands, and then slowly round him, with the mountain he has come down from behind him.
import { clamp, mix, sst, add, sub, mul, mad, dot, len, nrm, cross, damp, damp3, wrap } from './math.js';
import { houseAt } from './ragdoll.js';
import { surf } from './cloth.js';
import { T } from './canopy.js';
// where he came from, as a heading seen from him
const home = (L, p) => {
  const a = L.path.at(0);
  return Math.atan2(a[0] - p[0], -(a[2] - p[2]));
};
export const landcam = (r, dt) => {
  const f = r.me,
    c = r.cam,
    L = r.land,
    u = r.para,
    k = r.camK,
    t = u.c.t,
    p = f.p;
  let S = u.cam;
  // the helmet: his own eyes
  if (k === 1) {
    const h = u.mode === 'hang' ? u.c.h : (u.yaw ?? u.c.h),
      lie = u.mode === 'floor',
      D = [Math.sin(h), 0, -Math.cos(h)],
      pit = mix(-0.1, -0.34, sst(60, 8, r.near.under)) - (u.mode === 'hang' ? 0 : -0.22),
      F0 = lie ? nrm(mad(mul(r.body.u, -1), r.body.f, 0.35)) : nrm([D[0] * Math.cos(pit), Math.sin(pit), D[2] * Math.cos(pit)]),
      w = sst(0.6, 1.9, t),
      F = nrm(damp3(c.F, F0, mix(2, 7, w), dt)),
      U0 = u.mode === 'hang' ? nrm(add([0, 1.3, 0], u.c.up)) : lie ? r.body.f : [0, 1, 0],
      R = nrm(cross(F, nrm(damp3(c.U, U0, 6, dt))));
    c.c = add(p, mad(u.eye, F, 0.1));
    c.fov = damp(c.fov, 84, 3, dt);
    c.d = F;
    return { F, R, U: cross(R, F) };
  }
  if (!S) {
    const q = sub(c.c, p),
      h = u.c.h;
    S = u.cam = {
      az: wrap(Math.atan2(q[0], -q[2]) - h - Math.PI),
      d: Math.hypot(q[0], q[2]),
      y: q[1],
      look: [...p],
      v: [...f.v],
      lift: 0,
      h,
      up: 0,
    };
    // the opening is seen from the side that is open to the valley, not from the rock
    const s = [-1, 1].map(s => {
      const a = h + s * 1.75,
        x = p[0] + Math.sin(a + Math.PI) * 22,
        z = p[2] - Math.cos(a + Math.PI) * 22;
      return p[1] - L.h(x, z);
    });
    S.s = s[1] > s[0] ? 1 : -1;
  }
  const agl = r.near.under,
    air = u.mode === 'hang',
    far = k === 2 ? 1.65 : 1,
    front = k === 3;
  let az, d, y, fov, rise, q;
  if (air) {
    const o = sst(T.throw, T.lines + 0.3, t) * sst(T.hands + 0.1, T.done - 0.5, t),
      low = sst(12, 3.5, agl) * sst(T.hands, T.hands + 1, t);
    az = mix(S.s * mix(0.16, 0.62, low), S.s * 1.85, o) + (front ? Math.PI * (1 - o) : 0);
    d = mix(mix(11, 8.2, low), 13.5, o);
    y = mix(mix(3.0, 0.1, low), -1.4, o);
    fov = mix(mix(72, 70, low), 58, o);
    rise = mix(mix(-0.35, 1.7, low), 2.6, o);
    q = mix(1.9, 3.4, sst(T.done - 0.4, T.hands + 0.6, t));
    if (t < T.throw) q = 3;
  } else {
    const a = u.after,
      h = home(L, p),
      e = sst(0.6, 3.2, a);
    // on the far side of him, looking back to the mountain. it goes there without hurry
    az = wrap(h - S.h);
    // but not where the canopy comes down
    const b = u.cl.mid((u.mc ||= [0, 0, 0])),
      near = sst(9, 5, Math.hypot(b[0] - p[0], b[2] - p[2])),
      C = wrap(Math.atan2(b[0] - p[0], -(b[2] - p[2])) - S.h - Math.PI),
      x = wrap(az - C),
      y0 = wrap(S.az - C),
      w = 1.15;
    if (Math.abs(x) < w) az = C + w * (Math.sign(y0) || 1);
    let run = 0.62;
    if (Math.abs(y0) < w - 0.15 && near > 0) {
      az = C + w * (Math.sign(y0) || 1);
      run = mix(0.62, 1.5, near);
    }
    if (u.mode === 'tree')
      ((az = wrap(Math.atan2(u.tree.out[0], -u.tree.out[2]) - Math.PI - S.h + 0.55 * Math.sin(a * 0.4) * S.s)), (run = 0.8));
    const g = wrap(az - S.az);
    az =
      S.az +
      clamp(g, -1, 1) * mix(0.05, run, run > 0.7 ? 1 : e) * Math.min(1, Math.abs(g) * 1.4) +
      S.s * (Math.abs(g) < 0.5 ? 0.05 : 0);
    d = mix(7.6, 8.4, sst(1, 6, a));
    y = mix(-0.1, 0.5, sst(1, 7, a));
    fov = mix(66, 54, e);
    rise = mix(1.4, 0.6, e);
    q = 1;
    if (u.mode === 'tree') {
      d = mix(8, 9.5, e);
      y = -1.4;
      fov = 60;
      rise = 1.2;
    }
  }
  // the heading it hangs on to follows gently, so that a turn is seen as a turn
  if (air) S.h += wrap(u.c.h - S.h) * (1 - Math.exp(-2.3 * dt));
  S.az = air ? S.az + wrap(az - S.az) * (1 - Math.exp(-q * dt)) : S.az + wrap(az - S.az) * dt;
  S.d = damp(S.d, d * far, q * (air ? 1 : 1.2), dt);
  S.y = damp(S.y, y * (k === 2 ? 1.5 : 1), q * (air ? 1 : 1.2), dt);
  S.v = damp3(S.v, f.v, air ? 5 : 9, dt);
  S.look = damp3(mad(S.look, S.v, dt), p, air ? 5 : 7, dt);
  const a = S.h + S.az + Math.PI,
    W = [Math.sin(a), 0, -Math.cos(a)];
  let e = add(mad(S.look, W, S.d), [0, S.y, 0]);
  // ground, trees and houses between him and the camera
  let up = 0,
    near = 1;
  for (const s of [0.35, 0.6, 0.8, 1]) {
    const x = mix(S.look[0], e[0], s),
      yy = mix(S.look[1] + 0.2, e[1], s),
      z = mix(S.look[2], e[2], s);
    up = Math.max(up, (Math.max(L.h(x, z) + 0.25 + 0.5 * s, L.c.water + 0.45) - yy) / s);
    if (!L.bush && s > 0.4 && agl < 30 && L.tree([x, yy, z]).d < 1.2) near = Math.min(near, Math.max(0.4, s - 0.3));
  }
  S.lift = damp(S.lift, clamp(up, 0, 16), up > S.lift ? 9 : 1.2, dt);
  S.near = damp(S.near ?? 1, near, near < (S.near ?? 1) ? 7 : 1, dt);
  e = add(mad(S.look, W, S.d * S.near), [0, S.y * S.near + S.lift, 0]);
  const H = houseAt(L, e, 4);
  if (H.d < 0.7) e = mad(e, H.n, 0.7 - H.d);
  e[1] = Math.max(e[1], surf(L, e[0], e[2]) + 0.38, L.c.water + 0.4);
  c.c = e;
  // what it looks at: a little over him, and later also the canopy
  let m = add(S.look, [0, rise, 0]);
  if (!air) {
    const b = u.cl.mid((u.mc ||= [0, 0, 0])),
      w = 0.22 * sst(0.3, 2.4, u.after),
      v = sub(b, m),
      l = len(v);
    m = mad(m, v, w * Math.min(1, 6 / Math.max(l, 0.1)));
    // the end sign is on the left: he moves to the right of it before it comes, on a screen that is wide enough
    const q = sst(-1.4, 1.2, u.after - (r.touch?.rest ?? 3)) * sst(1.2, 1.6, innerWidth / innerHeight),
      Q = [W[2], 0, -W[0]],
      o = dot(sub(m, p), Q) + 0.13 * S.d * S.near;
    m = mad(m, Q, -q * Math.max(0, o));
  } else if (!front) {
    const D = [Math.sin(S.h), 0, -Math.cos(S.h)],
      o = sst(T.done - 0.3, T.hands + 0.4, t) * sst(4, 16, agl);
    m = add(m, add(mul(D, 9 * o), [0, -0.5 * o, 0]));
  }
  const go = air && t < T.lines ? 5 : air ? 7 : 5;
  let F = nrm(damp3(c.F, nrm(sub(m, c.c)), go, dt));
  {
    const D = nrm(sub(p, c.c)),
      x = dot(F, D),
      lim = air ? 0.42 : 0.34;
    if (x < Math.cos(lim)) {
      const o = nrm(mad(F, D, -x));
      F = add(mul(D, Math.cos(lim)), mul(o, Math.sin(lim)));
    }
  }
  const R = nrm(cross(F, nrm(damp3(c.U, [0, 1, 0], 3, dt))));
  c.fov = damp(c.fov, fov, 2.4, dt);
  c.d = F;
  return { F, R, U: cross(R, F) };
};
