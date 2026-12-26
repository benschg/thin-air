// The pilot's mesh as build/pilot.mjs writes it: points of 32 bytes, the triangles of each level of detail, and at the end how
// many there are. Near ones get every fold, far ones a few thousand triangles.
export const STRIDE = 32;
export const levels = (data, nv) => {
  const d = new DataView(data.buffer, data.byteOffset, data.byteLength),
    e = data.byteLength,
    n = d.getUint32(e - 4, true),
    L = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const c = d.getUint32(e - 4 - 4 * (n - i), true);
    L.push({ n: c, at });
    at += c;
  }
  return {
    v: new Uint8Array(data.buffer, data.byteOffset, nv * STRIDE),
    i: new Uint8Array(data.buffer, data.byteOffset + nv * STRIDE, at * 4),
    L,
  };
};
// which level for somebody whose bones are given relative to the camera
const away = b => Math.hypot(b[0][12], b[0][13], b[0][14]);
// the light file has one level of the pilot, the full one three. after them come the hard parts that only some suits have, near
// and far
const PARTS = ['foil', 'fins', 'tail'],
  body = L => L.length - PARTS.length * 2;
export const level = (L, b, near = 13, far = 50) => {
  const d = away(b);
  return L[Math.min(body(L) - 1, d < near ? 0 : d < far ? 1 : 2)];
};
export const extras = (L, parts, b) => (parts || []).map(n => L[body(L) + PARTS.indexOf(n) * 2 + (away(b) < 13 ? 0 : 1)]);
// the full pilot for a headset that is driven by a computer. the page brings only the light one along
let kept;
export const full = () =>
  (kept ??= (async () => {
    const at = f => new URL('../assets/' + f, import.meta.url),
      r = await fetch(at('pilot.bin'), { cache: 'no-cache' }),
      j = await (await fetch(at('pilot.json'), { cache: 'no-cache' })).json();
    if (!r.ok) throw new Error('pilot.bin');
    return {
      data: new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
      nv: j.nv,
      ni: j.ni,
    };
  })().catch(() => {
    kept = null;
    return null;
  }));
