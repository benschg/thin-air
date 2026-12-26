// What the natural arches look like, for build/arch.mjs. Own space: x across the line, y up from the line, z along it, metres.
// box: the space each one fills. thick: half as deep as the wall is there. top: its upper edge. hole: below 0 where it is open.
// bend: how the wall winds. scars: hollows where rock has come off, p r: middle and size, top: a hard bed they end at.
// joints: cracks, set by set: which way, how far apart, how deep, how far one block stands out over the next. bed: how thick a
// block is. worn, calm: how smooth ice and rain have made the top, and how smooth the vault is, 0..1. beds: how far hard beds
// stand out: by colour, thick, thin, thinnest. blocks: fallen rock: x, z, how far spread, how many, smallest and largest
import { clamp, mix, sst } from '../src/math.js';
const bow = (P, x) => {
    let i = 1;
    while (i < P.length - 1 && P[i][0] < x) i++;
    const [a, b] = [P[i - 1], P[i]];
    return mix(a[1], b[1], sst(0, 1, clamp((x - a[0]) / (b[0] - a[0]), 0, 1)));
  },
  ring = (x, y, cx, cy, rx, ry) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
export const FORMS = {
  rift: [
    // a natural bridge: the wall of the canyon itself, which the river has cut through
    (gn, smin, smax) => ({
      kind: 1,
      seed: 71,
      box: [
        [-78, -22, -44],
        [78, 100, 44],
      ],
      round: 9,
      worn: 0.3,
      calm: 0.62,
      lip: 2.2,
      bend: x => 5 * Math.sin(x / 34 + 0.6),
      thick: (x, y) =>
        9.5 + 15 * sst(18, 62, Math.abs(x + 4)) + 6 * sst(26, -8, y) + 2.5 * sst(48, 70, y) * sst(30, 8, Math.abs(x + 12)),
      top: x =>
        bow(
          [
            [-80, 104],
            [-62, 92],
            [-47, 80],
            [-30, 65],
            [-14, 60],
            [4, 62],
            [18, 68],
            [34, 71],
            [50, 82],
            [66, 98],
            [80, 104],
          ],
          x,
        ),
      hole: (x, y) => {
        const X = x - 0.1 * y;
        return smin(ring(X, y, -5, -4, 35, 37), smin(ring(X, y, 15, 2, 26, 22), ring(X, y, -24, 12, 17, 14), 5), 6);
      },
      scars: [
        { p: [8, 27, 21], r: [35, 24, 11], top: 47 },
        { p: [-34, 30, 23], r: [18, 21, 10], top: 45 },
        { p: [-10, 24, -20], r: [30, 20, 10], top: 38 },
        { p: [26, 34, -22], r: [18, 17, 10], top: 46 },
        { p: [40, 48, 27], r: [15, 19, 8] },
        { p: [-44, 60, -27], r: [15, 18, 8] },
        { p: [6, 31, 3], r: [15, 4.5, 8] },
        { p: [16, 26, -4], r: [10, 5, 7] },
      ],
      joints: {
        bed: 7.5,
        gap: 0.5,
        sets: [
          [0.12, 13, 2.2, 1.5],
          [1.45, 8.5, 1.2, 1.1],
        ],
      },
      beds: [1.1, 2.1, 0.75, 0.2],
      pits: 0.8,
      blocks: [],
    }),
    // a slender span standing free at the end of a fin, with a window beside it
    (gn, smin, smax) => ({
      kind: 1,
      seed: 23,
      box: [
        [-96, -60, -36],
        [136, 56, 40],
      ],
      round: 6.5,
      worn: 0.3,
      calm: 0.62,
      lip: 1.8,
      bend: x => 6 * Math.sin(x / 41 - 0.5) + 2,
      thick: (x, y) =>
        5.6 +
        0.07 * Math.abs(x + 14) +
        5.5 * sst(30, 62, x) +
        6.5 * sst(2, -34, y) +
        3 * sst(24, 40, y) * sst(-30, 10, x) * sst(75, 50, x),
      top: x =>
        bow(
          [
            [-98, -46],
            [-80, -28],
            [-70, -12],
            [-60, 9],
            [-50, 25],
            [-36, 33],
            [-16, 35],
            [2, 37],
            [18, 41],
            [34, 44],
            [44, 47],
            [58, 45],
            [72, 39],
            [80, 37],
            [90, 24],
            [102, 18],
            [112, 6],
            [124, -4],
            [138, -14],
          ],
          x,
        ),
      hole: (x, y) => {
        const X = x - 0.13 * (y + 10);
        return Math.min(
          smin(ring(X, y, -7, -18, 30, 40), ring(X, y, 8, -20, 23, 35), 6),
          ring(x - 0.35 * y, y, 63, 5, 7.5, 11.5),
        );
      },
      scars: [
        { p: [26, 8, 13], r: [17, 25, 9], top: 29 },
        { p: [60, 8, 15], r: [17, 19, 8], top: 23 },
        { p: [-24, 14, 9], r: [18, 12, 5.5], top: 22 },
        { p: [4, 16, -9], r: [24, 13, 5.5], top: 25 },
        { p: [66, 9, -14], r: [15, 17, 8], top: 22 },
        { p: [92, 2, 14], r: [13, 15, 7] },
        { p: [-56, -16, 12], r: [12, 16, 6] },
        { p: [2, 21, 3], r: [13, 4, 6] },
      ],
      joints: {
        bed: 6,
        gap: 0.4,
        sets: [
          [0.05, 11, 1.9, 1.3],
          [1.5, 6, 1.0, 0.9],
        ],
      },
      beds: [0.9, 1.7, 0.65, 0.18],
      pits: 0.65,
      blocks: [
        [27, 4, 15, 46, 0.7, 4.6],
        [-33, 2, 12, 26, 0.6, 3.4],
        [63, 14, 11, 22, 0.6, 3.6],
        [62, -13, 10, 18, 0.6, 3],
        [2, -4, 26, 30, 0.4, 1.8],
      ],
    }),
  ],
  fjord: [
    // a dyke of gneiss across the gorge. frost has broken blocks out of it along its cracks, and those above have wedged
    (gn, smin, smax) => ({
      kind: 2,
      seed: 47,
      box: [
        [-78, -22, -40],
        [78, 92, 40],
      ],
      round: 9,
      worn: 0.85,
      calm: 0.2,
      lip: 0.9,
      dip: [0.34, 0.12],
      bend: x => 3.5 * Math.sin(x / 40 + 1.1),
      thick: (x, y) => 8.5 + 11 * sst(16, 60, Math.abs(x - 3)) + 6 * sst(24, -8, y),
      top: x =>
        bow(
          [
            [-80, 98],
            [-64, 78],
            [-48, 66],
            [-36, 53],
            [-20, 47],
            [-2, 45],
            [12, 46],
            [24, 52],
            [40, 63],
            [56, 74],
            [80, 98],
          ],
          x,
        ),
      hole: (x, y) => {
        // straight cracks bound it: roof, two jambs
        const p = (nx, ny, d) => (nx * x + ny * y) / Math.hypot(nx, ny) - d,
          a = Math.max(p(0.22, 1, 24), p(-1, 0.75, 26), p(1, 0.35, 23.5), p(-0.35, 1, 27), p(0.9, 1, 31)),
          b = Math.max(p(-0.5, 1, 26), p(1, 0.45, 17), p(-1, 0.5, 13));
        return smin(a, b, 2);
      },
      scars: [
        { p: [18, 30, 17], r: [16, 13, 9], top: 38 },
        { p: [-26, 26, 18], r: [15, 14, 9] },
        { p: [-10, 26, -15], r: [22, 13, 8], top: 34 },
        { p: [30, 30, -18], r: [14, 15, 8] },
      ],
      joints: {
        bed: 4.6,
        gap: 0.7,
        sets: [
          [0.25, 8.5, 1.9, 1.7, 0.42],
          [1.25, 7, 1.3, 1.5, -0.3],
          [-0.7, 19, 2.4, 1.6, 0.75],
        ],
      },
      beds: [0, 1.3, 0.55, 0.2],
      pits: 0,
      blocks: [],
    }),
  ],
};
