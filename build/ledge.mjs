// Survey heights from space are too soft for a cliff. This cuts a couloir into the slope below the place where the suit jumps: a
// wall 150 m high, then a steep gully that runs out into the real slope.
import { mix, sst } from '../src/math.js';
import { vn3 } from '../src/noise.js';
import { FINE, CELL } from '../src/courses.js';
export const carve = (H, x0, y0, z0, h) => {
  const s = Math.sin(h / 57.2958),
    c = -Math.cos(h / 57.2958);
  for (let j = -200; j <= 200; j++)
    for (let i = -200; i <= 200; i++) {
      const X = Math.round(x0 / CELL) + i,
        Z = Math.round(z0 / CELL) + j;
      if (X < 0 || Z < 0 || X >= FINE || Z >= FINE) continue;
      const dx = X * CELL - x0,
        dz = Z * CELL - z0,
        al = dx * s + dz * c,
        q = Math.abs(-dx * c + dz * s),
        o = Z * FINE + X;
      if (al < 1) continue;
      const half = 22 + al * 0.12 + (vn3(X / 14, 3, Z / 14) - 0.5) * 34,
        w = 1 - sst(half, half + 75 + al * 0.1, q);
      if (w <= 0) continue;
      const d = al < 30 ? (al - 1) * 5.2 : al < 95 ? 150.8 + (al - 30) * 1.55 : 251.6 + (al - 95) * 0.62,
        y =
          y0 -
          d +
          q * q * 0.004 +
          (vn3(X / 9, 7, Z / 9) - 0.5) * 9 * sst(6, 40, al) +
          (vn3(X / 3.1, 1, Z / 3.1) - 0.5) * 3.4 * sst(4, 20, al);
      if (y < H[o]) H[o] = mix(H[o], y, w);
    }
};
