// Turns a real place into a course: node build/place.mjs <place> <work folder> [exit number]. without a number it takes the line
// kept in build/lines/
// further lines of the place (LINES in src/courses.js) are taken from build/lines/<place>_<id>.json: they share the land, so all
// ledges are cut and no tree stands in the way of any of them
// after build/real.py has fetched it and build/line.mjs has found a line, and after build/fine.py where there is one. writes
// assets/<place>/
import fs from 'node:fs';
import { store, grain } from './store.mjs';
import { COURSES, FINE, CELL, SIZE, DS, linesOf } from '../src/courses.js';
import { clamp, rng } from '../src/math.js';
import { carve } from './ledge.mjs';
import { fly, ledge, trial, inWay, file } from './fly.mjs';
const [, , name, work, no] = process.argv,
  W = `${work}/${name}/`,
  c = COURSES.find(q => q.name === name),
  f32 = n => {
    const b = fs.readFileSync(W + n);
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  },
  H = f32('near.f32'),
  F = f32('far.f32'),
  SF = f32('surf.f32'),
  tr = f32('trees.f32'),
  ho = f32('houses.f32'),
  cover = new Uint8Array(fs.readFileSync(W + 'cover.u8')),
  HF = fs.existsSync(W + 'fine.f32') ? f32('fine.f32') : null,
  maps = [[H, FINE, CELL, '']],
  kept = n => new URL(`lines/${n}.json`, import.meta.url),
  ALL = linesOf(c).map((l, i) => ({
    ...l,
    J: JSON.parse(fs.readFileSync(i ? kept(`${name}_${l.id}`) : no ? `${W}line${no}.json` : kept(name))),
  }));
// the ground twice: a point every 3 m, and every metre for computers. whatever is done to the one is done to the other
if (HF) {
  const N = Math.sqrt(HF.length);
  maps.push([HF, N, SIZE / N, ' (fine)']);
}
// ---------- a lake: the survey only knows its surface. give it a bed that falls away from the shore, and keep all other low
// ground above the water
if (c.lake) {
  const [x0, z0, x1, z1] = c.lake,
    bed = (M, N, cell, off, lvl) => {
      const D = new Float32Array(N * N),
        W = c.water;
      for (let j = 0, o = 0; j < N; j++)
        for (let i = 0; i < N; i++, o++) {
          const x = off + i * cell,
            z = off + j * cell,
            wet = M[o] < lvl && x > x0 && x < x1 && z > z0 && z < z1;
          D[o] = wet ? 1e4 : 0;
          if (!wet && M[o] < W + 0.8) M[o] = W + 0.8;
        }
      const go = (a, b, d) => {
        for (let j = a; j !== b; j += d)
          for (let i = a; i !== b; i += d) {
            const o = j * N + i;
            if (!D[o]) continue;
            let m = D[o];
            if (i - d >= 0 && i - d < N) m = Math.min(m, D[o - d] + 1);
            if (j - d >= 0 && j - d < N) {
              m = Math.min(m, D[o - d * N] + 1);
              if (i - d >= 0 && i - d < N) m = Math.min(m, D[o - d * N - d] + 1.41);
              if (i + d >= 0 && i + d < N) m = Math.min(m, D[o - d * N + d] + 1.41);
            }
            D[o] = m;
          }
      };
      go(0, N, 1);
      go(N - 1, -1, -1);
      let n = 0;
      for (let o = 0; o < N * N; o++)
        if (D[o]) {
          n++;
          M[o] = W - 0.6 - Math.min(60, D[o] * cell * 0.33);
        }
      return n;
    };
  console.log(
    `  lake: ${maps.map(([M, N, cell]) => bed(M, N, cell, 0, c.water - 0.1)).join(' + ')} near and ${bed(F, 2048, 20, (SIZE - 2048 * 20) / 2, c.water + 3)} far points under water`,
  );
}
const lin =
    (H, N = FINE, cell = CELL) =>
    (x, z) => {
      x = clamp(x / cell, 0, N - 1.01);
      z = clamp(z / cell, 0, N - 1.01);
      const i = x | 0,
        j = z | 0,
        u = x - i,
        v = z - j,
        o = j * N + i;
      return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + N] * (1 - u) + H[o + N + 1] * u) * v;
    },
  at = lin(H),
  top = lin(SF);
// space sees no cliffs: the one to jump from is cut into the slope, as build/line.mjs did when it looked for the way
if (name === 'everest')
  for (const { J } of ALL) {
    const [x, y, z] = J.start;
    carve(H, x, y - 3.2, z, J.heading);
    carve(SF, x, y - 3.2, z, J.heading);
  }
for (const l of ALL) Object.assign(l, fly(l.J, top, at));
if (!c.air) for (const l of ALL) for (const [M, N, cell] of maps) ledge(l, M, N, cell);
for (const l of ALL) {
  const { L, fin } = l;
  for (const [M, N, cell, which] of maps) trial(name + (l.id ? ' ' + l.id : '') + which, l, lin(M, N, cell));
  // ---------- how much of it lies in the sun
  {
    const a = c.sun.az / 57.2958,
      e = c.sun.el / 57.2958,
      S = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)],
      FO = (SIZE - 2048 * 20) / 2,
      far = (x, z) => F[clamp(Math.round((z - FO) / 20), 0, 2047) * 2048 + clamp(Math.round((x - FO) / 20), 0, 2047)];
    let lit = 0,
      m = 0;
    for (let i = 10; i < fin; i += 5) {
      const p = L[i],
        y0 = at(p[0], p[2]) + 3;
      let k = 1;
      for (let t = 8; t < 14000; t *= 1.05) {
        const x = p[0] + S[0] * t,
          z = p[2] + S[2] * t;
        if ((x > 0 && z > 0 && x < SIZE && z < SIZE ? at(x, z) : far(x, z)) > y0 + S[1] * t) {
          k = 0;
          break;
        }
      }
      lit += k;
      m++;
    }
    console.log(`  ground below the line in the sun: ${((lit / m) * 100).toFixed(0)}%`);
  }
}
// ---------- trees where the survey saw them, except those that reach into the line. stones along the line
const R = rng(c.seed * 7),
  T = [],
  way = inWay(ALL);
let cut = 0;
for (let i = 0; i < tr.length; i += 4) {
  const x = tr[i],
    z = tr[i + 1],
    h = at(x, z),
    tall = tr[i + 2];
  if (h < c.water + 0.5) continue;
  if (way.tree(x, h, z, tall)) {
    cut++;
    continue;
  }
  T.push([x, h, z, tall / 17, R(), tr[i + 3] ? 1 : 0]);
}
const rock = [];
for (const { L, path, fin, id } of ALL)
  for (let k = 0; k < (id ? 2600 : 5200); k++) {
    const i = 40 + Math.floor(R() * (fin - 40)),
      a = (R() + R() - 1) * 170,
      p = L[i],
      g = path.dir(i * DS),
      x = p[0] - g[2] * a,
      z = p[2] + g[0] * a;
    if (x < 40 || z < 40 || x > SIZE - 40 || z > SIZE - 40) continue;
    const h = at(x, z),
      e = 3,
      sl = Math.hypot(at(x + e, z) - at(x - e, z), at(x, z + e) - at(x, z - e)) / (2 * e),
      v = cover[((z / 6) | 0) * 1024 + ((x / 6) | 0)] / 255,
      r = R();
    if (sl > 1.3 || h < c.water + 1 || R() < v * 0.86 || top(x, z) - h > 2) continue;
    const s = 0.3 + 1.8 * r ** 3.2;
    if ((h + s * 1.2 > p[1] - 5 && Math.abs(a) < 12) || (ALL.length > 1 && way.stone(x, h, z, s))) continue;
    rock.push([x, h, z, s, R(), 2 + Math.floor(R() * 2.999)]);
  }
const houses = [];
for (let i = 0; i < ho.length; i += 6) {
  const [x, z, l, w, t, a] = ho.slice(i, i + 6);
  if (l > 70 || at(x, z) < c.water + 0.5 || (t > 14 && l * w < 200)) continue;
  /* 14 m tall and no wider than a hut: that is a group of trees */ houses.push(
    +x.toFixed(1),
    +z.toFixed(1),
    +Math.max(5, l).toFixed(1),
    +Math.max(4.5, w).toFixed(1),
    +clamp(t, 3.2, 16).toFixed(1),
    +a.toFixed(2),
  );
}
const RING = new URL(`../assets/${name}/ring.json`, import.meta.url),
  steps = grain(...maps.map(m => m[0])),
  z = store(name, { H, F, cover, things: [...T, ...rock], fine: HF }, steps);
const put = (n, o) => fs.writeFileSync(new URL(`../assets/${name}/${n}.json`, import.meta.url), JSON.stringify(o));
const domes = fs.existsSync(W + 'domes.json') ? JSON.parse(fs.readFileSync(W + 'domes.json')) : [];
const { line, ...own } = file(ALL[0]);
put('path', {
  near: steps,
  ...(HF ? { fine: true } : {}),
  ...(fs.existsSync(RING) ? { ring: JSON.parse(fs.readFileSync(RING)) } : {}),
  ...own,
  houses,
  ...(domes.length ? { domes } : {}),
  line,
});
for (const l of ALL.slice(1)) put('path_' + l.id, file(l));
console.log(
  `${name}: ${ALL.map(l => `${l.id ? l.id + ' ' : ''}${(l.finish / 1000).toFixed(2)} km, down ${(l.L[0][1] - l.L[l.fin][1]) | 0} m`).join(', ')}, ${T.length} trees (${cut} taken out), ${rock.length} stones, ${houses.length / 6} houses, files ${z.join(' + ')} MB`,
);
