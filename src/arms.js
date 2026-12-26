// Steering with the arms. Both arms spread: gliding. Both pulled in: falling. One pulled in: a turn to that side, as with a real
// suit. Nothing here needs a browser.
//
// look(head, hands, dt, more), once for every picture. All places in metres in the space of the room: x to the right, y up, z
// towards you for somebody who looks along -z; it does not matter which way he really stands.
//   head   {p: [x,y,z] between the eyes, f: [x,y,z] where they look, length 1}
//   hands  [left, right], each the place of the controller's grip (the middle of the fist) or null when it is not seen
//   dt     seconds since the last call
//   more   may be left out, and so may each of its fields:
//          turned [left, right]: the grip as a matrix of 16 numbers, column after column, as WebXR gives it (only its turning is
//                 used: x out of the back of the right hand and into the palm of the left one, y from the fingers to the wrist, z
//                 from the thumb to the little finger), or null. without it `wrist` stays 0
//          held   [left, right]: grip button down
//          trigger [left, right]: trigger down
//
// What comes out. The neck is taken to be 0.19 below the eyes and 0.09 behind them. "far" is the level distance from the neck.
//   ext    [left, right] how far each arm is out, 0..1: 0 at 44 % of the reach, 1 at 95 %. the reach (max) is measured while the
//          arms are held out on the edge, 0.68 before that. hands closer together than 46 % of both reaches count as pulled in
//   x      bank, -1..1, right is positive. an arm pulled in turns to its side: 1.45 for all of it. arms leaning like wings turn
//          to the lower side: 1.25 for one metre of height to one metre of width. the first 7 % do nothing. times `gain`
//   y      pitch, -1..1, down is positive. both arms fully out -0.48, ext 0.82 is 0, ext 0.14 is 1. `wrist` adds up to 0.45
//   fold   0..1 no arm out any more: he falls. begins when both ext are below 0.5, complete below 0.12
//   wrist  -1..1 both hands turned against how they lay when the arms were measured: 1 fingers or front edge (thumb side) up,
//          flatter, -1 down, steeper. nothing up to 9 degrees, all of it at 40, mean of both hands. only with both arms out: ext
//          of the shorter one from 0.55 (nothing) to 0.85 (all)
//   threw  0, or for a single call -1 or 1: one arm thrown up while the other goes down, a roll to the side of the one that goes
//          down (1: right). both hands faster than 1.7 m/s up and down at the same time, and within 0.3 s the line from hand to
//          hand steeper than 53 degrees. not again within 0.9 s. nobody banks that steeply: 39 degrees are a full bank.
//          it can start level, in a bank of up to 30 degrees to the same side, or in any bank to the other side
//   hip    0 or 1: the left or right hand is at the hip, or null. 0.34 to 0.85 below the neck and no farther than 0.44 from it.
//          of two hands the one whose button is down, otherwise the right one
//   held   as above
//   pull   [left, right] under the parachute: how far down, 0..1, from 0.10 above the neck to 0.45 below it
//   armed  the jump, 1: arms out to both sides (each 0.48 from the neck, 1.0 apart, level within 0.38, within 0.42 of the height
//          of the neck) and slower than 0.4 m/s for 0.6 s. `out` says how far that has got, 0..1
//   swing  the jump, 2: both hands the same way (down, up, forward, together or apart) faster than 0.8 m/s for 0.07 s
// The parachute by hand works only while `may` is set from outside:
//   grab   null, or the hand 0 or 1 that has squeezed grip or trigger at the hip, there or at most 0.4 s before it arrived
//   drew   true for a single call: that hand has moved 0.22 away, still squeezing. that is the pull. a trigger let go of before
//          that pulls as well
//   while `may` is set a hand that goes down to the hip steers nothing: it counts as if it were where the other one is
//
// Not built, but easy and safe in a living room: the wave-off. Before they pull, skydivers cross both arms over the head and
// open them again, two or three times, so that whoever is above them knows. Both hands above the eyes, closer than 0.3, then
// wider than 0.7, twice within 2 s.
import { clamp, sst, damp, damp3, wrap, nrm, dot } from './math.js';
const REACH = 0.68; // metres from the neck to a controller with the arm stretched out, until it has been measured
const CALM = 0.6,
  SWING = 0.8, // seconds to hold the arms out before a jump, and how fast both hands have to go then, m/s
  TILT = [0.16, 0.7], // turning the hands: from here on it counts, and that is all of it, rad
  TRIM = 0.45, // what it adds to the pitch
  THROW = { v: 1.7, up: 0.8, soon: 0.3, rest: 0.9 }, // the roll: speed of each hand, sine of the line between them, seconds
  CALM_ROLL = 0.75, // so long the arms steer nothing after a throw, s
  HIP = { up: 0.34, low: 0.85, far: 0.44, more: 0.05 }, // where the hip is, seen from the neck. more: easier to stay than to come
  DRAW = 0.22; // so far the hand has to come away from the hip, m
// how steeply an arm goes up from the neck, rad
const rise = (n, h) => Math.atan2(h[1] - n[1] + 0.05, Math.max(0.05, Math.hypot(h[0] - n[0], h[2] - n[2])));
export class Arms {
  constructor() {
    this.max = [REACH, REACH];
    this.ext = [0.85, 0.85];
    this.x = 0;
    this.y = 0;
    this.fold = 0;
    this.lost = 0;
    this.pull = [0, 0];
    this.gain = 1;
    this.wrist = this.threw = 0;
    this.hip = this.grab = null;
    this.held = [false, false];
    this.may = this.drew = false;
    this.lie = [null, null];
    this.press = [9, 9];
    this.still = 0;
    this.at = [false, false];
    this.flung = this.flew = 0;
    this.since = 9;
    this.last = null;
    this.vel = [
      [0, 0, 0],
      [0, 0, 0],
    ];
    this.rest();
  }
  // back to the edge: the arms have to be held out again before they can jump
  rest() {
    this.calm = 0;
    this.armed = false;
    this.swung = 0;
    this.away = 0;
    this.aim = 0;
  }
  // head: {p, f: where it looks}. hands: [left, right] places or null, all in the space of the room
  look(head, hands, dt, more = {}) {
    this.turned = more.turned || [null, null];
    this.held = [0, 1].map(i => !!(hands[i] && more.held?.[i]));
    const trigger = [0, 1].map(i => !!(hands[i] && more.trigger?.[i]));
    this.press = this.press.map((t, i) => (this.held[i] || trigger[i] ? (t === 9 ? 0 : Math.min(8, t + dt)) : 9));
    this.threw = 0;
    this.drew = false;
    this.since += dt;
    const n = (this.neck = [head.p[0] - head.f[0] * 0.09, head.p[1] - 0.19 - head.f[1] * 0.09, head.p[2] - head.f[2] * 0.09]);
    this.raw = hands.map(h => (h ? Math.hypot(h[0] - n[0], h[2] - n[2]) : null));
    const seen = this.raw.every(r => r !== null);
    this.lost = seen ? 0 : this.lost + dt;
    if (seen) {
      const [l, r] = hands,
        gap = Math.hypot(l[0] - r[0], l[2] - r[2]),
        s = Math.max(0.3, gap);
      this.raw.forEach((r, i) => {
        if (r > this.max[i]) this.max[i] = damp(this.max[i], Math.min(1, r), 3, dt);
      });
      // hands that are close to each other are both in, wherever they are: at the belly or stretched out in front
      const both = sst(0.46, 0.26, gap / (this.max[0] + this.max[1]));
      this.raw.forEach((r, i) => {
        this.ext[i] = damp(this.ext[i], clamp((r / this.max[i] - 0.44) / (0.95 - 0.44), 0, 1) * (1 - both), 16, dt);
      });
      const least = Math.min(...this.ext),
        after = this.since < CALM_ROLL,
        // on the way to the handle of the parachute a hand does not steer
        E = this.ext.map((e, i) => (this.may ? e + Math.max(0, this.ext[1 - i] - e) * sst(0.1, 0.3, n[1] - hands[i][1]) : e));
      // the arm that is pulled in lets its wing drop. and arms that lean like the wings of an aeroplane do the same
      let x = (E[0] - E[1]) * 1.45 - clamp((r[1] - l[1]) / s, -1, 1) * 1.25 * least;
      x = (Math.sign(x) * Math.max(0, Math.abs(x) - 0.07)) / 0.93;
      this.x = damp(this.x, after ? 0 : clamp(x * this.gain, -1, 1), 14, dt);
      this.tilt(hands, n, least, dt);
      const e = (E[0] + E[1]) / 2;
      this.y = damp(
        this.y,
        after
          ? -0.2
          : clamp(
              (e > 0.82 ? (-(e - 0.82) / 0.18) * 0.48 : clamp((0.82 - e) / 0.68, 0, 1)) - this.wrist * TRIM * this.gain,
              -1,
              1,
            ),
        14,
        dt,
      );
      // no arm out any more: no wing any more
      this.fold = after ? 0 : sst(0.5, 0.12, Math.max(...E));
      // hanging under the parachute: how far down each hand pulls, from beside the head to the hips
      this.pull = hands.map(h => clamp((n[1] + 0.1 - h[1]) / 0.55, 0, 1));
      // how the hands move, seen from the head
      const now = [head.p, l, r].map(p => [...p]),
        L = this.last;
      this.last = now;
      if (L)
        this.vel = this.vel.map((v, i) =>
          damp3(
            v,
            now[i + 1].map((q, k) => (q - L[i + 1][k] - now[0][k] + L[0][k]) / Math.max(dt, 0.001)),
            30,
            dt,
          ),
        );
      const fast = Math.max(...this.vel.map(v => Math.hypot(...v)));
      // held out to both sides, about level
      const wide =
        this.raw.every(q => q > 0.48) &&
        s > 1.0 &&
        Math.abs(l[1] - r[1]) < 0.38 &&
        [l, r].every(h => Math.abs(h[1] - n[1]) < 0.42);
      this.wide = wide && fast < 0.9;
      this.in = Math.max(...this.ext) < 0.55;
      this.fling(l, r, dt);
      this.reach(head, hands, trigger);
      this.poise(head, hands, dt, wide, fast);
      // who has jumped without holding the arms out first shows in the air how the hands lie flat
      this.still = !this.lie[0] && this.turned[0] && this.turned[1] && wide && fast < 0.4 ? this.still + dt : 0;
      if (this.still > 1) this.measure(head, hands);
    } else {
      this.wide = false;
      this.in = false;
      this.last = null;
      this.swung = 0;
      this.flung = 0;
      this.hip = this.grab = null;
      this.at = [false, false];
      this.wrist = damp(this.wrist, 0, 3, dt);
      if (this.lost > 0.6) {
        this.x = damp(this.x, 0, 3, dt);
        this.y = damp(this.y, 0, 3, dt);
        this.fold = 0;
      }
    }
  }
  // how both hands are turned, against how they lay when the arms were measured. an arm that is raised or that leans takes its
  // hand along: that does not count
  tilt(hands, n, least, dt) {
    let sum = 0,
      k = 0;
    hands.forEach((h, i) => {
      const m = this.turned[i],
        o = this.lie[i];
      if (!m || !o) return;
      const y = v => clamp(m[1] * v[0] + m[5] * v[1] + m[9] * v[2], -1, 1),
        part = v => clamp(v, -0.9, 0.9);
      sum += part(Math.asin(y(o.front))) + part(Math.asin(y(o.out)) - rise(n, h));
      k++;
    });
    const a = k === 2 ? sum / 2 : 0,
      w = Math.sign(a) * clamp((Math.abs(a) - TILT[0]) / (TILT[1] - TILT[0]), 0, 1) * sst(0.55, 0.85, least);
    this.wrist = damp(this.wrist, w, 10, dt);
  }
  // how the hands lie now is how they lie flat. ahead: across the arms, a: from left to right
  flat(hands, a) {
    this.lie = hands.map((h, i) => {
      const m = this.turned?.[i];
      if (!m || !h) return this.lie[i];
      const own = v => [0, 4, 8].map(c => m[c] * v[0] + m[c + 1] * v[1] + m[c + 2] * v[2]),
        r = rise(this.neck, h),
        s = i ? 1 : -1,
        c = Math.cos(r);
      return {
        front: own([a[2], 0, -a[0]]),
        out: own([a[0] * s * c, Math.sin(r), a[2] * s * c]),
        back: own([-a[0] * s * Math.sin(r), c, -a[2] * s * Math.sin(r)]),
      };
    });
  }
  // which way the back of hand i looks now, or null: up, when it lies flat
  back(i) {
    const m = this.turned?.[i],
      v = this.lie[i]?.back || [i ? 1 : -1, 0, 0];
    return m && [0, 1, 2].map(k => m[k] * v[0] + m[k + 4] * v[1] + m[k + 8] * v[2]);
  }
  // one arm thrown up, the other down
  fling(l, r, dt) {
    const [u, v] = this.vel,
      d = [r[0] - l[0], r[1] - l[1], r[2] - l[2]],
      up = d[1] / Math.max(0.2, Math.hypot(...d));
    if (Math.min(Math.abs(u[1]), Math.abs(v[1])) > THROW.v && u[1] * v[1] < 0) {
      this.flung = THROW.soon;
      this.flew = v[1] < 0 ? 1 : -1;
    }
    if (this.flung > 0 && this.since > THROW.rest && -up * this.flew > THROW.up) {
      this.threw = this.flew;
      this.since = 0;
      this.flung = 0;
    }
    this.flung = Math.max(0, this.flung - dt);
  }
  // the hands at the hips, and what they do there
  reach(head, hands, trigger) {
    const n = this.neck;
    this.at = hands.map((h, i) => {
      const e = this.at[i] ? HIP.more : 0,
        low = n[1] - h[1];
      return low > HIP.up - e && low < HIP.low + e && this.raw[i] < HIP.far + e;
    });
    // squeezed at the hip, or just before it got there: whoever always makes a fist does not pull by chance
    const on = i => this.press[i] < 9,
      by = [1, 0].filter(i => this.at[i]);
    this.hip = by.find(on) ?? by[0] ?? null;
    if (!this.may) {
      this.grab = this.from = null;
      return;
    }
    const away = i => Math.hypot(...hands[i].map((q, k) => q - head.p[k] - this.from[k]));
    if (this.grab === null) {
      if (this.hip !== null && this.press[this.hip] < 0.4) {
        this.grab = this.hip;
        this.from = hands[this.grab].map((q, k) => q - head.p[k]);
        this.pulls = trigger[this.grab];
      }
    } else if (!on(this.grab)) {
      this.drew = this.pulls;
      this.grab = null;
    } else {
      this.pulls &&= trigger[this.grab];
      if (away(this.grab) > DRAW) {
        this.drew = true;
        this.press[this.grab] = 8; // once is enough
        this.grab = null;
      }
    }
  }
  // the jump: first the arms are out and still, that measures them. then both of them swing, whichever way, as long as it is the
  // same for both. turning round or leaning is no swing
  poise(head, hands, dt, wide, fast) {
    if (!this.armed) {
      this.calm = wide && fast < 0.4 ? this.calm + dt : Math.max(0, this.calm - dt * 2);
      if (this.calm >= CALM) {
        this.armed = true;
        this.away = 0;
        this.swung = 0;
        this.aim = this.measure(head, hands);
      }
      return;
    }
    this.away = wide ? 0 : this.away + dt;
    const [l, r] = hands,
      a = nrm([r[0] - l[0], 0, r[2] - l[2]]),
      f = [a[2], 0, -a[0]],
      [u, v] = this.vel,
      both = Math.min(
        Math.hypot((u[1] + v[1]) / 2, (dot(u, f) + dot(v, f)) / 2, (dot(v, a) - dot(u, a)) / 2),
        1.6 * Math.hypot(...u),
        1.6 * Math.hypot(...v),
      );
    this.swung = both > SWING ? this.swung + dt : Math.max(0, this.swung - dt);
    if (this.away > 1.2) this.rest();
  }
  // how far the holding still has got, 0..1
  get out() {
    return this.armed ? 1 : Math.min(1, this.calm / CALM);
  }
  get swing() {
    return this.armed && this.swung > 0.07;
  }
  // the arms are out: that is how long they are, and straight ahead is across them. returns the heading in the room
  measure(head, hands, wide = true) {
    if (!hands.every(Boolean) || !this.raw) return Math.atan2(head.f[0], -head.f[2]);
    this.max = this.raw.map((r, i) => clamp(wide ? r : Math.max(r, this.max[i]), 0.5, 1.0));
    const [l, r] = hands,
      dx = r[0] - l[0],
      dz = r[2] - l[2],
      h = Math.atan2(dz, dx),
      look = Math.atan2(head.f[0], -head.f[2]),
      on = Math.abs(wrap(h - look)) < 1.1 ? h : look;
    if (wide || this.wide) this.flat(hands, [Math.cos(on), 0, Math.sin(on)]);
    return on;
  }
}
