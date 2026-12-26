// How a flight went, in words. It also remembers the best time, the most points and the medal. flights in demo mode do not count
import { record, flown, earned, medals, goals, MEDAL } from './records.js';
import { tag, news } from './suits.js';
import { tally } from './score.js';
export const result = (r, land) => {
  const c = land.c,
    l = land.info.id,
    suit = tag(r),
    b = record(c, l, suit),
    pts = Math.round(r.pts),
    n = x => x.toLocaleString('en'),
    rows = [];
  let who, by;
  // a crash ends the game: no time, and the points do not count
  if (r.phase === 'crash') {
    const k = r.crash,
      at = k.at ?? r.s;
    who = 'Game over';
    by = `${{ tree: 'Into the trees', water: c.lake ? 'Into the lake' : 'Into the sea', far: 'Off the map', arch: 'Into the arch', dome: 'Into the telescope', house: 'Into a house', snow: 'Into the snow', grass: 'Into the meadow', sand: 'Into the sand' }[k.on || k.k] || 'Into the rock'}, ${r.done !== null ? 'after the finish, of all places' : `${n(Math.max(0, Math.round(land.finish - at)))} m short of the finish`}`;
    rows.push(
      [`${(at / 1000).toFixed(2)} km`, 'flown'],
      [n(pts), 'points, had you landed'],
      b.pts ? [n(b.pts), 'your best with a landing'] : ['none yet', 'best with a landing'],
    );
  } else {
    const m = r.mateDone,
      won = m === null || r.done < m,
      d = m === null ? null : Math.abs(m - r.done),
      nt = !b.t || r.done < b.t,
      np = !b.pts || pts > b.pts;
    who = d !== null && d < 0.05 ? 'Side by side' : won ? 'First down' : `${c.rival} was first`;
    by =
      d === null
        ? `${c.rival} is still up there`
        : d < 0.05
          ? `you and ${c.rival}, to the tenth of a second`
          : `by ${d.toFixed(1)} seconds`;
    rows.push(
      [
        `${r.done.toFixed(1)} s`,
        nt ? (b.t ? `your best, was ${b.t.toFixed(1)}` : 'your first time') : `your best ${b.t.toFixed(1)}`,
        nt,
      ],
      [n(pts), np ? 'points, the most yet' : `points, best ${n(b.pts)}`, np],
    );
    const g = r.demo ? 0 : earned(c, l, { done: r.done, mate: m, pts }),
      had = medals(c, l);
    if (!r.demo) flown(c, l, { t: +r.done.toFixed(2), pts, m: g }, suit);
    if (g)
      rows.push([
        MEDAL[g],
        g === 3
          ? had === 3
            ? 'once more'
            : 'the best there is'
          : had > g
            ? `you have ${MEDAL[had].toLowerCase()} here`
            : `${goals(c, l)
                [g + 1].replace(/^Beat .* with /, '')
                .replace(/^./, x => x.toLowerCase())} for ${MEDAL[g + 1].toLowerCase()}`,
        g > had,
      ]);
  }
  // after a crash: how it went until then. after a landing: what gave points and what cost some
  const crash = r.phase === 'crash';
  if (crash)
    rows.push(
      [`${Math.max(0, r.closest).toFixed(1)} m`, 'closest to the ground'],
      [`${(r.skimmed / 1000).toFixed(1)} km`, 'flown low'],
    );
  rows.push(...news(r, land));
  return { who, by, rows, list: crash ? [] : tally(r) };
};
// he starts again or leaves while he hangs under the canopy: the time stands, but there are no points without a landing, and so
// no gold
export const early = (r, land) => {
  if (!r || r.phase !== 'canopy' || r.touch || r.done === null || r.demo) return;
  const c = land.c,
    l = land.info.id;
  flown(
    c,
    l,
    { t: +r.done.toFixed(2), pts: 0, m: Math.min(2, earned(c, l, { done: r.done, mate: r.mateDone, pts: 0 })) },
    tag(r),
  );
};
