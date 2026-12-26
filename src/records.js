// What stays between two visits: the settings, and for every line the best time, the most points and the medal.
import { COURSES, linesOf } from './courses.js';
const KEY = 'thin-air-',
  RULES = 2; // RULES: by which rules the points of a record were counted (v). 2: with the line and the landing place
export const best = n => {
    try {
      return JSON.parse(localStorage.getItem(KEY + n));
    } catch {
      return null;
    }
  },
  keep = (n, v) => {
    try {
      localStorage.setItem(KEY + n, JSON.stringify(v));
    } catch {}
  };
export const MEDAL = ['', 'Bronze', 'Silver', 'Gold'];
// place: a course or its name. line: a line or its id, '' is the first one of the place
const which = (place, line) => {
    const c = place.name ? place : COURSES.find(c => c.name === place),
      id = line?.name ? line.id : line || '',
      L = linesOf(c);
    return [c, L.find(l => l.id === id) || L[0]];
  },
  key = (c, l) => {
    const id = l.id || l.rec;
    return c.name + (id ? '_' + id : '');
  };
// the record of a line: t seconds, pts points, m medal. all reading and writing of records goes through these two
// suit: '' or the mark of a special suit (tag in suits.js), which has records of its own so that times can be compared. a medal
// is a medal whatever one wears, so those are all kept with the usual record
export const record = (place, line, suit = '') => best(key(...which(place, line)) + suit) || {};
export const flown = (place, line, { t, pts, m = 0 }, suit = '') => {
  const w = which(place, line),
    b = record(...w, suit),
    q = { t: !b.t || t < b.t ? t : b.t, pts: Math.max(b.pts || 0, pts), m: Math.max(b.m || 0, m), v: RULES };
  keep(key(...w) + suit, q);
  if (suit && m) keep(key(...w), { ...record(...w), m: Math.max(medals(...w), m) });
  return q;
};
// has anybody ever come down from here on this computer?
export const flew = () => COURSES.some(c => linesOf(c).some(l => record(c, l).pts || record(c, l).t));
// the medal of a line: 0 none, 1 bronze, 2 silver, 3 gold. whoever came down before there were medals has bronze
export const medals = (place, line) => {
  const b = record(place, line);
  return b.m || (b.t ? 1 : 0);
};
// what each of them takes, and which one a flight has won. mate: when the rival was down, null if later
export const goals = (place, line) => {
  const [c, l] = which(place, line);
  return ['', 'Reach the finish', `Beat ${c.rival}`, `Beat ${c.rival} with ${(l.gold || 4000).toLocaleString('en')} points`];
};
export const earned = (place, line, { done, mate, pts }) =>
  done === null ? 0 : mate !== null && done >= mate ? 1 : pts >= (which(place, line)[1].gold || 4000) ? 3 : 2;
// small coins, one for every number: 0 an empty ring, 1 2 3 bronze, silver, gold
export const coins = (a, say) => {
  const s = document.createElement('span');
  s.className = 'coins';
  s.setAttribute('role', 'img');
  s.setAttribute(
    'aria-label',
    `${say}: ${a
      .map(m => MEDAL[m] || 'none')
      .join(', ')
      .toLowerCase()}`,
  );
  s.title = s.getAttribute('aria-label');
  s.append(
    ...a.map(m => {
      const i = document.createElement('i');
      i.className = 'coin m' + m;
      return i;
    }),
  );
  return s;
};
// Churfirsten had one line, the one under the walls, and its record had no name of its own. now the first line there is another
// one, and much shorter
{
  const o = best('churfirsten');
  if (o) {
    const t = o.t || 0,
      fast = t && t < 72,
      far = !fast || (o.pts || 0) > 5500;
    if (far) {
      const b = best('churfirsten_walls') || {};
      keep('churfirsten_walls', {
        ...b,
        ...(fast ? {} : { t: b.t ? Math.min(b.t, t) : t }),
        pts: Math.max(b.pts || 0, o.pts || 0),
        m: Math.max(b.m || 0, 1),
      });
    }
    if (fast) {
      const b = best('churfirsten_crack') || {};
      keep('churfirsten_crack', { ...b, t: b.t ? Math.min(b.t, t) : t, pts: Math.max(b.pts || 0, far ? 0 : o.pts || 0) });
    }
    try {
      localStorage.removeItem(KEY + 'churfirsten');
    } catch {}
  }
}
// points from before there were points for the line and the landing cannot be compared with those of today: they go, times and
// medals stay
try {
  for (const k of Object.keys(localStorage)) {
    const n = k.slice(KEY.length);
    if (!k.startsWith(KEY) || !COURSES.some(c => n === c.name || n.startsWith(c.name + '_') || n.startsWith(c.name + '@')))
      continue;
    const b = best(n);
    if (b && typeof b === 'object' && !Array.isArray(b) && !(b.v >= RULES)) {
      delete b.pts;
      keep(n, { ...b, v: RULES });
    }
  }
} catch {}
