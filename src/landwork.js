// Makes the land ready beside the picture, so that the headset does not freeze meanwhile.
import { Land } from './land.js';
import { Run } from './game.js';
import { Wind } from './wind.js';
import { middle } from './outside.js';
import { fetched } from './fetched.js';
onmessage = async e => {
  try {
    const [c, near, far, cover, things, info, ways = [info], ring] = e.data,
      files = [near, far, cover, things].map((x, i) =>
        typeof x === 'string' ? fetched(x, (...q) => postMessage({ got: [i, ...q] })) : x,
      ),
      L = new Land(c, ...(await Promise.all(files)), info),
      r = Object.create(Run.prototype);
    L.wind = new Wind(L);
    L.flights = ways.map(w => {
      L.take(w);
      const ref = r.fly(L, L.wind);
      return { ref, par: r.par };
    });
    L.take(info);
    Object.assign(L, L.flights[ways.indexOf(info)]);
    if (ring) L.mid = middle(L, ring);
    const o = { ...L },
      T = new Set();
    for (const v of Object.values(o)) if (ArrayBuffer.isView(v)) T.add(v.buffer);
    for (const s of [o.treeSet, o.stoneSet, ...o.mm])
      for (const v of Object.values(s)) if (ArrayBuffer.isView(v)) T.add(v.buffer);
    for (const v of Object.values(L.wind)) if (ArrayBuffer.isView(v)) T.add(v.buffer);
    postMessage(o, [...T]);
  } catch (x) {
    postMessage({ bad: String(x.stack || x) });
  }
};
