// One flight: the edge, the jump, the line, the ground coming up, and how it ends.
import { Around } from './around.js';
import { clamp, mix, sst, add, sub, mad, mul, dot, len, nrm, cross, damp, damp3, mix3, basis, mm, xfv } from './math.js';
import { Flyer, pilot } from './flight.js';
import { pose, blend, FLAT } from './pose.js';
import { vn3 } from './noise.js';
import { under } from './arch.js';
import { Puffs } from './puffs.js';
import { Doll, groundAt, houseAt } from './ragdoll.js';
import { windOf, air } from './wind.js';
import { chosen, watch, blank, demo } from './suits.js';
import { begin, give, along, quiet } from './score.js';
import { path, wayNow } from './way.js';
import { late, tooLow, pulled, hop, hops, judge, beacon } from './spot.js';
import { PULL, fires } from './canopy.js';
import { Under } from './landing.js';
import { landcam } from './landcam.js';
import { waits, begins, jumps, onEdge, leaps, aside, waiting, edgecam, joins } from './edge.js';
const AMBER = [0.95, 0.42, 0.08],
  TEAL = [0.1, 0.52, 0.58];
const n1 = (t, k) => vn3(t, k * 7.3, k * 3.1) * 2 - 1;
const DUST = {
  ridge: [0.86, 0.88, 0.92],
  rift: [0.62, 0.34, 0.2],
  fjord: [0.42, 0.42, 0.38],
  churfirsten: [0.37, 0.35, 0.28],
  eiger: [0.4, 0.39, 0.37],
  lauterbrunnen: [0.35, 0.33, 0.27],
  matterhorn: [0.46, 0.4, 0.34],
  everest: [0.86, 0.89, 0.94],
  maunakea: [0.44, 0.27, 0.18],
};
// how a flyer lies in the air
class Body {
  constructor(J, h) {
    this.J = J;
    this.f = [Math.sin(h), -0.25, -Math.cos(h)];
    this.u = [0, 1, 0];
    this.p = FLAT;
    this.roll = 0;
    this.flut = 0.4;
    this.fold = 0;
  }
  // the moment before: upright, leaning over the edge, the arms a little out, the wings slack
  leap(d) {
    this.f = nrm(add(mul(d, 0.42), [0, 0.91, 0]));
    this.u = nrm(cross(cross(this.f, mul(d, -1)), this.f));
    this.p = { ...FLAT, arch: -0.06, sweep: 0.42, up: 0.1, elbow: 0.1, spread: -0.13, knee: 0.16, look: [0, -0.75] };
    this.air = 0.05;
  }
  // fold: how far the arms lie at the body, 0..1
  hold(f, dt, o = {}) {
    this.fold = f.fold || 0;
    const v = nrm(f.v),
      q = f.q,
      b = f.bank,
      aoa = q < 0 ? mix(0.1, 0.46, -q) : mix(0.1, -0.05, q),
      r0 = nrm(cross(v, [0, 1, 0])),
      up0 = cross(r0, v),
      bank = b * 0.98 + this.roll,
      U = nrm(add(mul(up0, Math.cos(bank)), mul(r0, Math.sin(bank)))),
      F = nrm(add(mul(v, Math.cos(aoa)), mul(U, Math.sin(aoa))));
    const go = o.arms ? 1 : mix(0.32, 1, sst(0.05, 0.5, f.open));
    this.f = nrm(damp3(this.f, F, 10 * go, dt));
    this.u = nrm(damp3(this.u, U, this.roll ? 40 : 12 * go, dt));
    const d = clamp(q, 0, 1),
      fl = clamp(-q, 0, 1),
      sh = 1 - f.open,
      w = {
        sr: 0,
        sl: 0,
        sweep: mix(mix(0.02, -0.1, fl), 0.62, d * d) + sh * 0.55,
        up: mix(0.03, 0.13, fl) - d * 0.05,
        arch: mix(0.07, 0.24, fl) - d * 0.1,
        spread: mix(0.0, 0.1, fl) - 0.15 * d - sh * 0.16,
        knee: 0.06 + 0.1 * d + fl * 0.1 + sh * 0.3,
        look: [clamp(b * 0.55, -0.6, 0.6), 0.22 + fl * 0.05 - d * 0.1],
        twist: -clamp(b, -1, 1) * 0.13 + n1((o.t || 0) * 1.1, 3) * 0.02,
        pitch: -fl * 0.2,
        elbow: 0.06 + 0.1 * d,
        limp: 0,
        t: o.t,
      };
    // in the headset the arms lie as the player holds them
    if (o.arms) {
      w.sweep = 0;
      w.sr = 1.25 * (1 - o.arms[0]) - 0.2;
      w.sl = 1.25 * (1 - o.arms[1]) - 0.2;
      w.twist *= 0.4;
    }
    this.p = blend(this.p, w, 1 - Math.exp(-(o.arms ? 16 : 7 * go) * dt));
    this.flut = damp(this.flut, 0.35 + f.speed / 70 + Math.max(0, f.g - 1.4) * 0.35 + (o.buffet || 0), 6, dt);
    this.air = f.open;
  }
  model(p) {
    const Z = mul(this.f, -1),
      X = nrm(cross(this.u, Z)),
      Y = cross(Z, X);
    return basis(X, Y, Z, p);
  }
  bones(p) {
    const M = this.model(p);
    return pose(this.J, this.p).map(b => mm(M, b));
  }
}
export class Run {
  constructor(land, J) {
    this.land = land;
    this.J = J;
    this.puffs = new Puffs();
    if (land.wind) windOf(land);
    this.refs = [];
    if (land.ref) this.refs[land.wind ? 1 : 0] = { O: land.ref, par: land.par };
    this.reset();
  }
  // the rival's flight, flown once beforehand by the same rules. pace: how fast her clock runs on this line (courses.js)
  fly(L, W) {
    const a = L.path.at(0),
      w4 = [0, 0, 0, 0],
      f = new Flyer([a[0], a[1], a[2]], Math.atan2(L.path.dir(8)[0], -L.path.dir(8)[2])),
      O = [],
      k = L.info.pace || 1;
    let s = 0,
      t = 0;
    while (s < L.path.len - 30 && t < 200) {
      if (Math.round(t * 120) % 4 === 0) O.push({ p: [...f.p], v: [...f.v], bank: f.bank, q: f.q, open: f.open, g: f.g, s, t });
      s = L.path.near(f.p, s).s;
      if (W) {
        const e = sst(0.5, 3, t);
        W.at(f.p, t, true, w4);
        f.wind = [w4[0] * e, w4[1] * e, w4[2] * e];
      }
      const w = Math.sin(t * 0.35) * 2.2,
        [b, q] = pilot(f, L.path, s, 0.8, w);
      f.step(k / 120, b, q);
      t += 1 / 120;
    }
    this.par = O.find(o => o.s >= L.finish)?.t || t;
    return O;
  }
  reset() {
    this.calm = !(this.land.wind && air.level);
    {
      const k = this.calm ? 0 : 1,
        r = (this.refs[k] ??= { O: this.fly(this.land, k ? this.land.wind : null), par: this.par });
      this.ref = r.O;
      this.par = r.par;
    }
    this.wind = this.lift_ = null;
    this.gust = this.gustT = 0;
    const L = this.land,
      a = L.path.at(0),
      d = L.path.dir(8),
      h = Math.atan2(d[0], -d[2]);
    Object.assign(this, {
      me: new Flyer(a, h),
      s: 0,
      side: 0,
      t: 0,
      age: 0,
      clock: 0,
      pts: 0,
      heat: 0,
      x: 1,
      skim: null,
      pops: [],
      near: { d: 3, n: [0, 1, 0], k: 'ground', under: 3 },
      mateDone: null,
      done: null,
      crash: null,
      canopy: 0,
      shake: 0,
      rush: 0,
      slow: 1,
      veil: 0.0,
      closest: 99,
      skimmed: 0,
      best: 0,
      smokeAt: 0,
      mateSmoke: 0,
      passed: false,
      hits: 0,
      treeT: 0,
      scrapeT: 0,
      doll: null,
      rolling: 0,
      archN: 0,
      end: 0,
      pullAt: null,
      hang: 0,
      landed: false,
      byHand: false,
      touch: null,
      para: null,
      skip: false,
      seen: blank(),
      demo: demo(),
      camK: this.camK || 0,
    });
    begin(this);
    this.late = this.may = false;
    this.wear(chosen(), true);
    this.fold = 0;
    this.body = new Body(this.J, h);
    this.mateBody = new Body(this.J, h);
    this.puffs.P = [];
    this.cam = { c: a, F: d, R: [1, 0, 0], U: [0, 1, 0], fov: 74, d, roll: 0, v: [0, 0, 0] };
    this.old = [null, null];
    waits(this);
    this.around = new Around();
    this.camera(0);
  }
  // ---------- the start (edge.js). a new flight stands on the edge and lives, but nothing happens until somebody can see it:
  // begin() then sets it going, once. soon: he has seen the place before
  begin(soon) {
    begins(this, soon);
  }
  // he wants to jump: false when Juno has not gone yet. now: without going into his knees first
  jump(now) {
    return jumps(this, now);
  }
  // into the air. without begin() and jump() before it: at once, from the beginning of the line, Juno a little ahead (for
  // pictures and tests)
  leap() {
    if (this.phase === 'edge') leaps(this);
  }
  // what he wears: seen at once, flown with from the next jump on
  wear(s, now) {
    this.dress = s;
    if (now) {
      this.suit = s;
      this.me.suit = s.fly;
    }
  }
  pop(b, s, w = 1.6) {
    this.pops.push({ b, s, w });
  }
  add(n, what) {
    if (!this.did.includes(what)) this.did.push(what);
    return give(this, 'extra', Math.round(n * this.x));
  }
  mateState() {
    const O = this.ref,
      i = clamp(this.tau * 30, 0, O.length - 1.001),
      k = i | 0,
      f = i - k,
      a = O[k],
      b = O[k + 1],
      m = (this.mate = this.mate || {});
    m.p = mix3(a.p, b.p, f);
    if (this.offM) this.offM.now = aside(this.offM, this.tau);
    if (this.offM?.now) m.p = add(m.p, this.offM.now);
    m.v = mix3(a.v, b.v, f);
    for (const q of ['bank', 'q', 'open', 'g', 's']) m[q] = mix(a[q], b[q], f);
    m.speed = len(m.v);
    m.gone = i >= O.length - 2;
  }
  step(dt, inp) {
    dt *= this.slow;
    if (this.school) inp = this.school.steer(dt, inp);
    this.age += dt;
    const L = this.land;
    if (this.phase === 'edge') onEdge(this, dt, inp);
    else this.t += dt;
    if (this.phase !== 'fly') this.fold = this.body.fold = 0;
    // the rival keeps an eye on you: she waits a little, and she does not let go easily
    if (this.school && this.phase !== 'edge') this.school.mate(dt);
    else if (this.tau >= 0) {
      const gap = this.s - this.mate.s;
      this.tau += dt * clamp(1 + gap * 0.001, 0.9, 1.055) - waiting(this, dt);
      const was = this.mate.p;
      this.mateState();
      if (this.mateDone === null && this.mate.s >= L.finish)
        this.mateDone = this.phase === 'edge' ? this.edge : this.clock + (this.done !== null ? this.t - this.doneT : 0);
      this.mateBody.hold(this.mate, dt, { t: this.age + 20 });
      this.stands[1]?.fly(this.tau, this.mateBody, this.mate.p);
      if (!this.mate.gone) {
        this.mateSmoke += len(sub(this.mate.p, was));
        while (this.mateSmoke > 1.5) {
          this.mateSmoke -= 1.5;
          this.puffs.smoke(
            mad(this.mate.p, this.mate.v, -(0.022 + this.mateSmoke / 60)),
            this.mate.v,
            TEAL,
            sst(0.8, 2.4, this.tau),
          );
        }
      }
    }
    if (this.phase === 'fly') this.flying(dt, inp);
    else if (this.phase === 'crash') this.tumble(dt, inp);
    else if (this.phase === 'canopy') {
      hops(this, dt);
      this.para.step(dt, inp);
    }
    if (this.touch && inp.a && this.t > this.touch.t + 0.6) this.skip = true;
    if (this.touch && !this.fell) judge(this);
    beacon(this, dt);
    this.puffs.step(dt);
    this.heat = Math.max(0, this.heat);
    this.shake = damp(this.shake, 0, 3.2, dt);
    this.veil = damp(this.veil, 0, 2.2, dt);
    watch(this);
    this.camera(dt);
  }
  flying(dt, inp) {
    const f = this.me,
      L = this.land;
    let bank = inp.x,
      q = inp.y > 0 ? 0.24 + 0.76 * inp.y : 0.24 + 1.24 * inp.y;
    if (this.auto) {
      const [b, p] = pilot(f, L.path, this.s, this.auto.lift || 0, this.auto.side || 0);
      bank = b;
      q = p;
    }
    if (inp.a && !this.rolling && this.done === null && this.t > 2.2) {
      this.rolling = 1e-4;
      this.rollDir = inp.roll || (Math.abs(inp.x) > 0.15 ? Math.sign(inp.x) : Math.sign(f.bank) || 1);
      this.rollNear = 99;
    }
    if (this.rolling) {
      this.rolling += dt / 0.92;
      this.rollNear = Math.min(this.rollNear, this.near.d);
      if (this.rolling >= 1) {
        this.rolling = 0;
        this.body.roll = 0;
        const g = this.add(this.rollNear < 12 ? 400 : 120, 'rolls');
        this.pop(this.rollNear < 12 ? 'Low roll' : 'Roll', `+${g}`, 1.1);
      } else {
        const e = this.rolling;
        this.body.roll = this.rollDir * 6.28318 * (e * e * (3 - 2 * e));
      }
    }
    f.boost = this.rolling ? 0.62 : 1;
    f.wind = this.breeze(dt);
    // he stood a little beside the place where the path begins: that is added, less and less, to where the flight has him
    if (this.off) f.p = sub(f.p, this.off.now || this.off);
    f.step(dt, bank, clamp(q, -1, 1), this.near, this.auto ? 0 : clamp(inp.fold || 0, 0, 1));
    this.fold = f.fold;
    if (this.done === null) this.clock += dt;
    const n = L.path.near(f.p, this.s, Math.max(24, f.speed * dt * 4 + 12));
    const s0 = this.s;
    this.s = n.s;
    this.side = n.side;
    this.up = n.up;
    const g = (this.near = L.near(f.p)),
      v = f.speed;
    this.dtF = dt;
    this.spinF = this.body.f;
    this.spinU = this.body.u;
    this.body.hold(f, dt, { t: this.t, arms: this.arms, buffet: sst(8, 1.5, g.d) * 0.35 });
    if (this.off) {
      const o = (this.off.now = aside(this.off, this.t));
      if (o) f.p = add(f.p, o);
      else this.off = null;
    }
    this.stands[0]?.fly(this.t, this.body, f.p);
    this.rush = damp(this.rush, sst(38, 72, v) * 0.7 + sst(14, 2, g.d) * 0.8, 3, dt);
    if (this.t > 3) {
      this.closest = Math.min(this.closest, g.d);
      const T = L.tree(f.p);
      if (T.d < g.d && T.d < 14) {
        g.d = Math.max(0.5, T.d);
        g.k = 'tree';
      }
      if (T.t && T.d < 0.12) {
        const r = T.t.r;
        if (!L.bush && r < 0.35 * T.t.s + 0.2 && T.t.q < 11 * T.t.s)
          return this.hit([(f.p[0] - T.t.x) / r, 0.2, (f.p[2] - T.t.z) / r], 'tree');
        if (this.t > this.treeT) {
          this.treeT = this.t + 0.35;
          f.v = mul(f.v, 0.9);
          this.shake = 1;
          this.heat *= 0.5;
          this.puffs.burst(f.p, f.v, 9, [0.1, 0.13, 0.05], 0.6);
          this.sound?.('brush');
        }
      }
      if (g.under < 20 && houseAt(L, f.p, 3).d < 0.3) return this.hit([0, 1, 0], 'house');
      // near the ground is where the points are
      if (this.done === null) {
        const k = clamp(1 - g.d / 22, 0, 1);
        if (k > 0 && v > 24) {
          this.heat = Math.min(7.99, this.heat + dt * k * 0.62);
          give(this, 'low', dt * v * k * k * 3 * this.x);
          const m = this.skim || (this.skim = { l: 0, min: 99, p: this.pts, k: g.k, tree: 0, off: 0 });
          m.l += v * dt;
          m.min = Math.min(m.min, g.d);
          m.off = 0;
          if (g.k === 'tree') m.tree += v * dt;
          this.skimmed += v * dt;
        } else {
          this.heat = Math.max(0, this.heat - dt * 0.42);
          const m = this.skim;
          if (m) {
            m.off += dt;
            if (m.off > 0.55) {
              if (m.l > 130)
                this.pop(
                  m.tree > m.l * 0.45 ? 'Treetops' : m.min < 2.5 ? 'Skin of your teeth' : m.l > 600 ? 'Long skim' : 'Skimmed',
                  `${Math.round(m.l / 10) * 10} m, closest ${m.min.toFixed(1)} m, +${Math.round(this.pts - m.p).toLocaleString('en')}`,
                );
              this.skim = null;
            }
          }
        }
        this.x = 1 + Math.floor(this.heat);
        along(this, dt);
      } else quiet(this, dt);
      for (const [i, a] of L.arches.entries())
        if (s0 < a.s && this.s >= a.s && this.done === null) {
          if (under(a, f.p)) {
            this.archN++;
            const p = this.add(1000, 'an arch');
            this.pop(i ? 'And the second' : 'Through the arch', `+${p.toLocaleString('en')}`);
          } else this.pop('Over the top', 'the arch was worth 1,000');
        }
      const dm = len(sub(this.mate.p, f.p));
      if (!this.passed && this.s > this.mate.s + 4 && this.t > 6 && this.done === null) {
        this.passed = true;
        const p = this.add(dm < 16 ? 800 : 300, `past ${L.c.rival}`);
        this.pop(
          `Past ${L.c.rival}`,
          dm < 16 ? `close enough to touch, +${p.toLocaleString('en')}` : `+${p.toLocaleString('en')}`,
        );
      } else if (this.passed && this.s < this.mate.s - 14) {
        this.passed = false;
      }
      if (g.d < 0.45 && g.k !== 'tree') {
        const c = -dot(f.v, g.n);
        if (c > 9.5 || (g.k === 'water' && c > 5) || g.d < -1.9) return this.hit(g.n, g.k);
        f.p = mad(f.p, g.n, 0.5 - g.d);
        if (c > 0) f.v = mad(f.v, g.n, c * 1.35 + 0.8);
        if (this.t > this.treeT) {
          this.treeT = this.t + 0.3;
          f.v = mul(f.v, 0.93);
          this.shake = 1.2;
          this.heat *= 0.35;
          this.hits++;
          this.puffs.burst(mad(f.p, g.n, -0.4), f.v, 14, g.k === 'water' ? [0.8, 0.85, 0.9] : this.dust(), 0.8);
          this.sound?.('scrape');
        }
      }
      if (f.p[0] < 120 || f.p[2] < 120 || f.p[0] > 6024 || f.p[2] > 6024) return this.hit([0, 1, 0], 'far');
    }
    if (this.heat >= 3 || this.done !== null) {
      this.smokeAt += v * dt;
      while (this.smokeAt > 1.4) {
        this.smokeAt -= 1.4;
        const b = this.feet();
        this.puffs.smoke(
          mad(b, f.v, -this.smokeAt / Math.max(v, 1)),
          f.v,
          AMBER,
          this.done !== null ? 1 : sst(3, 4.5, this.heat),
        );
      }
    }
    if (this.done === null && this.s >= L.finish && !this.school?.free) {
      this.done = this.clock;
      this.doneT = this.t;
      this.under0 = g.under;
      this.sound?.('line');
      if (this.skim && this.skim.l > 130) this.skim = null;
    }
    if (this.done !== null) {
      const agl = g.under;
      if ((inp.a && this.t > this.doneT + 0.25) || tooLow(this, agl, fires(f.v)) || late(this)) {
        const low = Math.max(0, agl),
          auto = tooLow(this, agl, fires(f.v));
        this.pullAt = low;
        this.byHand = !auto && !!inp.a;
        this.phase = 'canopy';
        hop(this, low);
        this.para = new Under(this, auto);
        this.pop(...pulled(this, low, auto, PULL), 2);
      }
    }
  }
  // the air round the player: it cannot blow through the ground, and it is felt a moment later than it is met. gust: how suddenly
  // it changes
  breeze(dt) {
    const L = this.land,
      f = this.me,
      g = this.near;
    if (this.calm || !air.level) {
      this.gust = 0;
      return (this.wind = null);
    }
    const o = (this.w4 = L.wind.at(f.p, this.t, true, this.w4)),
      e = sst(0.5, 3, this.t),
      w = [o[0] * e, o[1] * e, o[2] * e],
      was = this.lift_ ?? w[1];
    if (g.d < 160) {
      const c = dot(w, g.n);
      if (c < 0) {
        const k = -c * sst(160, 30, g.d);
        for (const i of [0, 1, 2]) w[i] += g.n[i] * k;
      }
    }
    w[1] = Math.min(w[1], Math.max(o[1] * e, 0));
    const n = damp3(this.wind || w, w, 7, dt);
    this.lift_ = damp(was, o[1] * e, 1.6, dt);
    this.gust = Math.abs(o[1] * e - this.lift_);
    if (this.gust > 1.25 && this.t > this.gustT) {
      this.gustT = this.t + 2.5;
      const k = clamp((this.gust - 1) / 3, 0, 1);
      this.shake = Math.max(this.shake, 0.25 + 0.35 * k);
      this.sound?.('gust', k);
    }
    return (this.wind = n);
  }
  // how much wind there is to be heard, as a speed: some of it blows over the edge, and the rest he makes himself
  get blow() {
    const e = this.phase === 'edge' ? 1 : this.phase === 'fly' ? sst(2.4, 0.4, this.t) : 0;
    return Math.max(this.me.speed, e * (15 + 3 * Math.sin(this.age * 0.8) + 2 * Math.sin(this.age * 2.1)));
  }
  // standing on the edge, before the jump
  bodyAt(dt, arms) {
    const b = this.body;
    b.p = blend(
      b.p,
      { ...FLAT, arch: 0, sr: 1.15 * (1 - arms[0]), sl: 1.15 * (1 - arms[1]), sweep: 0, up: 0, spread: -0.12, knee: 0.02 },
      1 - Math.exp(-14 * dt),
    );
    b.air = 0.25;
  }
  dust() {
    const c = this.land.c.name;
    return c === 'ridge' && this.me.p[1] < 2050
      ? [0.34, 0.31, 0.24]
      : c === 'fjord' && this.me.p[1] > 1400
        ? [0.86, 0.88, 0.92]
        : DUST[c];
  }
  feet() {
    const M = this.body.model(this.me.p),
      v = xfv(M, [0, 0, 1.05]);
    return add(this.me.p, v);
  }
  // hit something: from here on he is limp (ragdoll.js), and when he lies still the game is over
  hit(n, k) {
    if (this.school?.saves(k)) return;
    const f = this.me,
      L = this.land,
      a = this.body.f,
      b = this.spinF || a,
      u = this.body.u,
      s = this.spinU || u,
      on = k === 'ground' ? groundAt(L, f.p[0], f.p[1], f.p[2], n[1]) : k;
    this.phase = 'crash';
    this.crash = {
      t: 0,
      real: 0,
      k,
      on,
      at: this.s,
      look: [...f.p],
      go: [...this.cam.v],
      dir: null,
      lift: 0,
      dist: 7.4,
      over: false,
    };
    this.end = 1e9;
    this.shake = k === 'far' ? 0 : 2.4;
    this.veil = k === 'far' ? 1 : 0.25;
    this.rush = 0;
    this.rolling = 0;
    this.skim = null;
    this.heat = 0;
    this.x = 1;
    this.pops = [];
    if (k === 'far') return;
    const w = mul(add(cross(b, sub(a, b)), cross(s, sub(u, s))), 1 / (this.dtF || 1 / 120)),
      l = len(w);
    const d = (this.doll = new Doll(L, this.J, this.body, f.p, f.v, mul(w, Math.min(1, 9 / Math.max(l, 0.01)))));
    this.body.bones = p => d.bones(p);
    this.body.roll = 0;
    f.p = [...d.pos];
    if (k === 'water') this.puffs.spray(f.p, f.v, 1);
    else if (k === 'tree') this.puffs.burst(f.p, mul(f.v, 0.5), 20, this.dustOf(on), 0.9);
    else this.puffs.dust(f.p, mul(f.v, 0.8), 1.4, on, this.dustOf(on));
    this.sound?.('crash');
    if (k === 'water') this.sound?.('splash', 1);
  }
  // the colour of what flies up from the ground
  dustOf(k) {
    return k === 'water'
      ? [0.8, 0.86, 0.9]
      : k === 'tree'
        ? [0.1, 0.13, 0.05]
        : k === 'snow'
          ? [0.86, 0.88, 0.92]
          : k === 'grass'
            ? [0.3, 0.29, 0.17]
            : k === 'house'
              ? [0.45, 0.4, 0.34]
              : this.dust();
  }
  // limp, down the slope, until he lies still. then, or when it takes too long, or when a key is pressed, the game is over
  tumble(dt, inp) {
    const c = this.crash,
      f = this.me,
      L = this.land,
      d = this.doll,
      rt = dt / this.slow;
    this.para?.limp(dt);
    c.t += dt;
    c.real += rt;
    this.slow = damp(this.slow, c.real < 0.55 && c.k !== 'far' ? 0.2 : 1, c.real < 0.55 ? 14 : 3, rt);
    if (!d) {
      f.p = mad(f.p, f.v, dt);
      if (c.t > 0.9 && !c.over) this.gameOver();
      return;
    }
    d.step(dt, (what, p, v, k, q) => {
      const P = this.puffs,
        col = this.dustOf(k);
      if (what === 'hit') {
        if (k === 'water') P.spray(p, v, q);
        else if (k !== 'tree') P.dust(p, mul(v, 0.7), q, k, col);
        this.sound?.(k === 'water' ? 'splash' : 'thud', clamp(q, 0.12, 1));
        this.shake = Math.max(this.shake, q * 1.3);
      } else if (what === 'slide') {
        if (k === 'water') P.spray(p, v, q * 0.25);
        else P.dust(p, mul(v, 0.35), q * 0.25, k, col);
        if (q > 0.25 && this.t > (this.scrapeT || 0)) {
          this.scrapeT = this.t + 0.34;
          this.sound?.('slide', q);
        }
      } else if (what === 'leaves') {
        P.burst(p, mul(v, 0.4), 6, col, 0.6);
        this.sound?.('brush');
      } else if (what === 'splash') {
        P.spray(p, v, q);
        if (c.t > 0.05) this.sound?.('splash', q);
      } else if (what === 'spray') P.spray(p, v, q * 0.3);
    });
    f.p = [...d.pos];
    f.v = [...d.vel];
    this.body.f = d.head;
    this.body.u = d.back;
    this.body.flut = damp(this.body.flut, 0.1 + 0.9 * sst(6, 40, len(f.v)), 5, dt);
    this.body.air = damp(this.body.air ?? 1, 0.18, 2.5, dt);
    this.near = L.near(f.p, 6);
    this.s = L.path.near(f.p, this.s, 40).s;
    if (!c.over && (d.rest || (c.t > 9 && d.air < 0.4) || c.t > 16 || d.wet > 3.4 || (inp.a && c.real > 0.4))) this.gameOver();
  }
  gameOver() {
    this.crash.over = true;
    this.end = this.t;
    this.sound?.('over');
  }
  camera(dt) {
    this.around.undo(this.cam);
    this.film(dt);
    this.around.turn(this, dt);
  }
  film(dt) {
    const f = this.me,
      c = this.cam,
      L = this.land,
      v = f.speed,
      k = this.camK,
      p0 = [...c.c],
      T = this.t;
    let R, U, F;
    const sh =
      this.shake * 0.05 + sst(45, 78, v) * 0.01 + sst(9, 1.5, this.near.d) * 0.016 * (this.phase === 'fly') * sst(1, 3, this.t);
    const jit = [n1(T * 17, 1) * sh, n1(T * 19, 2) * sh, n1(T * 15, 3) * sh * 0.8];
    if (this.phase === 'fly') {
      const vd = nrm(f.v);
      c.d = nrm(damp3(c.d, vd, mix(3.5, 7.5, sst(0, 2, T)), dt));
      const r = nrm(cross(c.d, [0, 1, 0])),
        u = cross(r, c.d);
      c.roll = damp(c.roll, f.bank * 0.46, 5, dt);
      if (k === 1) {
        const M = this.body.model(f.p),
          e = add(f.p, xfv(M, [0, 0.26, -0.98]));
        F = nrm(mix3(vd, this.body.f, 0.25));
        const U0 = nrm(mad(this.body.u, F, -dot(this.body.u, F)));
        R = nrm(cross(F, U0));
        U = cross(R, F);
        c.c = e;
        c.fov = damp(c.fov, mix(92, 104, sst(25, 75, v)), 4, dt);
      } else if (k === 3) {
        // from the front, looking back at him
        let e = mad(mad(mad(f.p, c.d, 3.5 + 0.5 * sst(30, 75, v)), u, 0.62), r, 0.85 + f.bank * 0.5);
        const g = L.near(e, 8);
        if (g.d < 0.9) e = mad(e, g.n, 0.9 - g.d);
        c.c = c.e = T < 0.05 || !c.e ? e : damp3(c.e, e, 40, dt);
        F = nrm(sub(mad(mad(f.p, c.d, -0.4), u, 0.12), c.c));
        const r1 = nrm(cross(F, [0, 1, 0])),
          u1 = cross(r1, F);
        U = nrm(add(mul(u1, Math.cos(c.roll)), mul(r1, -Math.sin(c.roll))));
        R = cross(F, U);
        c.fov = damp(c.fov, mix(58, 66, sst(22, 76, v)), 3, dt);
      } else {
        const far = k === 2 ? 8.6 : 3.9,
          dist = far + 0.9 * sst(30, 75, v) - 0.5 * clamp(f.q, -1, 1),
          ht = (k === 2 ? 1.9 : 0.98) + 0.55 * clamp(f.q, 0, 1);
        let e = mad(mad(mad(f.p, c.d, -dist), u, ht), r, -f.bank * 0.55);
        const g = L.near(e, 8);
        if (g.d < 0.9) e = mad(e, g.n, 0.9 - g.d);
        c.c = c.e = T < 0.05 || !c.e ? e : damp3(c.e, e, 40, dt);
        const look = add(mad(f.p, vd, 11), [0, mix(3.3, 2.2, sst(0.45, 0.8, -vd[1])), 0]);
        F = nrm(sub(look, c.c));
        const r1 = nrm(cross(F, [0, 1, 0])),
          u1 = cross(r1, F);
        U = nrm(add(mul(u1, Math.cos(c.roll)), mul(r1, Math.sin(c.roll))));
        R = cross(F, U);
        c.fov = damp(c.fov, mix(74, 98, sst(22, 76, v)) + this.rush * 3, 3, dt);
      }
    } else if (this.phase === 'crash') {
      const w = this.crash,
        rt = dt / this.slow;
      // from outside, at walking height, and slower than he falls: behind him at first, and on a steep slope from the side and a
      // little from the open
      w.go = damp3(w.go, f.v, w.real < 0.6 ? 9 : 3.5, rt);
      w.look = damp3(mad(w.look, f.v, dt), f.p, 5, rt);
      if (!w.dir) {
        const a = [p0[0] - f.p[0], 0, p0[2] - f.p[2]];
        w.dir = len(a) > 0.3 ? nrm(a) : nrm([-c.F[0], 0, -c.F[2]]);
      }
      const m = L.n(f.p[0], f.p[2]);
      if (m[1] < 0.72) {
        const o = nrm([m[0], 0, m[2]]),
          s = dot(w.dir, [o[2], 0, -o[0]]) < 0 ? -1 : 1;
        w.dir = nrm(damp3(w.dir, nrm([o[0] * 0.62 + o[2] * s * 0.8, 0, o[2] * 0.62 - o[0] * s * 0.8]), 1.1, rt));
      }
      w.dist = damp(w.dist, 6.2 + 3.4 * sst(5, 40, len(f.v)), 1.5, rt);
      // is the ground in the way, or a tree?
      let e = add(mad(w.look, w.dir, w.dist), [0, 2.1, 0]),
        up = 0,
        near = 1;
      const slow = len(f.v) < 6 && w.t > 0.8;
      for (const q of [0.3, 0.5, 0.75, 1]) {
        const x = mix(w.look[0], e[0], q),
          y = mix(w.look[1] + 0.3, e[1], q),
          z = mix(w.look[2], e[2], q);
        up = Math.max(up, (L.h(x, z) + 0.35 + 0.9 * q - y) / q);
        if (slow && q > 0.4 && L.tree([x, y, z]).d < 0.5) near = Math.min(near, Math.max(0.42, q - 0.3));
      }
      w.lift = damp(w.lift, clamp(up, 0, 14), up > w.lift ? 6 : 1, rt);
      // in the woods: over the treetops while he falls through them, and then, with a cut, down to where he lies
      const cut = slow && near < 0.6 && !w.cut;
      if (cut) w.cut = true;
      w.near = cut ? near : damp(w.near ?? 1, near, 3, rt);
      e = add(mad(w.look, w.dir, w.dist * w.near), [0, 2.1 * w.near + w.lift, 0]);
      if (!slow && !L.bush) {
        const T = L.tree(e);
        if (T.t && T.d < 1.6) e[1] = Math.max(e[1], T.t.y + 17 * T.t.s + 1.4);
      }
      let q = cut ? e : damp3(mad(c.c, w.go, dt * 0.8), e, mix(1.2, 2.6, sst(0.3, 1.6, w.real)), rt);
      const g = L.near(q, 8);
      if (g.d < 1) q = mad(q, g.n, 1 - g.d);
      const T = L.tree(q),
        H = houseAt(L, q, 4);
      if (!slow && T.d < 0.8 && !L.bush) q[1] += rt * 13;
      if (H.d < 0.8) q = mad(q, H.n, 0.8 - H.d);
      q[1] = Math.max(q[1], L.c.water + 0.9, L.h(q[0], q[2]) + 0.7);
      c.c = q;
      F = nrm(damp3(c.F, nrm(sub(add(w.look, [0, 0.2, 0]), c.c)), cut ? 99 / rt : mix(5, 7, sst(0, 0.8, w.real)), rt));
      // whatever he does, he stays in the picture
      {
        const D = nrm(sub(f.p, c.c)),
          k = dot(F, D),
          m = mix(0.55, 0.2, sst(0, 0.45, w.real));
        if (k < Math.cos(m)) {
          const o = nrm(mad(F, D, -k));
          F = add(mul(D, Math.cos(m)), mul(o, Math.sin(m)));
        }
      }
      R = nrm(cross(F, nrm(damp3(c.U, [0, 1, 0], 3.4, rt))));
      U = cross(R, F);
      c.fov = damp(c.fov, 60, 2, rt);
      c.d = F;
    } else if (this.phase === 'edge') ({ R, U, F } = edgecam(this, dt));
    else ({ R, U, F } = landcam(this, dt));
    if (this.phase === 'fly') ({ F, U } = joins(this, F, U));
    F = nrm(add(F, add(mul(R, jit[0]), mul(U, jit[1]))));
    R = nrm(cross(F, U));
    U = cross(R, F);
    const cr = Math.cos(jit[2]),
      sr = Math.sin(jit[2]);
    c.R = add(mul(R, cr), mul(U, sr));
    c.U = add(mul(U, cr), mul(R, -sr));
    c.F = F;
    c.v = dt > 0 ? mul(sub(c.c, p0), 1 / dt) : [0, 0, 0];
  }
  // everything the renderer needs for this picture
  view() {
    const c = this.cam,
      rel = (b, p) => b.bones(sub(p, c.c)),
      me = rel(this.body, this.me.p),
      mt = rel(this.mateBody, this.mate.p),
      pil = [
        {
          bones: me,
          old: this.old[0],
          flutter: this.body.flut,
          air: this.body.air ?? 1,
          t: this.age,
          feet: this.phase === 'canopy' ? this.para.rig.feet : this.body.feet,
          loose: this.body.loose || 0,
          chute: this.para?.view(c.c),
          look: this.dress.look,
          parts: this.dress.parts,
        },
      ];
    if (!this.mate.gone)
      pil.push({
        bones: mt,
        old: this.old[1],
        flutter: this.mateBody.flut,
        air: this.mateBody.air ?? 1,
        t: this.age + 9,
        feet: this.mateBody.feet,
      });
    this.old = [me, mt];
    const d = sub(this.me.p, c.c),
      z = dot(d, c.F),
      h = Math.tan((c.fov * Math.PI) / 360),
      asp = innerWidth / innerHeight,
      foc = this.camK === 1 ? [0.5, 0.5] : [0.5 + (dot(d, c.R) / z / h) * 0.5, 0.5 - (dot(d, c.U) / z / h) * asp * 0.5];
    this.puffs.pack(c, c.v, 1 / 70, this.phase === 'canopy' ? 0.25 : 1);
    return {
      pilots: this.camK === 1 && this.phase === 'fly' ? pil : pil,
      puffs: this.puffs.out,
      np: this.puffs.n,
      way: path.on && wayNow(this, this.land),
      me: this.me.p,
      wet: this.puffs.wet,
      rush: this.rush,
      veil: clamp(this.veil, 0, 1),
      focus: foc,
      agl: this.near.under,
      blur: this.phase === 'crash' ? 0.22 : this.phase === 'canopy' ? 0.45 : 1,
    };
  }
}
