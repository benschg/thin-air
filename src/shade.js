// Shade that never changes and is therefore painted only once, while the place is being loaded: that of the clouds on the whole
// country, and that of everything that stands on the inner square, trees above all. So shade reaches as far as one can see
import { SIZE } from './courses.js';
import { ortho, dot, cross, mul, nrm } from './math.js';
export const SKY = 1024; // dots of the picture of the clouds' shade
const TU = globalThis.GPUTextureUsage,
  WIDE = 49152, // m it covers. the country is 41 km wide, the rest is for ground higher or lower than the middle
  TAKE = 0.78, // how much of the sunlight a cloud takes away
  PIECE = 768; // m. the inner square is painted in pieces of this size

// where the picture of the clouds' shade lies: corner x z, size, strength
export const cloudAt = ({ sun, mm }, look) => {
  const [low] = look.sky || [4200],
    top = mm.at(-1),
    k = (low - (top.lo[0] + top.hi[0]) / 2) / sun[1],
    at = q => SIZE / 2 + q * k - WIDE / 2;
  return [at(sun[0]), at(sun[2]), WIDE, TAKE];
};
export class Shade {
  constructor(gpu) {
    this.g = gpu;
    gpu.cloudAt = cloudAt(gpu.L, gpu.look);
    gpu.wide = gpu.room ? 8192 : 4096;
    this.now = [0, 1].map(() => gpu.tex(1, 1, 'r8unorm'));
  }
  // mips: makes the smaller copies of a picture
  paint(mips) {
    const g = this.g,
      { D, P, F, L, fB, bg, shV } = g,
      N = g.wide,
      l = Math.log2(N) + 1,
      u = TU.TEXTURE_BINDING | TU.RENDER_ATTACHMENT,
      sky = g.tex(SKY, SKY, 'r8unorm', { u }),
      all = g.tex(N, N, 'r8unorm', { mips: l, u }),
      to = (e, t, loadOp) =>
        e.beginRenderPass({
          colorAttachments: [{ view: t.createView({ mipLevelCount: 1 }), loadOp, storeOp: 'store', clearValue: [0, 0, 0, 0] }],
        });
    {
      const e = D.createCommandEncoder(),
        k = to(e, sky, 'clear');
      k.setPipeline(P.shadeSky);
      k.setBindGroup(0, bg);
      k.setBindGroup(1, g.lumps);
      k.draw(3);
      k.end();
      D.queue.submit([e.finish()]);
    }
    const n = SIZE / PIECE,
      px = N / n,
      sun = L.sun,
      Z = mul(sun, -1),
      X = nrm(cross(Z, [0, 1, 0])),
      Y = cross(X, Z),
      { at, ball } = L.treeSet,
      cells = L.gn * L.gn,
      keep = F.slice();
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        // how large the piece looks from the sun
        const c = [(i + 0.5) * PIECE, 0, (j + 0.5) * PIECE],
          a = [1e9, 1e9, 1e9],
          b = [-1e9, -1e9, -1e9];
        for (let y = 0; y <= 16; y++)
          for (let x = 0; x <= 16; x++) {
            const p = [(x / 16 - 0.5) * PIECE, 0, (y / 16 - 0.5) * PIECE];
            p[1] = L.h(c[0] + p[0], c[2] + p[2]);
            [X, Y, sun].forEach((d, k) => {
              const v = dot(p, d);
              a[k] = Math.min(a[k], v);
              b[k] = Math.max(b[k], v);
            });
          }
        const m = [0, 1, 2].map(k => (a[k] + b[k]) / 2),
          half = Math.max(b[0] - a[0], b[1] - a[1]) / 2 + 24,
          // from the middle of the piece, where the eye is put, to the middle of what the sun sees
          mid = [0, 1, 2].map(k => X[k] * m[0] + Y[k] * m[1] + sun[k] * m[2]);
        F.set([...c, 0], 96);
        F.set(ortho(mid, sun, half, (b[2] - a[2]) / 2 + 260, (b[2] - a[2]) / 2 + 60), 64);
        F[165] = (0.45 / half) * 0.5;
        D.queue.writeBuffer(fB, 0, F);
        const e = D.createCommandEncoder();
        {
          const k = e.beginRenderPass({
            colorAttachments: [],
            depthStencilAttachment: { view: shV[1], depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
          });
          k.setBindGroup(0, g.sg);
          k.setPipeline(P.boardS1);
          k.setVertexBuffer(0, g.iT);
          let from = -1;
          for (let q = 0; q <= cells; q++) {
            let in_ = false;
            if (q < cells && at[q + 1] > at[q]) {
              const v = [ball[q * 4] - c[0] - mid[0], ball[q * 4 + 1] - mid[1], ball[q * 4 + 2] - c[2] - mid[2]],
                r = ball[q * 4 + 3] + half;
              in_ = Math.abs(dot(v, X)) < r && Math.abs(dot(v, Y)) < r;
            }
            if (in_ && from < 0) from = at[q];
            if (!in_ && from >= 0) {
              k.draw(6, at[q] - from, 0, from);
              from = -1;
            }
          }
          g.stands(k);
          k.end();
        }
        const k = to(e, all, i + j ? 'load' : 'clear');
        k.setViewport(0, 0, N, N, 0, 1);
        k.setScissorRect(i * px, j * px, px, px);
        k.setPipeline(P.shadeAll);
        k.setBindGroup(0, bg);
        k.draw(3);
        k.end();
        D.queue.submit([e.finish()]);
      }
    F.set(keep);
    D.queue.writeBuffer(fB, 0, F);
    mips(all, 1, l, 'r8unorm');
    this.now = [all, sky];
  }
}
