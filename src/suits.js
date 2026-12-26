// The suits: how each one looks, how it flies, and how it is won. A new suit is one more line in the table.
import { COURSES } from './courses.js';
import { best, keep } from './records.js';
const hex = h => [0, 2, 4].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
// look: dark, main, second, light [cloth], helmet, its stripe, visor [helmet], and what differs from: glow colour, pack, carbon,
// glow, thin (how much light comes through), metal, kind of helmet (0 flash, 1 crest, 2 stripes, 3 like the cloth, 4 a glowing
// line), arms and legs (size of the wings), body (pattern there too)
const look = (pattern, cloth, helmet, o = {}) => {
  const c = cloth.split(' ').map(hex),
    h = helmet.split(' ').map(hex);
  return new Float32Array([
    ...c[0],
    pattern,
    ...c[1],
    o.glow || 0,
    ...c[2],
    o.thin ?? 1,
    ...c[3],
    o.metal || 0,
    ...h[0],
    o.kind || 0,
    ...h[1],
    0,
    ...h[2],
    0,
    ...hex(o.shine || '000000'),
    o.arms || 0,
    ...hex(o.pack || '25272b'),
    o.legs || 0,
    ...hex(o.carbon || cloth.split(' ')[1]),
    o.body || 0,
  ]);
};
// glide, speed, turning, ease: what the bars show, 1 to 10. fly: factors for lift, drag, turning and how quickly it leans over,
// and for the drag with the arms at the body. one that flies like the first has none
const PLAIN = [5, 5, 5, 6];
export const SUITS = [
  {
    id: 'ember',
    name: 'Ember',
    say: 'The first suit. It has seen a few landings.',
    look: look(0, '2c2e32 c56221 6f2824 dcd7c8', 'dcd7c8 c56221 ffcb8e'),
  },
  {
    id: 'edelweiss',
    name: 'Edelweiss',
    say: 'A summer meadow at two thousand metres.',
    look: look(1, '20302a 3c6b36 1f4a33 efece0', 'efece0 3c6b36 cfe8ff', { kind: 1, pack: '2a332c' }),
    goal: 'Finish the Churfirsten',
    at: s => [s.done.churfirsten ? 1 : 0, 1],
  },
  {
    id: 'strata',
    name: 'Strata',
    say: 'Limestone, bed upon bed. Hard to see against a wall.',
    look: look(2, '33322f b3aa98 7d7568 667244', '9a9284 4e4b45 ffd9a8', { kind: 3, pack: '3a3833', body: 0.8 }),
    goal: 'Fly low for 3 km in one flight',
    at: s => [Math.min(3, s.low / 1000), 3, 'km'],
  },
  {
    id: 'contour',
    name: 'Contour',
    say: 'A walking map. Every fifth line is a hundred metres.',
    look: look(3, '3b3c3d efe9d6 a2683c ffffff', 'efe9d6 a2683c a8dcff', { kind: 3, shine: '9cc6dc', pack: '4a3b30' }),
    goal: 'Finish four different places',
    at: s => [Math.min(4, Object.keys(s.done).length), 4],
  },
  {
    id: 'raptor',
    name: 'Raptor',
    say: 'Row upon row of feathers, darker toward the tips.',
    look: look(4, '2b221b 8a6240 54371f e6d8bd', '6f4d30 e6d8bd ffb648', { kind: 3, pack: '332a22', body: 0.45 }),
    goal: 'Be down before Juno at three places',
    at: s => [Math.min(3, Object.keys(s.beat).length), 3],
  },
  {
    id: 'glacier',
    name: 'Glacier',
    say: 'Blue ice with the light still in it.',
    look: look(5, '1d3040 a9d3e2 5fa3c4 f2fbff', 'e8f5fa 5fa3c4 9be4ff', { shine: '1c5f86', thin: 1.7, pack: '24394a', kind: 3 }),
    goal: 'Finish the Matterhorn or Mount Everest',
    at: s => [s.done.matterhorn || s.done.everest ? 1 : 0, 1],
  },
  {
    id: 'firefly',
    name: 'Firefly',
    say: 'Black cloth, and seams that glow on their own.',
    look: look(6, '0d0e11 14161b 1d2129 7fae96', '14161b 1d2129 9affd8', { shine: '5dffb8', glow: 1, kind: 4, pack: '101216' }),
    goal: 'Reach ×6 close to the ground',
    at: s => [Math.min(6, s.x), 6],
  },
  {
    id: 'seventies',
    name: 'Seventy-Six',
    say: 'Stripes in brown and mustard, as on the camper van.',
    look: look(7, '3a2419 d99a2b b4522a f0e3c2', 'f0e3c2 b4522a ffd27a', { kind: 2, pack: '4a2f20' }),
    goal: 'Bring ten flights to the finish',
    at: s => [Math.min(10, s.flights), 10],
  },
  {
    id: 'shard',
    name: 'Shard',
    say: 'Four colours, cut into triangles.',
    look: look(8, '1f1b2e 7a3fa6 2e6fc4 e8559b', 'f1edf7 7a3fa6 ff9be0', { kind: 3, pack: '272238' }),
    goal: 'Pull the parachute yourself below 80 m',
    at: s => [s.pull <= 80 ? 1 : 0, 1],
  },
  {
    id: 'lava',
    name: 'Lava',
    say: 'A black crust, and it is still hot underneath.',
    look: look(9, '141210 2a2522 1a1715 ff9a3c', '1c1917 c23a12 ff7a3a', {
      shine: 'ff5a14',
      glow: 1.1,
      kind: 3,
      pack: '1b1816',
      body: 0.8,
    }),
    goal: 'Finish Mauna Kea',
    at: s => [s.done.maunakea ? 1 : 0, 1],
  },
  {
    id: 'gossamer',
    name: 'Gossamer',
    say: 'So light that the ribs show against the sun.',
    look: look(10, '8c949c f1f3f2 e88f6a 6fb7c4', 'ffffff e88f6a bfeaff', { thin: 3, pack: '7d858c', kind: 1 }),
    goal: 'Finish without a scratch, but pass closer than 3 m',
    at: s => [s.clean ? 1 : 0, 1],
  },
  {
    id: 'aurum',
    name: 'Aurum',
    say: 'Gold. There is nobody left to be faster than.',
    look: look(11, '2a2118 e0b04a b7812c fff0c4', 'e0b04a 2a2118 ffd76a', { metal: 1, thin: 0.2, kind: 1, pack: '2e251b' }),
    goal: 'Be down before Juno at all nine places',
    at: s => [Object.keys(s.beat).length, COURSES.length],
  },
  {
    id: 'kestrel',
    name: 'Kestrel',
    say: 'A carbon wing on struts under the chest. It carries far and turns in wide curves.',
    special: 1,
    parts: ['foil'],
    look: look(12, '23262b e6ea3a 3b4048 f4f4ee', '23262b e6ea3a e6ff8a', { kind: 0, pack: '1b1d21', carbon: 'e6ea3a' }),
    bars: [9, 6, 3, 5],
    fly: { lift: 1.05, drag: 0.85, turn: 0.9, lean: 0.88, stone: 1.15 },
    goal: 'Be down before Juno at Lauterbrunnen and at the Eiger',
    at: s => [(s.beat.lauterbrunnen ? 1 : 0) + (s.beat.eiger ? 1 : 0), 2],
  },
  {
    id: 'swift',
    name: 'Swift',
    say: 'Small carbon fins on arms and ankles. It turns where others go straight on.',
    special: 1,
    parts: ['fins'],
    look: look(13, '1b2430 e8edf0 1f7fd1 e0452f', 'e8edf0 1f7fd1 8fd0ff', { kind: 0, pack: '1b2430', carbon: 'e0452f' }),
    bars: [5, 5, 9, 4],
    fly: { lift: 1, drag: 1.01, turn: 1.3, lean: 1.45, stone: 1 },
    goal: 'Fly through an arch in the Red Rift',
    at: s => [s.arch ? 1 : 0, 1],
  },
  {
    id: 'dart',
    name: 'Dart',
    say: 'Hardly any wing, and a tail behind the helmet. It falls fast and keeps its speed.',
    special: 1,
    parts: ['tail'],
    look: look(13, '17181b d3342b f3f1ea f3f1ea', 'd3342b f3f1ea ffb0a0', {
      kind: 1,
      arms: -0.62,
      pack: '17181b',
      carbon: 'd3342b',
    }),
    bars: [5, 9, 5, 3],
    fly: { lift: 0.88, drag: 0.84, turn: 1.02, lean: 1.15, stone: 0.82 },
    goal: 'Reach 260 km/h',
    at: s => [Math.min(260, Math.floor(s.v)), 260, 'km/h'],
  },
  {
    id: 'cloud',
    name: 'Cloud',
    say: 'The largest wing there is, soft and slow. It forgives a lot.',
    special: 1,
    look: look(10, '5f6f86 e9f0f7 7fa9d6 f7c9b0', 'ffffff 7fa9d6 cfe6ff', {
      kind: 1,
      arms: 0.3,
      legs: 0.13,
      thin: 2,
      pack: '55647a',
    }),
    bars: [6, 3, 6, 9],
    fly: { lift: 1.34, drag: 1.28, turn: 1.1, lean: 0.95, stone: 1.1 },
    goal: 'Land softly three times: brake just above the ground',
    at: s => [Math.min(3, s.soft), 3],
  },
];
export const JUNO = look(0, '20303c 2f8a92 1d3a5e dbe2e0', '20303c 2f8a92 a6e2ff');
export const suit = id => SUITS.find(s => s.id === id) || SUITS[0],
  bars = s => s.bars || PLAIN;
// a small picture of it from above, in its colours: [outline, colour], 34 wide and 21 high around the middle
export const shapes = s => {
  const l = s.look,
    css = i => `rgb(${[0, 1, 2].map(k => Math.round(Math.min(1, l[i * 4 + k]) ** (1 / 2.2) * 255))})`;
  return [
    ...(s.parts?.includes('foil') ? [['M-17-1L0-4L17-1L17 1L0-1L-17 1Z', css(9)]] : []),
    ['M0-7L12-3L14-1L5 9L-5 9L-14-1L-12-3Z', css(1)],
    ['M12-3L14-1L5 9L4 6ZM-12-3L-14-1L-5 9L-4 6Z', css(2)],
    ['M-2.4-7L2.4-7L2.6 0L4.4 6L-4.4 6L-2.6 0Z', css(0)],
    ['M-2-8a2 2 0 1 0 4 0a2 2 0 1 0-4 0', css(4)],
  ];
};
// ---------- what has been done so far. broken or missing notes count as nothing, and what the old records can tell is taken from
// them
const num = (v, d = 0) => (Number.isFinite(v) ? v : d),
  map = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const flownAt = () => {
  const o = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i),
        n = /^thin-air-([a-z]+)(?:[_@].*)?$/.exec(k)?.[1];
      if (n && COURSES.some(c => c.name === n) && num(map(best(k.slice(9))).t) > 0) o[n] = 1;
    }
  } catch {}
  return o;
};
export const progress = () => {
  const q = map(best('progress')),
    old = flownAt(),
    s = {
      done: {},
      beat: {},
      won: Array.isArray(q.won) ? q.won.filter(i => SUITS.some(s => s.id === i)) : [],
      flights: num(q.flights),
      low: num(q.low),
      x: num(q.x, 1),
      v: num(q.v),
      pull: num(q.pull, 999),
      soft: num(q.soft),
      arch: num(q.arch),
      clean: num(q.clean),
    };
  for (const { name: n } of COURSES) {
    if (map(q.done)[n] || map(q.beat)[n] || old[n]) s.done[n] = 1;
    if (map(q.beat)[n]) s.beat[n] = 1;
  }
  s.flights = Math.max(s.flights, Object.keys(s.done).length);
  return s;
};
// won once is won for good, even if a goal should be changed one day
export const mine = (s, p = progress()) => {
  if (!s.goal || p.won.includes(s.id)) return true;
  const [a, b] = s.at(p);
  return a >= b;
};
// the demo: every suit can be worn, and nothing counts. it lasts as long as the page stays open in this tab, or begins with ?demo
// in the address
const tab = (k, v) => {
  try {
    if (v === undefined) return sessionStorage.getItem('thin-air-' + k);
    v === null ? sessionStorage.removeItem('thin-air-' + k) : sessionStorage.setItem('thin-air-' + k, v);
  } catch {}
  return null;
};
if (new URLSearchParams(globalThis.location?.search || '').has('demo') && tab('demo') !== '0') tab('demo', '1');
export const demo = () => tab('demo') === '1',
  setDemo = x => tab('demo', x ? '1' : '0');
export const free = (s, p) => demo() || mine(s, p);
// how far a goal is, 0..1, and in words: "2 of 4"
export const share = (s, p = progress()) => {
    const [a, b] = s.at(p);
    return Math.max(0, Math.min(1, a / b));
  },
  soFar = (s, p = progress()) => {
    const [a, b, u] = s.at(p),
      n = v => (Number.isInteger(v) ? v : v.toFixed(1));
    return b === 1 ? '' : `${n(a)} of ${b}${u ? ' ' + u : ''}`;
  };
// the goal and how far it is, in one sentence or two
export const goal = (s, p = progress()) => {
  const n = soFar(s, p);
  return n ? `${s.goal}. So far ${n}` : s.goal;
};
export const chosen = () => {
    const s = suit((demo() && tab('suit')) || best('suit'));
    return free(s) ? s : SUITS[0];
  },
  choose = s => (demo() ? tab('suit', s.id) : keep('suit', s.id));
// ---------- during the flight: the numbers the goals ask for
export const blank = () => ({ v: 0, x: 1, sink: 9 });
export const watch = r => {
  const o = r.seen,
    v = r.me.speed;
  if (r.phase === 'fly' && r.t > 2) {
    o.v = Math.max(o.v, v * 3.6);
    o.x = Math.max(o.x, r.x);
  } else if (r.phase === 'canopy') {
    if (r.touch && !o.down) {
      o.down = 1;
      o.sink = r.touch.sink;
      if (/stand|run/.test(r.touch.how) && !r.demo) {
        const p = progress();
        p.soft++;
        keep('progress', p);
      }
    }
  }
};
// after it: write down what counts, and tell which suits are new. in the demo nothing counts
export const news = (r, land) => {
  if (r.demo) return [['Demo', 'this flight does not count']];
  const p = progress(),
    c = land.c.name,
    o = r.seen;
  p.v = Math.max(p.v, o.v);
  p.x = Math.max(p.x, o.x);
  p.low = Math.max(p.low, num(r.skimmed));
  p.arch = Math.max(p.arch, num(r.archN));
  if (r.phase !== 'crash' && r.done !== null) {
    p.flights++;
    p.done[c] = 1;
    if (r.mateDone === null || r.done < r.mateDone) p.beat[c] = 1;
    if (r.byHand) p.pull = Math.min(p.pull, num(r.pullAt, 999));
    if (!r.hits && r.closest < 3) p.clean++;
  }
  const now = SUITS.filter(s => s.goal && mine(s, p)),
    fresh = now.filter(s => !p.won.includes(s.id));
  p.won = now.map(s => s.id);
  keep('progress', p);
  return fresh.length
    ? [[fresh[0].name, fresh.length > 1 ? `and ${fresh.length - 1} more: new suits for you` : 'a new suit for you', true]]
    : [];
};
// a special suit has records of its own, so that times can be compared
export const tag = r => (r.suit?.special ? '@' + r.suit.id : '');
