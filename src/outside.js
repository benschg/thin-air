// The country outside the inner square, as a strong computer gets it: a ring of 16 km with a height every 4 m, a wide map of 41
// km with one every 10 m, their photos, and what stands in the ring (build/ring.py). A worker fetches it and makes it ready,
// while the flight may have begun over the simple far map.
import { Land, unpack, lin } from './land.js';
import { SIZE } from './courses.js';
const load = async url => {
  for (let t = 1; ; t++)
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.blob();
    } catch (e) {
      if (t > 2) throw e;
      await new Promise(f => setTimeout(f, 600 * t));
    }
};
const fill = (A, n, [a, b], f) => {
  for (let j = a; j < b; j++) for (let i = a; i < b; i++) A[j * n + i] = f(i, j);
};
// the middle of the ring is not in its file, only something smooth is: the inner square knows it better
export const middle = (L, r) => {
  const [a, b] = r.hole,
    n = b - a,
    M = new Float32Array(n * n),
    s = r.cell / L.cell,
    o = r.off / L.cell;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) M[j * n + i] = lin(L.H, L.N, (i + a) * s + o, (j + a) * s + o);
  return M;
};
const unzip = async b =>
  new Uint8Array(await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
// a photo in strips, for the card would take the whole of it anew with every piece
const picture = async b => {
  const m = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }),
    o = [];
  for (let y = 0; y < m.height; y += 256)
    o.push(await createImageBitmap(m, 0, y, m.width, 256, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));
  m.close();
  return o;
};
// in the worker. inner: what the inner square gives, once it is ready. until then the files are only fetched, for the rest would
// take the computer's time from the start of the flight
export const make = async ({ base, q }, inner, say) => {
  let k = 0;
  const all = ['ring.bin', 'wide.bin', 'wood.bin', 'stand.bin', 'ring.webp', 'wide.webp'],
    B = await Promise.all(
      all.map(n =>
        load(base + n).then(b => {
          say(++k / (all.length + 4));
          return b;
        }),
      ),
    ),
    { mid, sun, lo, hi } = await inner,
    [rb, wb, wood, st] = await Promise.all(B.slice(0, 4).map(unzip)),
    ring = await picture(B[4]),
    wide = await picture(B[5]);
  say(0.8);
  const L = Object.create(Land.prototype),
    r = q.ring,
    w = q.wide,
    m = r.hole[1] - r.hole[0];
  L.out = q;
  L.sun = sun;
  L.FN = w.n;
  L.Fc = w.cell;
  L.R = unpack(rb, r.n, r.near[1], r.near[0]);
  fill(L.R, r.n, r.hole, (i, j) => mid[(j - r.hole[0]) * m + i - r.hole[0]]);
  const s = w.cell / r.cell,
    o = (w.off - r.off) / r.cell;
  L.F = unpack(wb, w.n, w.near[1], w.near[0]);
  fill(L.F, w.n, w.hole, (i, j) => lin(L.R, r.n, i * s + o, j * s + o));
  say(0.88);
  L.Sf = L.shade(L.F, w.n, w.cell, null);
  L.Sr = L.shade(L.R, r.n, r.cell, (x, z) => lin(L.Sf, w.n, (x + r.off - w.off) / w.cell, (z + r.off - w.off) / w.cell));
  L.bounds({ lo, hi });
  L.stand(st, q.stand);
  // what grows there, two maps: how much of it is wood, how much of that bears leaves, or water, or ice
  const M = wood.length,
    g = (L.grows = new Uint8Array(M * 4));
  for (let i = 0, o = 0; i < M; i++, o += 4) {
    const b = wood[i],
      a = b >> 4,
      l = b & 15;
    g[o] = a * 17;
    g[o + 1] = a ? l * 17 : 128;
    g[o + 2] = !a && l === 1 ? 255 : 0;
    g[o + 3] = !a && l === 2 ? 255 : 0;
  }
  const T = [
    ...ring,
    ...wide,
    ...[L.F, L.R, L.Sf, L.Sr, g, ...L.mm.flatMap(m => [m.lo, m.hi]), L.ringSet.o, L.ringSet.at, L.ringSet.ball].map(
      a => a.buffer,
    ),
  ];
  delete L.sun;
  return [{ ...L, pics: { ring, wide } }, T];
};
// starts to fetch at once. land(): the inner square is ready. done: all of it, for join()
export const outside = (c, q) => {
  const w = new Worker(new URL('./outwork.js', import.meta.url), { type: 'module' }),
    o = { ring: q.ring, say: () => {}, stop: () => w.terminate() };
  o.done = new Promise((ok, no) => {
    w.onmessage = ({ data: d }) => {
      if (d.k) return o.say(d.k);
      w.terminate();
      d.bad ? no(new Error(d.bad)) : ok(d.o);
    };
    w.onerror = e => {
      w.terminate();
      no(new Error(e.message || 'The worker did not start.'));
    };
  });
  o.done.catch(() => {});
  w.postMessage({ base: new URL(`assets/${c.name}/`, document.baseURI).href, q });
  o.land = L => {
    const { lo, hi } = L.mm[0],
      m = L.mid || middle(L, q.ring);
    L.mid = null;
    w.postMessage({ inner: { mid: m, sun: L.sun, lo, hi } }, [m.buffer]);
  };
  return o;
};
// the land takes it over. close to the border the ground now lies a little differently, and what stands there with it
export const join = (L, o) => {
  Object.assign(L, o);
  for (const { o: A } of [L.treeSet, L.stoneSet])
    for (let i = 0; i < A.length; i += 8) {
      const x = A[i],
        z = A[i + 2];
      if (Math.min(x, z, SIZE - x, SIZE - z) < 232) A[i + 1] = L.h(x, z) - (A[i + 5] >= 2 ? A[i + 3] * 0.25 : 0.25);
    }
};
