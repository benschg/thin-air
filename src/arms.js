// Steering with the arms. Both arms spread: gliding. Both pulled in: falling. One pulled in: a turn to that side, as with a real
// suit.
import { clamp, sst, damp, damp3, wrap, nrm, dot } from './math.js';
const REACH = 0.68; // metres from the neck to a controller with the arm stretched out, until it has been measured
const CALM = 0.6,
  SWING = 0.8; // seconds to hold the arms out before a jump, and how fast both hands have to go then, m/s
export class Arms {
  constructor() {
    this.max = [REACH, REACH];
    this.ext = [0.85, 0.85];
    this.x = 0;
    this.y = 0;
    this.fold = 0;
    this.lost = 0;
    this.pull = [0, 0];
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
  look(head, hands, dt) {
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
      const least = Math.min(...this.ext);
      // the arm that is pulled in lets its wing drop. and arms that lean like the wings of an aeroplane do the same
      let x = (this.ext[0] - this.ext[1]) * 1.45 - clamp((r[1] - l[1]) / s, -1, 1) * 1.25 * least;
      x = (Math.sign(x) * Math.max(0, Math.abs(x) - 0.07)) / 0.93;
      this.x = damp(this.x, clamp(x, -1, 1), 14, dt);
      const e = (this.ext[0] + this.ext[1]) / 2;
      this.y = damp(this.y, e > 0.82 ? (-(e - 0.82) / 0.18) * 0.48 : clamp((0.82 - e) / 0.68, 0, 1), 14, dt);
      // no arm out any more: no wing any more
      this.fold = sst(0.5, 0.12, Math.max(...this.ext));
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
      this.poise(head, hands, dt, wide, fast);
    } else {
      this.wide = false;
      this.in = false;
      this.last = null;
      this.swung = 0;
      if (this.lost > 0.6) {
        this.x = damp(this.x, 0, 3, dt);
        this.y = damp(this.y, 0, 3, dt);
        this.fold = 0;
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
      look = Math.atan2(head.f[0], -head.f[2]);
    return Math.abs(wrap(h - look)) < 1.1 ? h : look;
  }
}
