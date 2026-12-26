// What people have put on the mountain: the telescopes on Mauna Kea and the helicopter to jump from. Drawn with the shader of the
// houses, 7 numbers a corner: place, normal, what it is made of (3 white paint, 4 dark steel, 5 red paint, 6 glass)
import { clamp, mix, nrm } from './math.js';
import { beside, blows } from './spot.js';
const kit = () => {
  const v = [],
    i = [],
    quad = (a, b, c, d, k, n) => {
      const o = v.length / 7;
      [a, b, c, d].forEach((p, j) => v.push(...p, ...(n ? n[j] : N(a, b, d)), k));
      i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    },
    N = (a, b, d) => {
      const u = b.map((x, j) => x - a[j]),
        w = d.map((x, j) => x - a[j]);
      return nrm([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
    };
  const box = ([x, y, z], [a, b, c], k) => {
    const P = s => [x + a * s[0], y + b * s[1], z + c * s[2]];
    for (const [p, q, r, t] of [
      [
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
      ],
      [
        [1, -1, -1],
        [-1, -1, -1],
        [-1, 1, -1],
        [1, 1, -1],
      ],
      [
        [1, -1, 1],
        [1, -1, -1],
        [1, 1, -1],
        [1, 1, 1],
      ],
      [
        [-1, -1, -1],
        [-1, -1, 1],
        [-1, 1, 1],
        [-1, 1, -1],
      ],
      [
        [-1, 1, 1],
        [1, 1, 1],
        [1, 1, -1],
        [-1, 1, -1],
      ],
      [
        [-1, -1, -1],
        [1, -1, -1],
        [1, -1, 1],
        [-1, -1, 1],
      ],
    ])
      quad(P(p), P(q), P(r), P(t), k);
  };
  return { quad, box, out: () => ({ v: new Float32Array(v), i: new Uint32Array(i) }) };
};
// list: [x, ground, z, radius, height, flat roof]. how high the straight wall of one goes
const wall = (r, t, fl) => (fl ? t - 1.5 : Math.max(t * 0.34, t - r * 0.96));
const domes = list => {
  const K = kit(),
    [ox, oy, oz] = list[0];
  list.forEach(([x, y, z, r, t, fl], n) => {
    const S = 40,
      X = x - ox,
      Y = y - oy,
      Z = z - oz,
      w = wall(r, t, fl),
      slit = 0.9 + n * 2.1,
      p = (a, h, q) => [X + Math.cos(a) * q, Y + h, Z + Math.sin(a) * q];
    for (let s = 0; s < S; s++) {
      const a = (s / S) * 6.2832,
        b = ((s + 1) / S) * 6.2832,
        na = [Math.cos(a), 0, Math.sin(a)],
        nb = [Math.cos(b), 0, Math.sin(b)];
      K.quad(p(b, -5, r), p(a, -5, r), p(a, w, r), p(b, w, r), 3, [nb, na, na, nb]);
      if (fl) {
        K.quad(p(b, w, r), p(a, w, r), p(a, w + 1.5, r * 0.95), p(b, w + 1.5, r * 0.95), 4, [nb, na, na, nb]);
        K.quad(
          p(b, w + 1.5, r * 0.95),
          p(a, w + 1.5, r * 0.95),
          p(a, w + 1.6, 0.1),
          p(b, w + 1.6, 0.1),
          3,
          Array(4).fill([0, 1, 0]),
        );
        continue;
      }
      const R = 9,
        at = (a, e) => {
          const q = Math.cos(e) * r * 1.02,
            h = w + Math.sin(e) * (t - w);
          return p(a, h, q);
        },
        nn = (a, e) => nrm([(Math.cos(a) * Math.cos(e)) / r, Math.sin(e) / (t - w), (Math.sin(a) * Math.cos(e)) / r]);
      let d = Math.abs((((a + b) / 2 - slit + 9.4248) % 6.2832) - 3.1416);
      d = Math.min(d, 3.1416);
      for (let k = 0; k < R; k++) {
        const e = (k / R) * 1.5708,
          f = ((k + 1) / R) * 1.5708,
          open = d < 0.17 && k > 2;
        K.quad(at(b, e), at(a, e), at(a, f), at(b, f), open ? 4 : 3, [nn(b, e), nn(a, e), nn(a, f), nn(b, f)]);
      }
      if (s % 2 === 0)
        K.quad(p(b, w - 0.5, r * 1.03), p(a, w - 0.5, r * 1.03), p(a, w + 0.7, r * 1.03), p(b, w + 0.7, r * 1.03), 4, [
          nb,
          na,
          na,
          nb,
        ]);
    }
    // the low building beside it
    const a = slit + 2.4,
      q = r * 1.45;
    K.box([X + Math.cos(a) * q, Y + 1.6, Z + Math.sin(a) * q], [r * 0.42, 3.4, r * 0.36], 3);
  });
  return K.out();
};
// the machine hangs across the way: the suit steps off its left side. x: to its nose, z: out of the door, 0 is where the feet are
const heli = () => {
  const K = kit(),
    B = [
      [2.9, 0.1, 0.62, 0.8],
      [2.65, 0.46, 0.34, 1.25],
      [2.0, 0.78, 0.1, 1.72],
      [1.0, 0.92, 0.02, 2.02],
      [-0.3, 0.95, 0.0, 2.1],
      [-1.5, 0.88, 0.08, 2.02],
      [-2.4, 0.52, 0.62, 1.86],
      [-3.1, 0.24, 1.1, 1.66],
      [-7.1, 0.12, 1.42, 1.68],
    ],
    S = 16,
    zc = -1.35,
    at = (q, a) => {
      const c = Math.cos(a),
        s = Math.sin(a),
        f = x => Math.sign(x) * Math.abs(x) ** 0.72;
      return [q[0], (q[2] + q[3]) / 2 + (f(s) * (q[3] - q[2])) / 2, zc + f(c) * q[1]];
    };
  for (let j = 0; j < B.length - 1; j++)
    for (let s = 0; s < S; s++) {
      const a = (s / S) * 6.2832,
        b = ((s + 1) / S) * 6.2832,
        m = (a + b) / 2,
        up = Math.sin(m),
        n = a => nrm([j < 2 ? 0.7 : j > 4 && j < 7 ? -0.25 : 0, Math.sin(a), Math.cos(a)]),
        glass = (j < 3 && up > -0.15) || (j === 3 && up > 0.05 && up < 0.85),
        k = glass ? 6 : j > 5 ? 3 : up < -0.2 ? 3 : 5;
      K.quad(at(B[j], a), at(B[j], b), at(B[j + 1], b), at(B[j + 1], a), k, [n(a), n(b), n(b), n(a)]);
    }
  for (const s of [-1, 1]) {
    K.box([0.1, -0.05, zc + s * 1.32], [2.2, 0.04, 0.05], 4);
    for (const x of [-1, 1.1]) K.box([x, 0.05, zc + s * 1.12], [0.04, 0.05, 0.26], 4);
  }
  K.box([0.3, -0.03, -0.16], [0.62, 0.03, 0.2], 4);
  K.box([-0.2, 2.2, zc], [0.5, 0.16, 0.3], 5);
  K.box([-0.2, 2.5, zc], [0.06, 0.22, 0.06], 4);
  K.box([-7.0, 1.9, zc], [0.32, 0.72, 0.04], 5);
  K.box([-7.05, 1.6, zc + 0.16], [0.06, 0.9, 0.02], 4);
  K.box([-6.4, 1.55, zc], [0.22, 0.03, 0.8], 3);
  return K.out();
};
const rotor = () => {
  const K = kit();
  for (let k = 0; k < 3; k++) {
    const a = k * 2.0944,
      c = Math.cos(a),
      s = Math.sin(a),
      p = (r, w) => [c * r - s * w, 0.02, s * r + c * w];
    K.quad(p(0.2, -0.13), p(5.2, -0.13), p(5.2, 0.13), p(0.2, 0.13), 4, Array(4).fill([0, 1, 0]));
  }
  return K.out();
};
// the windsock beside the landing place: a pole, and the cloth in rings of red and white. how it hangs depends on the wind, so
// there are three of it. down: how steeply it hangs, along x
const pole = () => {
  const K = kit();
  K.box([0, 2.6, 0], [0.045, 3.2, 0.045], 3);
  K.box([0, 0.12, 0], [0.45, 0.12, 0.45], 4);
  K.box([0.16, 5.7, 0], [0.2, 0.02, 0.02], 4);
  return K.out();
};
const sock = down => {
  const K = kit(),
    N = 6,
    S = 14,
    at = (j, a) => {
      const t = j / N,
        e = down * (1 - 0.35 * (1 - t) * (1 - t)),
        r = mix(0.42, 0.19, t),
        c = Math.cos(e),
        s = Math.sin(e),
        u = t * 3.3,
        y = Math.sin(a) * r;
      return [0.3 + u * c + y * s, -u * s + y * c, Math.cos(a) * r];
    };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < S; i++) {
      const a = (i / S) * 6.2832,
        b = ((i + 1) / S) * 6.2832,
        n = a => nrm([Math.sin(a) * Math.sin(down) + 0.05, Math.sin(a) * Math.cos(down), Math.cos(a)]);
      K.quad(at(j, a), at(j, b), at(j + 1, b), at(j + 1, a), j % 2 ? 3 : 5, [n(a), n(b), n(b), n(a)]);
    }
  return K.out();
};
// the raft: light boards on dark floats, and the cross in red with a broken ring round it. w: half its side
const raft = w => {
  const K = kit(),
    n = 20,
    s = (2 * w) / n;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) K.box([-w + (i + 0.5) * s, -0.1, -w + (j + 0.5) * s], [s / 2 - 0.035, 0.1, s / 2 - 0.035], 3);
  K.box([0, -0.24, 0], [w - 0.1, 0.1, w - 0.1], 4);
  for (const x of [-1, -0.5, 0, 0.5, 1]) K.box([x * (w - 0.7), -0.75, 0], [0.6, 0.42, w - 0.25], 4);
  for (const [a, b] of [
    [7, 1],
    [1, 7],
  ])
    K.box([0, 0.012, 0], [a, 0.012, b], 5);
  const p = (a, r) => [Math.cos(a) * r, 0.02, Math.sin(a) * r];
  for (const [M, r0, r1] of [
    [33, 12.1, 13.1],
    [69, 26.6, 28],
  ])
    for (let i = 0; i < M; i++)
      if (i % 3)
        K.quad(
          p(((i + 1) / M) * 6.2832, r0),
          p((i / M) * 6.2832, r0),
          p((i / M) * 6.2832, r1),
          p(((i + 1) / M) * 6.2832, r1),
          5,
          Array(4).fill([0, 1, 0]),
        );
  for (const x of [-1, 1]) for (const z of [-1, 1]) K.box([x * (w - 0.3), 0.35, z * (w - 0.3)], [0.07, 0.4, 0.07], 5);
  return K.out();
};
const landing = L => {
  const q = L.spot;
  if (!q) return [];
  const p = beside(L).sock,
    o = [['pole', pole, [...p, 1, 1, 1, 0, 0.5], 0]],
    top = [p[0], p[1] + 5.62, p[2]];
  if (L.raft) o.push(['raft', () => raft(L.raft[3]), [L.raft[0], L.raft[1], L.raft[2], 1, 1, 1, 0, 0.5], 0]);
  // it turns with the wind and flutters a little
  [
    [1.36, -1, 0.8],
    [0.74, 0.8, 2.2],
    [0.18, 2.2, 99],
  ].forEach(([down, lo, hi]) =>
    o.push([
      'sock' + down,
      () => sock(down),
      [...top, 1, 1, 1, 0, 0.5],
      (t, a) => {
        const w = blows(L, p, t),
          v = Math.hypot(w[0], w[2]),
          on = v > lo && v <= hi ? 1 : 0.001;
        a[3] = a[4] = a[5] = on;
        return (v > 0.05 ? Math.atan2(w[2], w[0]) : 0.8) + (Math.sin(t * 2.1) + Math.sin(t * 3.7 + 1)) * 0.05 * Math.min(1, v);
      },
    ]),
  );
  return o;
};
// where they stand: [name, its mesh, [x, y, z, 1,  1, 1, turn, chance], turns: a function of the time that says which way it looks, or 0]
const works = L => {
  const o = [];
  if (L.domes?.length) {
    const [x, y, z] = L.domes[0];
    o.push(['domes', () => domes(L.domes), [x, y, z, 1, 1, 1, 0, 0.5], 0]);
  }
  if (L.c.air) {
    const p = L.path.at(0),
      d = L.path.dir(6),
      h = Math.atan2(d[0], -d[2]),
      y = p[1] - 1.55,
      a = h + Math.PI,
      c = Math.cos(a),
      s = Math.sin(a),
      X = -0.2,
      Z = -1.35;
    o.push(
      ['heli', heli, [p[0], y, p[2], 1, 1, 1, a, 0.5], 0],
      ['rotor', rotor, [p[0] + X * c - Z * s, y + 2.74, p[2] + X * s + Z * c, 1, 1, 1, 0, 0.5], t => t * 31],
    );
  }
  return [...o, ...landing(L)];
};
// the same as it lies on the card. stock: what was made for this place before, by name, for another line stands elsewhere, and
// one may have a raft where the other has none. make(mesh, where): puts it there, send(w): tells it the new place
export const stand = (L, stock, make, send) =>
  works(L).map(([name, mesh, a, turn]) => {
    let w = stock.get(name);
    if (w) {
      w.a.set(a);
      send(w);
    } else stock.set(name, (w = { ...make(mesh(), new Float32Array(a)), name, a: new Float32Array(a) }));
    w.turn = turn;
    return w;
  });
// how far it is to a telescope, and which way is out
export const domeField = (p, [x, y, z, r, t, fl]) => {
  const dx = p[0] - x,
    dz = p[2] - z,
    h = p[1] - y,
    q = Math.hypot(dx, dz) || 1,
    w = wall(r, t, fl),
    ux = dx / q,
    uz = dz / q;
  if (h < w || fl) {
    const a = q - r,
      b = h - t;
    return b > 0 && a < 0 ? [b, [0, 1, 0]] : b > 0 ? [Math.hypot(a, b), nrm([ux * a, b, uz * a])] : [a, [ux, 0, uz]];
  }
  const e = (h - w) / (t - w),
    k = Math.hypot(q / r, e) || 1,
    n = nrm([(ux * q) / r / r, e / (t - w), (uz * q) / r / r]);
  return [(k - 1) * mix(r, t - w, clamp(n[1], 0, 1)), n];
};
