// Writes what a place is made of to assets/<name>/: near.bin and far.bin (heights), fine.bin (the near ones for computers, a
// point every metre, where there is one), cover.bin, things.bin (trees and stones)
import fs from 'node:fs';
import zlib from 'node:zlib';
import { FINE, FAR } from '../src/courses.js';
import { clamp } from '../src/math.js';
// heights as steps from their neighbours, high and low bytes apart: that packs best
const pack = (H, N, q, low = 0) => {
  const b = new Uint8Array(N * N * 2);
  let p = 0;
  // two bytes hold no more than this. a pit that the rain has dug deeper would come out as a needle, kilometres high
  const Q = (i, j) => clamp(Math.round((H[j * N + i] - low + 500) * q), 0, 65535);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const v = Q(i, j),
        e = i && j ? Q(i - 1, j) + Q(i, j - 1) - Q(i - 1, j - 1) : i ? Q(i - 1, j) : j ? Q(i, j - 1) : 0,
        d = (v - e) & 65535,
        zz = d & 32768 ? ((~d & 65535) << 1) | 1 : d << 1;
      b[p] = zz & 255;
      b[N * N + p] = zz >> 8;
      p++;
    }
  return b;
};
// things: [x, height, z, size, chance 0..1, kind]. kind 0 1: the two kinds of tree of the place, 2 3 4: stones
// near: [what counts as -500 m, steps in a metre]. the made-up lands use 12 steps, a real place as many as its own height leaves
// room for: low sun shows every step
export const grain = (...maps) => {
  let a = 1e9,
    b = -1e9;
  for (const H of maps)
    for (let i = 0; i < H.length; i++) {
      const h = H[i];
      if (h < a) a = h;
      if (h > b) b = h;
    }
  a = Math.floor(a) - 1;
  return [a + 500, Math.min(64, Math.floor(65500 / (b - a + 1)))];
};
export const store = (name, { H, F, cover, things, fine }, [low, q] = [0, 12]) => {
  const dir = new URL(`../assets/${name}/`, import.meta.url);
  fs.mkdirSync(dir, { recursive: true });
  const put = (n, b) => {
    const z = zlib.gzipSync(b, { level: 9 });
    fs.writeFileSync(new URL(n, dir), z);
    return (z.length / 1e6).toFixed(2);
  };
  const T = new Uint8Array(things.length * 8),
    V = new DataView(T.buffer);
  things.forEach((q, i) => {
    V.setUint16(i * 8, q[0] * 10, true);
    V.setUint16(i * 8 + 2, q[2] * 10, true);
    V.setUint8(i * 8 + 4, clamp(q[3] * 60, 1, 255));
    V.setUint8(i * 8 + 5, q[4] * 255);
    V.setUint8(i * 8 + 6, q[5]);
  });
  return [
    put('near.bin', pack(H, FINE, q, low)),
    put('far.bin', pack(F, FAR, 4)),
    put('cover.bin', cover),
    put('things.bin', T),
    ...(fine ? [put('fine.bin', pack(fine, Math.sqrt(fine.length), q, low))] : []),
  ];
};
