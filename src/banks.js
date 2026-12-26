// Banks of cloud that lie along the slopes and over the valley. Few, and never on the line: the view of it stays free.
import { rng } from './math.js';
export const MOST = 20;
// look.banks: height they lie at, m, how thick, how many. gives 8 numbers for each lump: middle, half its height, half its length
// and width, which way it lies
export const banks = (L, look) => {
  const o = [],
    [H, T, n] = look.banks || [0, 0, 0];
  if (!n) return o;
  const R = rng((L.c.seed || 1) + 771),
    P = L.info.line,
    at = [],
    m = P.length / 4,
    far = (x, z, r, y, t) => {
      for (let i = 0; i < m; i += 6)
        if (Math.hypot(P[i * 4] - x, P[i * 4 + 2] - z) < r && Math.abs(P[i * 4 + 1] - y) < t) return false;
      return true;
    };
  for (let k = 0; k < 6000 && at.length < n; k++) {
    const q = Math.floor(R() * m) * 4,
      a = R() * 6.2832,
      d = 700 + 5200 * R() * R(),
      x = P[q] + Math.cos(a) * d,
      z = P[q + 2] + Math.sin(a) * d,
      y = H + (R() - 0.5) * T * 1.6,
      rx = 1000 + R() * 800,
      g = L.h(x, z),
      over = R() < 0.22;
    if (over ? g > y - 330 : g > y - 30 || g < y - 230) continue;
    if (at.some(b => Math.hypot(b[0] - x, b[1] - z) < 1900) || !far(x, z, rx * 1.25 + 140, y, T * 2 + 90)) continue;
    at.push([x, z]);
    // along the slope, not down it
    const s = L.n(x, z),
      l = Math.hypot(s[0], s[2]) || 1,
      c = over ? Math.cos(a) : -s[2] / l,
      e = over ? Math.sin(a) : s[0] / l;
    for (const [u, f] of [
      [0, 1],
      [-0.85 - 0.3 * R(), 0.62 + 0.2 * R()],
      [0.8 + 0.35 * R(), 0.55 + 0.25 * R()],
    ])
      if (o.length < MOST)
        o.push([
          x + c * rx * u,
          y + (R() - 0.35) * T * 0.9 * (1 - f),
          z + e * rx * u,
          T * (0.75 + 0.6 * R()) * (0.6 + 0.4 * f),
          rx * f,
          (420 + R() * 300) * (0.6 + 0.4 * f),
          c,
          e,
        ]);
  }
  return o;
};
