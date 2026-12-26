// How bright the view is, for the headset, whose picture cannot be read back in time: a few rays are followed over the land, and
// each asks whether it ends in the sun, in the shade, on snow or in the sky.
import { clamp, mix, sst, dot, nrm, add, mul } from './math.js';
import { CELL, SIZE, FOFF } from './courses.js';
const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722,
  GROUND = [0.115, 0.25, 0.11, 0.125],
  o = [0, 0, 0];
export class Meter {
  constructor(land, air, look) {
    this.L = land;
    this.a = air;
    this.k = look;
    this.sun = lum(air.hi);
    this.sum = Array(27).fill(0.6);
    this.i = 0;
    this.ev = null;
  }
  h(x, z, shade) {
    const L = this.L,
      near = x > 60 && z > 60 && x < SIZE - 60 && z < SIZE - 60,
      N = near ? L.N : L.FN,
      c = near ? L.cell : L.Fc,
      f = near ? 0 : FOFF,
      i = clamp(((x - f) / c) | 0, 0, N - 1),
      j = clamp(((z - f) / c) | 0, 0, N - 1);
    return (near ? (shade ? L.S : L.H) : shade ? L.Sf : L.F)[j * N + i];
  }
  // one ray: what comes back along it
  ray(p, d) {
    const L = this.L;
    let t = 3,
      y = 0,
      hit = false;
    while (t < 16000) {
      const x = p[0] + d[0] * t,
        z = p[2] + d[2] * t;
      y = p[1] + d[1] * t;
      if (y < L.c.water) {
        hit = true;
        break;
      }
      if (y < this.h(x, z)) {
        hit = true;
        break;
      }
      if (y > 8800 && d[1] > 0) break;
      t *= 1.09;
    }
    const s = lum(this.a.at(d[0], Math.max(d[1], 0.02), d[2], o));
    if (!hit) return s * 1.35 + (d[1] > 0.05 ? 0.18 : 0) + 4 * sst(0.93, 1, dot(d, L.sun));
    const x = p[0] + d[0] * t,
      z = p[2] + d[2] * t,
      e = 6,
      g = nrm([this.h(x - e, z) - this.h(x + e, z), 2 * e + 2 * CELL, this.h(x, z - e) - this.h(x, z + e)]),
      lit = y + 6 > this.h(x, z, true) ? 1 : 0,
      M = 1048576;
    let a = GROUND[this.k.kind];
    if (y > this.k.snow) a = mix(a, 0.8, sst(0.55, 0.7, g[1]) * sst(0, 250, y - this.k.snow));
    else if (this.k.kind === 3 && x > 0 && z > 0 && x < SIZE && z < SIZE)
      a = mix(a, 0.75, L.cover[M + ((z / 6) | 0) * 1024 + ((x / 6) | 0)] / 255);
    if (y <= L.c.water + 1) return s * 0.5;
    const T = Math.exp(-t / 9500);
    return (
      a * ((this.sun * lit * Math.max(0, dot(g, L.sun))) / Math.PI + lum(this.a.amb[2]) * 1.6) * T + (1 - T) * (0.45 + 0.5 * lit)
    );
  }
  // cam: {c, F, R, U}. some rays every picture, the eye follows slowly
  look(cam, dt, n = 2) {
    for (let k = 0; k < n; k++) {
      const i = (this.i = (this.i + 1) % 27),
        x = ((i % 9) - 4) * 0.21,
        y = (((i / 9) | 0) - 1) * 0.38 - 0.06;
      this.sum[i] = clamp(this.ray(cam.c, nrm(add(cam.F, add(mul(cam.R, x), mul(cam.U, y))))), 0.01, 30);
    }
    let l = 0,
      w = 0;
    for (let i = 0; i < 27; i++) {
      const q = 1.35 - (0.35 * Math.abs((i % 9) - 4)) / 4;
      l += q * Math.log2(this.sum[i]);
      w += q;
    }
    const g = 2 ** (l / w),
      e = clamp((0.2 / g) * Math.pow(g / 0.9, 0.22), 0.1, 1.5);
    this.ev = this.ev === null ? e : 2 ** mix(Math.log2(this.ev), Math.log2(e), 1 - Math.exp(-dt * (e < this.ev ? 2.6 : 1.3)));
    return this.ev;
  }
}
