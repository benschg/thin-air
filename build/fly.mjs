// What build/place.mjs (real places) and build/terrain.mjs (imagined ones) share: a line kept in build/lines/ becomes the line of
// the game, and the ledge it starts from is cut
import { Flyer, Path, pilot } from '../src/flight.js';
import { DS } from '../src/courses.js';
import { mix, sst } from '../src/math.js';
// flies it once more, second by second as build/line.mjs flew it, and then straight on into the open. top: height of the ground
// with the trees, at: without them (a line of build/way.mjs comes with the flight itself, not with the hands that flew it). time
// in the file: it ends earlier than the search went
export const fly = (J, top, at) => {
  const f = new Flyer(J.start, J.heading / 57.2958),
    DT = 1 / 20,
    T0 = J.time || J.ctl.length,
    L = [[...f.p, 0]];
  if (J.flight) {
    for (const [x, y, z, t] of J.flight) {
      const p = L.at(-1);
      if (Math.hypot(x - p[0], y - p[1], z - p[2]) >= DS) L.push([x, y, z, (t / T0) * 12]);
    }
    const e = J.end;
    Object.assign(f, { p: [e.x, e.y, e.z], v: [e.vx, e.vy, e.vz], bank: e.bk, q: e.qq, open: 1 });
  }
  for (let k = J.flight ? T0 : 0; k < T0 + 11; k++) {
    const [b, q] = J.ctl?.[k] || [0, 0.24];
    for (let i = 0; i < 20; i++) {
      f.step(DT, b, q, { d: f.p[1] - top(f.p[0], f.p[2]), n: [0, 1, 0] });
      const p = L.at(-1);
      if (Math.hypot(f.p[0] - p[0], f.p[1] - p[1], f.p[2] - p[2]) >= DS) L.push([...f.p, ((k + i / 20) / T0) * 12]);
    }
    if (k > T0 && f.p[1] - at(f.p[0], f.p[2]) < 12) break;
  }
  // equal steps of DS metres, a little smoother than the search left it
  {
    const P = L.map(p => [...p]);
    for (let n = 0; n < 3; n++)
      for (let i = 4; i < P.length - 1; i++) for (const a of [0, 1, 2]) P[i][a] = (P[i - 1][a] + 2 * P[i][a] + P[i + 1][a]) / 4;
    const o = [P[0]];
    let d = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1],
        b = P[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      d += l;
      while (d >= DS) {
        d -= DS;
        const t = 1 - d / l;
        o.push(a.map((x, k) => mix(x, b[k], t)));
      }
    }
    L.length = 0;
    L.push(...o);
  }
  const finish = L.findIndex(p => p[3] >= 11.98) * DS;
  return { J, T0, L, finish, path: new Path(L, DS), fin: finish / DS };
};
// the ledge to jump from is made level, and the rim in front of it cannot catch anybody
export const ledge = ({ L, J }, H, N, cell) => {
  const [x0, y0, z0] = L[0],
    h = J.heading / 57.2958,
    n = Math.ceil(27 / cell);
  for (let j = -n; j <= n; j++)
    for (let i = -n; i <= n; i++) {
      const X = Math.round(x0 / cell) + i,
        Z = Math.round(z0 / cell) + j,
        dx = X * cell - x0,
        dz = Z * cell - z0,
        al = dx * Math.sin(h) - dz * Math.cos(h),
        r = Math.hypot(dx, dz),
        o = Z * N + X;
      if (al < 1.5 && r < 20) H[o] = mix(y0 - 3.2, H[o], sst(5, 20, r));
      else if (al < 26 && r < 27) H[o] = Math.min(H[o], y0 - 3.2 - Math.max(0, al - 1.5) * 2.6);
    }
};
// can it be flown? the way the rival does it, and a little above and beside
export const trial = (who, { path, finish }, at) => {
  for (const [lift, side] of [
    [0.8, 0],
    [4, 0],
    [2, 5],
    [2, -5],
  ]) {
    const a = path.at(0),
      g = new Flyer(a, Math.atan2(path.dir(8)[0], -path.dir(8)[2]));
    let s = 0,
      t = 0,
      lo = 1e9,
      sum = 0,
      n = 0,
      where = 0,
      vm = 0;
    while (s < finish && t < 180) {
      s = path.near(g.p, s).s;
      const [b, q] = pilot(g, path, s, lift, side);
      g.step(1 / 120, b, q);
      t += 1 / 120;
      vm = Math.max(vm, g.speed);
      if (t > 4) {
        const h = g.p[1] - at(g.p[0], g.p[2]);
        sum += Math.min(h, 99);
        n++;
        if (h < lo) {
          lo = h;
          where = s;
        }
      }
    }
    console.log(
      `  ${who} flown with lift ${lift} side ${side}: ${t.toFixed(1)} s, lowest ${lo.toFixed(1)} m at ${where | 0} of ${finish}, mean ${(sum / n).toFixed(0)} m, top speed ${(vm * 3.6).toFixed(0)}`,
    );
  }
};
// does something tall at (x,z) with its foot at y reach into a line? the first room metres right round it stay free, and the more
// the farther up
export const inWay = lines => {
  const near = new Map();
  for (const { L, J, fin } of lines)
    L.forEach((p, i) => {
      const o = { p, room: i < fin ? J.room || 5 : 9 };
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const k = (((p[2] / 48) | 0) + a) * 200 + ((p[0] / 48) | 0) + b;
          (near.get(k) || near.set(k, []).get(k)).push(o);
        }
    });
  const about = (x, z) => near.get(((z / 48) | 0) * 200 + ((x / 48) | 0)) || [];
  return {
    about,
    tree: (x, y, z, tall) =>
      about(x, z).some(({ p, room }) => {
        const d = Math.hypot(p[0] - x, p[2] - z);
        return d < 30 + room && y + tall > p[1] - room + Math.max(0, d - 9 - room * 0.4) * 0.8;
      }),
    stone: (x, y, z, s) => about(x, z).some(({ p }) => y + s * 1.2 > p[1] - 5 && Math.hypot(p[0] - x, p[2] - z) < 12),
  };
};
// what goes to the disk
export const file = ({ L, finish, fin, T0 }) => ({
  ds: DS,
  finish,
  len: (L.length - 1) * DS,
  down: Math.round(L[0][1] - L[fin][1]),
  time: T0,
  line: L.map(p => [+p[0].toFixed(2), +p[1].toFixed(2), +p[2].toFixed(2), +p[3].toFixed(3)]).flat(),
});
