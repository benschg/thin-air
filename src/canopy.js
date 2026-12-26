// The parachute: a seven cell canopy as it is used for jumping off mountains, 22 square metres, for one person with his things.
// How it opens, how it flies, and what shape it has at every moment.
// The shape is a net of 29 by 13 points, the lower skin: the pictures (chute.js) and the cloth (cloth.js) both work with these
// points, so that it lands as the thing that flew.
import { clamp, mix, sst, sub, mul, mad, dot, len, nrm, cross, damp } from './math.js';
import { polar } from './flight.js';
// ---------- the numbers everybody may use. m, s, m/s. level air: with wind it drifts along
// FLY: hands up. BRAKE: both hands at the chest, for as long as one likes. DIVE: both front risers pulled.
export const FLY = { speed: 10.7, sink: 4.6, glide: 2.33 },
  BRAKE = { speed: 7.4, sink: 3.3, glide: 2.24 },
  DIVE = { speed: 12.8, sink: 7.6, glide: 1.68 };
// from the hand on the pilot chute until it flies: how long that takes and how much height it costs when he comes in flat and at
// the usual speed. FLARE: between these heights over the ground, in metres, both hands go down for a soft landing
export const OPENING = { time: 3.2, height: 32 },
  FLARE = { from: 4.5, to: 1.5 };
// at this height over the ground the reserve opens by itself, and earlier for somebody who comes down steeply: it needs the time
export const PULL = 46,
  fires = v => Math.max(PULL, 24 - v[1] * 1.4);
// ---------- the opening, seconds after the pull: the hand reaches back, throws the small chute, its bridle stretches, the pin
// comes out, the lines run out, the cells fill from the middle, the slider comes down, the end cells pop open, the hands take the
// toggles
export const T = {
    reach: 0.26,
    throw: 0.38,
    pin: 0.64,
    lines: 0.92,
    fill: 0.94,
    slide: 1.22,
    down: 2.2,
    ends: 2.3,
    done: 2.7,
    hands: 2.95,
  },
  SELF = 0.4; // SELF: the reserve needs no hand
export const NU = 29,
  NV = 13,
  CELLS = 7,
  SPAN = 7.1,
  CHORD = 3.15,
  ROWS = [1, 4, 7, 10]; // ROWS: at which rows of points the four groups of lines, A to D, hold it
const ARC = 0.86,
  RAD = SPAN / 2 / ARC,
  HIGH = 3.72,
  G = 9.81; // half the angle it is bent over, how high its middle is over the shoulders
// lift and drag over speed squared (1/m), by how far both hands are down, 0..1
const lift = b => 0.0661 + 0.108 * b + 0.066 * b * b,
  drag = b => 0.0264 + 0.065 * b + 0.0036 * b * b;
const tilt = (u, t, w, k, c, dt) => {
  // a pendulum: u is pulled towards t, w is how fast it turns
  const x = cross(u, t);
  for (let i = 0; i < 3; i++) w[i] = (w[i] + x[i] * k * dt) / (1 + c * dt);
  const d = cross(w, u);
  for (let i = 0; i < 3; i++) u[i] += d[i] * dt;
  const l = len(u) || 1;
  for (let i = 0; i < 3; i++) u[i] /= l;
};
export class Canopy {
  // v: how fast he comes in. self: it opened by itself
  constructor(v, self = false) {
    this.t = self ? SELF : 0;
    this.self = self;
    this.v = [...v];
    const f = [v[0], 0, v[2]],
      l = len(f) || 1;
    this.h = Math.atan2(f[0], -f[2]);
    this.up = mul(nrm(v), -1);
    this.w = [0, 0, 0];
    this.fwd = mul(f, 1 / l);
    this.l = this.r = this.d = this.e = 0;
    this.open = 0;
    this.slide = 0;
    this.bank = 0;
    this.stall = 0;
    this.deep = 0;
    this.g = 1;
    this.air = len(v);
    this.turn = 0;
    this.flat = null;
    this.said = {};
    this.sway = (Math.random() - 0.5) * 0.9;
    this.G = new Float32Array(NU * NV * 4);
    this.fill = new Float32Array(CELLS);
    this.at = 0;
  }
  get flying() {
    return this.t >= T.done;
  }
  // one step. hand: {l,r: how far down, 0..1, d: front risers, e: more of them on the left (-) or on the right}. wind: how the air
  // moves or null. under: metres to the ground. returns nothing, changes v. say: what is to be heard
  step(dt, hand, wind, under, say) {
    const t0 = this.t,
      t = (this.t += dt),
      v = this.v,
      on = (k, at) => {
        if (t0 < at && t >= at && !this.said[k]) {
          this.said[k] = 1;
          say?.(k);
        }
      };
    on('throw', T.throw);
    on('pin', T.pin);
    on('crack', T.fill + 0.1);
    on('slide', T.slide + 0.2);
    on('ends', T.ends);
    on('hands', T.hands);
    const u = wind ? sub(v, wind) : [...v],
      s = len(u) || 0.01,
      f = mul(u, 1 / s);
    this.air = s;
    // hands: nobody can pull faster than this
    const can = sst(T.done, T.hands + 0.15, t),
      go = (a, b) => {
        const c = damp(a, b * can, 9, dt),
          m = 2.6 * dt;
        return a + clamp(c - a, -m * 1.4, m);
      };
    this.l = go(this.l, hand.l);
    this.r = go(this.r, hand.r);
    this.d = damp(this.d, (hand.d || 0) * can, 3, dt);
    this.e = damp(this.e, (hand.e || 0) * can, 3, dt);
    // how far it is open: with the slider up only the middle breathes
    const o =
      t < T.fill ? 0 : t < T.slide ? mix(0, 0.3, sst(T.fill, T.slide, t)) : mix(0.3, 1, (t - T.slide) / (T.ends + 0.1 - T.slide));
    this.open = clamp(o, 0, 1);
    this.slide = sst(T.slide, T.down, t);
    let up = mad([0, 1, 0], f, -f[1]);
    up = len(up) > 1e-3 ? nrm(up) : [...this.fwd];
    const right = cross(f, up);
    let a = [0, -G, 0];
    // the suit still flies while the hand is at the small chute, and less and less so
    const suit = 1 - sst(0.1, T.fill, t);
    if (suit > 0) {
      const [cl, cd] = polar(-0.35),
        q = s * s * suit;
      a = mad(a, up, cl * q);
      a = mad(a, f, -(cd + 0.0016 * sst(T.throw, T.pin, t)) * q);
    }
    // a bag of air that grows brakes first, straight against the way he goes; then it becomes a wing. more than four and a half
    // times his weight it never gives him
    const W = sst(0.42, 1, this.open),
      B = this.open > 0 ? 0.003 + 0.105 * this.open ** 1.55 : 0;
    let k = B * (1 - W);
    if (this.open > 0) k = Math.min(k, (4.4 * G) / (s * s));
    a = mad(a, f, -(k + 0.0018 * (1 - suit)) * s * s);
    let b = (this.l + this.r) / 2;
    const D = this.r - this.l,
      st = this.stall,
      held = b;
    if (W > 0) {
      // in the flare nobody pulls more than it takes to float: he would only climb, and fall from there
      if (b > 0.3 && v[1] > -0.9 && !st && t > T.hands) {
        const q = Math.min(s, 17) * s * Math.cos(this.bank),
          need = (G - (v[1] + 0.12) * 7) / q;
        b = Math.min(b, clamp(Math.sqrt(Math.max(0, 0.669 + 15.15 * (need - 0.0661))) - 0.818, 0.12, 1));
      }
      let kl = lift(b) * (1 - 0.42 * this.d * (1 - b)),
        kd = drag(b) * (1 - 0.21 * this.d * (1 - b)) + 0.03 * D * D;
      kl = mix(kl, 0.026, st);
      kd = mix(kd, 0.088, st); // close to the ground it carries a little better
      const e = sst(6, 1, under);
      kl *= 1 + 0.1 * e;
      kd *= 1 - 0.12 * e;
      const c = Math.min(s, 17),
        q = c * s;
      this.bank = damp(this.bank, (D * 0.8 + this.e * 0.95) * (1 - 0.7 * st) * sst(3, 8, s), 3.4, dt);
      const L = Math.min(kl * q, 3.6 * G) * W,
        cb = Math.cos(this.bank),
        sb = Math.sin(this.bank);
      a = mad(mad(mad(a, up, L * cb), right, L * sb), f, -Math.min(kd * q, 4 * G) * W);
    } else this.bank = 0;
    // both hands all the way down for too long, or hardly any wind left: it stalls, falls back and has to breathe in again
    const slow = W > 0.9 && (held > 0.86 || (s < 4.6 && held > 0.5));
    this.deep = slow ? this.deep + dt * (held > 0.86 ? 1 : 1.6) : Math.max(0, this.deep - dt * 1.6);
    if (this.deep > 3.1) this.stall = damp(st, 1, 3.2, dt);
    else this.stall = damp(st, 0, held < 0.55 ? 1.7 : 0.5, dt);
    if (this.stall < 0.002) this.stall = 0;
    if (this.deep > 3.1 && !this.said.stall) {
      this.said.stall = 1;
      say?.('stall');
    }
    for (let i = 0; i < 3; i++) v[i] += a[i] * dt;
    const T_ = [a[0], a[1] + G, a[2]],
      tl = len(T_);
    this.g = damp(this.g, tl / G, 12, dt);
    this.f = T_;
    // which way it goes: a wing that opens looks about for a moment
    const fl = Math.hypot(u[0], u[2]);
    if (fl > 1.2) {
      const h = Math.atan2(u[0], -u[2]),
        d = Math.atan2(Math.sin(h - this.h), Math.cos(h - this.h));
      const was = this.h;
      this.h += d * (1 - Math.exp(-6 * dt));
      this.turn = damp(this.turn, dt > 0 ? Math.atan2(Math.sin(this.h - was), Math.cos(this.h - was)) / dt : 0, 8, dt);
    }
    if (this.open > 0 && t < T.done + 0.6) {
      const y = this.sway * Math.sin((t - T.fill) * 2.6) * Math.exp(-(t - T.fill) * 1.1) * G * 0.55;
      v[0] += -this.fwd[2] * y * dt;
      v[2] += this.fwd[0] * y * dt;
    }
    // he hangs below it like a weight on a rope: where the lines pull, there it is
    if (t < T.lines) {
      const x = mul(f, -1);
      for (let i = 0; i < 3; i++) this.up[i] = x[i];
      this.w.fill(0);
    } else {
      const q = nrm(tl > 1 ? T_ : [0, 1, 0]);
      if (st > 0) for (let i = 0; i < 3; i++) q[i] -= this.fwd[i] * 0.55 * st;
      const w2 = (G / 3.6) * clamp(tl / G, 0.6, 3.2);
      tilt(this.up, nrm(q), this.w, w2, 1.15 + 0.9 * sst(T.done, T.done + 4, t), dt);
    }
    const c = Math.sin(this.h),
      e = -Math.cos(this.h),
      x = [c, 0, e],
      y = mad(x, this.up, -dot(x, this.up));
    this.fwd = nrm(len(y) > 0.05 ? y : x);
  }
  // the place of every point, seen from between the shoulders: G holds x to the right, y along the lines, z back, and how full of
  // air it is there. s: -1 left .. 1 right, v: 0 front .. 1 back
  shape(time) {
    const G_ = this.G,
      t = this.t,
      o = this.open,
      st = this.stall,
      run = sst(T.pin, T.lines, t),
      deep = clamp((this.l + this.r) / 2, 0, 1),
      br = 0.004 + 0.0014 * this.air;
    for (let i = 0, p = 0; i < NU; i++) {
      const s = (i / (NU - 1)) * 2 - 1,
        m = Math.abs(s),
        A = s * ARC;
      // the middle first, the ends last, and those with a snap
      const lag = clamp(o * 1.75 - m * 0.75, 0, 1),
        end = m > 0.7 ? sst(T.ends - 0.12, T.ends + 0.2, t) : 1,
        e = lag * lag * (3 - 2 * lag),
        ew = e * mix(mix(1, 0.62, sst(0.7, 1, m)), 1, end),
        wild = (1 - e) * (o > 0 ? 1 : 0.4);
      const a = A * ew,
        R = RAD * mix(0.55, 1, e),
        cx = Math.sin(a) * R + s * 0.13 * (1 - e),
        cy =
          HIGH -
          RAD +
          Math.cos(A * mix(1.35, 1, end) * mix(1, 1, e)) * RAD -
          (1 - e) * 0.55 -
          (1 - end) * sst(0.7, 1, m) * 0.55 * e,
        chord = CHORD * (1 - 0.09 * m * m * m * m);
      const pull = mix(sst(0.1, -0.55, s) * this.l, 0, 0) + sst(-0.1, 0.55, s) * this.r;
      for (let j = 0; j < NV; j++, p += 4) {
        const v = j / (NV - 1),
          x = (v - 0.3) * chord;
        // full: bent downwards from side to side, a little nose down, the lower skin nearly flat
        let bx = cx + Math.sin(a) * 0,
          by = cy + x * 0.085 - 0.05 * Math.sin(Math.PI * v),
          bz = x;
        const w = clamp((v - 0.56) / 0.44, 0, 1),
          q = pull * w * w * (3 - 2 * w);
        by -= q * 0.86;
        bz -= q * 0.34;
        // it breathes, and trembles where the wind leaves it
        const n = Math.sin(time * 5.1 + s * 3.1 + v * 4) * br + Math.sin(time * 11.7 - s * 7 + v * 9) * br * 0.45 * (v + 0.2);
        by += n;
        bz += n * 0.4;
        if (st > 0) {
          const k = st * (0.55 + 0.45 * Math.sin(time * 7 + s * 5));
          by -= st * (0.75 * m * m + 0.45 * v + 0.22 * k * v);
          bz += st * (m * m * 1.25 - 0.25 * v);
          bx *= 1 - 0.22 * st * m;
        }
        if (e < 1) {
          // a narrow bundle of folds that beats in the wind
          const f = 1 - e,
            z = Math.sin(j * 2.4 + i * 1.7),
            y0 = HIGH - 0.95 + 1.25 * (1 - m) * (0.6 + 0.4 * run) + 0.1 * z,
            x0 = s * 0.17 + 0.1 * Math.sin(j * 1.9 + i * 0.8),
            z0 = (v - 0.35) * mix(0.5, 1.1, sst(0, 0.3, o)) + 0.07 * z;
          const b = wild * (0.05 + 0.1 * o);
          bx = mix(bx, x0, f) + Math.sin(time * 31 + j * 1.3 + i * 0.4) * b;
          by = mix(by, y0, f) + Math.sin(time * 27 + j * 0.9 - i * 0.7) * b;
          bz = mix(bz, z0, f) + Math.sin(time * 36 + i * 0.9 + j) * b;
        }
        if (run < 1) {
          // still a packet on its way out of the container
          const z = Math.sin(j * 2.4 + i * 1.7) * 0.04,
            y = mix(0.05, HIGH - 0.6, run);
          bx = mix(s * 0.16 + z, bx, run * run);
          by = mix(y + (0.5 - v) * 0.16 + z, by, run * run);
          bz = mix((v - 0.5) * 0.22 + z, bz, run * run);
        }
        G_[p] = bx;
        G_[p + 1] = by;
        G_[p + 2] = bz;
        G_[p + 3] = e * mix(0.35, 1, end) * (1 - 0.62 * st * (0.5 + m * 0.5)) * (1 - 0.0 * deep);
      }
    }
    for (let c = 0; c < CELLS; c++) this.fill[c] = G_[((c * 4 + 2) * NV + 4) * 4 + 3];
  }
}
// the shape it has in quiet flight: what the lengths of cloth and lines are taken from
export const still = () => {
  const c = new Canopy([0, 0, -11]);
  c.t = 9;
  c.open = c.slide = 1;
  c.l = c.r = 0;
  c.air = 0;
  c.shape(0);
  return c.G;
};
