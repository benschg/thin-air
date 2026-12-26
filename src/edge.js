// The start: both stand on the edge. Juno goes first, then the player has three seconds to follow her. Where they stand, how they
// stand and jump, what the start is worth, and the camera until he is on his way. game.js calls it as long as the phase is 'edge'.
import { clamp, mix, sst, add, sub, mul, mad, dot, cross, nrm, damp, damp3, mix3, wrap } from './math.js';
import { Rig, lerp, posed, two, SOLE, ORIGIN } from './rig.js';
import { pose } from './pose.js';
import { exact } from './cloth.js';
import { houseAt } from './ragdoll.js';
import { give, num, TIME } from './score.js';
const GOES = [1.9, 1.1], // when she jumps, seconds after the start is given: the first time, and when he jumps again
  // for every second he does not wait he gets SOON, for every second he is late it costs LATE, MOST at the most
  SOON = 100,
  LATE = 100,
  MOST = 1000,
  AUTO = 1.5, // the head start the medals are made for, s: she has it when nobody is at the keys
  GIVES = 0.1, // whoever uses his three seconds gets back what goes beyond it: so much slower she flies until then
  DOWN = 0.24, // the jump: so long he goes down into his knees, s
  PUSH = 0.12, // and so long he pushes himself off, s
  SPEED = [3.5, 2.1], // how fast he is then, forward and up, m/s. FLIES: how fast up the flight itself has him begin
  FLIES = 0.6,
  JOIN = 1.7, // so long it takes until he is on the path that begins in the air above the ledge, s
  TURN = 1.6, // so long the camera takes to get behind him, s
  UP = [0, 1, 0],
  TALL = 1.045, // from the soles to the place he is drawn at
  APART = 2.2; // metres between the two
const way = h => [Math.sin(h), 0, -Math.cos(h)],
  right = w => [-w[2], 0, w[0]];
const STANDS = posed({ back: [-0.02, 0, 0], look: [0, -0.05], ...two({ h: [0.15, -0.08, 0.52], e: [0.8, 0.6, 0] }) }),
  CROUCH = posed({
    back: [-0.3, 0, 0],
    look: [0, 0.22],
    ...two({ h: [0.2, 0.26, 0.42], e: [0.7, 0.8, 0.1], k: [0.16, -1, 0] }),
  });
// ---------- where they stand: as far forward as the ledge is level, or on the skid of the helicopter. every line begins a few
// metres above its ledge (build/terrain.mjs). he, she: the ground between their feet, side: 1 when she is on his right
const LEDGE = 3.2,
  NET = 1.6;
export const ledge = L => {
  if (L.ledge_?.P === L.path) return L.ledge_;
  const a = L.path.at(0),
    d = L.path.dir(8),
    h = Math.atan2(d[0], -d[2]),
    w = way(h),
    r = right(w),
    at = (b, s, y) => add(mad(mad(a, w, b), r, s), [0, y, 0]);
  if (L.c.air) return (L.ledge_ = { P: L.path, h, side: 1, air: true, he: at(-0.13, 0, -1.55), she: at(-0.08, 1.5, -1.56) });
  const low = a[1] - LEDGE,
    known = new Map(),
    // to the next five centimetres, so that nothing has to be worked out twice
    foot = (b, s) => {
      const i = Math.round(b * 20),
        j = Math.round(s * 20),
        k = i * 4096 + j;
      let y = known.get(k);
      if (y === undefined) {
        const p = at(i / 20, j / 20, 0);
        known.set(k, (y = exact(L, p[0], p[2])));
      }
      return y;
    },
    // how far forward one can stand s metres to the right, with nothing in the way of the jump. easy: how much less level it may be
    lip = (s, easy = 1) => {
      for (let b = 2; b > -6.5; b -= 0.1) {
        const y = foot(b, s);
        let lo = y,
          hi = y;
        const bad = () => hi - lo > 0.2 * easy || lo < low - 0.55 * easy || hi > low + 0.5 * easy;
        for (let k = 0; k < 9 && !bad(); k++) {
          const y = foot(b + [0.15, 0, -0.15][k % 3], s + [-0.2, 0, 0.2][(k / 3) | 0]);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
        if (bad()) continue;
        // the ground is drawn as a net with a point every one or two metres: right at a sharp edge the net cuts the corner, and he
        // would stand in the air
        if ([0.25, 0.5, 0.75].some(f => (y - foot(b + 0.1 + NET * (1 - f), s)) * f > 0.17 * easy)) continue;
        if ([0.4, 0.8, 1.2, 1.7, 2.3].every(z => [-0.3, 0, 0.3].every(x => foot(b + z, s + x) < y + 0.09 * easy - 0.12 * z * z)))
          return b;
      }
      return null;
    },
    on = (b, s) => {
      const p = at(b, s, 0);
      return [p[0], exact(L, p[0], p[2]), p[2]];
    };
  let b0 = null,
    s0 = 0,
    easy = 1;
  for (; b0 === null && easy < 60; easy *= 1.6)
    for (let k = 0; b0 === null && k < 15; k++) b0 = lip((s0 = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35), easy);
  b0 ??= -3;
  // she beside him, on the side where the ledge reaches about as far. rather a little ahead of him than behind
  let best = [9, b0, s0 + APART];
  for (const d of [0, 0.2, -0.2, 0.4, 0.6, 0.8])
    for (const e of best[0] <= Math.abs(d) ? [] : [1, -1]) {
      const t = s0 + e * (APART + d),
        b = lip(t, easy / 1.6),
        k = b === null ? 9 : Math.abs(b - b0) - 0.2 * (b - b0) + Math.abs(d);
      if (k < best[0]) best = [k, b, t];
    }
  const [, b1, s1] = best;
  return (L.ledge_ = { P: L.path, h, side: Math.sign(s1 - s0), air: false, he: on(b0, s0), she: on(b1, s1) });
};
// ---------- somebody on his feet: he breathes, shifts his weight, looks about, and jumps
class Stand {
  // q: the ground between his feet, h: which way he looks, k: 1 or -1, so that the two do not move alike
  constructor(J, L, q, h, k) {
    this.rig = new Rig(J);
    this.J = J;
    this.q = q;
    this.t = 9 + k * 7.3;
    this.look = [0, -0.1];
    this.P = STANDS;
    this.w = way(h);
    this.X = right(this.w);
    this.own = p => this.bones(p);
    const y = (x, z) => (L.c.air ? q[1] : exact(L, x, z));
    this.feet = [1, -1].map(s => {
      const p = mad(mad(q, this.X, s * 0.135), this.w, s * k * 0.05),
        D = way(h + s * 0.12),
        up = clamp((y(p[0] + D[0] * 0.15, p[2] + D[2] * 0.15) - y(p[0] - D[0] * 0.06, p[2] - D[2] * 0.06)) / 0.21, -0.5, 0.5),
        d = nrm([D[0], up, D[2]]),
        n = nrm(cross(cross(D, UP), d));
      return {
        a: mad([p[0], y(p[0], p[2]), p[2]], n[1] < 0 ? mul(n, -1) : n, SOLE - 0.015),
        toe: d,
        knee: nrm(add(D, mul(this.X, s * 0.12))),
      };
    });
    this.y = Math.min(...this.feet.map(f => f.a[1])) - SOLE;
  }
  // body: what he is drawn from (Body in game.js). x: seconds since the jump began, negative before that. look: where to, as angles
  // to the right and up. hands: in the headset he holds himself as the player does
  step(dt, body, x, look, hands) {
    const t = (this.t += dt),
      s = Math.sin,
      c = x < 0 ? 0 : x < DOWN ? sst(0, DOWN, x) : 1 - 0.8 * sst(0, PUSH, x - DOWN),
      deep = x < DOWN ? c : 1,
      calm = 1 - sst(0, DOWN * 0.6, x),
      off = Math.max(0, x - DOWN),
      go = (off * off) / (2 * PUSH),
      sway = calm * (0.02 * s(t * 0.62) + 0.008 * s(t * 1.43 + 1)),
      breath = calm * s(t * 1.75),
      stir = calm * 0.02 * s(t * 0.8 + 1);
    this.look = this.look.map((v, i) => damp(v, look[i], i ? 4 : 4.6, dt));
    const [yaw, pit] = this.look,
      low = calm * Math.min(0, pit + 0.3),
      lean = 0.03 + calm * 0.012 * s(t * 0.9 + 2) + 0.4 * deep,
      U = nrm(add(mad(mul(UP, Math.cos(lean)), this.w, Math.sin(lean)), mul(this.X, sway * 0.6))),
      hip = mad(mad(this.q, this.X, sway), this.w, -0.02 - 0.11 * deep + go * SPEED[0]);
    hip[1] = this.y + TALL - ORIGIN - 0.27 * c - 0.006 * calm * (1 + s(t * 0.62) ** 2) + go * SPEED[1];
    body.f = U;
    body.u = nrm(cross(cross(U, mul(this.w, -1)), U));
    body.flut = 0.24 + 0.1 * s(t * 1.1) * s(t * 0.37);
    body.air = 0.1;
    this.p = mad(hip, U, ORIGIN);
    if (hands) {
      this.free(body);
      return;
    }
    const q = lerp(STANDS, CROUCH, deep);
    this.P = {
      ...q,
      back: [q.back[0] + 0.011 * breath + 0.4 * low, q.back[1] - sway * 1.2, q.back[2] - yaw * 0.16],
      look: [yaw * 0.84, q.look[1] + calm * (pit + 0.1)],
      hr: add(q.hr, [0.012 * breath + stir, stir, 0]),
      hl: add(q.hl, [0.012 * breath - stir * 0.6, -stir * 0.5, 0]),
    };
    this.solve(body, this.P, this.p, 1);
  }
  solve(body, P, p, k) {
    this.B = this.rig.solve(
      body.model([0, 0, 0]),
      P,
      k > 0 ? this.feet.map(f => ({ p: sub(f.a, p), k, toe: f.toe, knee: f.knee })) : [],
    );
    body.bones = this.own;
    body.feet = this.rig.feet;
  }
  bones(p) {
    return this.B.map(m => {
      const o = new Float32Array(m);
      o[12] += p[0];
      o[13] += p[1];
      o[14] += p[2];
      return o;
    });
  }
  // off the ground: within half a second he lies in the air as the flight has it (body.p). t: seconds since he left
  // returns whether there is still something to do
  fly(t, body, p) {
    if (body.bones !== this.own) return false;
    const k = sst(0, 0.55, t);
    if (k < 1) {
      this.solve(body, lerp(this.P, this.rig.read(pose(this.J, body.p)), k), p, 1 - sst(0.02, 0.12, t));
      return true;
    }
    this.free(body);
    return false;
  }
  // from here on the body holds itself
  free(body) {
    if (body.bones === this.own) delete body.bones;
    body.feet = null;
  }
}
// where somebody at p has to turn his head to see q, h: which way he stands
const toward = (p, q, h) => {
  const v = sub(q, p);
  return [
    clamp(wrap(Math.atan2(v[0], -v[2]) - h), -1.15, 1.15),
    clamp(Math.atan2(v[1] - 0.5, Math.hypot(v[0], v[2])), -0.95, 0.4),
  ];
};
// ---------- before the start: r is a new flight
export const waits = r => {
  const q = ledge(r.land);
  Object.assign(r, { phase: 'edge', edge: 0, begun: false, first: 0, lag: null, push: null, tau: -1, off: null, offM: null });
  r.mate ??= {};
  r.debt = r.spare = 0;
  r.peek = [0, 0];
  r.told = -9;
  r.stands = [q.he, q.she].map((p, i) => new Stand(r.J, r.land, p, q.h, i ? -1 : 1));
  r.me.v = mul(way(q.h), 0.01);
  r.cam.cut = true;
  onEdge(r, 0, {});
};
// how long she has been gone, s, negative as long as she is still there
export const since = r => (r.begun ? r.edge - r.first : -9);
export const begins = (r, soon) => {
  if (r.phase !== 'edge' || r.begun) return;
  r.begun = r.went = true;
  r.first = GOES[soon ? 1 : 0];
};
// he wants to jump. now: without going into his knees first, as in the headset, where he has just swung his arms
export const jumps = (r, now) => {
  if (r.phase !== 'edge' || !r.begun || r.lag !== null) return false;
  const g = since(r);
  if (g < 0) {
    if (r.edge > r.told + 1) {
      r.told = r.edge;
      r.pop(`Wait for ${r.land.c.rival}`, '', 0.8);
    }
    return false;
  }
  r.lag = g;
  if (now) r.leap();
  else r.push = 0;
  return true;
};
export const onEdge = (r, dt, inp) => {
  const L = r.land,
    h = ledge(L).h,
    [me, she] = r.stands,
    was = since(r);
  if (r.begun) r.edge += dt;
  const g = since(r),
    left = r.begun ? -g : 9;
  r.peek = r.peek.map((v, i) => damp(v, (i ? inp.y : inp.x) || 0, 3, dt));
  // she: a look at him, one down, and off
  if (g < 0) {
    const t = she.t,
      to =
        left < 0.75
          ? [0, -0.5]
          : r.begun || Math.sin(t * 0.5) > 0.35
            ? toward(she.p || she.q, me.p || me.q, h)
            : [0.3 * Math.sin(t * 0.7), -0.35 + 0.3 * Math.sin(t * 0.43)];
    she.step(dt, r.mateBody, DOWN + PUSH - left, to);
    Object.assign(r.mate, { p: she.p, v: mul(way(h), 0.01), s: 0, speed: 0, bank: 0, q: 0, open: 0, g: 1, gone: false });
  } else if (was < 0) {
    r.tau = 0;
    r.offM = sub(she.p, r.ref[0].p);
    r.mateBody.leap(way(h));
    r.sound?.('leap', 0.55);
  }
  for (const s of [0, 1, 2, 3]) if (was < s && g >= s) r.sound?.(s < TIME ? 'tick' : 'late', 1);
  // he
  if (r.auto && g >= AUTO - DOWN - PUSH) jumps(r);
  if (inp.a) jumps(r);
  if (r.push !== null) r.push += dt;
  const t = me.t,
    idle = [r.peek[0] * 0.9 + 0.12 * Math.sin(t * 0.5), -0.16 - 0.4 * sst(0.2, 0.9, Math.sin(t * 0.9)) + r.peek[1] * 0.5],
    see = g > 0 && g < 2.4 ? 1 : left < 0.6 ? 0.6 : 0,
    at = toward(me.p || me.q, r.mate.p, h);
  me.step(
    dt,
    r.body,
    r.push ?? -1,
    idle.map((v, i) => mix(v, at[i], see)),
    r.arms,
  );
  r.me.p = [...me.p];
  if (r.push >= DOWN + PUSH) r.leap();
};
// ---------- off he goes. from the place where he stood he comes to the path that begins above it: that is the one she flies too
const fade = t => {
  const k = clamp(t / JOIN, 0, 1);
  return 1 - k * k * k * (k * (k * 6 - 15) + 10);
};
export const aside = (off, t) => {
  if (t >= JOIN) return null;
  const v = mul(off, fade(t));
  v[1] += (SPEED[1] - FLIES) * t * Math.max(0, 1 - t / 1.2) ** 2;
  return v;
};
export const leaps = r => {
  const L = r.land,
    h = ledge(L).h,
    a = L.path.at(0),
    c = r.cam;
  r.phase = 'fly';
  r.me.v = [Math.sin(h) * SPEED[0], FLIES, -Math.cos(h) * SPEED[0]];
  if (!r.arms) r.body.leap(way(h)); // in the headset he already holds himself as he does
  r.t = 0;
  // nobody has given the start: he is in the air at once, as far behind her as ever
  if (r.lag === null) {
    r.tau = AUTO;
    r.me.p = [...a];
    r.stands = [];
    for (const b of [r.body, r.mateBody]) {
      delete b.bones;
      b.feet = null;
      b.leap(way(h));
    }
    r.mateState();
    return;
  }
  r.off = sub(r.me.p, a);
  r.spare = Math.max(0, Math.min(r.tau, TIME + DOWN + PUSH) - AUTO);
  c.from = { c: sub(c.c, r.me.p), F: c.F, U: c.U, fov: c.fov };
  if (r.mateDone !== null) r.mateDone -= r.edge;
  r.sound?.('leap', 1);
  const late = r.lag - TIME;
  if (late > 0) {
    const n = Math.min(MOST, Math.round((late * LATE) / 10) * 10);
    r.debt = n;
    r.pop(`${late.toFixed(1)} s late`, n ? num(-n) : '', 1.3);
  } else give(r, 'start', Math.round((-late * SOON) / 10) * 10);
};
// how much of her lead she gives back now, s
export const waiting = (r, dt) => {
  const q = Math.min(r.spare, GIVES * dt);
  r.spare -= q;
  return q;
};
// ---------- the camera while they stand: behind him, so that one sees the edge, her and the drop. it looks after her when she
// goes. where the mountain is at his back it stands beside them, as at the helicopter. e: where it is, m: where it looks, both
// from between his feet: towards her, up, ahead
const VIEWS = [
  { e: [0.25, 2.15, -3.8], m: [0.95, 0.35, 4], fov: 74 },
  { e: [0.3, 2.35, -2.7], m: [0.95, 0.2, 4], fov: 78 },
  { e: [-2.3, 2, -1.7], m: [1.5, 0.35, 2.4], fov: 74 },
  { e: [-3.3, 1.75, 2], m: [0.8, 0.7, 0.35], fov: 66 },
];
export const edgecam = (r, dt) => {
  const c = r.cam,
    L = r.land,
    d = ledge(L),
    { h, side, air, he, she } = d,
    k = r.camK,
    g = since(r),
    p = r.me.p,
    w = way(h + r.peek[0] * (air ? 0.3 : 0.7)),
    X = right(w),
    at = (w, X, [x, y, z]) => add(mad(mad(he, X, side * x), w, z), [0, y, 0]),
    // how far up it has to go so that nothing stands between it and the two
    over = e => {
      let up = 0;
      for (const q of [he, she])
        for (const s of [0.3, 0.6, 0.85, 1]) {
          const v = mix3(add(q, [0, 0.9, 0]), e, s);
          up = Math.max(up, (exact(L, v[0], v[2]) + 0.3 + 0.5 * s - v[1]) / s);
        }
      return up;
    };
  let e, m, fov;
  if (k === 1) {
    const [a, b] = r.stands[0].look,
      f = way(h + a),
      q = b - 0.12;
    e = r.stands[0].rig.O && !r.arms ? add(p, r.stands[0].rig.eyes(r.stands[0].B)) : add(p, [0, 0.62, 0]);
    e = mad(e, f, 0.12);
    m = add(mad(e, f, Math.cos(q)), [0, Math.sin(q), 0]);
    fov = 88;
  } else {
    d.from ??= air ? VIEWS[3] : VIEWS.find(v => over(at(way(h), right(way(h)), v.e)) < 0.7) || VIEWS[3];
    const v = k === 3 ? { e: [1.9, 1.1, 4.4], m: [0.85, 0.85, 0], fov: 58 } : d.from;
    e = at(w, X, k === 3 ? v.e : mul(v.e, (k === 2 ? 1.5 : 1) * (1 - 0.1 * sst(0, GOES[0] + TIME, r.edge))));
    m = at(w, X, v.m);
    fov = v.fov;
    m[1] += r.peek[1] * 1.5;
    if (!air) e[1] += clamp(over(e), 0, 6);
    const H = houseAt(L, e, 4);
    if (H.d < 0.8) e = mad(e, H.n, 0.8 - H.d);
  }
  const see = k === 1 ? 0 : 0.5 * sst(0, 0.5, g) * (1 - sst(1.5, 2.8, g)),
    cut = c.cut || !dt || c.seat !== k; // another camera: at once
  c.cut = false;
  c.seat = k;
  c.c = cut ? e : damp3(c.c, e, k === 1 ? 30 : 5, dt);
  let F = nrm(sub(m, c.c));
  if (see > 0) {
    // as far as he stays in the picture himself
    const to = nrm(sub(r.mate.p, c.c)),
      q = sub(add(p, [0, 0.75, 0]), c.c),
      wide = Math.tan((c.fov * Math.PI) / 360),
      turn = k => nrm(mix3(F, to, k)),
      out = f => {
        const R = nrm(cross(f, UP)),
          z = dot(q, f);
        return Math.abs(dot(q, R)) > 0.72 * wide * z || dot(q, cross(R, f)) > 0.36 * wide * z;
      };
    let lo = 0,
      hi = see;
    if (out(turn(hi))) for (let i = 0; i < 9; i++) out(turn((lo + hi) / 2)) ? (hi = (lo + hi) / 2) : (lo = (lo + hi) / 2);
    else lo = hi;
    F = turn(lo);
  }
  c.F = F = cut ? F : nrm(damp3(c.F, F, k === 1 ? 14 : 5, dt));
  c.fov = cut ? fov : damp(c.fov, fov, 5, dt);
  c.d = way(h);
  c.roll = 0;
  const R = nrm(cross(F, UP));
  return { F, R, U: cross(R, F) };
};
// after the jump: from there to where the camera flies along
export const joins = (r, F, U) => {
  const c = r.cam,
    o = c.from;
  if (!o) return { F, U };
  const k = sst(0, TURN, r.t);
  if (k >= 1) {
    c.from = null;
    return { F, U };
  }
  const p = r.me.p;
  c.c = mix3(add(p, o.c), c.c, r.camK === 1 ? sst(0, 0.25, r.t) : k); // in the helmet: with his head
  const g = r.land.near(c.c, 6);
  if (g.d < 0.7) c.c = mad(c.c, g.n, 0.7 - g.d);
  c.fov = mix(o.fov, c.fov, k);
  // he stays in the picture
  const to = nrm(sub(p, c.c)),
    pull = r.camK === 1 ? 0 : 2.4 * k * (1 - k);
  return { F: nrm(add(mix3(o.F, F, k), mul(to, pull))), U: nrm(mix3(o.U, U, k)) };
};
