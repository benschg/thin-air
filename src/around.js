// Looking around on the screen: the right stick, the mouse or a second finger turns the picture about the pilot, or his head when
// one looks out of his helmet. The cameras know nothing of it. What they worked out is kept, and only the picture is turned.
import { clamp, damp, add, sub, mul, dot, cross, nrm, wrap } from './math.js';
import { houseAt } from './ragdoll.js';
const LONG = [1.3, 3.5], // so long the view stays where it was turned to, s: in flight, under the parachute
  BACK = 2.4, // and how fast it goes back then
  UNDER = 3.1; // so far above him the camera may go under the parachute, m, or the canopy would hide the ground
const about = (v, a) => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c];
};
export class Around {
  constructor() {
    this.home();
  }
  home() {
    this.yaw = this.up = 0;
    this.near = 1;
    this.idle = 99;
    this.held = false;
  }
  get on() {
    return Math.abs(this.yaw) + Math.abs(this.up) > 2e-3;
  }
  // to the right and up, rad. inside: out of the helmet
  move(x, y, inside) {
    this.idle = 0;
    this.yaw = inside ? clamp(this.yaw + x, -2.5, 2.5) : wrap(this.yaw + x);
    this.up = clamp(this.up + y, -1.5, 1.5);
  }
  // back to the picture as the camera wants it, before it works out the next one
  undo(c) {
    if (this.own) Object.assign(c, this.own);
    this.own = null;
  }
  turn(r, dt) {
    const c = r.cam;
    if (!this.held) this.idle += dt;
    const sails = r.phase === 'canopy';
    if (this.idle > LONG[+sails] && (r.phase === 'fly' || (sails && !r.touch))) {
      this.yaw = damp(this.yaw, 0, BACK, dt);
      this.up = damp(this.up, 0, BACK, dt);
    }
    if (!this.on) return;
    this.own = { c: c.c, F: c.F, R: c.R, U: c.U };
    // never quite straight up or down
    const pitch = Math.asin(clamp(c.F[1], -1, 1)),
      e = clamp(pitch + this.up, -1.42, r.camK === 1 ? 1.2 : 0.75) - pitch;
    this.up = e;
    const F0 = about(c.F, this.yaw),
      flat = nrm(cross(F0, [0, 1, 0])),
      k = Math.cos(e),
      s = Math.sin(e),
      tip = v => add(add(mul(v, k), mul(cross(flat, v), s)), mul(flat, dot(flat, v) * (1 - k))),
      all = v => tip(about(v, this.yaw));
    c.F = all(c.F);
    c.R = all(c.R);
    c.U = all(c.U);
    if (r.camK === 1) return;
    // round the pilot. where a rock, a house or the ground is in the way it comes closer
    const p = add(r.me.p, [0, 0.2, 0]),
      v = all(sub(c.c, p)),
      q = sails && !r.touch && v[1] > UNDER ? mul(v, UNDER / v[1]) : v,
      L = r.land;
    let far = 0.3;
    for (const f of [1, 0.85, 0.7, 0.55, 0.42]) {
      const a = add(p, mul(q, f));
      if (L.near(a, 8).d > 0.7 && a[1] > L.c.water + 0.6 && houseAt(L, a, 4).d > 0.6) {
        far = f;
        break;
      }
    }
    this.near = damp(this.near, far, far < this.near ? 14 : 2.5, dt);
    c.c = add(p, mul(q, this.near));
  }
}
