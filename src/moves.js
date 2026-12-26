// What a player does with head and hands in the headset, as data: shown by the figure (figure.js) and understood by the arms
// (arms.js), which a test compares. Nothing here needs a browser.
// Room: metres, x to the right, y up, the figure looks along -z and stands on 0.
import { add, sub, mad, mul, dot, nrm, cross, clamp, mix, sst, xfp, xfv, basis } from './math.js';
import { between } from './rig.js';
const D = Math.PI / 180;
// lengths of somebody 1.74 m tall. grip: from the wrist to the middle of the fist
const L = { upper: 0.285, fore: 0.25, grip: 0.075, thigh: 0.43, shin: 0.41, ankle: 0.085 },
  ARM = L.upper + L.fore + L.grip;
// An arm: where the fist is, seen from the shoulder [round: 0 ahead, 90 to the side, up: degrees, how far of the whole arm],
// where the thumb points and where the elbow points, both [to the outside, up, ahead].
const arm = (round, up, far, thumb = [0, 0, 1], elbow = [0.1, -0.7, -0.7]) => [round, up, far, ...thumb, ...elbow];
const OUT = arm(87, -2, 0.975),
  DOWN = arm(40, -80, 0.94, [-0.15, 0.1, 1], [0.35, 0, -1]),
  IN = arm(-24, -44, 0.5, [-0.35, 0.9, 0.25], [0.75, -0.6, -0.1]),
  HIP = arm(75, -84, 0.76, [0.1, 0.05, 1], [0.35, 0.1, -1]),
  UP = arm(38, 58, 0.62, [-0.5, 0.35, -0.55], [0.75, -0.55, 0.1]),
  LOW = arm(55, -66, 0.8, [-0.3, 0.5, 0.8], [0.6, 0, -0.8]);
// What can be changed. A step names only what is new: b: both arms, r l: one of them. lean: to the right, bow: forward, twist: to
// the right, nod: head down, turn: head to the right, degrees. dip: knees bent, metres. gr gl tr tl: grip and trigger held, right
// and left. st: the right thumb is on the stick, sx: the stick to the right, -1..1, sd: pressed down. buzz: the controllers buzz
const REST = {
  r: OUT,
  l: OUT,
  lean: 0,
  bow: 4,
  twist: 0,
  nod: 0,
  turn: 0,
  dip: 0.012,
  gr: 0,
  gl: 0,
  tr: 0,
  tl: 0,
  st: 0,
  sx: 0,
  sd: 0,
  buzz: 0,
};
const both = (a, o) => ({ r: a, l: a, ...o });
// the same to the other side
const other = o => {
  const q = { ...o };
  for (const [a, b] of [
    ['r', 'l'],
    ['gr', 'gl'],
    ['tr', 'tl'],
  ]) {
    delete q[a];
    delete q[b];
    if (a in o) q[b] = o[a];
    if (b in o) q[a] = o[b];
  }
  for (const k of ['lean', 'twist', 'turn']) if (k in o) q[k] = -o[k];
  return q;
};
const swap = S => S.map(([t, o]) => (o ? [t, other(o)] : [t]));
const side = {
  // one arm pulled in
  turn: [[0.7], [0.45, { r: IN, lean: 5, twist: 7, turn: 14 }], [1.5], [0.6, { r: OUT, lean: 0, twist: 0, turn: 0 }], [0.5]],
  // leaning like the wings of an aeroplane
  tilt: [
    [0.6],
    [0.7, { r: arm(87, -25, 0.975), l: arm(87, 23, 0.975), lean: 10, turn: 10 }],
    [1.3],
    [0.8, { r: OUT, l: OUT, lean: 0, turn: 0 }],
    [0.4],
  ],
  // one arm thrown up, the other one down
  roll: [
    [0.7],
    [0.22, { r: arm(87, 14, 0.97), l: arm(87, -14, 0.97), lean: -5, twist: -4 }],
    [
      0.34,
      {
        r: arm(72, -74, 0.95, [0, 0.1, 1], [0.3, 0, -1]),
        l: arm(80, 76, 0.96, [-0.2, 0.1, 1], [0.6, 0, -0.6]),
        lean: 15,
        twist: 12,
        turn: 8,
        dip: 0.05,
      },
    ],
    [0.55],
    [0.75, { r: OUT, l: OUT, lean: 0, twist: 0, turn: 0, dip: 0.012 }],
    [0.9],
  ],
  // under the parachute: one hand down
  steer: [[0.7], [0.6, { r: LOW, lean: 5, twist: 3, turn: 14 }], [1.3], [0.7, { r: UP, lean: 0, twist: 0, turn: 0 }], [0.4]],
};
// the thumb on the right stick, to one side and to the other
const glance = [
  [0.6],
  [0.15, { st: 1 }],
  [0.3, { sx: 1 }],
  [0.9],
  [0.45, { sx: -1 }],
  [1],
  [0.3, { sx: 0 }],
  [0.15, { st: 0 }],
  [0.5],
];
const tilted = (up, ahead) => arm(87, -2, 0.975, [0, up, ahead]);
// Every movement: name, does: what comes of it, from: how he stands before it, if not with the arms out, S: the steps [seconds,
// what is new after them]; a step without anything new is a rest. key: what is pressed, near: the hand has to be seen from close
// by, and what it does, chute: it belongs to the parachute.
export const MOVES = {
  hold: {
    name: 'Both arms out, and hold still',
    does: 'The controllers buzz: you are ready to jump.',
    from: both(DOWN, { bow: 1 }),
    S: [
      [0.5],
      [0.9, both(OUT, { bow: 4 })],
      [0.55],
      [0.08, { buzz: 1 }],
      [0.35],
      [0.1, { buzz: 0 }],
      [0.9],
      [0.9, both(DOWN, { bow: 1 })],
      [0.3],
    ],
  },
  swing: {
    name: 'Swing both arms',
    does: 'You jump off.',
    S: [
      [0.9],
      [0.42, both(arm(52, -72, 0.93, [0, 0.1, 1], [0.35, 0, -1]), { dip: 0.13, bow: 17 })],
      [0.06],
      [0.42, both(arm(80, 14, 0.96), { dip: 0, bow: -2 })],
      [0.35, both(OUT, { dip: 0.03, bow: 4 })],
      [0.9, { dip: 0.012 }],
    ],
  },
  out: {
    name: 'Both arms out',
    does: 'You glide, as flat as you can.',
    from: both(arm(70, -38, 0.9)),
    S: [[0.3], [0.8, both(OUT)], [2], [0.8, both(arm(70, -38, 0.9))], [0.1]],
  },
  in: {
    name: 'Both arms in',
    does: 'You fall, fast and steep.',
    S: [[0.7], [0.45, both(IN, { bow: 10, dip: 0.04, nod: 8 })], [2.1], [0.6, both(OUT, { bow: 4, dip: 0.012, nod: 0 })], [0.6]],
  },
  right: { name: 'Right arm in', does: 'You turn right.', S: side.turn },
  left: { name: 'Left arm in', does: 'You turn left.', S: swap(side.turn) },
  tiltR: { name: 'Lean your arms to the right', does: 'You bank gently to the right.', S: side.tilt },
  tiltL: { name: 'Lean your arms to the left', does: 'You bank gently to the left.', S: swap(side.tilt) },
  up: {
    name: 'Turn both hands up',
    does: 'You fly a little flatter.',
    near: 'thumb up',
    S: [[0.6], [0.6, both(tilted(0.78, 0.62), { bow: 1 })], [1.3], [0.6, both(OUT, { bow: 4 })], [0.4]],
  },
  down: {
    name: 'Turn both hands down',
    does: 'You fly a little steeper.',
    near: 'thumb down',
    S: [[0.6], [0.6, both(tilted(-0.78, 0.62), { bow: 8 })], [1.3], [0.6, both(OUT, { bow: 4 })], [0.4]],
  },
  rollR: { name: 'Left arm up, right arm down, fast', does: 'You roll over to the right.', S: side.roll },
  rollL: { name: 'Right arm up, left arm down, fast', does: 'You roll over to the left.', S: swap(side.roll) },
  trigger: {
    name: 'Pull a trigger',
    does: 'The same with a finger: a roll in the air, the parachute after the finish.',
    key: 'trigger',
    S: [[0.8], [0.12, { tr: 1 }], [0.45], [0.16, { tr: 0 }], [1.2]],
  },
  look: {
    name: 'Right stick: look around',
    does: 'The view turns, and you fly on as before.',
    key: 'right stick',
    S: glance,
  },
  // the same under the parachute
  seek: {
    name: 'Right stick: look around',
    does: 'The view turns, and you fly on as before.',
    key: 'right stick',
    from: both(UP),
    chute: true,
    S: glance,
  },
  home: {
    name: 'Press the right stick',
    does: 'You look ahead again.',
    key: 'press the stick',
    S: [[0.7], [0.15, { st: 1 }], [0.12, { sd: 1 }], [0.4], [0.15, { sd: 0 }], [0.15, { st: 0 }], [0.9]],
  },
  pull: {
    name: 'Hand to the hip, squeeze, pull away',
    does: 'Your parachute opens.',
    key: 'grip',
    S: [
      [0.6],
      [0.7, { r: HIP, nod: 14, turn: 10, lean: 2 }],
      [0.12],
      [0.12, { gr: 1 }],
      [0.3],
      [0.42, { r: arm(66, -22, 0.9, [0, 0.4, 0.9]), nod: 0, turn: 4, twist: 5, lean: 0 }],
      [0.35],
      [0.15, { gr: 0 }],
      [0.6, { r: OUT, twist: 0, turn: 0 }],
      [0.5],
    ],
  },
  steerR: { name: 'Right hand down', does: 'The parachute turns right.', from: both(UP), chute: true, S: side.steer },
  steerL: { name: 'Left hand down', does: 'The parachute turns left.', from: both(UP), chute: true, S: swap(side.steer) },
  brake: {
    name: 'Both hands halfway down',
    does: 'You brake.',
    from: both(UP),
    chute: true,
    S: [[0.6], [0.8, both(arm(48, -34, 0.68, [-0.3, 0.6, 0.6], [0.7, -0.5, -0.4]))], [1.4], [0.8, both(UP)], [0.4]],
  },
  front: {
    name: 'Squeeze both grips, pull down',
    does: 'You dive under the parachute, faster and steeper.',
    key: 'grip',
    from: both(UP),
    chute: true,
    S: [
      [0.7],
      [0.12, { gr: 1, gl: 1 }],
      [0.2],
      [0.7, both(arm(48, -34, 0.68, [-0.3, 0.6, 0.6], [0.7, -0.5, -0.4]), { bow: 8 })],
      [1.4],
      [0.7, both(UP, { bow: 4 })],
      [0.15, { gr: 0, gl: 0 }],
      [0.6],
    ],
  },
  flare: {
    name: 'Both hands all the way down',
    does: 'You touch down softly.',
    from: both(UP),
    chute: true,
    S: [
      [0.8],
      [0.55, both(arm(48, -80, 0.86, [-0.2, 0.2, 1], [0.4, 0, -1]), { dip: 0.02, bow: 2 })],
      [0.5, { dip: 0.13, bow: 14 }],
      [0.5, { dip: 0.02, bow: 3 }],
      [0.8],
      [0.8, both(UP, { bow: 4, dip: 0.012 })],
      [0.3],
    ],
  },
  wait: { name: 'Hands up', does: 'The parachute flies by itself.', from: both(UP), chute: true, S: [[6]] },
  // what he does while nothing is shown
  still: { name: '', does: '', from: both(DOWN, { bow: 1 }), S: [[6]] },
};
const ease = u => u * u * u * (10 + u * (6 * u - 15));
const NAMES = Object.keys(REST);
for (const M of Object.values(MOVES)) {
  let q = { ...REST, ...M.from },
    t = 0;
  M.K = M.S.map(([d, o]) => {
    const k = { t, d, a: q, b: o ? { ...q, ...o } : q, move: !!(o && (o.r || o.l)) };
    q = k.b;
    t += d;
    return k;
  });
  M.time = t;
  // the last step leads back to the first
  M.K[0].a = q;
}
// how he holds himself t seconds into a movement
const at = (M, t) => {
  t = ((t % M.time) + M.time) % M.time;
  const k = M.K.find(k => t < k.t + k.d) || M.K.at(-1),
    u = ease(clamp((t - k.t) / k.d, 0, 1)),
    q = {};
  for (const n of NAMES) q[n] = n === 'r' || n === 'l' ? k.a[n].map((v, i) => mix(v, k.b[n][i], u)) : mix(k.a[n], k.b[n], u);
  return q;
};
// from one way to hold himself to another
export const blendQ = (a, b, u) => {
  const q = {};
  for (const n of NAMES) q[n] = n === 'r' || n === 'l' ? a[n].map((v, i) => mix(v, b[n][i], u)) : mix(a[n], b[n], u);
  return q;
};
// a movement at the time t: the arms go first, the trunk follows them a moment later, and nobody stands quite still
export const held = (id, t) => {
  const M = MOVES[id],
    q = at(M, t),
    late = at(M, t - 0.07);
  for (const n of ['lean', 'bow', 'twist', 'dip']) q[n] = late[n];
  const w = (a, b) => Math.sin(t * a + b);
  q.bow += w(1.7, 0) * 0.5;
  q.lean += w(0.83, 1) * 0.35;
  q.dip = Math.max(0, q.dip + w(1.7, 0.4) * 0.002);
  q.r = [...q.r];
  q.l = [...q.l];
  q.r[1] += w(1.9, 0) * 0.5;
  q.l[1] += w(1.75, 2) * 0.5;
  return q;
};
const turned = (x, y, z) => {
  // to the right round y, then forward round x, then to the right side round z, degrees
  const [a, b, c] = [-y * D, -x * D, -z * D],
    [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)],
    r = v => {
      const p = [v[0] * cc - v[1] * sc, v[0] * sc + v[1] * cc, v[2]],
        q = [p[0], p[1] * cb - p[2] * sb, p[1] * sb + p[2] * cb];
      return [q[0] * ca + q[2] * sa, q[1], q[2] * ca - q[0] * sa];
    };
  return [r([1, 0, 0]), r([0, 1, 0]), r([0, 0, 1])];
};
const bone = (R, p) => basis(R[0], R[1], R[2], p);
// The bones of somebody who holds himself like q: `m` a matrix for each of PARTS, and what a headset would report: head, hands
// [left, right], turned, held, trigger, as arms.js wants them. The space of each bone: y towards the bone before it, -z to the
// front (of an arm: where it bends to), for a hand the grip of the controller.
export const PARTS = ['pelvis', 'belly', 'chest', 'neck', 'head'];
for (const s of ['R', 'L'])
  PARTS.push(
    ...['upper', 'fore', 'hand', 'thumb', 'index', 'middle', 'ctrl', 'stick', 'trigger', 'grip', 'thigh', 'shin', 'foot'].map(
      n => n + s,
    ),
  );
export const person = q => {
  const m = {},
    hip = [q.lean * -0.0022, 0.952 - q.dip, 0.01 + q.dip * 0.3 + q.bow * 0.0012],
    P = turned(q.bow * 0.35, q.twist * 0.2, q.lean * 0.1),
    B = turned(q.bow * 0.7, q.twist * 0.6, q.lean * 0.55),
    C = turned(q.bow, q.twist, q.lean),
    N = turned(q.bow * 0.7, q.twist * 0.6 + q.turn * 0.4, q.lean * 0.6),
    H = turned(q.bow * 0.3 + q.nod, q.twist * 0.4 + q.turn, q.lean * 0.3);
  m.pelvis = bone(P, hip);
  m.belly = bone(B, xfp(m.pelvis, [0, 0.105, 0]));
  m.chest = bone(C, xfp(m.belly, [0, 0.14, 0]));
  m.neck = bone(N, xfp(m.chest, [0, 0.288, 0.018]));
  m.head = bone(H, xfp(m.neck, [0, 0.075, -0.012]));
  const hands = [null, null],
    grips = [null, null];
  for (const [i, s] of [
    [1, 1],
    [0, -1],
  ]) {
    const n = i ? 'R' : 'L',
      a = i ? q.r : q.l,
      out = v => [v[0] * s, v[1], -v[2]],
      up = a[1] * D,
      round = a[0] * D,
      // the shoulder goes up with the arm
      lift = sst(5, 85, a[1]),
      S = xfp(m.chest, [s * (0.178 - 0.022 * lift), 0.232 + 0.042 * lift, 0.004 - 0.02 * sst(60, 0, a[0]) * sst(-80, -20, a[1])]),
      to = mad(S, out([Math.sin(round) * Math.cos(up), Math.sin(up), Math.cos(round) * Math.cos(up)]), a[2] * ARM),
      hint = nrm(out(a.slice(6, 9))),
      [E, G] = between(S, to, L.upper, L.fore + L.grip, hint),
      u = nrm(sub(E, S)),
      f = nrm(sub(G, E)),
      bend = nrm(mad(mul(hint, -1), u, dot(hint, u))),
      hinge = cross(u, bend),
      bow = cross(hinge, f),
      th = out(a.slice(3, 6)),
      thumb = nrm(mad(th, f, -dot(th, f))),
      frame = (d, b, p) => {
        const y = mul(d, -1),
          z = mul(b, -1);
        return basis(cross(y, z), y, z, p);
      },
      half = nrm(add(bow, thumb));
    m['upper' + n] = frame(u, bend, S);
    m['fore' + n] = frame(f, nrm(mad(half, f, -dot(half, f))), E);
    const g = frame(f, thumb, G),
      pressed = (k, p, x, w) => mm2(g, p, x, w * k);
    m['hand' + n] = m['ctrl' + n] = g;
    hands[i] = G;
    grips[i] = g;
    const T = i ? q.tr : q.tl,
      K = i ? q.gr : q.gl;
    // the finger bends round its knuckle, what it presses gives way
    m['index' + n] = pressed(T, [s * 0.018, -0.03, -0.02], [0, 0, s], -0.2);
    m['middle' + n] = pressed(K, [s * 0.018, -0.03, 0], [0, 0, s], -0.12);
    // the stick leans round its foot, and the thumb on it goes along
    const [x, z] = i ? [q.sx, q.sd] : [0, 0],
      face = [0, 0.9391, 0.3436],
      top = [0, 0.3436, -0.9391],
      down = v => moved(v, mul(top, -0.003 * z));
    m['stick' + n] = down(pressed(x, [s * -0.0085, 0.0068, -0.0506], face, -0.42));
    m['thumb' + n] = down(pressed(x, [s * 0.012, 0.03, -0.028], top, -0.2));
    m['trigger' + n] = pressed(T, [0, -0.012, -0.044], [1, 0, 0], -0.3);
    m['grip' + n] = moved(g, [s * -0.0, 0.003 * K, 0]);
    // the leg: the foot stays where it is
    const J = xfp(m.pelvis, [s * 0.092, -0.035, 0]),
      A = [s * 0.125, L.ankle, 0.02],
      [Q] = between(J, A, L.thigh, L.shin, [s * 0.22, 0, -1]),
      leg = (a, b, p) => {
        const y = nrm(sub(a, b)),
          x = nrm(cross(y, [s * 0.2, 0, 1]));
        return basis(x, y, cross(x, y), p);
      };
    m['thigh' + n] = leg(J, Q, J);
    m['shin' + n] = leg(Q, A, Q);
    m['foot' + n] = bone(turned(0, s * 11, 0), A);
  }
  const p = xfp(m.head, [0, 0.09, -0.085]);
  return {
    m,
    hands,
    turned: grips,
    held: [q.gl > 0.5, q.gr > 0.5],
    trigger: [q.tl > 0.5, q.tr > 0.5],
    stick: q.sx,
    down: q.sd > 0.5,
    head: { p, f: xfv(m.head, [0, 0, -1]) },
    neck: [p[0], p[1] - 0.19, p[2] + 0.09],
  };
};
const moved = (g, p) => {
  const o = new Float32Array(g),
    q = xfp(g, p);
  o[12] = q[0];
  o[13] = q[1];
  o[14] = q[2];
  return o;
};
// g, turned by w round the axis x through its own place p
const mm2 = (g, p, x, w) => {
  const c = Math.cos(w),
    s = Math.sin(w),
    r = v => add(add(mul(v, c), mul(cross(x, v), s)), mul(x, dot(x, v) * (1 - c))),
    q = sub(p, r(p));
  return basis(xfv(g, r([1, 0, 0])), xfv(g, r([0, 1, 0])), xfv(g, r([0, 0, 1])), xfp(g, q));
};
// the ways of the hands during the movements of M, for the trails: [{from, to: seconds, l, r: places, spin}]. a hand that only
// turns shows the way of its thumb
export const ways = id => {
  const M = MOVES[id];
  return (M.W ||= M.K.filter(k => k.move).map(k => {
    const at = Array.from({ length: 25 }, (_, i) => person(held(id, k.t + (k.d * i) / 24))),
      a = at[0].hands[1],
      b = at[24].hands[1],
      spin = Math.hypot(...sub(a, b)) < 0.05 && Math.hypot(...sub(at[0].hands[0], at[24].hands[0])) < 0.05,
      way = i => at.map(p => (spin ? xfp(p.turned[i], [0, 0, -0.15]) : p.hands[i]));
    return { from: k.t, to: k.t + k.d, l: way(0), r: way(1), spin };
  }));
};
