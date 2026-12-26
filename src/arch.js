// The natural arches: rock that build/arch.mjs has carved. What the flight feels, what the headset draws and what is seen from
// afar comes with the place (at the end of things.bin), the finest net follows when he is already standing there (arch.bin).
import { clamp } from './math.js';
const MAGIC = 0x48435241,
  // numbers one after the other as steps from the last, low and high bytes apart: that packs best. a step too large goes round the
  // other way, and arrives all the same
  wrap = (A, n, bytes) => {
    const N = A.length,
      s = 32 - bytes * 8,
      o = new Uint8Array(N * bytes);
    for (let k = 0, q = 0; k < n; k++)
      for (let i = k, last = 0; i < N; i += n, q++) {
        const d = ((A[i] - last) << s) >> s,
          z = (d << 1) ^ (d >> 31);
        last = A[i];
        for (let b = 0; b < bytes; b++) o[b * N + q] = z >>> (b * 8);
      }
    return o;
  },
  open = (b, A, n, bytes) => {
    const N = A.length;
    for (let k = 0, q = 0; k < n; k++)
      for (let i = k, last = 0; i < N; i += n, q++) {
        let z = 0;
        for (let c = 0; c < bytes; c++) z |= b[c * N + q] << (c * 8);
        A[i] = last + ((z >>> 1) ^ -(z & 1));
        last = A[i];
      }
    return A;
  },
  STEP = 25 / 127 ** 2;
// a corner is sixteen bytes: place (three numbers of 16 bits, in the box) and how high it is above the ground, -1 to 7 m; which
// way it looks; light: how much sky, sun, light thrown back, and how fresh the break is
export const CORNER = 16;
const join = parts => {
    const o = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let k = 0;
    for (const p of parts) {
      o.set(p, k);
      k += p.length;
    }
    return o;
  },
  pieces = (list, front) => {
    // a list of names and sizes first, then the bytes
    const j = new TextEncoder().encode(JSON.stringify(list.map(q => q.head))),
      n = new Uint8Array(new Uint32Array([j.length]).buffer);
    return join([...(front ? [front] : []), n, j, ...list.flatMap(q => q.bytes)]);
  },
  netOut = (m, [lo, hi]) => {
    const n = m.P.length / 3,
      P = new Uint16Array(n * 4),
      N = new Int8Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        P[i * 4 + k] = Math.round(clamp((m.P[i * 3 + k] - lo[k]) / (hi[k] - lo[k]), 0, 1) * 65535);
        N[i * 3 + k] = Math.round(m.N[i * 3 + k] * 127);
      }
      P[i * 4 + 3] = Math.round(clamp((m.E[i * 2] + 1) / 8, 0, 1) * 65535);
      m.lit[i * 4 + 3] = clamp(m.E[i * 2 + 1], 0, 1) * 255;
    }
    return {
      head: [n, m.I.length],
      bytes: [wrap(P, 4, 2), wrap(N, 3, 1), wrap(m.lit, 4, 1), wrap(m.I, 1, 3)],
    };
  },
  netIn = (b, p, [n, m]) => {
    const v = new ArrayBuffer(n * CORNER),
      P = new Uint16Array(v),
      N = new Int8Array(v),
      L = new Uint8Array(v),
      take = (A, k, bytes) => {
        open(b.subarray(p, p + A.length * bytes), A, k, bytes);
        p += A.length * bytes;
        return A;
      },
      a = take(new Uint16Array(n * 4), 4, 2),
      c = take(new Int8Array(n * 3), 3, 1),
      d = take(new Uint8Array(n * 4), 4, 1),
      i = take(new Uint32Array(m), 1, 3);
    for (let k = 0; k < n; k++) {
      for (let e = 0; e < 4; e++) {
        P[k * 8 + e] = a[k * 4 + e];
        L[k * CORNER + 12 + e] = d[k * 4 + e];
      }
      for (let e = 0; e < 3; e++) N[k * CORNER + 8 + e] = c[k * 3 + e];
    }
    return [{ v: new Uint8Array(v), i }, p];
  };
export const pack = (things, A) => {
  const box = ({ field: { lo, n, c } }) => [lo, lo.map((x, k) => x + (n[k] - 1) * c)],
    list = A.map(a => {
      const f = a.field,
        D = new Int8Array(f.D.length);
      for (let i = 0; i < D.length; i++) D[i] = Math.sign(f.D[i]) * Math.min(127, Math.round(Math.sqrt(Math.abs(f.D[i]) / STEP)));
      const nets = [netOut(a.nets[2], box(a))],
        { m, ...shade } = a.shade;
      return {
        head: { lo: f.lo, n: f.n, c: f.c, shade, nets: nets.map(q => q.head) },
        bytes: [wrap(D, 1, 1), wrap(m, 1, 1), ...nets.flatMap(q => q.bytes)],
      };
    }),
    at = things.length,
    tail = new Uint8Array(new Uint32Array([at, MAGIC]).buffer);
  return { base: join([pieces(list, things), tail]), rest: pieces(A.flatMap(a => [0, 1].map(k => netOut(a.nets[k], box(a))))) };
};
const heads = (b, p) => {
  const n = new DataView(b.buffer, b.byteOffset + p, 4).getUint32(0, true);
  return [JSON.parse(new TextDecoder().decode(b.subarray(p + 4, p + 4 + n))), p + 4 + n];
};
// takes trees and stones apart from the arches
export const split = b => {
  const V = new DataView(b.buffer, b.byteOffset, b.length);
  if (b.length < 8 || V.getUint32(b.length - 4, true) !== MAGIC) return [b, []];
  const at = V.getUint32(b.length - 8, true),
    [H, q] = heads(b, at);
  let p = q;
  return [
    b.subarray(0, at),
    H.map(h => {
      const D = new Int8Array(h.n[0] * h.n[1] * h.n[2]),
        m = new Uint8Array(h.shade.w * h.shade.h);
      open(b.subarray(p, p + D.length), D, 1, 1);
      p += D.length;
      open(b.subarray(p, p + m.length), m, 1, 1);
      p += m.length;
      const nets = h.nets.map(k => {
        const [net, e] = netIn(b, p, k);
        p = e;
        return net;
      });
      return { lo: h.lo, hi: h.lo.map((x, k) => x + (h.n[k] - 1) * h.c), n: h.n, c: h.c, D, shade: { ...h.shade, m }, nets };
    }),
  ];
};
// puts the triangles of a net in order: what lies together is drawn together, which is what the card is quick at, and in pieces
// of PIECE cells, so that those out of sight can be left out. parts: for each its first number, how many, its middle, its reach
const CELLS = 7,
  PIECE = 3;
const tidy = ({ v, i }, { lo, hi }) => {
  const P = new Uint16Array(v.buffer),
    n = i.length / 3,
    size = Math.max(...hi.map((x, k) => x - lo[k])),
    k = hi.map((x, k) => (((x - lo[k]) / size) * 2 ** CELLS) / 65536),
    spread = x => {
      let o = 0;
      for (let b = 0; b < CELLS; b++) o |= ((x >> b) & 1) << (b * 3);
      return o;
    },
    S = Uint32Array.from({ length: 2 ** CELLS }, (_, x) => spread(x)),
    key = new Uint32Array(n),
    from = new Uint32Array(2 ** (CELLS * 3) + 1);
  for (let t = 0; t < n; t++) {
    const o = i[t * 3] * 8;
    key[t] = S[(P[o] * k[0]) | 0] | (S[(P[o + 1] * k[1]) | 0] << 1) | (S[(P[o + 2] * k[2]) | 0] << 2);
    from[key[t] + 1]++;
  }
  for (let q = 1; q < from.length; q++) from[q] += from[q - 1];
  const I = new Uint32Array(i.length),
    W = new Uint32Array(v.length / 4),
    w = new Uint32Array(v.buffer),
    now = new Int32Array(v.length / CORNER).fill(-1),
    at = from.slice();
  for (let t = 0; t < n; t++) {
    const o = at[key[t]]++ * 3;
    for (let q = 0; q < 3; q++) I[o + q] = i[t * 3 + q];
  }
  // the corners in the order in which they are asked for
  let c = 0;
  for (let q = 0; q < I.length; q++) {
    const a = I[q];
    if (now[a] < 0) {
      for (let e = 0; e < 4; e++) W[c * 4 + e] = w[a * 4 + e];
      now[a] = c++;
    }
    I[q] = now[a];
  }
  const parts = [],
    V = new Uint16Array(W.buffer),
    step = 8 ** (CELLS - PIECE);
  for (let q = 0; q + step < from.length; q += step) {
    const a = from[q] * 3,
      b = from[q + step] * 3;
    if (a === b) continue;
    const l = [1e9, 1e9, 1e9],
      h = [-1e9, -1e9, -1e9];
    for (let e = a; e < b; e++)
      for (let d = 0; d < 3; d++) {
        const x = lo[d] + (V[I[e] * 8 + d] / 65535) * (hi[d] - lo[d]);
        l[d] = Math.min(l[d], x);
        h[d] = Math.max(h[d], x);
      }
    parts.push([a, b - a, l.map((x, d) => (x + h[d]) / 2), Math.hypot(...l.map((x, d) => h[d] - x)) / 2]);
  }
  return { v: new Uint8Array(W.buffer), i: I, parts };
};
// the finer nets: for every arch the finest and one between. everything else that is being fetched goes first
export const unpack = async (place, boxes) => {
  const r = await fetch(new URL(`../assets/${place}/arch.bin`, import.meta.url), { priority: 'low', cache: 'no-cache' });
  if (!r.ok) throw new Error(`arch.bin: ${r.status}`);
  const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
    [H, q] = heads(b, 0);
  let p = q;
  const N = H.map((h, k) => {
    const [net, e] = netIn(b, p, h);
    p = e;
    return tidy(net, boxes[k >> 1]);
  });
  return Array.from({ length: N.length / 2 }, (_, i) => N.slice(i * 2, i * 2 + 2));
};
const finest = (place, boxes) =>
  new Promise((ok, no) => {
    const w = new Worker(new URL('./archwork.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data: d }) => {
      w.terminate();
      d.bad ? no(new Error(d.bad)) : ok(d.N);
    };
    w.onerror = e => {
      w.terminate();
      no(new Error(e.message || 'The worker did not start.'));
    };
    w.postMessage([place, boxes]);
  });
// ---------- how far the rock is, in the arch's own space. outside of what is known: at least so far
const dist = (f, x, y, z) => {
  const { lo, hi, n, c, D } = f,
    X = clamp(x, lo[0], hi[0] - 1e-3),
    Y = clamp(y, lo[1], hi[1] - 1e-3),
    Z = clamp(z, lo[2], hi[2] - 1e-3),
    u = (X - lo[0]) / c,
    v = (Y - lo[1]) / c,
    w = (Z - lo[2]) / c,
    i = u | 0,
    j = v | 0,
    k = w | 0,
    p = u - i,
    q = v - j,
    r = w - k,
    o = (k * n[1] + j) * n[0] + i,
    s = n[0],
    t = n[0] * n[1],
    g = o => D[o] * Math.abs(D[o]) * STEP,
    e = o => g(o) * (1 - p) + g(o + 1) * p,
    d = (e(o) * (1 - q) + e(o + s) * q) * (1 - r) + (e(o + t) * (1 - q) + e(o + t + s) * q) * r,
    out = Math.hypot(x - X, y - Y, z - Z);
  return out > 0 ? Math.max(d, 0) * 0.5 + out : d;
};
// for a point of the world: how far it is and which way is out, or nothing if it is not nearer than d
export const archNear = (a, p, d = 1e9) => {
  const c = Math.cos(a.yaw),
    s = Math.sin(a.yaw),
    dx = p[0] - a.p[0],
    dz = p[2] - a.p[2],
    x = dx * c + dz * s,
    y = p[1] - a.p[1],
    z = -dx * s + dz * c,
    f = dist(a.rock, x, y, z);
  if (f >= d) return null;
  const e = 0.6,
    g = [
      dist(a.rock, x + e, y, z) - dist(a.rock, x - e, y, z),
      dist(a.rock, x, y + e, z) - dist(a.rock, x, y - e, z),
      dist(a.rock, x, y, z + e) - dist(a.rock, x, y, z - e),
    ],
    l = Math.hypot(...g) || 1;
  return [f, [(g[0] * c - g[2] * s) / l, g[1] / l, (g[0] * s + g[2] * c) / l]];
};
// is there rock above him? then he is flying through and not over
export const under = (a, p) => {
  const c = Math.cos(a.yaw),
    s = Math.sin(a.yaw),
    dx = p[0] - a.p[0],
    dz = p[2] - a.p[2];
  for (let y = p[1] - a.p[1]; y < a.rock.hi[1]; y += 1.5)
    for (const e of [0, -6, 6]) if (dist(a.rock, dx * c + dz * s, y, -dx * s + dz * c + e) < 0) return true;
  return false;
};
// ---------- for whoever draws them
// what is told about one arch, 48 bytes: its place and its turn, its box: where it begins, how large
export const PUT = 48;
const spot = a => new Float32Array([...a.p, a.yaw, ...a.rock.lo, 0, ...a.rock.hi.map((x, k) => x - a.rock.lo[k]), 0]),
  // a point of its own space in the world, and a fourth number: how far from there it reaches
  out = (a, m, r) => {
    const c = Math.cos(a.yaw),
      s = Math.sin(a.yaw);
    return [a.p[0] + m[0] * c - m[2] * s, a.p[1] + m[1], a.p[2] + m[0] * s + m[2] * c, r];
  };
// the arches of a place as the card has them. mesh: makes buffers of a net, put: of the numbers above. wanted: are the finer
// nets still needed when they come? they take the place of the coarse ones then
export const arches = (world, mesh, put, wanted) => {
  const W = world.arches,
    A = W.map(a => {
      const { lo, hi, nets } = a.rock;
      return {
        nets: [mesh(nets[0])],
        inst: put(spot(a)),
        ball: out(
          a,
          lo.map((x, k) => (x + hi[k]) / 2),
          Math.hypot(...hi.map((x, k) => x - lo[k])) / 2,
        ),
        off: p => archNear(a, p)[0],
      };
    });
  if (wanted && A.length)
    finest(
      world.c.name,
      W.map(({ rock: { lo, hi } }) => ({ lo, hi })),
    )
      .then(N => {
        if (wanted())
          N.forEach((n, i) =>
            A[i].nets.unshift(...n.map(m => ({ ...mesh(m), parts: m.parts.map(([o, n, c, r]) => [o, n, ...out(W[i], c, r)]) }))),
          );
      })
      .catch(e => console.warn(e));
  return A;
};
// what of a net is in sight: [first number, how many] of each stretch. sees: is a ball in the picture?
export const seen = (m, sees) => {
  if (!m.parts) return [[0, m.n]];
  const o = [];
  for (const [a, n, ...b] of m.parts)
    if (sees(...b)) {
      const l = o.at(-1);
      if (l && l[0] + l[1] === a) l[1] += n;
      else o.push([a, n]);
    }
  return o;
};
// which net is drawn for somebody at c. reach: up to how far from the rock, m, the finest and the middle one
export const netOf = (a, c, reach = [140, 900]) => {
  const d = a.off(c),
    n = a.nets.length;
  return a.nets[n < 3 ? 0 : reach.filter(r => d > r).length];
};
