// The air made visible: thin lines that drift with it. Each one is a short path, worked out once when the line is born; the
// shaders then let a piece of it slide along at the true speed.
// Two kinds: single lines round the flyer, and longer, fainter ones in the thermals and on the slopes further away, so that one
// can aim for them.
import { clamp, sst } from './math.js';
import { air } from './wind.js';
export const KN = 10,
  // points of a path. a row: [when born, how long the path is in seconds, how much of it shows, strength], then the points: x, y,
  // z, how fast it rises there
  ROW = KN + 1;
const rnd = Math.random,
  gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
export class Streaks {
  constructor(land, near, far) {
    this.land = land;
    this.wind = land.wind;
    this.lots = far > 1500;
    this.best = [];
    this.sum = 0;
    this.mean = this.wide = 1;
    this.gain = 1;
    this.n = near + far;
    this.data = new Float32Array(this.n * ROW * 4);
    this.sets = [
      { at: 0, n: near, run: 7, show: 2.4, i: 0, far: false },
      { at: near, n: far, run: 26, show: 11, i: 0, far: true },
    ];
    this.now = 0;
    this.last = null;
    this.v = [0, 0, 0];
    this.o = [0, 0, 0, 0];
    this.dirty = [];
  }
  // the thermals that count from here: strong ones, ahead, not too far. each with its share of the lines
  choose(c, F) {
    const l = [];
    let s = 0;
    for (const t of this.wind.T) {
      const x = t.x - c[0],
        z = t.z - c[2],
        y = Math.max(0, t.y - c[1], c[1] - t.y - t.zi),
        d = Math.hypot(x, y, z);
      if (d > 3000 || x * F[0] + z * F[2] < -0.2 * d) continue;
      l.push([t.w * t.w * Math.exp(-d / 1300) * (d < 350 ? 0.4 : 1), t]);
    }
    l.sort((a, b) => b[0] - a[0]);
    l.length = Math.min(l.length, this.lots ? 26 : 14);
    for (const q of l) {
      s += q[0];
      q[0] = s;
    }
    this.best = l;
    this.sum = s;
  }
  // where a line begins: a place near by, or one far off where the air really rises or sinks
  seed(q, c, F) {
    const W = this.wind,
      o = this.o,
      L = this.land,
      p = [0, 0, 0];
    for (let k = 0; k < (q.far ? 5 : 3); k++) {
      let need,
        free = false;
      if (!q.far) {
        const r = 270 * Math.pow(rnd(), 0.62),
          a = rnd() * 6.2832,
          y = rnd() * 2 - 1,
          s = Math.sqrt(1 - y * y);
        p[0] = c[0] + this.v[0] * 2.4 + r * s * Math.cos(a);
        p[1] = c[1] + this.v[1] * 2.4 + r * y * 0.8;
        p[2] = c[2] + this.v[2] * 2.4 + r * s * Math.sin(a);
        need = 0.05 * this.gain;
      } else if (rnd() < 0.74 && this.best.length) {
        const w = rnd() * this.sum,
          t = this.best.find(q => q[0] >= w)[1],
          s = 0.01 + 0.62 * rnd() * rnd() + 0.12 * rnd(),
          h = s * t.zi,
          f = W.off(t, h),
          r = W.wide(s, t) * 0.55;
        p[0] = t.x + t.lx * f + gauss() * r;
        p[1] = t.y + h;
        p[2] = t.z + t.lz * f + gauss() * r;
        need = 0.25;
      } else {
        free = true;
        const r = 500 + 2100 * Math.sqrt(rnd()),
          a = Math.atan2(F[2], F[0]) + (rnd() - 0.5) * 3.4;
        p[0] = c[0] + r * Math.cos(a);
        p[2] = c[2] + r * Math.sin(a);
        p[1] = W.grid(p[0], 0, p[2], o) + 8 + 150 * rnd() * rnd();
        need = 0.0;
      }
      if (q.far) {
        const dx = p[0] - c[0],
          dz = p[2] - c[2],
          d = Math.hypot(dx, dz);
        if (d > 3300 || dx * F[0] + dz * F[2] < -0.35 * d) continue;
      }
      if (p[0] < 0 || p[2] < 0 || p[0] > 6144 || p[2] > 6144 || p[1] < Math.max(L.h(p[0], p[2]), L.c.water) + 2.5) continue;
      W.at(p, this.t, false, o);
      const s = o[1] < 0 ? -1.8 * o[1] : o[1];
      if (!q.far) this.mean += (s - this.mean) * 0.004;
      else if (free) this.wide += (s - this.wide) * 0.004;
      // where all the air rises alike a few lines are enough: most are kept for the places where it moves more than round about,
      // and never more than a sixth of the near ones show at once (half of the few that the headset has), fewer still over a wall
      // where everything rises
      if (
        rnd() <
        need +
          (q.far
            ? free
              ? sst(0.6 + 0.8 * this.wide, 2.2 + 1.1 * this.wide, s)
              : sst(0.7, 2.6, s)
            : this.gain * Math.pow(clamp((s - 0.8 * this.mean) / (0.9 + 0.9 * this.mean), 0, 1.3), 1.6))
      )
        return p;
    }
    return null;
  }
  born(q, i, age, c, F) {
    const D = this.data,
      r = (q.at + i) * ROW * 4,
      p = this.seed(q, c, F);
    if (!q.far)
      this.gain = clamp(
        this.gain * (p ? 0.989 : 1 + (this.lots ? 0.0022 : 0.011) / (1 + 0.6 * Math.max(0, this.mean - 1))),
        0.02,
        1,
      );
    if (!p) {
      D[r + 3] = 0;
      D[r] = -1e3;
      return;
    }
    const o = this.o,
      W = this.wind,
      h = q.run / (KN - 1);
    D[r] = this.now - age;
    D[r + 1] = q.run;
    D[r + 2] = q.show * (0.7 + 0.6 * rnd());
    D[r + 3] = 0.55 + 0.45 * rnd();
    for (let k = 0; k < KN; k++) {
      W.at(p, this.t, false, o);
      const e = r + 4 + k * 4;
      D[e] = p[0];
      D[e + 1] = p[1];
      D[e + 2] = p[2];
      D[e + 3] = o[1];
      if (k < KN - 1) {
        const a = [p[0] + o[0] * h * 0.5, p[1] + o[1] * h * 0.5, p[2] + o[2] * h * 0.5];
        W.at(a, this.t, false, o);
        for (const j of [0, 1, 2]) p[j] += o[j] * h;
      }
    }
  }
  // c, F: where the eye is and looks. most: how many may be worked out for this picture. gives back which rows are new: [first,
  // count]
  step(c, F, t, most = 900) {
    this.t = t;
    const n = performance.now() / 1000,
      dt = this.last === null ? 0 : clamp(n - this.last, 0, 0.1);
    this.last = n;
    this.now += dt;
    const out = [];
    if (!this.c || (this.pick = (this.pick || 0) - dt) < 0) {
      this.pick = 0.7;
      this.choose(c, F);
    }
    if (this.c) {
      const m = [c[0] - this.c[0], c[1] - this.c[1], c[2] - this.c[2]],
        l = Math.hypot(...m);
      if (l > 60) {
        this.fill = null;
        this.choose(c, F);
      } else if (dt > 0.001) {
        const e = 1 - Math.exp(-3 * dt);
        for (const k of [0, 1, 2]) this.v[k] += (clamp(m[k] / dt, -90, 90) - this.v[k]) * e;
      }
    } else this.fill = null;
    this.c = [...c];
    // after a jump to another place everything is sown anew, a part with every picture, as if it had been drifting there for a
    // while
    if (!this.fill) {
      this.fill = this.sets.map(() => 0);
      this.v = [F[0] * 20, F[1] * 20, F[2] * 20];
      for (const q of this.sets) {
        q.i = 0;
        q.part = 0;
        for (let i = 0; i < q.n; i++) this.data[(q.at + i) * ROW * 4 + 3] = 0;
      }
      out.push([0, this.n]);
    }
    for (const [s, q] of this.sets.entries()) {
      const life = q.run + q.show;
      if (this.fill[s] < q.n) {
        const a = this.fill[s],
          b = Math.min(q.n, a + Math.ceil(most * (q.far ? 0.3 : 0.7)));
        for (let i = a; i < b; i++) this.born(q, i, (1 - i / q.n) * life, c, F);
        this.fill[s] = b;
        out.push([q.at + a, b - a]);
        q.i = 0;
        q.part = 0;
      } else {
        q.part += (dt / life) * q.n;
        const k = Math.min(q.part | 0, most);
        q.part -= k;
        const a = q.i;
        for (let j = 0; j < k; j++) this.born(q, (a + j) % q.n, 0, c, F);
        q.i = (a + k) % q.n;
        if (k)
          if (a + k <= q.n) out.push([q.at + a, k]);
          else out.push([q.at + a, q.n - a], [q.at, a + k - q.n]);
      }
    }
    return out;
  }
  // how many of them show, and how strongly
  get look() {
    const k = 1 / (1 + 0.16 * Math.max(0, this.mean - 1));
    return air.level === 2 ? [1, k] : [this.lots ? 0.55 : 0.8, 0.66 * k];
  }
}
