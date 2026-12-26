// The landing place: what lies there to be seen from the air, what a landing is worth, and what it costs to end up somewhere
// else.
import { clamp, sst, nrm } from './math.js';
import { houseAt } from './ragdoll.js';
import { air } from './wind.js';
import { give, num } from './score.js';
import { OPENING, FLY, PULL } from './canopy.js';
const REACH = 60; // metres from the middle: so far a landing gives points
const MOST = 3000,
  FEET = 500,
  PULLS = 1500,
  FAR = [120, 5, 1000],
  WET = 1000,
  SWIM = 300,
  WOOD = 800,
  ROOF = 800,
  HARD = 300,
  LATE = 500,
  // FAR: from how many metres on it costs, how much for each, and at most. FREE: seconds after the finish until the canopy opens
  // by itself
  FREE = 40;
export const away = r => {
  const q = r.land.spot,
    p = r.me.p;
  return q ? Math.hypot(p[0] - q[0], p[2] - q[2]) : null;
};
// ---------- after the finish. line: at this height over the ground the reserve opens by itself. some lines end lower than that
// over a slope that falls away: in the first seconds he may be lower. not while he still climbs
export const tooLow = (r, h, line) => r.me.v[1] < 0.5 && h < line * (0.42 + 0.58 * sst(0.6, 3.4, r.t - r.doneT));
// whoever pulls very low pulls himself up first, some speed for a little height, or the canopy would open on the ground. UP: how
// fast he then climbs, m/s. HOP: within this time, s
const UP = 7,
  HOP = 0.55;
export const hop = (r, h) => {
    r.hop = sst(22, 6, h + 1.5 * Math.min(0, r.me.v[1])) * Math.max(0, UP - r.me.v[1]);
    r.hopT = 0;
  },
  hops = (r, dt) => {
    if (r.hopT < HOP) {
      r.hopT += dt;
      r.me.v[1] += (r.hop * dt) / HOP;
    }
  };
// what he has to do now, for the sign: fly on because the canopy would not carry him to the place from here, or pull. once he may
// pull he may, and when the ground comes too close within the next seconds he has to
export const todo = (r, h) => {
  const q = r.land.spot,
    p = r.me.p,
    v = r.me.v;
  if (r.may || !q) return 'pull';
  for (const t of [0, 0.8, 1.6, 2.4])
    if ((t ? p[1] + v[1] * t - r.land.h(p[0] + v[0] * t, p[2] + v[2] * t) : h) < PULL + (t ? 14 : 2)) return 'pull';
  const d = away(r),
    // k: how fast he comes closer. while it opens it still carries him on
    k = ((q[0] - p[0]) * v[0] + (q[2] - p[2]) * v[2]) / (d || 1);
  if (d - Math.max(0, k) * 1.6 > (p[1] - q[1] - OPENING.height) * FLY.glide * 0.72) return 'on';
  r.may = true;
  return 'pull';
};
// how long he may go on, and what the pull is worth. the lower the better, but he still has to get to the place
export const late = r => {
  const rim = ([x, , z]) => Math.min(x, z, 6144 - x, 6144 - z),
    q = r.land.spot;
  // a place near the rim of the map can still be reached
  return r.t > r.doneT + FREE || rim(r.me.p) < Math.min(300, q ? Math.max(rim(q) - 110, 60) : 300);
};
export const pulled = (r, h, auto, line) => {
  const had = r.t - r.doneT;
  if (auto) {
    if (had < 2.5) return ['The reserve opened', 'just in time'];
    r.late = true;
    return ['The reserve fired', 'a little too long'];
  }
  const p = give(r, 'extra', Math.round((sst(260, line, h) * PULLS) / 10) * 10);
  if (p > 0) r.did.push(`pulled at ${Math.round(h)} m`);
  return [`Pulled at ${Math.round(h)} m`, p > PULLS * 0.6 ? `ice in your veins, ${num(p)}` : p ? num(p) : 'safe and sound'];
};
// ---------- the landing itself, once: r.touch says where and how (see touch() in landing.js)
export const judge = r => {
  const t = r.touch,
    L = r.land,
    q = L.spot,
    p = t.p,
    d = q ? Math.hypot(p[0] - q[0], p[2] - q[2]) : 0,
    T = L.tree([p[0], p[1] + 2, p[2]]),
    faults = [];
  let cost = 0,
    where = '';
  // the ground he lands on: only the worst of it counts. beside a raft he gets wet, but half of the points stay
  if (t.how === 'splash') {
    where = 'in the water';
    cost = L.raft && d < REACH ? SWIM : WET;
  } else if (houseAt(L, [p[0], p[1] + 0.5, p[2]], 4).d < 1.2) {
    where = 'on a house';
    cost = ROOF;
  } else if (t.how === 'tree' || (T.t && !L.bush && T.t.r < 4)) {
    where = t.how === 'tree' ? 'in a tree' : 'among the trees';
    cost = WOOD;
  }
  const far = clamp((d - FAR[0]) * FAR[1], 0, FAR[2]);
  if (far > cost) {
    where = 'far from the cross';
    cost = far;
  }
  if (where) faults.push(where);
  const hard = t.how === 'roll' || t.how === 'crash',
    feet = !hard && (t.how === 'stand' || t.how === 'run') && !(cost && where !== 'far from the cross');
  if (hard) {
    faults.push('a hard landing');
    cost += HARD;
  }
  if (r.late) {
    faults.push('the reserve fired');
    cost += LATE;
  }
  const good =
    (t.how === 'splash' && !L.raft) || where === 'on a house' || cost === WOOD
      ? 0
      : Math.round((MOST * (t.how === 'splash' ? 0.5 : 1) * Math.max(0, 1 - d / REACH) ** 2) / 10) * 10;
  r.fell = { d, feet, faults };
  const n = give(r, 'land', good + (feet ? FEET : 0));
  give(r, 'fault', -cost);
  const m = d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString('en');
  r.pop(
    d < 4 && good
      ? 'On the cross'
      : where && where !== 'far from the cross'
        ? where.replace(/^./, x => x.toUpperCase())
        : `${m} m from the cross`,
    [n ? num(n) : '', feet && n ? 'on your feet' : '', cost ? `${num(-cost)}${hard ? ' for a hard landing' : ''}` : '']
      .filter(Boolean)
      .join(', ') || 'no points for that',
    2.4,
  );
};
// ---------- what stands beside it: a windsock, and smoke that drifts with the wind. where: to the right of the way he comes,
// outside the rings, on a raft in its corners
export const beside = L => {
  const q = L.spot,
    e = L.path.at(L.finish),
    d = nrm([q[0] - e[0], 0, q[2] - e[2]]),
    at = (a, b) => {
      const x = q[0] + a,
        z = q[2] + b;
      return [x, L.h(x, z), z];
    };
  return L.raft
    ? { sock: at(27.4, 27.4), smoke: at(-27, 27) }
    : { sock: at(-d[2] * 22 + d[0] * 4, d[0] * 22 + d[2] * 4), smoke: at(-d[2] * 24 - d[0] * 7, d[0] * 24 - d[2] * 7) };
};
const w4 = [0, 0, 0, 0];
export const blows = (L, p, t) => {
  if (!L.wind || !air.level) return [0, 0, 0];
  L.wind.at([p[0], p[1] + 15, p[2]], t, true, w4);
  return [w4[0], w4[1], w4[2]];
};
const ORANGE = [0.66, 0.17, 0.025];
export const beacon = (r, dt) => {
  const L = r.land;
  if (!L.spot || r.phase === 'crash' || L.finish - r.s > 1500) return;
  r.fumes = (r.fumes || 0) + dt;
  const at = (r.smokeFrom ??= beside(L).smoke);
  if (r.fumes > 0.13) {
    r.fumes = 0;
    const w = r.calm ? [0, 0, 0] : blows(L, at, r.t),
      n = Math.random,
      t = r.t,
      s = Math.sin(t * 1.7) + Math.sin(t * 0.63 + 1),
      v = Math.max(1.3, Math.hypot(w[0], w[2]) * 1.2),
      a = w[0] || w[2] ? Math.atan2(w[2], w[0]) : 0.8; // it comes in clouds, and creeps along before it rises
    r.puffs.add(
      [at[0] + n() * 0.4 - 0.2, at[1] + 0.25, at[2] + n() * 0.4 - 0.2],
      [
        Math.cos(a) * v + s * 0.3 + n() * 0.9 - 0.45,
        0.45 + n() * 0.8 + 0.25 * Math.sin(t * 2.9),
        Math.sin(a) * v + Math.cos(t * 1.1) * 0.4 + n() * 0.9 - 0.45,
      ],
      {
        life: 8 + n() * 7,
        size: 0.22 + n() * 0.25,
        grow: 0.5 + n() * 1.1,
        c: ORANGE.map(x => x * (0.7 + n() * 0.6)),
        a: 0.09 + n() * 0.15,
        drag: 0.06,
        g: 0.02,
      },
    );
  }
};
