// The light of the sky for the headset picture, worked out on the processor, after S. Hillaire. The flat version does the same on
// the graphics card (AIR and LUTS in wgsl.js).
import { clamp, mix } from './math.js';
const RG = 6360,
  RT = 6460,
  E0 = [20, 19.2, 18.2],
  HH = Math.sqrt(RT * RT - RG * RG),
  PI = Math.PI,
  m = new Float64Array(7);
// what a kilometre of air at height h scatters and takes away: rayleigh rgb, mie, all together rgb
const med = (h, tb) => {
  const a = Math.exp(-h / 8),
    q = 0.003996 * tb * Math.exp(-h / 1.2),
    o = Math.max(0, 1 - Math.abs(h - 25) / 15);
  m[0] = 0.005802 * a;
  m[1] = 0.013558 * a;
  m[2] = 0.0331 * a;
  m[3] = q;
  m[4] = m[0] + q * 1.11 + 0.00065 * o;
  m[5] = m[1] + q * 1.11 + 0.001881 * o;
  m[6] = m[2] + q * 1.11 + 0.000085 * o;
};
const hitG = (r, mu) => {
    const q = r * r * (mu * mu - 1) + RG * RG;
    return mu >= 0 || q < 0 ? -1 : -r * mu - Math.sqrt(q);
  },
  hitT = (r, mu) => -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT));
const phR = c => 0.0596831 * (1 + c * c),
  hg = (c, g) => {
    const q = 1 + g * g - 2 * g * c;
    return (0.0795775 * (1 - g * g)) / (q * Math.sqrt(q));
  },
  phM = c => mix(hg(c, 0.8), hg(c, 0.35), 0.45);
class Lut {
  constructor(w, h, f) {
    this.w = w;
    this.h = h;
    const d = (this.d = new Float32Array(w * h * 4)),
      o = [0, 0, 0];
    for (let y = 0, k = 0; y < h; y++)
      for (let x = 0; x < w; x++, k += 4) {
        f((x + 0.5) / w, (y + 0.5) / h, o);
        d[k] = o[0];
        d[k + 1] = o[1];
        d[k + 2] = o[2];
        d[k + 3] = 1;
      }
  }
  at(u, v, o) {
    const x = clamp(u * this.w - 0.5, 0, this.w - 1.001),
      y = clamp(v * this.h - 0.5, 0, this.h - 1.001),
      i = x | 0,
      j = y | 0,
      a = x - i,
      b = y - j,
      d = this.d,
      k = (j * this.w + i) * 4,
      q = k + this.w * 4;
    for (let c = 0; c < 3; c++)
      o[c] = (d[k + c] * (1 - a) + d[k + 4 + c] * a) * (1 - b) + (d[q + c] * (1 - a) + d[q + 4 + c] * a) * b;
    return o;
  }
}
// how bright the sky is over there, read from its picture
const below = r => -Math.acos(Math.min(1, RG / r)),
  high = h => RG + Math.max(0.05, h),
  reads = (sun, h, tS) => {
    const sl = Math.hypot(sun[0], sun[2]),
      hz = below(high(h));
    return (x, y, z, o) => {
      const el = Math.asin(clamp(y, -1, 1)),
        l = Math.hypot(x, z) || 1,
        az = Math.acos(clamp((x * sun[0] + z * sun[2]) / l / sl, -1, 1)),
        v =
          el < hz
            ? 0.5 - 0.5 * Math.sqrt(clamp((hz - el) / (PI * 0.5 + hz), 0, 1))
            : 0.5 + 0.5 * Math.sqrt(clamp((el - hz) / (PI * 0.5 - hz), 0, 1));
      return tS.at(Math.sqrt(az / PI), v, o);
    };
  };
// sunY: sine of the sun's height. h: how high we are, km. tb: how hazy. tint: colour of the ground. returns the sky picture and
// the light from six sides
export const makeAir = (sun, h, tb, tint) => {
  const sy = sun[1],
    t3 = [0, 0, 0],
    m3 = [0, 0, 0];
  const tT = new Lut(128, 32, (u, v, o) => {
    const rho = HH * v,
      r = Math.sqrt(rho * rho + RG * RG),
      d = RT - r + u * (rho + HH - (RT - r)),
      mu = d > 0 ? clamp((HH * HH - rho * rho - d * d) / (2 * r * d), -1, 1) : 1;
    let a = 0,
      b = 0,
      c = 0;
    const n = 24;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * d;
      med(Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG, tb);
      a += m[4];
      b += m[5];
      c += m[6];
    }
    o[0] = Math.exp((-a * d) / n);
    o[1] = Math.exp((-b * d) / n);
    o[2] = Math.exp((-c * d) / n);
  });
  const T = (r, mu, o) => {
    const rho = Math.sqrt(Math.max(0, r * r - RG * RG)),
      d = Math.max(0, -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT)));
    return tT.at((d - (RT - r)) / (rho + HH - (RT - r)), rho / HH, o);
  };
  const L = [0, 0, 0],
    th = [0, 0, 0],
    fm = [0, 0, 0];
  const tM = new Lut(24, 24, (u, v, o) => {
    const mus = u * 2 - 1,
      r = RG + v * (RT - RG) * 0.999 + 0.001,
      sx = Math.sqrt(1 - mus * mus);
    L.fill(0);
    fm.fill(0);
    const D = 32,
      n = 14;
    for (let i = 0; i < D; i++) {
      const a = i * 2.3999632,
        c = 1 - (2 * (i + 0.5)) / D,
        q = Math.sqrt(1 - c * c),
        dx = q * Math.cos(a),
        g = hitG(r, c),
        tm = g > 0 ? g : hitT(r, c),
        dt = tm / n;
      th.fill(1);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * dt,
          x = dx * t,
          y = r + c * t,
          z = q * Math.sin(a) * t,
          rr = Math.sqrt(x * x + y * y + z * z),
          ms = (x * sx + y * mus) / rr;
        T(rr, ms, t3);
        med(rr - RG, tb);
        const sh = hitG(rr, ms) > 0 ? 0 : 1;
        for (let e = 0; e < 3; e++) {
          const sc = m[e] + m[3],
            x_ = Math.max(m[4 + e], 1e-6),
            st = Math.exp(-x_ * dt),
            w = (th[e] * (1 - st)) / x_;
          L[e] += w * sc * t3[e] * sh * 0.0795775;
          fm[e] += w * sc;
          th[e] *= st;
        }
      }
      if (g > 0) {
        const x = dx * g,
          y = r + c * g,
          z = q * Math.sin(a) * g,
          l = Math.sqrt(x * x + y * y + z * z),
          ms = (x * sx + y * mus) / l;
        if (ms > 0) {
          T(RG, ms, t3);
          for (let e = 0; e < 3; e++) L[e] += (th[e] * t3[e] * ms * 0.25) / PI;
        }
      }
    }
    for (let e = 0; e < 3; e++) o[e] = L[e] / D / (1 - fm[e] / D);
  });
  const M = (r, mu, o) => tM.at(clamp(mu * 0.5 + 0.5, 0.02, 0.98), clamp((r - RG) / (RT - RG), 0.02, 0.98), o),
    r = high(h),
    hz = below(r),
    sx = Math.sqrt(1 - sy * sy);
  const tS = new Lut(128, 96, (u, v, o) => {
    const az = u * u * PI;
    let el;
    if (v < 0.5) {
      const q = 1 - 2 * v;
      el = hz - q * q * (PI * 0.5 + hz);
    } else {
      const q = 2 * v - 1;
      el = hz + q * q * (PI * 0.5 - hz);
    }
    const ce = Math.cos(el),
      dx = ce * Math.cos(az),
      dy = Math.sin(el),
      dz = ce * Math.sin(az),
      g = hitG(r, dy),
      tm = g > 0 ? g : hitT(r, dy),
      co = dx * sx + dy * sy,
      pR = phR(co),
      pM = phM(co),
      n = 26;
    L.fill(0);
    th.fill(1);
    let t0 = 0;
    for (let k = 0; k < n; k++) {
      const q = (k + 1) / n,
        t1 = q * q * tm,
        dt = t1 - t0,
        t = t0 + dt * 0.4;
      t0 = t1;
      const x = dx * t,
        y = r + dy * t,
        z = dz * t,
        rr = Math.sqrt(x * x + y * y + z * z),
        ms = (x * sx + y * sy) / rr;
      T(rr, ms, t3);
      M(rr, ms, m3);
      med(rr - RG, tb);
      const sh = hitG(rr, ms) > 0 ? 0 : 1;
      for (let e = 0; e < 3; e++) {
        const x_ = Math.max(m[4 + e], 1e-6),
          st = Math.exp(-x_ * dt),
          q0 = t3[e] * sh * (m[e] * pR + m[3] * pM) + m3[e] * (m[e] + m[3]);
        L[e] += (th[e] * q0 * (1 - st)) / x_;
        th[e] *= st;
      }
    }
    if (g > 0) {
      const x = dx * g,
        y = r + dy * g,
        z = dz * g,
        ms = Math.max(0, (x * sx + y * sy) / Math.sqrt(x * x + y * y + z * z));
      T(RG, ms, t3);
      for (let e = 0; e < 3; e++) L[e] += (th[e] * t3[e] * ms * 0.22) / PI;
    }
    for (let e = 0; e < 3; e++) o[e] = L[e] * E0[e];
  });
  const sky = reads(sun, h, tS);
  const sunC = k => T(RG + Math.max(k, 0.02), sy, [0, 0, 0]).map((x, i) => x * E0[i]),
    Es = sunC(h),
    up = sky(0, 1, 0, [0, 0, 0]).slice(),
    gr = [0, 1, 2].map(e => ((Es[e] * sy * 0.75) / PI + up[e]) * tint[e]),
    amb = [];
  for (let k = 0; k < 6; k++) {
    const s = k & 1 ? -1 : 1,
      a = k >> 1,
      A = [0, 0, 0],
      o = [0, 0, 0],
      n = 200;
    for (let i = 0; i < n; i++) {
      const g = i * 2.3999632,
        c = 1 - (2 * (i + 0.5)) / n,
        q = Math.sqrt(1 - c * c),
        d = [q * Math.cos(g), c, q * Math.sin(g)],
        w = d[a] * s;
      if (w <= 0) continue;
      if (c > 0) {
        sky(d[0], c, d[2], o);
        for (let e = 0; e < 3; e++) A[e] += w * Math.min(o[e], 9);
      } else {
        sky(d[0], 0.02, d[2], o);
        const f = Math.exp(c * 7);
        for (let e = 0; e < 3; e++) A[e] += w * mix(gr[e], o[e] * 0.7, f);
      }
    }
    amb.push(A.map(x => (x * 4) / n));
  }
  return {
    sky: tS,
    at: sky,
    amb,
    up,
    lo: sunC(0),
    hi: sunC(4.5),
    ms: M(RG + Math.max(0.1, h * 0.7), sy, [0, 0, 0]).map((x, i) => x * E0[i]),
  };
};
// the same beside the picture: it takes half a second. where there are no workers it is done here
export const airOf = (...a) =>
  new Promise(ok => {
    let w;
    const own = () => {
      w?.terminate();
      ok(makeAir(...a));
    };
    try {
      w = new Worker(new URL('./airwork.js', import.meta.url), { type: 'module' });
    } catch {
      return own();
    }
    w.onerror = own;
    w.onmessage = e => {
      w.terminate();
      const o = e.data;
      ok({ ...o, at: reads(a[0], a[1], Object.setPrototypeOf(o.sky, Lut.prototype)) });
    };
    w.postMessage(a);
  });
