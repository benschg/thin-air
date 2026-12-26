// Smoke, dust, torn needles, and the motes in the air that show how fast it goes by.
import { sst } from './math.js';
const R = (a, b) => a + (b - a) * Math.random();
export class Puffs {
  constructor() {
    this.P = [];
    this.wet = [];
    this.out = new Float32Array(1600 * 12);
    this.n = 0;
    this.m = Array.from({ length: 150 }, () => [R(0, 1), R(0, 1), R(0, 1), R(0.5, 1.5)]);
  }
  add(p, v, o) {
    if (this.P.length < 1380)
      this.P.push({
        p: [...p],
        v: [...v],
        t: 0,
        life: 1,
        size: 0.2,
        grow: 0.5,
        c: [0.6, 0.6, 0.6],
        a: 0.3,
        drag: 1.5,
        g: 0,
        k: 0,
        ...o,
      });
  }
  smoke(p, v, c, k = 1) {
    this.add(p, [v[0] * 0.1 + R(-0.5, 0.5), v[1] * 0.1 + R(-0.5, 0.5), v[2] * 0.1 + R(-0.5, 0.5)], {
      life: R(3.6, 5.4),
      size: R(0.16, 0.26),
      grow: R(0.55, 0.85),
      c,
      a: 0.42 * k,
      drag: 1.6,
      n: 2,
    });
  }
  burst(p, v, n, c, k = 1) {
    for (let i = 0; i < n; i++)
      this.add(
        [p[0] + R(-0.4, 0.4), p[1] + R(-0.2, 0.4), p[2] + R(-0.4, 0.4)],
        [v[0] * R(0.05, 0.55) + R(-3, 3), Math.abs(v[1]) * R(0, 0.35) + R(0.4, 4), v[2] * R(0.05, 0.55) + R(-3, 3)],
        { life: R(1.2, 3.4), size: R(0.2, 0.6) * k, grow: R(0.8, 2.2), c, a: R(0.18, 0.5), drag: 2.2, g: -1.2 },
      );
    for (let i = 0; i < n * 0.8; i++)
      this.add(p, [v[0] * R(0.2, 0.9) + R(-5, 5), R(1, 8), v[2] * R(0.2, 0.9) + R(-5, 5)], {
        life: R(0.6, 1.6),
        size: R(0.012, 0.045) * k,
        grow: 0,
        c: c.map(x => x * 0.6),
        a: 1,
        drag: 0.3,
        g: -9,
        k: 1,
      });
  }
  // a fall: a meadow gives clods and blades of grass, bare ground gives dust, snow the most. what comes close to the eye gives
  // way to it (n: from about 4.5 m times n)
  dust(p, v, q, k, c) {
    const m = { grass: 0.22, rock: 0.5, scree: 0.9, sand: 1, snow: 1 }[k] ?? 0.4,
      n = Math.round((2 + 9 * q) * m);
    for (let i = 0; i < n; i++)
      this.add(
        [p[0] + R(-0.4, 0.4), p[1] + R(0, 0.4), p[2] + R(-0.4, 0.4)],
        [v[0] * R(0.05, 0.45) + R(-2, 2), R(0.3, 2.4), v[2] * R(0.05, 0.45) + R(-2, 2)],
        {
          life: R(0.7, 1.9),
          size: R(0.15, 0.4),
          grow: R(0.5, 1.3) * (0.4 + 0.6 * m),
          c,
          a: R(0.1, 0.32),
          drag: 2.4,
          g: -1.2,
          n: 1,
        },
      );
    const e = k === 'grass',
      s = k === 'snow';
    for (let i = 0; i < 4 + 26 * q; i++)
      this.add(p, [v[0] * R(0.1, 0.7) + R(-3, 3), R(0.8, 2.5 + 5.5 * q), v[2] * R(0.1, 0.7) + R(-3, 3)], {
        life: R(0.6, 1.5),
        size: R(0.008, s ? 0.03 : 0.036),
        grow: 0,
        c: s ? c : e && i % 2 ? [0.13, 0.17, 0.05] : e ? [0.12, 0.085, 0.05] : c.map(x => x * 0.55),
        a: 1,
        drag: 0.35,
        g: -9.8,
        k: 1,
      });
  }
  // water: a crown of drops, and a little mist that is gone at once. k: how hard, 0..1
  spray(p, v, k) {
    if (this.wet.length < 12) this.wet.push([...p, k]);
    for (let i = 0; i < 10 + 46 * k; i++) {
      const a = R(0, 6.283),
        o = R(0.6, 3.2) * (0.5 + k);
      this.add(
        [p[0] + R(-0.4, 0.4), p[1] + 0.1, p[2] + R(-0.4, 0.4)],
        [v[0] * R(0.1, 0.7) + Math.cos(a) * o, R(1, 3 + 6.5 * k), v[2] * R(0.1, 0.7) + Math.sin(a) * o],
        { life: R(0.5, 1.3), size: R(0.008, 0.03), grow: 0, c: [0.74, 0.8, 0.84], a: 0.85, drag: 0.5, g: -9.8, k: 1 },
      );
    }
    for (let i = 0; i < 1 + 4 * k; i++)
      this.add(
        [p[0] + R(-0.5, 0.5), p[1] + R(0.1, 0.5), p[2] + R(-0.5, 0.5)],
        [v[0] * R(0.1, 0.4) + R(-1, 1), R(0.5, 1 + 3 * k), v[2] * R(0.1, 0.4) + R(-1, 1)],
        { life: R(0.25, 0.55), size: R(0.12, 0.3), grow: R(0.6, 1.1), c: [0.7, 0.76, 0.8], a: R(0.06, 0.14), drag: 2.4, g: -5 },
      );
  }
  step(dt) {
    for (const q of this.P) {
      q.t += dt;
      const f = Math.exp(-q.drag * dt);
      for (let i = 0; i < 3; i++) {
        q.v[i] *= f;
        q.p[i] += q.v[i] * dt;
      }
      q.v[1] += q.g * dt;
    }
    this.P = this.P.filter(q => q.t < q.life);
  }
  // cam: where it is and how it moves. shutter: how long it is open, seconds
  pack(cam, camV, shutter, motes = 1) {
    const L = [];
    for (const q of this.P) {
      const x = q.p[0] - cam.c[0],
        y = q.p[1] - cam.c[1],
        z = q.p[2] - cam.c[2],
        f = x * cam.F[0] + y * cam.F[1] + z * cam.F[2];
      if (f < 0.2) continue;
      L.push([f, q, x, y, z]);
    }
    L.sort((a, b) => b[0] - a[0]);
    let n = 0;
    const o = this.out;
    for (const [f, q, x, y, z] of L) {
      const e = q.t / q.life,
        a =
          q.a *
          sst(0, q.k ? 0.04 : 0.014, e) *
          (q.k ? 1 - e * e : Math.pow(1 - e, 1.5)) *
          (q.n ? sst(0.6 * q.n, 4.5 * q.n, f) : 1),
        s = q.size + q.grow * Math.pow(q.t, 0.7),
        k = q.k ? 0.5 * shutter : 0;
      o.set([x, y, z, s, (q.v[0] - camV[0]) * k, (q.v[1] - camV[1]) * k, (q.v[2] - camV[2]) * k, q.k, ...q.c, a], n++ * 12);
    }
    const B = 34;
    for (const m of this.m) {
      const w = i => {
          const c = cam.c[i] + cam.F[i] * B * 0.42;
          return ((((m[i] * B - c) % B) + B) % B) - B / 2 + cam.F[i] * B * 0.42;
        },
        x = w(0),
        y = w(1),
        z = w(2),
        d = Math.hypot(x, y, z);
      if (d < 1.2) continue;
      const k = 0.5 * shutter;
      o.set(
        [
          x,
          y,
          z,
          0.007 * m[3] * (1 + d * 0.05),
          -camV[0] * k,
          -camV[1] * k,
          -camV[2] * k,
          1,
          0.9,
          0.88,
          0.82,
          0.55 * motes * sst(B * 0.5, B * 0.3, d),
        ],
        n++ * 12,
      );
      if (n >= 1600) break;
    }
    this.n = n;
    return o;
  }
}
