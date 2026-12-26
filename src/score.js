// What a flight is worth: how close it stays to the line, how low it goes, where and how he lands (spot.js), and what costs
// points. game.js tells it what happens, result.js lists it.
import { sst, clamp } from './math.js';
// how far beside the line it still counts, metres: all of it up to the first number, nothing beyond the second. strict lines are
// narrower. one for each level: none, easy, needs practice, hard
const WIDE = [
  [20, 70],
  [24, 80],
  [20, 68],
  [16, 54],
];
const METRE = 1,
  LOW = 22,
  WARN = 3,
  // METRE: points for a metre on the line. the multiplier leaves them alone, it belongs to flying low. LOW: whoever is this close
  // to the ground pays nothing for being elsewhere. WARN: seconds before it costs, COST: points a second then
  COST = 50;
export const TIME = 3; // seconds he has to follow Juno off the edge (edge.js)
export const num = n => (Math.round(n) ? (n < 0 ? '−' : '+') : '') + Math.abs(Math.round(n)).toLocaleString('en');
// ---------- the count. sum: how much came from where. what is taken away is never more than there is
export const begin = r => {
  r.sum = { start: 0, line: 0, low: 0, extra: 0, land: 0, off: 0, fault: 0 };
  r.did = [];
  r.way = { k: 0, side: 0, up: 0, on: 0, len: 0, out: 0, costs: false, show: 0, say: '', secs: 0 };
  r.fell = null;
};
export const give = (r, k, n) => {
  n = Math.max(n, -r.pts);
  r.sum[k] += n;
  r.pts += n;
  // what a late start costs is taken from the first points there are
  if (r.debt > 0) {
    const q = Math.min(r.debt, r.pts);
    r.debt -= q;
    r.pts -= q;
    r.sum.start -= q;
  }
  return n;
};
// ---------- along the line. below it one is only half as far off: that is where the ground is
export const along = (r, dt) => {
  const w = r.way,
    L = r.land,
    [a, b] = WIDE[L.info?.level || 0],
    f = L.path.dir(r.s),
    up = r.up * Math.hypot(f[0], f[2]),
    h = up > 0 ? up : up * 0.5,
    d = Math.hypot(r.side, h),
    v = r.me.speed,
    low = r.near.d < LOW;
  w.side = r.side;
  w.up = h;
  w.k = 1 - sst(a, b, d);
  w.len += v * dt;
  if (w.k > 0.5) w.on += v * dt;
  give(r, 'line', dt * v * w.k * METRE);
  w.out = clamp(w.out + (d > b && !low ? dt : -2 * dt), 0, WARN + 0.6);
  w.costs = w.out > WARN;
  if (w.costs) {
    w.secs += dt;
    give(r, 'off', -COST * dt);
  }
  // which way back, in one word. it comes a little before the points stop, and not while he is busy with the ground
  const want = w.k < 0.35 && !low ? 1 : 0;
  w.show += ((want || (low ? 0.35 : 1) * (1 - w.k) * 0.7) - w.show) * (1 - Math.exp(-2.2 * dt));
  if (want) w.say = Math.abs(r.side) >= Math.abs(h) * 0.8 ? (r.side > 0 ? 'left' : 'right') : h > 0 ? 'down' : 'up';
  else if (w.k > 0.5 || low) w.say = '';
};
export const quiet = (r, dt) => {
  const w = r.way;
  w.say = '';
  w.costs = false;
  w.show *= Math.exp(-3 * dt);
};
export const WORD = { left: '‹ Line', right: 'Line ›', down: 'Line below', up: 'Line above' };
// ---------- when it is over: some time after a crash, or when he has landed and stood there for a moment, or as soon as a key is
// pressed after that
export const ended = r =>
  r.phase === 'crash' ? r.t > r.end : r.phase === 'canopy' && !!r.touch && (r.skip || r.t > r.touch.t + (r.touch.rest ?? 3));
// ---------- what gave points and what cost some: [what, how it came about, points]. never more than seven rows
const some = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0] || '');
export const tally = r => {
  const s = r.sum,
    w = r.way,
    f = r.fell,
    o = [];
  if (r.lag !== null)
    o.push([
      'Start',
      r.lag > TIME ? `${(r.lag - TIME).toFixed(1)} s late` : `${r.lag.toFixed(1)} s after ${r.land.c.rival}`,
      s.start,
    ]);
  o.push(
    ['Line', `${Math.round((100 * w.on) / Math.max(1, w.len))} % of the way on it`, s.line],
    ['Low', r.skimmed < 50 ? 'never close to the ground' : `${(r.skimmed / 1000).toFixed(1)} km close to the ground`, s.low],
  );
  if (s.extra >= 1) o.push(['Extras', some(r.did), s.extra]);
  if (f)
    o.push([
      'Landing',
      `${f.d < 10 ? f.d.toFixed(1) : Math.round(f.d).toLocaleString('en')} m from the middle${f.feet ? ', on your feet' : ''}`,
      s.land,
    ]);
  if (s.off <= -1) o.push(['Off the line', `for ${Math.max(1, Math.round(w.secs))} s`, s.off]);
  if (s.fault <= -1) o.push(['Mistakes', some(f?.faults || []), s.fault]);
  return o;
};
