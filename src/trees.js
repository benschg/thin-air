// The trees, each in three shapes: close by with real branches and twigs, simpler farther off, simpler still beyond that. One
// unit tall.
// 8 numbers a point: place, normal, uv. u < 0: bark. u 0..1: the picture of a branch, u 2..3: the finer picture of a twig, used
// close by.
import { rng, mix, mix3, clamp, nrm, sub, cross, add, mul, mad, len } from './math.js';
import { shrub, twig } from './things.js';
const TAU = Math.PI * 2,
  done = (V, I) => ({ v: new Float32Array(V), i: new Uint32Array(I) });
// a round stick along points, thinner toward its end
const stick = (V, I, P, r0, r1, n) => {
  const b = V.length / 8,
    m = P.length - 1;
  let l = 0;
  for (let i = 0; i <= m; i++) {
    const d = nrm(sub(P[Math.min(i + 1, m)], P[Math.max(i - 1, 0)])),
      X = nrm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)),
      Y = cross(d, X),
      r = mix(r0, r1, i / m);
    if (i) l += len(sub(P[i], P[i - 1]));
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * TAU,
        N = add(mul(X, Math.cos(a)), mul(Y, Math.sin(a)));
      V.push(...mad(P[i], N, r), ...N, -1 - k / n, l);
    }
  }
  for (let i = 0; i < m; i++)
    for (let k = 0; k < n; k++) {
      const o = b + i * (n + 1) + k;
      I.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1);
    }
};
// a flat picture: from a, along d for l, w wide to each side of it, S: sideways, N: how the light sees it
const card = (V, I, a, d, l, S, w, N, u = 2, bend = 0) => {
  const b = V.length / 8,
    e = add(mad(a, d, l), [0, -bend, 0]);
  for (const [q, s, t] of [
    [a, -1, 1],
    [a, 1, 1],
    [e, 1, 0],
    [e, -1, 0],
  ])
    V.push(...mad(q, S, s * w), ...N, u + 0.5 + s * 0.5, t);
  I.push(b, b + 1, b + 2, b, b + 2, b + 3);
};
const spruceNear = () => {
  const R = rng(5),
    V = [],
    I = [],
    H = [];
  for (let k = 0; k <= 12; k++) H.push([Math.sin(k * 1.1) * 0.0016, (k / 12) * 0.975, Math.cos(k * 1.7) * 0.0016]);
  stick(V, I, H, 0.0135, 0.0012, 11);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + R();
    stick(
      V,
      I,
      [
        [Math.cos(a) * 0.009, 0.012, Math.sin(a) * 0.009],
        [Math.cos(a) * 0.024, -0.004, Math.sin(a) * 0.024],
      ],
      0.005,
      0.0015,
      4,
    );
  }
  const rows = 40;
  for (let k = 0; k < rows; k++) {
    const t = k / (rows - 1),
      y = mix(0.06, 0.965, Math.pow(t, 0.94)),
      L0 = (0.235 * Math.pow(1 - t, 0.78) + 0.02) * (0.84 + R() * 0.3),
      n = Math.max(3, Math.round(6 * (1 - t * 0.42)));
    for (let j = 0; j < n; j++) {
      const a = ((j + R() * 0.6) / n) * TAU + k * 2.4,
        L = L0 * (0.78 + R() * 0.42),
        dr = mix(-0.42, 0.55, t) + (R() - 0.5) * 0.2,
        cx = Math.cos(a),
        cz = Math.sin(a),
        P = [],
        y1 = y + (R() - 0.5) * 0.022 * (1 - t),
        at = q => {
          const r = L * q;
          return [cx * r, y1 + r * dr - L * 0.2 * Math.sin(q * 2.2) + (q > 0.8 ? L * 0.05 * (q - 0.8) * 5 : 0), cz * r];
        };
      for (let q = 0; q <= 4; q++) P.push(at(q / 4));
      stick(V, I, P, 0.0011 + 0.007 * L, 0.0004, 3);
      const M = Math.round(4 + 34 * L);
      for (let m = 0; m < M; m++) {
        const q = 0.16 + (0.84 * (m + R() * 0.6)) / M,
          p = at(q),
          f = nrm(sub(at(Math.min(1, q + 0.05)), at(q - 0.05))),
          side = nrm(cross(f, [0, 1, 0])),
          tl = Math.min(0.078, L * (0.52 - 0.3 * q)) * (0.7 + R() * 0.55) + 0.01;
        for (const s of [-1, 1]) {
          const d = nrm(add(add(mul(side, s * 0.84), mul(f, 0.62 + R() * 0.3)), [0, -0.26 - R() * 0.22, 0])),
            S0 = nrm(cross(d, [0, 1, 0])),
            U0 = cross(S0, d),
            r = (R() - 0.5) * 1.2,
            S = add(mul(S0, Math.cos(r)), mul(U0, Math.sin(r)));
          card(
            V,
            I,
            p,
            d,
            tl,
            S,
            0.0088 + tl * 0.05,
            nrm([p[0] * 2.5, 0.1 + R() * 0.12, p[2] * 2.5].map((x, i) => x + U0[i] * 0.32)),
            2,
            tl * 0.12,
          );
        }
      }
      const e = at(0.86),
        f = nrm(sub(at(1), at(0.8)));
      for (const r of [0, 1.4]) {
        const S0 = nrm(cross(f, [0, 1, 0])),
          U0 = cross(S0, f);
        card(V, I, e, f, 0.03 + L * 0.12, add(mul(S0, Math.cos(r)), mul(U0, Math.sin(r))), 0.01, nrm([cx, 0.5, cz]), 2);
      }
    }
  }
  for (const r of [0, 1.05, 2.1])
    card(V, I, [0, 0.955, 0], [0, 1, 0], 0.052, [Math.cos(r), 0, Math.sin(r)], 0.009, nrm([0.2, 0.9, 0.2]), 2);
  return done(V, I);
};
// the same tree with fewer, larger pictures: every branch is a spray that hangs down on both sides
const spruceFar = l => {
  const R = rng(5),
    V = [],
    I = [],
    rows = [34, 16, 46, 30][l],
    per = [6, 5, 8, 6][l];
  stick(
    V,
    I,
    [
      [0, -0.004, 0],
      [0.001, 0.5, 0],
      [0, 0.97, 0],
    ],
    0.0125,
    0.0012,
    [7, 4, 8, 5][l],
  );
  for (let k = 0; k < rows; k++) {
    const t = k / (rows - 1),
      y = mix(0.06, 0.965, Math.pow(t, 0.94)),
      L0 = (0.24 * Math.pow(1 - t, 0.78) + 0.022) * (0.84 + R() * 0.3),
      n = Math.max(3, Math.round(per * (1 - t * 0.42)));
    for (let j = 0; j < n; j++) {
      const a = ((j + R() * 0.6) / n) * TAU + k * 2.4,
        L = L0 * (0.8 + R() * 0.42),
        dr = mix(-0.42, 0.55, t) + (R() - 0.5) * 0.2,
        cx = Math.cos(a),
        cz = Math.sin(a),
        w = L * [0.4, 0.52, 0.33, 0.42][l] + 0.008,
        y1 = l > 1 ? y + (R() - 0.5) * 0.022 * (1 - t) : y,
        b = V.length / 8,
        seg = [2, 1, 3, 2][l],
        lit = l > 1 ? mix(0.55, 1, R()) : 1;
      for (let s = 0; s <= seg; s++) {
        const q = s / seg,
          r = L * q * 1.04,
          h = y1 + r * dr - L * 0.2 * Math.sin(q * 2.2) + (q === 1 ? L * 0.05 : 0);
        for (const m of [-1, 0, 1])
          V.push(
            cx * r - cz * m * w,
            h - Math.abs(m) * w * (0.55 + 0.2 * R()),
            cz * r + cx * m * w,
            ...mul(
              nrm([
                cx * 0.85 - cz * m * 0.45 + (R() - 0.5) * 0.3,
                0.34 + R() * 0.25,
                cz * 0.85 + cx * m * 0.45 + (R() - 0.5) * 0.3,
              ]),
              lit,
            ),
            0.5 + m * 0.5,
            1 - q,
          );
      }
      for (let s = 0; s < seg; s++)
        for (const m of [0, 1]) {
          const o = b + s * 3 + m;
          I.push(o, o + 3, o + 1, o + 1, o + 3, o + 4);
        }
    }
  }
  for (const r of [0, 1.57])
    card(V, I, [0, 0.93, 0], [0, 1, 0], 0.078, [Math.cos(r), 0, Math.sin(r)], 0.016, nrm([0.2, 0.9, 0.2]), 0);
  return done(V, I);
};
// a broad crown of several round parts on a few strong limbs
const crown = (seed, o) => l => {
  const R = rng(seed),
    V = [],
    I = [],
    lobes = [],
    N = o.lobes;
  for (let k = 0; k < N; k++) {
    const y = k / (N - 1),
      a = k * 2.39996 + R() * 0.6,
      r = o.wide * Math.sqrt(Math.max(0.02, 1 - (2 * y - 1) ** 2 * 0.92)) * (0.55 + 0.35 * R());
    lobes.push([
      Math.cos(a) * r,
      mix(o.low, o.high, y),
      Math.sin(a) * r,
      o.puff * (0.8 + R() * 0.5) * (1 - 0.35 * Math.abs(2 * y - 0.8)),
    ]);
  }
  const T = [
    [0, -0.004, 0],
    [0.006, 0.1, 0.004],
    [0.0, 0.22, -0.006],
    [0.012, o.low + 0.02, 0.004],
    [0.004, mix(o.low, o.high, 0.55), 0],
  ];
  stick(V, I, T, o.trunk, o.trunk * 0.35, [11, 7, 4][l]);
  for (const b of lobes) {
    const from = mix(0.55, 1, R()) * b[1] * 0.72,
      s = [0.004, Math.max(0.12, from), 0],
      m = add(mul(add(s, b), 0.5), [0, 0.02 + R() * 0.02, 0]);
    stick(V, I, [s, m, b.slice(0, 3)], o.trunk * 0.42, 0.0016, [6, 4, 3][l]);
    if (!l)
      for (let k = 0; k < 7; k++) {
        const a = R() * TAU,
          e = Math.acos(1 - 2 * R()),
          q = add(b.slice(0, 3), mul([Math.sin(e) * Math.cos(a), Math.cos(e) * 0.7, Math.sin(e) * Math.sin(a)], b[3] * 0.8));
        stick(V, I, [mix3(m, b, 0.6), q], 0.0018, 0.0004, 3);
      }
  }
  const n = o.cards[l],
    w = o.size[l];
  for (let k = 0; k < n; k++) {
    const b = lobes[Math.floor(R() * N)],
      a = R() * TAU,
      c = 1 - 2 * R(),
      q = Math.sqrt(1 - c * c),
      rr = b[3] * Math.cbrt(mix(0.3, 1, R())),
      d = [q * Math.cos(a), c * o.flat, q * Math.sin(a)],
      p = add(b.slice(0, 3), mul(d, rr)),
      out = nrm(add(mul(nrm([p[0], (p[1] - mix(o.low, o.high, 0.35)) * 0.9, p[2]]), 0.75), mul(d, 0.6)));
    const g = nrm(add(mul(d, 0.5), [R() - 0.5, (R() - 0.65) * 0.9, R() - 0.5])),
      S = nrm(cross(g, nrm([R() - 0.5, R() + 0.1, R() - 0.5]))),
      sz = w * (0.7 + R() * 0.6);
    card(
      V,
      I,
      mad(p, g, -sz * 0.5),
      g,
      sz,
      S,
      sz * 0.46,
      mul(nrm(add(out, [0, 0.25, 0])), clamp(mix(0.18, 1, (rr / b[3] - 0.62) / 0.38) * mix(0.62, 1, c * 0.5 + 0.5), 0.12, 1)),
      l === 0 ? 2 : 0,
    );
  }
  return done(V, I);
};
const shrubNear = () => {
  const R = rng(9),
    V = [],
    I = [];
  for (let k = 0; k < 9; k++) {
    const a = R() * TAU,
      r = 0.03 + R() * 0.05;
    stick(
      V,
      I,
      [
        [0, -0.004, 0],
        [Math.cos(a) * r * 0.5, 0.05, Math.sin(a) * r * 0.5],
        [Math.cos(a) * r * 1.4, 0.1 + R() * 0.03, Math.sin(a) * r * 1.4],
      ],
      0.0022,
      0.0006,
      3,
    );
  }
  for (let k = 0; k < 360; k++) {
    const a = R() * TAU,
      e = Math.acos(1 - R() * 0.95),
      r = (0.1 + 0.03 * R()) * Math.cbrt(mix(0.35, 1, R())),
      c = [Math.cos(a) * Math.sin(e) * r, 0.03 + Math.cos(e) * r * 1.25, Math.sin(a) * Math.sin(e) * r],
      N = nrm([c[0], c[1] * 0.8 + 0.02, c[2]]),
      g = nrm(add(mul(N, 0.8), [R() - 0.5, R() * 0.6, R() - 0.5])),
      s = 0.03 + R() * 0.018;
    c[1] = Math.max(0.006, c[1]);
    card(V, I, c, g, s, nrm(cross(g, [R() - 0.5, 0.3, R() - 0.5])), s * 0.36, N, 2);
  }
  return done(V, I);
};
const beech = crown(17, {
    lobes: 15,
    wide: 0.215,
    low: 0.3,
    high: 0.9,
    puff: 0.105,
    trunk: 0.017,
    flat: 0.85,
    cards: [2300, 560, 170],
    size: [0.04, 0.08, 0.135],
  }),
  beechF = crown(17, {
    lobes: 21,
    wide: 0.225,
    low: 0.24,
    high: 0.91,
    puff: 0.092,
    trunk: 0.015,
    flat: 0.85,
    cards: [3600, 1500, 520],
    size: [0.036, 0.054, 0.086],
  }),
  pine = crown(23, {
    lobes: 9,
    wide: 0.225,
    low: 0.5,
    high: 0.93,
    puff: 0.095,
    trunk: 0.014,
    flat: 0.34,
    cards: [1500, 420, 130],
    size: [0.044, 0.088, 0.14],
  });
// ---------- pictures. green: how light, alpha: where it is
const paint = (w, h, f) => {
    const c = new OffscreenCanvas(w, h),
      g = c.getContext('2d');
    g.lineCap = 'round';
    f(g, rng(31));
    return c;
  },
  dark = (g, k, a = 1) => `rgba(${(k * 0.7) | 0},${k | 0},${(k * 0.5) | 0},${a})`;
// one twig of spruce: needles all round a stem, the ones on top lighter
const sprig = (w, h) =>
  paint(w, h, (g, R) => {
    const run = (x0, y0, a, L, l) => {
      const n = Math.ceil(L / (h * 0.004)),
        nx = Math.cos(a),
        ny = Math.sin(a);
      for (const top of [0, 1])
        for (let k = 0; k < n; k++) {
          const t = k / n,
            x = x0 + nx * L * t,
            y = y0 + ny * L * t,
            q = l * (1 - t * 0.38) * (0.75 + R() * 0.4) * Math.min(1, (1 - t) * 8 + 0.35);
          for (const s of [-1, 1]) {
            const b = a + s * (top ? 0.42 + R() * 0.55 : 0.75 + R() * 0.45);
            g.strokeStyle = dark(g, (top ? 105 : 62) + R() * (top ? 115 : 55));
            g.lineWidth = (w / 512) * (top ? 4.6 : 5.2) * (0.8 + R() * 0.4);
            g.beginPath();
            g.moveTo(x, y);
            g.quadraticCurveTo(
              x + Math.cos(b) * q * 0.6,
              y + Math.sin(b) * q * 0.6,
              x + Math.cos(b - s * 0.18) * q,
              y + Math.sin(b - s * 0.18) * q,
            );
            g.stroke();
          }
          if (top && k % 9 === 0) {
            g.strokeStyle = 'rgb(70,56,40)';
            g.lineWidth = (w / 512) * (7 - 4 * t);
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x + nx * h * 0.034, y + ny * h * 0.034);
            g.stroke();
          }
        }
    };
    for (const [t, s, L] of [
      [0.1, -1, 0.3],
      [0.16, 1, 0.32],
      [0.34, -1, 0.27],
      [0.42, 1, 0.25],
      [0.58, -1, 0.2],
      [0.66, 1, 0.17],
    ])
      run(w / 2, h * (0.98 - t), -Math.PI / 2 + s * 0.62, h * L, w * 0.135);
    run(w / 2, h * 0.995, -Math.PI / 2, h * 0.95, w * 0.155);
  });
// a whole branch of spruce: shoots to both sides with air between them, the shorter ones near the tip
const bough = (w, h) =>
  paint(w, h, (g, R) => {
    const run = (x0, y0, a, L, l, big) => {
      const n = Math.ceil(L / (h * 0.0046)),
        nx = Math.cos(a),
        ny = Math.sin(a);
      for (const top of [0, 1])
        for (let k = 0; k < n; k++) {
          const t = k / n,
            x = x0 + nx * L * t,
            y = y0 + ny * L * t,
            q = l * (1 - t * 0.35) * (0.7 + R() * 0.5) * Math.min(1, (1 - t) * 7 + 0.4);
          for (const s of [-1, 1]) {
            const b = a + s * (0.5 + R() * 0.6);
            g.strokeStyle = dark(g, (top ? 98 : 56) + R() * (top ? 118 : 50));
            g.lineWidth = (w / 512) * 4.2;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q);
            g.stroke();
          }
        }
      g.strokeStyle = 'rgb(66,53,38)';
      g.lineWidth = (w / 512) * (big ? 9 : 4.5);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + nx * L * 0.8, y0 + ny * L * 0.8);
      g.stroke();
    };
    const m = 13;
    for (let k = 0; k < m; k++)
      for (const s of [-1, 1]) {
        const t = (k + (s > 0 ? 0.5 : 0)) / m,
          L = w * 0.53 * Math.min(1, 0.55 + t * 2.2) * (1 - Math.pow(t, 1.9) * 0.86) * (0.8 + R() * 0.28),
          a = -Math.PI / 2 + s * (1.02 - 0.3 * t + R() * 0.16),
          y = h * (0.965 - t * 0.88);
        run(w / 2, y, a, L, w * 0.05);
        const f = 0.42 + R() * 0.2;
        for (const e of [-1, 1])
          if (L > w * 0.22) run(w / 2 + Math.cos(a) * L * f, y + Math.sin(a) * L * f, a + e * 0.62, L * 0.42, w * 0.04);
      }
    run(w / 2, h * 0.995, -Math.PI / 2, h * 0.955, w * 0.055, 1);
  });
const leaf = (g, R, x, y, a, l, k) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const W = l * 0.33;
  g.fillStyle = dark(g, k);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(l * 0.25, -W * 1.25, l * 0.72, -W * 1.05, l, 0);
  g.bezierCurveTo(l * 0.72, W * 1.05, l * 0.25, W * 1.25, 0, 0);
  g.fill();
  g.fillStyle = dark(g, k * 1.22, 0.8);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(l * 0.25, -W * 1.25, l * 0.72, -W * 1.05, l, 0);
  g.lineTo(0, 0);
  g.fill();
  g.strokeStyle = dark(g, Math.min(250, k * 1.5));
  g.lineWidth = l * 0.035;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(l * 0.94, 0);
  g.stroke();
  g.lineWidth = l * 0.016;
  for (let i = 1; i < 6; i++)
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(l * i * 0.15, 0);
      g.lineTo(l * (i * 0.15 + 0.15), s * W * 0.72 * Math.sin(i * 0.5 + 0.4));
      g.stroke();
    }
  g.restore();
};
const leaves = (w, h, n, l) =>
  paint(w, h, (g, R) => {
    const stem = (x, y, a, L, d) => {
      const X = x + Math.cos(a) * L,
        Y = y + Math.sin(a) * L;
      g.strokeStyle = 'rgb(74,60,44)';
      g.lineWidth = (w / 512) * (d ? 4 : 8);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(X, Y);
      g.stroke();
      const m = Math.max(3, Math.round((n * L) / h));
      for (let k = 0; k < m; k++) {
        const t = (k + 0.6) / m,
          s = k % 2 ? 1 : -1;
        leaf(
          g,
          R,
          x + Math.cos(a) * L * t,
          y + Math.sin(a) * L * t,
          a + s * (0.55 + R() * 0.6),
          l * w * (0.75 + R() * 0.45),
          85 + R() * 120,
        );
      }
      leaf(g, R, X, Y, a + (R() - 0.5) * 0.4, l * w, 150 + R() * 60);
    };
    for (let k = 0; k < 7; k++) {
      const t = 0.08 + k * 0.115,
        s = k % 2 ? 1 : -1;
      stem(w / 2, h * (0.98 - t), -Math.PI / 2 + s * (0.75 + R() * 0.25), w * (0.44 - 0.03 * k), 1);
    }
    stem(w / 2, h * 0.99, -Math.PI / 2, h * 0.84, 0);
  });
// pine: long needles in bundles, like brushes
const brushes = (w, h, n, l) =>
  paint(w, h, (g, R) => {
    const B = [
      [0.5, 0.12],
      [0.3, 0.24],
      [0.7, 0.28],
      [0.46, 0.38],
      [0.22, 0.48],
      [0.78, 0.52],
      [0.52, 0.6],
      [0.34, 0.72],
      [0.66, 0.76],
    ].slice(0, n);
    g.strokeStyle = 'rgb(82,62,46)';
    for (const [x, y] of B) {
      g.lineWidth = (w / 512) * 7;
      g.beginPath();
      g.moveTo(w / 2, h * 0.99);
      g.quadraticCurveTo(w / 2, h * (y + 0.25), w * x, h * y);
      g.stroke();
    }
    for (const [x, y] of B)
      for (let k = 0; k < 150; k++) {
        const a = -Math.PI / 2 + (R() + R() + R() - 1.5) * 2.5,
          q = l * w * (0.6 + R() * 0.5);
        g.strokeStyle = dark(g, 60 + R() * 160);
        g.lineWidth = (w / 512) * (2.6 + R() * 1.6);
        g.beginPath();
        g.moveTo(w * x, h * y);
        g.lineTo(w * x + Math.cos(a) * q, h * y + Math.sin(a) * q);
        g.stroke();
      }
  });
// fine: the same with more leaves, for the picture on a screen. code: which green it gets in the shader. far: the shape its
// distant picture is taken of
export const TREES = {
  fir: {
    code: 0,
    mesh: [spruceNear, () => spruceFar(0), () => spruceFar(1)],
    fine: [spruceNear, () => spruceFar(2), () => spruceFar(3)],
    pics: [bough, sprig],
  },
  shrub: { code: 1, mesh: [shrubNear, () => shrub(0), () => shrub(1)], pics: [twig, (w, h) => leaves(w, h, 17, 0.15)] },
  beech: {
    code: 2,
    mesh: [() => beech(0), () => beech(1), () => beech(2)],
    fine: [() => beechF(0), () => beechF(1), () => beechF(2)],
    pics: [(w, h) => leaves(w, h, 26, 0.125), (w, h) => leaves(w, h, 15, 0.21)],
  },
  pine: {
    code: 3,
    mesh: [() => pine(0), () => pine(1), () => pine(2)],
    pics: [(w, h) => brushes(w, h, 9, 0.2), (w, h) => brushes(w, h, 6, 0.3)],
  },
};
// a small stone for scattering, and a house: gable along x, one unit in each direction, the roof reaching out over the walls. uv:
// metres are put on in the shader; last: 0 wall, 1 roof
export const house = () => {
  const V = [],
    I = [],
    quad = (a, b, c, d, k) => {
      const n = nrm(cross(sub(b, a), sub(d, a))),
        o = V.length / 7;
      for (const p of [a, b, c, d]) V.push(...p, ...n, k);
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    },
    E = 0.62,
    e = 0.055,
    g = 0.07;
  for (const s of [-1, 1]) {
    const z = s * 0.5;
    s > 0
      ? quad([-0.5, -0.3, z], [0.5, -0.3, z], [0.5, E, z], [-0.5, E, z], 0)
      : quad([0.5, -0.3, z], [-0.5, -0.3, z], [-0.5, E, z], [0.5, E, z], 0);
    const x = s * 0.5;
    const p = [
      [x, -0.3, 0.5 * s * 1],
      [x, -0.3, -0.5 * s],
      [x, E, -0.5 * s],
      [x, E, 0.5 * s],
    ];
    quad(...p, 0);
    const o = V.length / 7,
      n = [s, 0, 0];
    for (const q of [
      [x, E, 0.5 * s],
      [x, E, -0.5 * s],
      [x, 1, 0],
    ])
      V.push(...q, ...n, 0);
    I.push(o, o + 1, o + 2);
    const lo = E - g * (1 - E) * 2,
      A = [-0.5 - e, lo, s * (0.5 + g)],
      B = [0.5 + e, lo, s * (0.5 + g)],
      C = [0.5 + e, 1.012, 0],
      D = [-0.5 - e, 1.012, 0];
    s > 0 ? quad(A, B, C, D, 1) : quad(B, A, D, C, 1);
    const dn = p => [p[0], p[1] - 0.045, p[2]];
    s > 0 ? quad(dn(A), dn(B), B, A, 2) : quad(dn(B), dn(A), A, B, 2);
    s > 0 ? quad(dn(B), dn(A), dn(D), dn(C), 2) : quad(dn(A), dn(B), dn(C), dn(D), 2);
    for (const x of [-1, 1]) {
      const P = x < 0 ? A : B,
        Q = x < 0 ? D : C;
      x * s > 0 ? quad(dn(P), dn(Q), Q, P, 2) : quad(dn(Q), dn(P), P, Q, 2);
    }
  }
  return { v: new Float32Array(V), i: new Uint32Array(I) };
};
// a tuft of grass for the headset: three cards that cross. 5 numbers a corner: place, place in the picture
export const tuft = () => {
  const v = [],
    i = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 1.047,
      c = Math.cos(a) * 0.62,
      s = Math.sin(a) * 0.62,
      b = v.length / 5;
    v.push(-c, -0.04, -s, 0, 1, c, -0.04, s, 1, 1, c, 1, s, 1, 0, -c, 1, -s, 0, 0);
    i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { v: new Float32Array(v), i: new Uint32Array(i) };
};
tuft.pic = (w, h) =>
  paint(w, h, (g, R) => {
    g.lineCap = 'butt';
    for (let k = 0; k < 120; k++) {
      const x = w * (0.08 + R() * 0.84),
        t = h * (0.35 + R() * 0.6) * (1 - Math.abs(x / w - 0.5) * 0.9),
        l = (R() - 0.5) * w * 0.42,
        q = w * (0.008 + R() * 0.01),
        b = 90 + R() * 150;
      g.fillStyle = dark(g, b);
      g.beginPath();
      g.moveTo(x - q, h);
      g.quadraticCurveTo(x - q + l * 0.2, h - t * 0.6, x + l, h - t);
      g.quadraticCurveTo(x + q + l * 0.25, h - t * 0.55, x + q, h);
      g.fill();
    }
  });
