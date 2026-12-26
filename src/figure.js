// The figure that shows how the headset is used: a jointed dummy with a headset on and a controller in each hand. Its shapes are
// computed here once, from distances (sculpt), and drawn with WebGL2 (Figure), on the screen as in the headset. How it moves:
// moves.js.
import { clamp, mix, sst, add, sub, mad, mul, dot, len, nrm, cross, mm, xfp, xfv, basis } from './math.js';
import { PARTS, MOVES, held, person, ways } from './moves.js';
import { program } from './program.js';
// ---- shapes: the distance from a place to a surface, negative inside
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);
const ball = (p, c, r) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
const egg = (p, c, r) => {
  const x = p[0] - c[0],
    y = p[1] - c[1],
    z = p[2] - c[2],
    a = Math.hypot(x / r[0], y / r[1], z / r[2]),
    b = Math.hypot(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2]));
  return b < 1e-6 ? -Math.min(...r) : (a * (a - 1)) / b;
};
// a rod from a to b, ra thick at one end and rb at the other
const rod = (p, a, b, ra, rb = ra) => {
  const v = sub(b, a),
    w = sub(p, a),
    t = clamp(dot(w, v) / dot(v, v), 0, 1);
  return Math.hypot(w[0] - v[0] * t, w[1] - v[1] * t, w[2] - v[2] * t) - mix(ra, rb, t);
};
const box = (p, c, h, r) => {
  const x = Math.abs(p[0] - c[0]) - h[0] + r,
    y = Math.abs(p[1] - c[1]) - h[1] + r,
    z = Math.abs(p[2] - c[2]) - h[2] + r;
  return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r;
};
// a flat round thing along y
const disc = (p, c, R, h, r) => {
  const a = Math.hypot(p[0] - c[0], p[2] - c[2]) - R + r,
    b = Math.abs(p[1] - c[1]) - h + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
};
const BODY = 0,
  JOINT = 1,
  DARK = 2,
  SOFT = 3,
  GLASS = 4,
  KEY = 5,
  LIGHT = 6;
const finger = (p, a, b, c, d, r) =>
  Math.min(rod(p, a, b, r, r * 0.92), rod(p, b, c, r * 0.92, r * 0.84), rod(p, c, d, r * 0.84, r * 0.74));
// ---- the shapes, in the space of the bones (moves.js), those of the right side: [bone, distance, [low corner, high corner], how
// fine, what it is made of]. where two of them meet they run into each other: that makes a clean edge
const skull = p => smin(egg(p, [0, 0.085, 0.004], [0.074, 0.088, 0.094]), egg(p, [0, 0.022, -0.032], [0.05, 0.062, 0.058]), 0.05);
// a flat round thing somewhere on the face of the controller, y straight out of it. the face looks up and to the thumb
const LEAN = [Math.cos(1.22), Math.sin(1.22)],
  onFace = (p, x, y, up) => {
    const b = p[1] - 0.003,
      c = p[2] + 0.052;
    return [p[0] - x, b * LEAN[0] - c * LEAN[1] - up, b * LEAN[1] + c * LEAN[0] - y];
  };
// the bow that leads from the face round the fingers to the lower end of the handle. it is what one recognises a controller by
const BOW = Array.from({ length: 13 }, (_, i) => {
  const t = i / 12,
    o = 0.094 * Math.sin(Math.PI * t) ** 0.72;
  return [0.3 * o, mix(-0.014, 0.004, t) - 0.95 * o, mix(-0.077, 0.084, t)];
});
const bow = p => {
  let d = 1;
  for (let i = 1; i < BOW.length; i++) d = Math.min(d, rod(p, BOW[i - 1], BOW[i], 0.0108));
  return d;
};
const both = f => p => Math.min(f(p), f([-p[0], p[1], p[2]]));
const SHAPES = [
  [
    'pelvis',
    p => {
      let d = smin(egg(p, [0, 0.0, 0.0], [0.142, 0.1, 0.096]), rod(p, [-0.025, 0.055, 0], [0.025, 0.055, 0], 0.1), 0.05);
      for (const s of [1, -1]) d = smin(d, egg(p, [s * 0.066, -0.045, 0.036], [0.072, 0.076, 0.07]), 0.05);
      return smax(d, p[1] - 0.09 - 0.012 * (1 - (p[0] / 0.12) ** 2), 0.03);
    },
    [-0.17, -0.15, -0.13, 0.17, 0.12, 0.14],
    0.01,
    BODY,
  ],
  ['belly', p => egg(p, [0, 0.045, 0], [0.108, 0.125, 0.082]), [-0.13, -0.1, -0.1, 0.13, 0.19, 0.1], 0.011, JOINT],
  [
    'chest',
    p => {
      let d = egg(p, [0, 0.13, 0.004], [0.14, 0.17, 0.1]);
      d = smin(d, egg(p, [0, 0.02, 0.0], [0.118, 0.105, 0.09]), 0.06);
      d = smin(d, rod(p, [-0.115, 0.205, 0.006], [0.115, 0.205, 0.006], 0.06), 0.06);
      for (const s of [1, -1]) {
        d = smin(d, egg(p, [s * 0.058, 0.165, -0.046], [0.07, 0.056, 0.047]), 0.05);
        d = smin(d, egg(p, [s * 0.07, 0.17, 0.058], [0.062, 0.09, 0.038]), 0.05);
      }
      d = smin(d, rod(p, [0, 0.21, 0.012], [0, 0.275, 0.016], 0.07, 0.052), 0.05);
      // a shallow line down the back and the breastbone
      d += 0.004 * Math.exp(-((p[0] / 0.015) ** 2)) * sst(0.27, 0.2, p[1]) * sst(0.0, 0.08, p[1]);
      return smax(d, -p[1] - 0.045 + 0.018 * (1 - (p[0] / 0.12) ** 2), 0.03);
    },
    [-0.2, -0.1, -0.13, 0.2, 0.34, 0.13],
    0.0105,
    BODY,
  ],
  [
    'neck',
    p => rod(p, [0, -0.03, 0.002], [0, 0.085, -0.008], 0.049, 0.045),
    [-0.07, -0.09, -0.07, 0.07, 0.14, 0.07],
    0.01,
    JOINT,
  ],
  ['head', skull, [-0.095, -0.06, -0.11, 0.095, 0.19, 0.12], 0.008, BODY],
  // the headset: a shell before the eyes, its dark front, a soft edge at the face, a strap round the head and one across it
  [
    'head',
    p => {
      const q = [p[0], p[1] - 0.088, p[2] + p[0] * p[0] * 2.2];
      return smin(
        box(q, [0, 0, -0.13], [0.09, 0.0515, 0.0345], 0.027),
        both(p => box(p, [0.081, 0.09, -0.066], [0.009, 0.0165, 0.044], 0.0075))(p),
        0.012,
      );
    },
    [-0.105, 0.025, -0.18, 0.105, 0.155, -0.01],
    0.0058,
    LIGHT,
  ],
  [
    'head',
    p => box([p[0], p[1] - 0.088, p[2] + p[0] * p[0] * 2.2], [0, 0, -0.15], [0.0835, 0.0425, 0.0172], 0.015),
    [-0.095, 0.035, -0.18, 0.095, 0.142, -0.1],
    0.0058,
    GLASS,
  ],
  [
    'head',
    p => box([p[0], p[1] - 0.088, p[2] + p[0] * p[0] * 1.6], [0, 0, -0.085], [0.079, 0.0455, 0.03], 0.02),
    [-0.095, 0.03, -0.14, 0.095, 0.146, -0.035],
    0.0065,
    SOFT,
  ],
  [
    'head',
    p =>
      Math.min(
        smax(Math.abs(skull(p) - 0.007) - 0.0055, Math.abs(p[1] - 0.087 + p[2] * 0.12) - 0.015, 0.003),
        smax(smax(Math.abs(skull(p) - 0.007) - 0.0055, Math.abs(p[0]) - 0.0135, 0.003), 0.09 - p[1], 0.003),
      ),
    [-0.1, 0.03, -0.12, 0.1, 0.2, 0.125],
    0.0052,
    SOFT,
  ],
  ['head', p => smin(box(p, [0, 0.077, 0.094], [0.048, 0.034, 0.02], 0.016), disc([p[0], p[2], p[1]], [0, 0.112, 0.077], 0.017, 0.009, 0.005), 0.004), [-0.065, 0.03, 0.06, 0.065, 0.125, 0.135], 0.0055, LIGHT], // prettier-ignore
  // an arm: a ball in the shoulder, one in the elbow
  ['upper', p => ball(p, [-0.012, 0.004, 0], 0.0515), [-0.08, -0.065, -0.07, 0.06, 0.075, 0.07], 0.009, JOINT],
  [
    'upper',
    p => {
      let d = rod(p, [0.004, -0.02, 0], [0, -0.236, 0], 0.046, 0.0345);
      d = smin(d, egg(p, [0.01, -0.03, 0], [0.049, 0.07, 0.051]), 0.03);
      d = smin(d, egg(p, [0, -0.135, -0.012], [0.039, 0.085, 0.04]), 0.03);
      return smin(d, egg(p, [0, -0.125, 0.013], [0.039, 0.1, 0.037]), 0.03);
    },
    [-0.07, -0.29, -0.08, 0.08, 0.06, 0.08],
    0.009,
    BODY,
  ],
  ['fore', p => ball(p, [0, 0, 0], 0.0385), [-0.05, -0.05, -0.05, 0.05, 0.05, 0.05], 0.0075, JOINT],
  [
    'fore',
    p =>
      smin(rod(p, [0, -0.046, 0], [0, -0.226, 0], 0.034, 0.0235), egg(p, [0.005, -0.082, -0.004], [0.039, 0.066, 0.041]), 0.025),
    [-0.055, -0.265, -0.06, 0.06, 0.0, 0.06],
    0.0075,
    BODY,
  ],
  // the fist round the handle. x: out of the back of the hand, -y to the knuckles, -z to the thumb
  ['hand', p => ball(p, [0.004, 0.074, 0], 0.0255), [-0.03, 0.04, -0.035, 0.04, 0.11, 0.035], 0.0055, JOINT],
  [
    'hand',
    p => {
      let d = box(p, [0.023, 0.014, 0.004], [0.0145, 0.04, 0.041], 0.0135);
      d = smin(d, rod(p, [0.014, 0.035, 0.002], [0.008, 0.058, 0], 0.025, 0.022), 0.025);
      // ring and little finger
      for (const [z, k] of [
        [0.02, 1],
        [0.0375, 0.9],
      ])
        d = smin(
          d,
          finger(p, [0.02, -0.03, z], [-0.004, -0.0355 * k, z], [-0.0235, -0.017, z], [-0.017, 0.006, z], 0.0108 * k),
          0.004,
        );
      // where the thumb begins
      return smin(d, rod(p, [0.012, 0.03, -0.028], [0.0125, 0.034, -0.037], 0.0135, 0.013), 0.012);
    },
    [-0.05, -0.06, -0.095, 0.05, 0.095, 0.06],
    0.0052,
    BODY,
  ],
  // the thumb lies over the face, on the stick
  [
    'thumb',
    p => finger(p, [0.012, 0.03, -0.028], [0.013, 0.041, -0.051], [0.002, 0.0317, -0.0724], [-0.0085, 0.0154, -0.0714], 0.0128),
    [-0.03, -0.005, -0.095, 0.034, 0.064, -0.008],
    0.0046,
    BODY,
  ],
  [
    'index',
    p => finger(p, [0.02, -0.028, -0.021], [0.006, -0.05, -0.034], [-0.004, -0.0515, -0.039], [-0.013, -0.0495, -0.041], 0.0112),
    [-0.03, -0.07, -0.06, 0.04, -0.01, -0.005],
    0.0045,
    BODY,
  ],
  [
    'middle',
    p => finger(p, [0.02, -0.03, 0.001], [-0.003, -0.039, 0.001], [-0.0245, -0.02, 0.001], [-0.018, 0.005, 0.001], 0.0112),
    [-0.045, -0.06, -0.018, 0.04, 0.025, 0.02],
    0.0045,
    BODY,
  ],
  // the controller: a handle in the fist, on its upper end a round face with a stick and two buttons
  ['ctrl', p => smin(rod([p[0] * 1.12, p[1], p[2]], [0, 0.007, 0.073], [0, -0.004, -0.028], 0.0155, 0.018), box(p, [0, -0.012, -0.036], [0.014, 0.017, 0.014], 0.01), 0.015), [-0.03, -0.045, -0.062, 0.03, 0.035, 0.096], 0.0034, DARK], // prettier-ignore
  [
    'ctrl',
    p => disc(onFace(p, 0, 0, -0.006), [0, 0, 0], 0.0305, 0.009, 0.0065),
    [-0.038, -0.045, -0.095, 0.038, 0.05, -0.015],
    0.0032,
    DARK,
  ],
  [
    'ctrl',
    p => disc(onFace(p, 0, 0, 0.0008), [0, 0, 0], 0.0255, 0.0032, 0.001),
    [-0.03, -0.035, -0.085, 0.03, 0.04, -0.03],
    0.0028,
    DARK,
  ],
  ['ctrl', bow, [-0.016, -0.114, -0.092, 0.044, 0.02, 0.099], 0.0042, LIGHT],
  ['stick', p => Math.min(disc(onFace(p, -0.0085, 0.004, 0.012), [0, 0, 0], 0.0125, 0.0026, 0.002), rod(onFace(p, -0.0085, 0.004, 0), [0, 0, 0], [0, 0.01, 0], 0.004)), [-0.024, -0.02, -0.09, 0.008, 0.03, -0.03], 0.0022, KEY], // prettier-ignore
  [
    'ctrl',
    p => disc(onFace(p, 0.0105, 0.004, 0.0045), [0, 0, 0], 0.0047, 0.0024, 0.0014),
    [0.002, -0.012, -0.075, 0.02, 0.02, -0.04],
    0.0018,
    KEY,
  ],
  [
    'ctrl',
    p => disc(onFace(p, 0.004, -0.0105, 0.0045), [0, 0, 0], 0.0047, 0.0024, 0.0014),
    [-0.005, -0.022, -0.075, 0.013, 0.006, -0.035],
    0.0018,
    KEY,
  ],
  [
    'trigger',
    p =>
      smin(
        egg(p, [0, -0.031, -0.04], [0.0092, 0.0105, 0.0115]),
        rod(p, [-0.004, -0.0375, -0.033], [0.004, -0.0375, -0.033], 0.0052),
        0.008,
      ),
    [-0.018, -0.05, -0.06, 0.018, -0.012, -0.02],
    0.0024,
    KEY,
  ],
  [
    'grip',
    p => box(p, [-0.0165, -0.0075, 0.002], [0.0052, 0.0078, 0.015], 0.0042),
    [-0.028, -0.022, -0.02, -0.006, 0.006, 0.024],
    0.0024,
    KEY,
  ],
  // a leg
  [
    'thigh',
    p => {
      let d = rod(p, [0, -0.01, 0], [0, -0.375, 0], 0.077, 0.047);
      d = smin(d, egg(p, [0.004, -0.16, -0.018], [0.065, 0.17, 0.062]), 0.03);
      return smin(d, egg(p, [0, -0.16, 0.02], [0.06, 0.16, 0.056]), 0.03);
    },
    [-0.1, -0.44, -0.11, 0.1, 0.09, 0.11],
    0.012,
    BODY,
  ],
  ['shin', p => ball(p, [0, 0, 0], 0.0525), [-0.066, -0.066, -0.066, 0.066, 0.066, 0.066], 0.01, JOINT],
  [
    'shin',
    p =>
      smin(rod(p, [0, -0.062, 0], [0, -0.358, 0.004], 0.046, 0.03), egg(p, [0.004, -0.14, 0.024], [0.048, 0.105, 0.046]), 0.03),
    [-0.075, -0.41, -0.075, 0.075, 0.0, 0.09],
    0.0105,
    BODY,
  ],
  ['foot', p => ball(p, [0, 0.004, 0.004], 0.0355), [-0.05, -0.05, -0.05, 0.05, 0.05, 0.05], 0.008, JOINT],
  [
    'foot',
    p => {
      let d = egg(p, [0, -0.05, 0.028], [0.0365, 0.044, 0.047]);
      d = smin(d, egg(p, [0.004, -0.062, -0.08], [0.0455, 0.034, 0.085]), 0.06);
      d = smin(d, rod(p, [0, -0.025, 0], [0.002, -0.048, -0.05], 0.031, 0.03), 0.035);
      return smax(d, -0.083 - p[1], 0.012);
    },
    [-0.07, -0.1, -0.19, 0.07, 0.03, 0.1],
    0.0095,
    BODY,
  ],
];
// a surface out of a distance: one point in every cell the surface runs through, moved onto it. in small bites
const skin = function* (f, [lo, hi], h) {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 1),
    [nx, ny, nz] = n,
    v = new Float32Array(nx * ny * nz),
    at = (x, y, z) => x + nx * (y + ny * z),
    P = [],
    N = [],
    I = [],
    id = new Int32Array(nx * ny * nz).fill(-1);
  // in blocks: where the surface is far away it is enough to know on which side
  const W = 5;
  for (let z = 0; z < nz; z += W, yield)
    for (let y = 0; y < ny; y += W)
      for (let x = 0; x < nx; x += W) {
        const mid = f([x, y, z].map((o, k) => lo[k] + (o + (W - 1) / 2) * h)),
          far = Math.abs(mid) > W * h * 1.25;
        for (let c = z; c < Math.min(nz, z + W); c++)
          for (let b = y; b < Math.min(ny, y + W); b++)
            for (let a = x; a < Math.min(nx, x + W); a++)
              v[at(a, b, c)] = far ? mid : f([lo[0] + a * h, lo[1] + b * h, lo[2] + c * h]);
      }
  const e = h * 0.2,
    slope = p => {
      const g = [0, 1, 2].map(k => {
        const a = [...p],
          b = [...p];
        a[k] += e;
        b[k] -= e;
        return f(a) - f(b);
      });
      return nrm(g);
    };
  for (let z = 0; z < nz - 1; z++, yield)
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        let s = [0, 0, 0],
          c = 0,
          low = 0;
        const q = [];
        for (let k = 0; k < 8; k++) low += (q[k] = v[at(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2))]) < 0;
        if (!low || low === 8) continue;
        for (let a = 0; a < 8; a++)
          for (let k = 0; k < 3; k++) {
            const b = a | (1 << k);
            if (b === a || q[a] < 0 === q[b] < 0) continue;
            const t = q[a] / (q[a] - q[b]);
            for (let j = 0; j < 3; j++) s[j] += ((a >> j) & 1) + (j === k ? t : 0);
            c++;
          }
        let p = [x, y, z].map((o, k) => lo[k] + (o + s[k] / c) * h),
          g = slope(p);
        for (let k = 0; k < 2; k++) {
          p = mad(p, g, -clamp(f(p), -h * 0.6, h * 0.6));
          g = slope(p);
        }
        id[at(x, y, z)] = P.length;
        P.push(p);
        N.push(g);
      }
  const quad = (a, b, c, d, turn) => (turn ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d));
  for (let z = 1; z < nz - 1; z++)
    for (let y = 1; y < ny - 1; y++)
      for (let x = 1; x < nx - 1; x++) {
        const o = v[at(x, y, z)] < 0;
        if (o !== v[at(x + 1, y, z)] < 0)
          quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], !o);
        if (o !== v[at(x, y + 1, z)] < 0)
          quad(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], !o);
        if (o !== v[at(x, y, z + 1)] < 0)
          quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], !o);
      }
  return { P, N, I };
};
// so that a picture in between is not late
const breath = () =>
  new Promise(r => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      r();
    };
    c.port2.postMessage(0);
  });
// all shapes in one list of points: place 3 floats, normal 3 bytes, part, material, 4 bytes. coarse: how much coarser than it
// could be
export const sculpt = async (coarse = 1) => {
  const V = [],
    I = [],
    range = {};
  let n = 0;
  let since = performance.now();
  const made = {};
  for (const [bone, f, [a, b, c, d, e, k], h, m] of SHAPES) {
    const work = skin(f, [[a, b, c], [d, e, k]], h * coarse); // prettier-ignore
    let step = work.next();
    for (; !step.done; step = work.next())
      if (performance.now() - since > 6) {
        await breath();
        since = performance.now();
      }
    (made[bone] ||= []).push({ ...step.value, m });
  }
  for (const [part, name] of PARTS.entries()) {
    const side = made[name] ? 1 : name.endsWith('L') ? -1 : 1,
      from = I.length;
    for (const { P, N, I: T, m } of made[name] || made[name.slice(0, -1)]) {
      P.forEach((p, i) => V.push([side * p[0], p[1], p[2], side * N[i][0], N[i][1], N[i][2], part, m]));
      for (let k = 0; k < T.length; k += 3) I.push(n + T[k], n + T[k + (side < 0 ? 2 : 1)], n + T[k + (side < 0 ? 1 : 2)]);
      n += P.length;
    }
    range[name] = [from, I.length];
  }
  const v = new ArrayBuffer(n * 20),
    F = new Float32Array(v),
    B = new Int8Array(v);
  V.forEach((q, i) => {
    F.set(q.slice(0, 3), i * 5);
    B.set([q[3] * 127, q[4] * 127, q[5] * 127, 0, q[6], q[7]], i * 20 + 12);
  });
  return { v, i: new Uint32Array(I), range, n };
};
const PLACES = PARTS.length;
// light from the upper left behind whoever looks, so that the side one sees is the bright one. what lies close to another limb is
// a little darker: every limb is a rod for that
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec2 what;
uniform mat4 vp;uniform vec4 B[${PLACES * 3}];uniform vec4 rod[28];uniform float lit[${PLACES}];uniform vec3 eye;uniform int rods;
out vec3 N,E;out float ao;flat out int part;out vec4 mat_;out float glow;
const vec4 M[7]=vec4[7](vec4(.57,.63,.68,.5),vec4(.30,.355,.41,.42),vec4(.20,.22,.25,.36),vec4(.24,.26,.29,.8),vec4(.05,.06,.08,.07),vec4(.52,.56,.60,.3),vec4(.80,.82,.83,.34));
void main(){int k=int(what.x+.5)*3;part=k/3;vec4 q=vec4(p,1.);
 vec3 P=vec3(dot(B[k],q),dot(B[k+1],q),dot(B[k+2],q));N=vec3(dot(B[k].xyz,n),dot(B[k+1].xyz,n),dot(B[k+2].xyz,n));
 float a=1.;vec3 nn=normalize(N);
 for(int i=0;i<rods;i++){vec4 A=rod[i*2],C=rod[i*2+1];vec3 v=C.xyz-A.xyz,w=P+nn*.012-A.xyz;float t=clamp(dot(w,v)/dot(v,v),0.,1.);
  vec3 d=A.xyz+v*t-P;float l=length(d),r=mix(A.w,C.w,t);if(l<r*1.02)continue;
  a*=1.-clamp(dot(nn,d)/l*.5+.12,0.,1.)*pow(r/l,2.)*.85;}
 if(rods>0)a*=mix(.62,1.,smoothstep(-.1,.5,P.y+nn.y*.12));
 ao=a;E=eye-P;mat_=M[int(what.y+.5)];glow=lit[k/3];gl_Position=vp*vec4(P,1.);}`;
const FS = `#version 300 es
precision highp float;
in vec3 N,E;in float ao;flat in int part;in vec4 mat_;in float glow;uniform vec3 sun,side_;uniform float a;out vec4 o;
vec3 sky(vec3 d){return mix(mix(vec3(.17,.18,.19),vec3(.42,.47,.53),smoothstep(-.35,.25,d.y)),vec3(.86,.93,1.),smoothstep(.1,.95,d.y));}
void main(){vec3 n=normalize(N),e=normalize(E),h=normalize(sun+e);float r=mat_.w,k=max(dot(n,e),0.),s=max(dot(n,sun),0.);
 vec3 c=mat_.rgb*mat_.rgb*1.15,L=sky(n)*(.62*ao)+vec3(1.,.95,.87)*(1.55*s*mix(.45,1.,ao))+vec3(.5,.7,1.)*(.22*max(dot(n,side_),0.)*ao);
 vec3 f=vec3(.04)+.96*pow(1.-k,5.)*(1.-r)*(1.-r);float g=2./(r*r*r*r+.002);
 vec3 v=c*L+f*(sky(reflect(-e,n))*mix(1.,.25,r)*ao*1.3)+vec3(1.,.95,.87)*s*(.04*(g+2.)/8.*pow(max(dot(n,h),0.),g))*min(1.,ao+.1);
 v=v/(v+.62)*1.42;v=mix(sqrt(clamp(v,0.,1.)),vec3(1.,.53,.10)*(.86+.2*k),glow);o=vec4(v*a,a);}`;
// What there is to see from close by in the movement M: the controller, or the hand with it, as large as is needed. right, up,
// back: how somebody looks at it, p: where it is, s: how large. for draw(), or null
export const close = (M, right, up, back, p, s) => {
  if (M?.near) {
    // along the arm: so one sees how the hand is turned. its thumb is on the right
    const c = Math.cos(1.05) * s * 0.78,
      e = Math.sin(1.05) * s * 0.78;
    return {
      m: basis(add(mul(right, c), mul(back, e)), mul(up, s * 0.78), add(mul(back, c), mul(right, -e)), p),
      side: 'R',
      parts: ['ctrl', 'stick', 'trigger', 'grip', 'fore', 'hand', 'thumb', 'index', 'middle'],
      turns: true,
    };
  }
  if (/stick/.test(M?.key)) {
    // from above, as he sees his own hand: the stick under the thumb
    const U = nrm(add(mul(back, 0.72), mul(up, 0.7))),
      V = cross(right, U),
      k = s * 1.2;
    return {
      m: basis(mul(right, k), mul(add(mul(U, 0.3436), mul(V, 0.9391)), k), mul(add(mul(U, -0.9391), mul(V, 0.3436)), k), p),
      side: 'R',
      parts: ['ctrl', 'stick', 'trigger', 'grip', 'hand', 'thumb', 'index', 'middle'],
    };
  }
  if (!M?.key) return null;
  // from the side: trigger and grip
  const a = 0.5,
    y = nrm(add(add(mul(right, Math.cos(a)), mul(back, -Math.sin(a))), mul(up, 0.12))),
    z = nrm(mad(mul(up, -1), y, dot(up, y)));
  return {
    m: basis(mul(cross(y, z), s), mul(y, s), mul(z, s), p),
    side: 'R',
    parts: ['ctrl', 'stick', 'trigger', 'grip'],
  };
};
// lines, rings and the ground he stands on: colours that are laid over what is there
const VF = `#version 300 es
precision highp float;layout(location=0) in vec3 p;layout(location=1) in vec4 c;layout(location=2) in vec2 u;uniform mat4 vp;out vec4 C;out vec2 U;
void main(){C=c;U=u;gl_Position=vp*vec4(p,1.);}`;
const FF = `#version 300 es
precision highp float;in vec4 C;in vec2 U;out vec4 o;
void main(){float a=C.a;if(U.y>6.){float r=length(vec2(U.x,U.y-8.));a*=pow(max(0.,1.-r*r),2.);}
 else if(U.y>1.5){float r=length(vec2(U.x,U.y-4.));a*=smoothstep(1.,.97,r)*mix(.62,1.,smoothstep(.9,.95,r));}
 else a*=smoothstep(1.,.55,abs(U.x));o=vec4(C.rgb*a,a);}`;
const WARM = [1, 0.56, 0.2],
  COOL = [0.35, 0.92, 0.95];
// The figure itself. draw() wants a picture with depth where nearer is greater (near) or smaller, and leaves the state of the
// context as it was but for the program and the vertex array
export class Figure {
  constructor(g, shape) {
    this.g = g;
    this.shape = shape;
    this.body = program(g, VS, FS, 'Figure');
    this.lines = program(g, VF, FF, 'Figure lines');
    this.body.check();
    this.lines.check();
    this.at = {};
    this.va = g.createVertexArray();
    g.bindVertexArray(this.va);
    this.vb = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, this.vb);
    g.bufferData(g.ARRAY_BUFFER, shape.v, g.STATIC_DRAW);
    [
      [0, 3, g.FLOAT, false, 0],
      [1, 3, g.BYTE, true, 12],
      [2, 2, g.UNSIGNED_BYTE, false, 16],
    ].forEach(([l, n, t, z, s]) => {
      g.enableVertexAttribArray(l);
      g.vertexAttribPointer(l, n, t, z, 20, s);
    });
    this.ib = g.createBuffer();
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.ib);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, shape.i, g.STATIC_DRAW);
    this.vl = g.createVertexArray();
    g.bindVertexArray(this.vl);
    this.lb = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, this.lb);
    [
      [0, 3, g.FLOAT, 0],
      [1, 4, g.FLOAT, 12],
      [2, 2, g.FLOAT, 28],
    ].forEach(([l, n, t, s]) => {
      g.enableVertexAttribArray(l);
      g.vertexAttribPointer(l, n, t, false, 36, s);
    });
    g.bindVertexArray(null);
    this.B = new Float32Array(PLACES * 12);
    this.R = new Float32Array(112);
    this.Z = new Float32Array(PLACES);
  }
  free() {
    const g = this.g;
    for (const b of [this.vb, this.ib, this.lb]) g.deleteBuffer(b);
    for (const v of [this.va, this.vl]) g.deleteVertexArray(v);
    for (const p of [this.body, this.lines]) g.deleteProgram(p);
  }
  u(p, n) {
    return (this.at[(p === this.body ? 'b' : 'l') + n] ??= this.g.getUniformLocation(p, n));
  }
  // vp: from the space of `m` to the picture. m: where he stands, turned and how big. id, t: which movement, and when. q: how he
  // holds himself, if it is in between two of them. eye: who looks, in the space m leads to. o: {a: how solid, near: greater depth is
  // nearer, trail: show the ways of the hands, own: [left, right] places of the player's own hands, seen from the neck in the
  // lengths of the figure, or null, big: what close() returns, in the space of eye, {m, side: 'R' or 'L', parts, turns: it turns
  // with the hand}, floor: draw the ground}
  draw(vp, m, eye, id, t, q, o = {}) {
    const g = this.g,
      a = o.a ?? 1,
      P = (this.now = person(q || held(id, t))),
      V = mm(vp, m),
      // the eye in the space of the figure. m only turns, moves and scales
      s2 = m[0] ** 2 + m[1] ** 2 + m[2] ** 2,
      d = sub(eye, [m[12], m[13], m[14]]),
      E = [0, 4, 8].map(k => (m[k] * d[0] + m[k + 1] * d[1] + m[k + 2] * d[2]) / s2);
    const toEye = nrm(E),
      right = nrm(cross([0, 1, 0], toEye)),
      sun = nrm([toEye[0] * 0.75 - right[0] * 0.75, 1.05, toEye[2] * 0.75 - right[2] * 0.75]),
      rim = nrm([right[0] * 0.9 - toEye[0] * 0.6, 0.25, right[2] * 0.9 - toEye[2] * 0.6]);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(o.near === false ? g.LEQUAL : g.GEQUAL);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    if (o.floor !== false) {
      g.depthMask(false);
      this.flat(V, this.floor(P, a));
    }
    g.depthMask(true);
    g.enable(g.CULL_FACE);
    g.useProgram(this.body);
    PARTS.forEach((n, i) => this.row(i, P.m[n]));
    const rods = [
      ['R', 'upper', 'fore', 0.05, 0.04],
      ['R', 'fore', 'hand', 0.04, 0.035],
      ['L', 'upper', 'fore', 0.05, 0.04],
      ['L', 'fore', 'hand', 0.04, 0.035],
      ['R', 'thigh', 'shin', 0.08, 0.05],
      ['R', 'shin', 'foot', 0.05, 0.035],
      ['L', 'thigh', 'shin', 0.08, 0.05],
      ['L', 'shin', 'foot', 0.05, 0.035],
    ].map(([s, a, b, ra, rb]) => [this.o(P.m[a + s]), ra, this.o(P.m[b + s]), rb]);
    rods.push([xfp(P.m.chest, [-0.06, 0.13, 0]), 0.105, xfp(P.m.chest, [0.06, 0.13, 0]), 0.105]);
    rods.push([xfp(P.m.pelvis, [-0.05, 0, 0]), 0.1, xfp(P.m.pelvis, [0.05, 0, 0]), 0.1]);
    rods.push([xfp(P.m.head, [0, 0.05, 0]), 0.075, xfp(P.m.head, [0, 0.1, 0]), 0.082]);
    rods.forEach(([p, r, q, s], i) => this.R.set([...p, r, ...q, s], i * 8));
    const U = n => this.u(this.body, n),
      press = q || held(id, t),
      beat = 0.82 + 0.18 * Math.sin(t * 9);
    for (const [n, k] of [
      ['gripR', 'gr'],
      ['gripL', 'gl'],
      ['triggerR', 'tr'],
      ['triggerL', 'tl'],
      ['stickR', 'st'],
    ])
      this.Z[PARTS.indexOf(n)] = press[k] * beat;
    this.Z[PARTS.indexOf('thumbR')] = press.st * beat * 0.4;
    this.lit = Math.max(press.gr, press.gl, press.tr, press.tl, press.st);
    g.uniformMatrix4fv(U('vp'), false, V);
    g.uniform4fv(U('B'), this.B);
    g.uniform4fv(U('rod'), this.R);
    g.uniform1i(U('rods'), rods.length);
    g.uniform1fv(U('lit'), this.Z);
    g.uniform3fv(U('eye'), E);
    g.uniform3fv(U('sun'), sun);
    g.uniform3fv(U('side_'), rim);
    g.uniform1f(U('a'), a);
    g.bindVertexArray(this.va);
    g.drawElements(g.TRIANGLES, this.shape.i.length, g.UNSIGNED_INT, 0);
    // a controller as large as is needed to see what is pressed. it does not stand where he stands
    const b = o.big;
    if (b) {
      g.uniformMatrix4fv(U('vp'), false, vp);
      g.uniform3fv(U('eye'), eye);
      g.uniform3fv(U('sun'), nrm(xfv(m, sun)));
      g.uniform3fv(U('side_'), nrm(xfv(m, rim)));
      const n = b.parts.map(k => k + b.side),
        c = P.m['ctrl' + b.side],
        back = b.turns ? basis([1, 0, 0], [0, 1, 0], [0, 0, 1], mul(this.o(c), -1)) : this.inverse(c);
      for (const k of n) this.row(PARTS.indexOf(k), mm(b.m, mm(back, P.m[k])));
      g.uniform4fv(U('B'), this.B);
      g.uniform1i(U('rods'), 0);
      for (const k of n) {
        const [x, y] = this.shape.range[k];
        g.drawElements(g.TRIANGLES, y - x, g.UNSIGNED_INT, x * 4);
      }
    }
    g.disable(g.CULL_FACE);
    g.depthMask(false);
    const T = [];
    if (o.trail !== false && !q) this.trail(T, id, t, E, a);
    if (!q || q.buzz) this.buzz(T, P, q ? q.buzz : held(id, t).buzz, t, E, a);
    if (o.own) this.own(T, P, o.own, E, a);
    this.flat(V, T);
    g.depthMask(true);
    g.bindVertexArray(null);
  }
  o(m) {
    return [m[12], m[13], m[14]];
  }
  row(i, m) {
    for (let r = 0; r < 3; r++) this.B.set([m[r], m[4 + r], m[8 + r], m[12 + r]], i * 12 + r * 4);
  }
  // of a matrix that only turns and moves
  inverse(m) {
    const p = this.o(m),
      r = k => [m[k], m[4 + k], m[8 + k]],
      [x, y, z] = [r(0), r(1), r(2)],
      o = [0, 1, 2].map(k => -(m[k * 4] * p[0] + m[k * 4 + 1] * p[1] + m[k * 4 + 2] * p[2]));
    return basis(x, y, z, o);
  }
  flat(V, T) {
    if (!T.length) return;
    const g = this.g;
    g.useProgram(this.lines);
    g.uniformMatrix4fv(this.u(this.lines, 'vp'), false, V);
    g.bindVertexArray(this.vl);
    g.bindBuffer(g.ARRAY_BUFFER, this.lb);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(T), g.STREAM_DRAW);
    g.drawArrays(g.TRIANGLES, 0, T.length / 9);
  }
  // a round place to stand on, and the shade under the feet
  floor(P, a) {
    const T = [],
      sq = (x, z, R, y, c, at = 4) => {
        for (const [i, j] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ])
          // prettier-ignore
          T.push(x + i * R, y, z + j * R, ...c, i, at + j);
      };
    sq(0, 0, 0.5, 0, [0.1, 0.16, 0.2, 0.62 * a]);
    for (const s of ['R', 'L']) {
      const f = P.m['foot' + s];
      sq(f[12] - f[8] * 0.045, f[14] - f[10] * 0.045, 0.2, 0.002, [0, 0.01, 0.02, 0.8 * a], 8);
    }
    return T;
  }
  // a band along places, seen by E. w: half its width at each, c: its colour, alpha at each
  band(T, L, w, c, al, E) {
    const S = L.map((p, i) => {
      const d = sub(L[Math.min(L.length - 1, i + 1)], L[Math.max(0, i - 1)]);
      return nrm(cross(d, sub(E, p)));
    });
    for (let i = 0; i + 1 < L.length; i++) {
      const v = (k, s) => [...mad(L[k], S[k], s * w[k]), ...c, al[k], s, 0];
      T.push(...v(i, -1), ...v(i, 1), ...v(i + 1, 1), ...v(i, -1), ...v(i + 1, 1), ...v(i + 1, -1));
    }
  }
  // the way each hand goes: all of it from just before it starts, with a head like an arrow, and bright where the hand has been
  trail(T, id, t, E, a) {
    const M = MOVES[id];
    t = ((t % M.time) + M.time) % M.time;
    for (const w of ways(id)) {
      const on = sst(w.from - 0.35, w.from - 0.1, t) * sst(w.to + 0.45, w.to + 0.1, t);
      if (on < 0.01) continue;
      for (const s of ['l', 'r']) {
        const L = w[s];
        let far = 0;
        for (let i = 1; i < L.length; i++) far += len(sub(L[i], L[i - 1]));
        if (far < (w.spin ? 0.05 : 0.28)) continue;
        const u = clamp((t - w.from) / (w.to - w.from), 0, 1) * (L.length - 1),
          end = L.length - 1;
        this.band(T, L, L.map((_, i) => 0.011 * sst(0, 5, i)), WARM, L.map((_, i) => a * on * (0.3 + 0.7 * sst(u + 1, u - 1, i) * sst(-4, 10, i - u + 12)) * sst(0, 4, i)), E); // prettier-ignore
        // the head
        let k = end;
        while (k > 0 && len(sub(L[end], L[k])) < 0.05) k--;
        const d = nrm(sub(L[end], L[k])),
          x = nrm(cross(d, sub(E, L[end]))),
          tip = mad(L[end], d, 0.05),
          al = a * on * (0.45 + 0.55 * sst(end - 6, end, u));
        for (const p of [mad(mad(L[end], d, -0.022), x, 0.036), mad(mad(L[end], d, -0.022), x, -0.036), tip])
          T.push(...p, ...WARM, al, 0, 0);
      }
    }
  }
  // rings round the controllers while they buzz
  buzz(T, P, k, t, E, a) {
    if (k < 0.02) return;
    for (const h of P.hands)
      for (let n = 0; n < 3; n++) {
        const u = (t * 2.4 + n / 3) % 1;
        this.ring(T, h, 0.055 + u * 0.1, 0.0055, WARM, a * k * (1 - u) * sst(0, 0.2, u), E);
      }
  }
  ring(T, p, R, w, c, al, E) {
    const f = nrm(sub(E, p)),
      x = nrm(cross([0, 1, 0], f)),
      y = cross(f, x),
      L = Array.from({ length: 33 }, (_, i) =>
        add(p, add(mul(x, Math.cos((i * Math.PI) / 16) * R), mul(y, Math.sin((i * Math.PI) / 16) * R))),
      );
    this.band(T, L, L.map(() => w), c, L.map(() => al), E); // prettier-ignore
  }
  // where the hands of whoever wears the headset are, if he were this figure
  own(T, P, own, E, a) {
    own.forEach((h, i) => {
      if (!h) return;
      const p = add(P.neck, h),
        S = this.o(P.m[i ? 'upperR' : 'upperL']),
        d = sub(p, S),
        L = [0, 1, 2, 3, 4, 5, 6].map(k => mad(S, d, (k / 6) * Math.max(0, 1 - 0.05 / (len(d) || 1))));
      this.band(T, L, L.map(() => 0.008), COOL, L.map((_, k) => a * 0.75 * (k / 6)), E); // prettier-ignore
      this.ring(T, p, 0.05, 0.0095, COOL, a * 0.95, E);
    });
  }
}
