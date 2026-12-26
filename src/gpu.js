// Draws a picture of the world: shade maps, land, trees, pilots, sky, haze, then what a camera adds. WebGPU, no libraries.
import { banks, MOST as BANKS } from './banks.js';
import * as W from './wgsl.js';
import { LAID_AT, WORDS } from './laid.js';
import { FINE, SIZE, FAR, FOFF } from './courses.js';
import * as T from './things.js';
import { LOOK, LAYERS } from './look.js';
import { STRIDE, levels, level, extras } from './pilot.js';
import { SUITS, JUNO } from './suits.js';
import { TREES, house } from './trees.js';
import { stand } from './works.js';
import { air } from './wind.js';
import { join } from './outside.js';
import { Streaks, ROW } from './streaks.js';
import { Shade } from './shade.js';
import { ribbon, HEAD, BACK, MOST } from './way.js';
import { CHUTE, CHUTE_S, chuteMesh, ROOM } from './chute.js';
import { Sea } from './water.js';
import { ARCH, CORNERS } from './archlook.js';
import { arches, netOf, seen } from './arch.js';
import { inView, clamp, mix, sst, viewProj, ortho, halton, mul, mad, sub, add, dot, cross, nrm, rng } from './math.js';
const NEAR = 0.12,
  NOTHING = new Float32Array(4),
  HDR = 'rgba16float',
  BU = globalThis.GPUBufferUsage,
  TU = globalThis.GPUTextureUsage;
// how dense the net of the land is: points along the side of a square, and how far, m, the finest squares reach. from what any
// card can do to a triangle of 3 to 6 dots
export const MESH = [
  [32, 88],
  [32, 124],
  [64, 88],
  [64, 124],
  [64, 176],
  [64, 230],
  [128, 190],
];
// how far off, m, the trees of the ring are still drawn one by one, for each of these
const WOODS = [2500, 3200, 4000, 5500, 7500, 9500, 12000];
export class Gpu {
  static async open(cv, say) {
    if (!isSecureContext) throw new Error('Browsers only allow WebGPU over https here. Start the game with: npm run lan');
    if (!navigator.gpu) throw new Error('This needs a browser with WebGPU, such as a current Chrome or Edge.');
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!ad) throw new Error('No graphics adapter found.');
    const ts = ad.features.has('timestamp-query'),
      f32 = ad.features.has('float32-filterable'),
      D = await ad.requestDevice({
        requiredFeatures: [...(ts ? ['timestamp-query'] : []), ...(f32 ? ['float32-filterable'] : [])],
        requiredLimits: {
          maxSampledTexturesPerShaderStage: Math.min(26, ad.limits.maxSampledTexturesPerShaderStage),
          maxBufferSize: Math.max(268435456, Math.min(1073741824, ad.limits.maxBufferSize)),
        },
      });
    const g = new Gpu();
    Object.assign(g, {
      cv,
      D,
      say,
      ts,
      f32,
      bad: '',
      info: ad.info || {},
      room: D.limits.maxSampledTexturesPerShaderStage >= 26 && D.limits.maxTextureDimension2D >= 8192,
    });
    D.addEventListener('uncapturederror', e => {
      if (g.bad.length < 4000) g.bad += e.error.message + '\n';
      console.error(e.error.message);
      if (g.bad.split('\n').length < 4) say(e.error.message, true);
    });
    D.lost.then(i => {
      if (i.reason !== 'destroyed') say('The connection to the graphics card was lost: ' + i.message, true);
    });
    return g;
  }
  // one place on this card. several can be under way: while one is being built, the player may choose another. drop(): it is not
  // wanted any more. what it has on the card is given back once nothing works on it
  scene() {
    return Object.assign(Object.create(this), { made: [], gone: false });
  }
  async drop() {
    this.gone = true;
    await this.busy?.catch(() => {});
    for (const t of this.made || []) t.destroy();
    this.made = [];
  }
  buf(a, u) {
    const b = this.D.createBuffer({ size: Math.ceil(a.byteLength / 4) * 4, usage: u | BU.COPY_DST, mappedAtCreation: true });
    new Uint8Array(b.getMappedRange()).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    b.unmap();
    this.made?.push(b);
    return b;
  }
  tex(w, h, f, o = {}) {
    const t = this.D.createTexture({
      size: [w, h, o.n || 1],
      format: f,
      mipLevelCount: o.mips || 1,
      usage: o.u ?? TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING,
    });
    this.made?.push(t);
    return t;
  }
  // world: at first only what is known of the place beforehand: c, N, cell, rough, ring, and what is still on its way: go (from
  // when on it is worth the trouble), photo, land. pilot is on its way too. rest: a pause between two pieces of work, so that
  // the page stays smooth meanwhile. it throws once the place is dropped (src/level.js)
  load(...a) {
    return (this.busy = this.load_(...a));
  }
  async load_(world, pilot, img, step, rest) {
    const D = this.D,
      L = (this.L = world),
      c = world.c,
      look = (this.look = LOOK[c.name]);
    const kinds = (c.trees || ['fir', 'shrub']).map(k => TREES[k]);
    this.codes = kinds.map(k => k.code);
    const F = (this.F = new Float32Array(168)),
      fB = (this.fB = D.createBuffer({ size: F.byteLength, usage: BU.UNIFORM | BU.COPY_DST })),
      V = GPUShaderStage.VERTEX,
      FS = GPUShaderStage.FRAGMENT,
      VF = V | FS;
    const N1 = L.N,
      cell = L.cell,
      sharp = (this.sharp = N1 > FINE),
      out = world.ring,
      own = sharp || !!out,
      near_ = W.nearMap(N1, cell, sharp ? String(L.rough) : '1.'),
      mod = (code, label) => {
        if (this.f32) code = W.whole(code);
        code = code.replaceAll('i32(F.misc.y)', String(look.kind));
        if (sharp) code = code.replace(W.NEAR_MAP, near_);
        if (own) code = code.replace(W.ABOVE, W.ABOVE_OWN);
        if (out) code = code.replace(W.OUTER, W.ringMaps(out.ring));
        return D.createShaderModule({ code, label });
      },
      lin = { magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' },
      sL = D.createSampler(lin),
      sW = D.createSampler({ ...lin, addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', maxAnisotropy: 8 }),
      sC = D.createSampler({ magFilter: 'linear', minFilter: 'linear', compare: 'less-equal' });
    // ---------- what is bound, and all the pipelines. first of all, for the card's driver works on them side by side while the
    // pictures are still being unpacked
    const t2 = { visibility: VF, texture: {} },
      ta = { visibility: VF, texture: { viewDimension: '2d-array' } };
    const bgl = (this.bgl = D.createBindGroupLayout({
      entries: (this.kinds = [
        { binding: 0, visibility: VF, buffer: {} },
        { binding: 1, visibility: VF, sampler: {} },
        { binding: 2, visibility: VF, sampler: {} },
        { binding: 3, visibility: VF, sampler: { type: 'comparison' } },
        ...[4, 5, 6, 7, 8, 9, 10, 11, 15, 25, 26, ...(own ? [19] : []), ...(out ? [20, 21, 23, 24] : [])].map(b => ({
          binding: b,
          ...t2,
        })),
        ...[12, 13, 16, 18, ...(out ? [22] : [])].map(b => ({ binding: b, ...ta })),
        { binding: 14, visibility: VF, buffer: { type: 'read-only-storage' } },
        { binding: 17, visibility: VF, texture: { sampleType: 'depth', viewDimension: '2d-array' } },
      ]),
    }));
    const sgl = D.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: VF, buffer: {} },
        { binding: 2, visibility: VF, sampler: {} },
        { binding: 16, ...ta },
      ],
    });
    this.cgl = D.createBindGroupLayout({ entries: [{ binding: 0, visibility: FS, texture: { viewDimension: '3d' } }] });
    this.hgl = D.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: FS, texture: { viewDimension: '3d' } },
        { binding: 1, visibility: FS, buffer: {} },
      ],
    });
    const wgl = D.createBindGroupLayout({ entries: [{ binding: 0, visibility: VF, buffer: { type: 'read-only-storage' } }] });
    const at = (shaderLocation, offset, format) => ({ shaderLocation, offset, format }),
      pl = (...l) => D.createPipelineLayout({ bindGroupLayouts: l }),
      tg = [{ format: HDR }, { format: 'rg16float' }],
      ds = (c = 'greater', w = true) => ({ format: 'depth32float', depthCompare: c, depthWriteEnabled: w }),
      P = (this.P = {}),
      jobs = [],
      mk = (n, l, m, vs, fs, buffers, d, targets = tg, o = {}) =>
        jobs.push(
          D.createRenderPipelineAsync({
            label: n,
            layout: l,
            vertex: { module: m, entryPoint: vs, buffers, ...(o.vc ? { constants: o.vc } : {}) },
            ...(fs ? { fragment: { module: m, entryPoint: fs, targets } } : {}),
            primitive: { topology: 'triangle-list', cullMode: o.cull || 'none' },
            ...(d ? { depthStencil: d } : {}),
          }).then(p => (P[n] = p)),
        );
    const shd = { format: 'depth32float', depthCompare: 'less', depthWriteEnabled: true, depthBias: 2, depthBiasSlopeScale: 1.8 },
      I8 = (l = 3) => ({
        arrayStride: 32,
        stepMode: 'instance',
        attributes: [at(l, 0, 'float32x4'), at(l + 1, 16, 'float32x4')],
      }),
      vT = { arrayStride: 32, attributes: [at(0, 0, 'float32x3'), at(1, 12, 'float32x3'), at(2, 24, 'float32x2')] },
      vR = { arrayStride: 24, attributes: [at(0, 0, 'float32x3'), at(1, 12, 'float32x3')] };
    const mL = mod(W.LAND, 'land'),
      mS = mod(W.SKY, 'sky'),
      mT = mod(W.THINGS, 'things'),
      mP_ = mod(W.PILOT, 'pilot'),
      mF = mod(W.PUFF, 'puff'),
      mH = mod(W.HAZE, 'haze'),
      mG = mod(W.GRASS, 'grass'),
      mU = mod(W.HOUSE, 'house'),
      mO = mod(W.POST, 'post');
    mk(
      'land',
      pl(bgl),
      mL,
      'vs',
      'fs',
      [
        { arrayStride: 8, attributes: [at(0, 0, 'float32x2')] },
        { arrayStride: 16, stepMode: 'instance', attributes: [at(1, 0, 'float32x4')] },
      ],
      ds(),
    );
    mk('sky', pl(bgl, this.cgl), mS, 'vs', 'fs', [], ds('equal', false));
    if (look.deck) mk('deck', pl(bgl), mS, 'vsD', 'fsD', [], ds(), tg, { vc: { DK: look.deck }, fc: { DK: look.deck } });
    mk('tree', pl(bgl), mT, 'vsT', 'fsT', [vT, I8()], ds());
    mk('board', pl(bgl), mT, 'vsB', 'fsB', [I8()], ds());
    mk('shadeAll', pl(bgl), mT, 'vsAll', 'fsAll', [], null, [{ format: 'r8unorm' }]);
    mk('shadeSky', pl(bgl, this.cgl), mS, 'vs', 'fsC', [], null, [{ format: 'r8unorm' }]);
    if (out) mk('ring', pl(bgl), mT, 'vsY', 'fsY', [I8()], ds());
    mk('rock', pl(bgl), mT, 'vsR', 'fsR', [vR, I8()], ds());
    mk('pebble', pl(bgl), mT, 'vsG', 'fsR', [vR], ds());
    mk('grass0', pl(bgl, wgl), mG, 'vs', 'fs', [], ds(), tg, { vc: { GN: 250, GS: 0.27, GK: 0.86, GI: 0 } });
    mk('grass1', pl(bgl, wgl), mG, 'vs', 'fs', [], ds(), tg, { vc: { GN: 200, GS: 0.95, GK: 1.7, GI: 24 } });
    const vH = [{ arrayStride: 28, attributes: [at(0, 0, 'float32x3'), at(1, 12, 'float32x3'), at(2, 24, 'float32')] }, I8()];
    mk('house', pl(bgl), mU, 'vs', 'fs', vH, ds());
    mk('houseS', pl(sgl), mU, 'vsS', null, vH, shd, []);
    mk('houseS1', pl(sgl), mU, 'vsS1', null, vH, shd, []);
    for (const li of [0, 1]) {
      mk('treeS' + li, pl(sgl), mT, 'vsTS', 'fsTS', [vT, I8()], shd, [], { vc: { LI: li } });
      mk('boardS' + li, pl(sgl), mT, 'vsBS', 'fsBS', [I8()], shd, [], { vc: { LI: li } });
      if (!li) mk('rockS0', pl(sgl), mT, 'vsRS', null, [vR, I8()], shd, [], { vc: { LI: 0 } });
    }
    if (c.arches.length) {
      const m = mod(ARCH, 'arch');
      mk('arch', pl(bgl), m, 'vsA', 'fsA', CORNERS, ds());
      for (const li of [0, 1]) mk('archS' + li, pl(sgl), m, 'vsAS', null, CORNERS, shd, [], { vc: { LA: li } });
    }
    const vP = [
        {
          arrayStride: STRIDE,
          attributes: [
            at(0, 0, 'float32x3'),
            at(1, 12, 'snorm16x4'),
            at(2, 20, 'unorm8x4'),
            at(3, 24, 'uint8x4'),
            at(4, 28, 'unorm8x4'),
          ],
        },
      ],
      vC = [{ arrayStride: 32, attributes: [at(0, 0, 'float32x4'), at(1, 16, 'float32x4')] }];
    mk('pilot', pl(bgl, wgl), mP_, 'vs', 'fs', vP, ds());
    for (const li of [0, 2]) mk('pilotS' + li, pl(sgl, wgl), mP_, 'vsS', null, vP, shd, [], { vc: { LI: li } });
    mk('chute', pl(bgl, wgl), mod(CHUTE, 'chute'), 'vs', 'fs', vC, ds());
    mk('chuteS', pl(sgl, wgl), mod(CHUTE_S, 'chute shade'), 'vsS', null, vC, shd, []);
    this.dgl = D.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: FS, texture: { sampleType: 'depth' } },
        { binding: 1, visibility: FS, texture: {} },
      ],
    });
    const over = {
        color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
        alpha: { srcFactor: 'zero', dstFactor: 'one' },
      },
      air = { color: { srcFactor: 'one', dstFactor: 'src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
    mk(
      'puff',
      pl(bgl, this.dgl),
      mF,
      'vs',
      'fs',
      [
        {
          arrayStride: 48,
          stepMode: 'instance',
          attributes: [at(0, 0, 'float32x4'), at(1, 16, 'float32x4'), at(2, 32, 'float32x4')],
        },
      ],
      null,
      [{ format: HDR, blend: over }],
    );
    mk('haze', pl(bgl, this.dgl, this.hgl), mH, 'vs', 'fs', [], null, [{ format: HDR }]);
    mk('hazeUp', pl(bgl, this.dgl), mH, 'vs', 'up', [], null, [{ format: HDR, blend: air }]);
    const shl = D.createBindGroupLayout({ entries: [{ binding: 0, visibility: V, buffer: {} }] });
    mk('shot', pl(sgl, shl), mT, 'vsP', 'fsP', [vT], { format: 'depth32float', depthCompare: 'less', depthWriteEnabled: true }, [
      { format: 'rgba8unorm' },
    ]);
    this.agl = D.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: FS, texture: { sampleType: 'depth' } },
        { binding: 1, visibility: V, buffer: { type: 'read-only-storage' } },
      ],
    });
    mk('airflow', pl(bgl, this.agl), mod(W.AIRFLOW, 'airflow'), 'vs', 'fs', [], null, [{ format: HDR, blend: over }]);
    this.flow = null;
    mk('way', pl(bgl, this.agl), mod(W.WAY, 'way'), 'vs', 'fs', [], null, [{ format: HDR, blend: over }]);
    this.rib = null;
    this.ogl = D.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: VF, buffer: {} },
        { binding: 1, visibility: VF, sampler: {} },
        ...[2, 3, 4].map(b => ({ binding: b, ...t2 })),
        { binding: 5, visibility: VF, texture: { sampleType: 'depth' } },
      ],
    });
    this.sE = D.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.fmt = navigator.gpu.getPreferredCanvasFormat();
    for (const [n, f] of [
      ['taa', HDR],
      ['blur', HDR],
      ['down', HDR],
      ['up', HDR],
      ['meter', HDR],
      ['comp', this.fmt],
    ])
      mk(n, pl(this.ogl), mO, 'vs', n, [], null, [{ format: f }]);
    let lay;
    const laid = new Promise(f => (lay = f)),
      sea = c.water > -1000 ? Sea.make(this, mod, sW, tg, ds, laid) : null,
      built_ = Promise.all(jobs);
    for (const p of [built_, sea]) p?.catch(() => {});
    // ---------- pictures with their smaller copies
    const mM = mod(
        W.OFF +
          `
@group(0) @binding(0) var t:texture_2d<f32>; @group(0) @binding(1) var s:sampler; override K:f32=1.;
struct O{@builtin(position) p:vec4f,@location(0) u:vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->O {
  let q=vec2f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.); return O(vec4f(q,0.,1.),q*vec2f(.5,-.5)+.5);
}
@fragment fn fs(o:O)->@location(0) vec4f{return min(textureSampleLevel(t,s,o.u,0.)*K,vec4f(1.));}`,
        'mips',
      ),
      mP = {};
    const mips = (t, n, l, f, K = 1, from = 0) => {
      const p =
          mP[f + K] ||
          (mP[f + K] = D.createRenderPipeline({
            layout: 'auto',
            vertex: { module: mM },
            fragment: { module: mM, targets: [{ format: f }], constants: { K } },
            primitive: { topology: 'triangle-list' },
          })),
        e = D.createCommandEncoder();
      for (let z = from; z < n; z++)
        for (let i = 1; i < l; i++) {
          const v = m =>
              t.createView({ dimension: '2d', baseMipLevel: m, mipLevelCount: 1, baseArrayLayer: z, arrayLayerCount: 1 }),
            r = e.beginRenderPass({ colorAttachments: [{ view: v(i), loadOp: 'clear', storeOp: 'store' }] });
          r.setPipeline(p);
          r.setBindGroup(
            0,
            D.createBindGroup({
              layout: p.getBindGroupLayout(0),
              entries: [
                { binding: 0, resource: v(i - 1) },
                { binding: 1, resource: sL },
              ],
            }),
          );
          r.draw(3);
          r.end();
        }
      D.queue.submit([e.finish()]);
    };
    const all = TU.TEXTURE_BINDING | TU.COPY_DST | TU.RENDER_ATTACHMENT,
      ground = async (k, f) => {
        const im = await Promise.all(LAYERS[c.name].map(n => img(`tex/${n}_${k}.webp`))),
          t = this.tex(1024, 1024, f, { n: im.length, mips: 11, u: all });
        im.forEach((b, z) => D.queue.copyExternalImageToTexture({ source: b }, { texture: t, origin: [0, 0, z] }, [1024, 1024]));
        mips(t, im.length, 11, f);
        return t;
      };
    const [tD, tDn] = await Promise.all([ground('d', 'rgba8unorm-srgb'), ground('n', 'rgba8unorm')]);
    step('ground');
    // a real place has its photo: 4096 dots over all the land, and as many over the near part of it, or 8192
    const photo = async (b, n) => {
        const m = await createImageBitmap(new Blob([await b]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        if (m.width === n) return m;
        const s = await createImageBitmap(m, {
          resizeWidth: n,
          resizeHeight: n,
          resizeQuality: 'high',
          colorSpaceConversion: 'none',
          premultiplyAlpha: 'none',
        });
        m.close();
        return s;
      },
      PF = 'rgba8unorm-srgb',
      lay_ = async (t, source, z) => {
        for (let y = 0; y < source.height; y += 1024) {
          D.queue.copyExternalImageToTexture({ source, origin: [0, y] }, { texture: t, origin: [0, y, z] }, [source.width, 1024]);
          await rest();
        }
        source.close();
      };
    await world.go;
    await rest();
    // with a ring to come the near one lies by itself, for wide map and ring share a stack
    const pn = sharp ? 8192 : 4096,
      pf = 4096,
      ln = Math.log2,
      tP = c.real ? this.tex(pf, pf, PF, { n: own ? 1 : 2, mips: ln(pf) + 1, u: all }) : this.tex(1, 1, 'rgba8unorm', { n: 2 }),
      tQ = own ? this.tex(pn, pn, PF, { mips: ln(pn) + 1, u: all }) : this.tex(1, 1, 'rgba8unorm');
    if (c.real) {
      const [n, f] = await Promise.all([photo(world.photo.near, pn), photo(world.photo.far, pf)]);
      await lay_(tP, f, 0);
      if (own) {
        await lay_(tQ, n, 0);
        mips(tQ, 1, ln(pn) + 1, PF);
      } else await lay_(tP, n, 1);
      mips(tP, own ? 1 : 2, ln(pf) + 1, PF);
      step('photo');
    }
    world = this.L = await world.land;
    const shade = new Shade(this);
    await rest();
    const tZ = this.tex(256, 256, 'rgba8unorm', { mips: 9, u: all });
    D.queue.writeTexture({ texture: tZ }, soft(256), { bytesPerRow: 1024 }, [256, 256]);
    mips(tZ, 1, 9, 'rgba8unorm');
    const tC = this.tex(1024, 1024, 'rgba8unorm', { u: TU.TEXTURE_BINDING | TU.COPY_DST });
    {
      const M = 1024 * 1024,
        q = new Uint8Array(M * 4),
        n = Math.min(4, (world.cover.length / M) | 0);
      for (let k = 0; k < n; k++) for (let i = 0; i < M; i++) q[i * 4 + k] = world.cover[k * M + i];
      D.queue.writeTexture({ texture: tC }, q, { bytesPerRow: 4096 }, [1024, 1024]);
    }
    // ---------- heights
    const pM = mod(W.PREP, 'prep'),
      cp = (m, e, k) =>
        D.createComputePipeline({ layout: 'auto', compute: { module: m, entryPoint: e, ...(k ? { constants: k } : {}) } }),
      kP = cp(pM, 'pack'),
      kH = cp(pM, 'half'),
      kH2 = cp(pM, 'half2');
    const run = (p, r, w, h) => {
        const e = D.createCommandEncoder(),
          k = e.beginComputePass();
        k.setPipeline(p);
        k.setBindGroup(
          0,
          D.createBindGroup({
            layout: p.getBindGroupLayout(0),
            entries: r.map(([binding, resource]) => ({ binding, resource })),
          }),
        );
        k.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8));
        k.end();
        D.queue.submit([e.finish()]);
      },
      lv = (t, i) => t.createView({ baseMipLevel: i, mipLevelCount: 1 }),
      SB = TU.STORAGE_BINDING | TU.TEXTURE_BINDING;
    const strips = async (t, a, N, z) => {
        for (let y = 0; y < N; y += 256) {
          D.queue.writeTexture(
            { texture: t, origin: [0, y, z] },
            a.subarray((y * a.length) / N, ((y + 256) * a.length) / N),
            { bytesPerRow: N * 4 },
            [N, 256],
          );
          await rest();
        }
      },
      raise = async (H, S, N, cell) => {
        const hi = N > FAR,
          L1 = hi ? 10 : 8,
          up = async a => {
            const t = this.tex(N, N, 'r32float', { u: TU.TEXTURE_BINDING | TU.COPY_DST });
            await strips(t, a, N, 0);
            return t;
          },
          a = await up(H),
          b = await up(S),
          us = hi ? SB | TU.RENDER_ATTACHMENT : SB,
          t = this.tex(N, N, this.f32 ? 'rg32float' : HDR, { mips: L1, u: us }),
          n = this.tex(N, N, HDR, { mips: L1 + 1, u: us });
        run(
          kP,
          [
            [0, a.createView()],
            [1, b.createView()],
            [2, lv(t, 0)],
          ],
          N,
          N,
        );
        await rest();
        for (let i = 1; i < L1; i++)
          run(
            kH,
            [
              [0, lv(t, i - 1)],
              [2, lv(t, i)],
            ],
            N >> i,
            N >> i,
          ); // in strips: one piece of work that takes too long, and the system takes the card away
        const kS = cp(pM, 'slope', { STEP: cell, REACH: hi ? 11 : 9 }),
          tall = hi ? 512 : N;
        for (let y = 0; y < N; y += tall) {
          run(
            kS,
            [
              [0, lv(t, 0)],
              [2, lv(n, 0)],
              [3, { buffer: this.buf(new Uint32Array([0, y, 0, 0]), BU.UNIFORM) }],
            ],
            N,
            tall,
          );
          await rest();
        }
        a.destroy();
        b.destroy();
        await rest();
        for (let i = 1; i <= L1; i++)
          run(
            kH2,
            [
              [0, lv(n, i - 1)],
              [2, lv(n, i)],
            ],
            N >> i,
            N >> i,
          );
        return [t, n];
      };
    const [tH, tN] = await raise(world.H, world.S, N1, cell),
      [tHf, tNf] = await raise(world.F, world.Sf, world.FN, world.Fc);
    step('heights');
    // ---------- air
    const lM = mod(W.LUTS, 'air'),
      tT = this.tex(256, 64, HDR, { u: SB }),
      tM = this.tex(32, 32, HDR, { u: SB }),
      tS = this.tex(256, 160, HDR, { u: SB }),
      amb = D.createBuffer({ size: 128, usage: BU.STORAGE | BU.COPY_SRC }),
      kT = cp(lM, 'trans'),
      kM = cp(lM, 'multi'),
      kV = cp(lM, 'view'),
      kA = cp(lM, 'around'),
      fr = { buffer: fB };
    this.frameNumbers(
      { c: [SIZE / 2, world.path.at(0)[1], SIZE / 2], R: [1, 0, 0], U: [0, 1, 0], F: [0, 0, -1], fov: 70 },
      1 / 60,
      0,
      {},
    );
    D.queue.writeBuffer(fB, 0, F);
    run(
      kT,
      [
        [0, fr],
        [5, tT.createView()],
      ],
      256,
      64,
    );
    run(
      kM,
      [
        [0, fr],
        [1, sL],
        [2, tT.createView()],
        [5, tM.createView()],
      ],
      32,
      32,
    );
    const bgV = D.createBindGroup({
        layout: kV.getBindGroupLayout(0),
        entries: [
          [0, fr],
          [1, sL],
          [2, tT.createView()],
          [3, tM.createView()],
          [5, tS.createView()],
        ].map(([binding, resource]) => ({ binding, resource })),
      }),
      bgA = D.createBindGroup({
        layout: kA.getBindGroupLayout(0),
        entries: [
          [0, fr],
          [1, sL],
          [2, tT.createView()],
          [4, tS.createView()],
          [6, { buffer: amb }],
        ].map(([binding, resource]) => ({ binding, resource })),
      });
    this.air = e => {
      const k = e.beginComputePass();
      k.setPipeline(kV);
      k.setBindGroup(0, bgV);
      k.dispatchWorkgroups(32, 20);
      k.setPipeline(kA);
      k.setBindGroup(0, bgA);
      k.dispatchWorkgroups(1);
      k.end();
    };
    // ---------- what is bound for everything in the open
    const SM = 2048;
    this.tSh = this.tex(SM, SM, 'depth32float', { n: 3 });
    const tW = this.tex(512, 1024, 'rgba8unorm', { n: 12, mips: 8, u: all });
    const arr = t => t.createView({ dimension: '2d-array' }),
      show = X => {
        this.bg = D.createBindGroup({
          layout: bgl,
          entries: (this.parts = [
            [0, fr],
            [1, sL],
            [2, sW],
            [3, sC],
            [4, tH.createView()],
            [5, X.Hf.createView()],
            [6, tN.createView()],
            [7, X.Nf.createView()],
            [8, tC.createView()],
            [9, tT.createView()],
            [10, tM.createView()],
            [11, tS.createView()],
            [12, arr(tD)],
            [13, arr(tDn)],
            [14, { buffer: amb }],
            [15, tZ.createView()],
            [16, arr(tW)],
            [17, arr(this.tSh)],
            ...shade.now.map((t, i) => [25 + i, t.createView()]),
            [18, arr(X.P)],
            ...(own ? [[19, tQ.createView()]] : []),
            ...(out
              ? [
                  [20, X.Hr.createView()],
                  [21, X.Nr.createView()],
                  [22, arr(X.G)],
                  [23, X.Ho.createView()],
                  [24, X.No.createView()],
                ]
              : []),
          ].map(([binding, resource]) => ({ binding, resource }))),
        });
      };
    let now = { Hf: tHf, Nf: tNf, P: tP };
    if (out) for (const k of ['Hr', 'Nr', 'G', 'Ho', 'No']) now[k] = this.tex(1, 1, 'rgba8unorm', { n: k === 'G' ? 2 : 1 });
    show(now);
    lay();
    // the finer country outside has arrived (src/outside.js). the card gets it in small pieces, one with every picture, then the
    // old country passes into it within four seconds: the ground takes its new shape, the photo gets sharper, at last trees and
    // houses grow.
    // if the card has no room for it, everything stays as it is. seen: is somebody watching already? if not, it is simply there
    this.grow = 0;
    this.widen = async (o, seen) => {
      const q = o.out,
        n = q.photo,
        X = {},
        made = [],
        T = (...a) => {
          const t = this.tex(...a);
          made.push(t);
          return t;
        };
      D.pushErrorScope('validation');
      D.pushErrorScope('out-of-memory');
      let bad = '';
      try {
        X.P = T(n, n, PF, { n: 2, mips: ln(n) + 1, u: all });
        for (const [k, z] of [
          ['wide', 0],
          ['ring', 1],
        ]) {
          let y = 0;
          for (const source of o.pics[k]) {
            D.queue.copyExternalImageToTexture({ source }, { texture: X.P, origin: [0, y, z] }, [n, source.height]);
            y += source.height;
            source.close();
            await rest();
          }
        }
        for (const z of [0, 1]) {
          mips(X.P, z + 1, ln(n) + 1, PF, 1, z);
          await rest();
        }
        [X.Hf, X.Nf] = await raise(o.F, o.Sf, q.wide.n, q.wide.cell);
        [X.Hr, X.Nr] = await raise(o.R, o.Sr, q.ring.n, q.ring.cell);
        made.push(X.Hf, X.Nf, X.Hr, X.Nr);
        X.G = T(2048, 2048, 'rgba8unorm', { n: 2, u: TU.TEXTURE_BINDING | TU.COPY_DST });
        for (const z of [0, 1]) await strips(X.G, o.grows.subarray(z << 24, (z + 1) << 24), 2048, z);
      } catch (e) {
        bad = e.message;
      }
      const m = await D.popErrorScope(),
        v = await D.popErrorScope();
      bad ||= (m || v)?.message;
      if (bad) {
        for (const t of made) t.destroy();
        throw new Error(bad);
      }
      delete o.pics;
      delete o.grows;
      delete o.Sf;
      delete o.Sr;
      join(world, o);
      D.queue.writeBuffer(this.iT, 0, world.treeSet.o);
      if (o.ringSet.n) this.iY = this.buf(o.ringSet.o, VB);
      this.dwell();
      const swap = X => {
        const old = Object.values(now).filter(t => !Object.values(X).includes(t));
        now = X;
        show(now);
        D.queue.onSubmittedWorkDone().then(() => old.forEach(t => t.destroy()));
      };
      if (seen()) {
        swap({ ...X, Ho: now.Hf, No: now.Nf });
        this.grow = 1e-3;
        while (this.grow < 1) await rest();
      }
      const one = () => this.tex(1, 1, 'rgba8unorm');
      swap({ ...X, Ho: one(), No: one() });
      this.grow = 1;
    };
    const sg = v =>
      D.createBindGroup({
        layout: sgl,
        entries: [
          { binding: 0, resource: fr },
          { binding: 2, resource: sW },
          { binding: 16, resource: v },
        ],
      });
    this.sg = sg(arr(tW));
    // ---------- a block of lumps for the clouds
    {
      const N = 96,
        t = D.createTexture({
          size: [N, N, N],
          dimension: '3d',
          format: 'rgba8unorm',
          usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING,
        }),
        kL = cp(mod(W.LUMPS, 'lumps'), 'lumps'),
        e = D.createCommandEncoder(),
        k = e.beginComputePass();
      k.setPipeline(kL);
      k.setBindGroup(
        0,
        D.createBindGroup({ layout: kL.getBindGroupLayout(0), entries: [{ binding: 0, resource: t.createView() }] }),
      );
      k.dispatchWorkgroups(N / 4, N / 4, N / 4);
      k.end();
      D.queue.submit([e.finish()]);
      this.lumps = D.createBindGroup({ layout: this.cgl, entries: [{ binding: 0, resource: t.createView() }] });
      this.banks = banks(world, look);
      this.bkA = new Float32Array(4 + BANKS * 8);
      this.bkB = D.createBuffer({ size: this.bkA.byteLength, usage: BU.UNIFORM | BU.COPY_DST });
      this.hg = D.createBindGroup({
        layout: this.hgl,
        entries: [
          { binding: 0, resource: t.createView() },
          { binding: 1, resource: { buffer: this.bkB } },
        ],
      });
    }
    // ---------- shapes
    const VB = BU.VERTEX,
      IB = BU.INDEX,
      mesh = (m, s) => ({ v: this.buf(m.v, VB), i: this.buf(m.i, IB), n: m.i.length, s }),
      tree = [null, null];
    for (const [i, k] of kinds.entries())
      if (world.treeKinds[i]) {
        tree[i] = [];
        for (const f of k.fine || k.mesh) {
          tree[i].push(mesh(f()));
          await rest();
        }
      }
    this.M = {
      tree,
      pebble: mesh(T.stone(2, 2)),
      house: mesh(house()),
      stone: [0, 1, 2].map(s => [mesh(T.stone(s, 0)), mesh(T.stone(s, 1))]),
      arch: arches(
        world,
        mesh,
        a => this.buf(a, VB),
        () => !this.gone && this.L === world,
      ),
      chute: [0, 1, 2].map(l => {
        const m = chuteMesh(l);
        return { ...mesh(m), skin: m.skin, small: m.small };
      }),
    };
    // a square of land, in two densities. small tiles, one after the other, so that the card can use a corner again that it has
    // just worked out
    this.M.grid = {};
    for (const n of [32, 64, 128]) {
      await rest();
      const q = [],
        ix = [],
        T = 4;
      for (let z = 0; z <= n; z++) for (let x = 0; x <= n; x++) q.push(x / n, z / n);
      for (let b = 0; b < n; b += T)
        for (let a = 0; a < n; a += T)
          for (let z = b; z < b + T; z++)
            for (let x = a; x < a + T; x++) {
              const o = z * (n + 1) + x;
              ix.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2);
            }
      for (const f of [i => [i, 0], i => [i, n], i => [0, i], i => [n, i]]) {
        const o = q.length / 2;
        for (let i = 0; i <= n; i++) {
          const [x, z] = f(i),
            a = z * (n + 1) + x,
            b = o + i;
          q.push(x / n + 10, z / n + 10);
          if (i < n) {
            const [u, v] = f(i + 1),
              c = v * (n + 1) + u;
            ix.push(a, b, c, c, b, b + 1);
          }
        }
      }
      this.M.grid[n] = mesh({ v: new Float32Array(q), i: new Uint32Array(ix) });
    }
    this.mesh ??= MESH.length - 1;
    await rest();
    {
      const { data, nv } = await pilot,
        q = levels(data, nv);
      this.M.pilot = { v: this.buf(q.v, VB), i: this.buf(q.i, IB), L: q.L };
    }
    this.iT = this.buf(world.treeSet.o, VB);
    this.iY = null;
    this.dyn = {};
    for (const [k, n] of Object.entries({
      land: 4 * 9000,
      ...Object.fromEntries(
        [0, 1].flatMap(i => [
          ['t0' + i, 8 * 900],
          ['t1' + i, 8 * 4000],
          ['t2' + i, 8 * 12000],
          ['sa' + i, 8 * 6000],
        ]),
      ),
      tb: 8 * 18000,
      sb: 8 * 24000,
      r0: 8 * 2400,
      r1: 8 * 2400,
      rs: 8 * 1600,
      puff: 12 * 1600,
    })) {
      const b = D.createBuffer({ size: n * 4, usage: VB | BU.COPY_DST });
      this.made?.push(b);
      this.dyn[k] = { a: new Float32Array(n), n: 0, b };
    }
    this.dwell = () => {
      this.iH?.destroy();
      this.iH = null;
      const H = [...world.houses, ...(world.ringHouses || [])],
        o = new Float32Array((H.length / 6) * 8);
      for (let i = 0, k = 0; i < H.length; i += 6, k += 8)
        o.set([H[i], world.h(H[i], H[i + 1]), H[i + 1], H[i + 4], H[i + 2], H[i + 3], H[i + 5], (i * 0.61803) % 1], k);
      if (H.length) this.iH = this.buf(o, VB);
      this.nH = world.houses.length / 6;
      this.nHa = H.length / 6;
    };
    this.dwell();
    await rest();
    this.stock = new Map();
    this.ends();
    this.WF = 22 * 16 + 8 + 40;
    this.wA = new Float32Array(this.WF * 2);
    this.wB = D.createBuffer({ size: this.wA.byteLength, usage: BU.STORAGE | BU.COPY_DST });
    this.wg = D.createBindGroup({ layout: wgl, entries: [{ binding: 0, resource: { buffer: this.wB } }] });
    this.cB = D.createBuffer({ size: LAID_AT + WORDS * 4, usage: BU.STORAGE | BU.COPY_DST });
    this.cg = D.createBindGroup({ layout: wgl, entries: [{ binding: 0, resource: { buffer: this.cB } }] });
    await built_;
    this.sea = await sea;
    step('shaders');
    await rest();
    // ---------- a tree has its picture taken
    {
      const w = 512,
        h = 1024,
        lay = (o, n) => tW.createView({ dimension: '2d-array', baseArrayLayer: o, arrayLayerCount: n });
      for (const [i, k] of kinds.entries())
        for (const [j, f] of k.pics.entries()) {
          if (!this.M.tree[i]) continue;
          const to = { texture: tW, origin: [0, 0, i * 2 + j], premultipliedAlpha: true };
          D.queue.copyExternalImageToTexture({ source: f(w, h) }, to, [w, h]);
          await rest();
        }
      mips(tW, 4, 8, 'rgba8unorm', 1.06);
      const p = P.shot,
        z = this.tex(w, h, 'depth32float');
      for (let i = 0; i < 2; i++)
        if (this.M.tree[i])
          for (let l = 0; l < 4; l++) {
            const e = l * 0.4,
              s = Math.sin(e),
              k = Math.cos(e),
              m = new Float32Array([
                1 / 0.3,
                0,
                0,
                0,
                0,
                k / 0.6,
                -s * 0.5,
                0,
                0,
                -s / 0.6,
                -k * 0.5,
                0,
                0,
                (-0.5 * k) / 0.6,
                0.5 + 0.25 * s,
                1,
                1,
                0,
                0,
                0,
                0,
                k,
                s,
                0,
                0,
                -s,
                k,
                0,
                0,
                0,
                0,
                1,
              ]),
              b = this.buf(m, BU.UNIFORM),
              en = D.createCommandEncoder(),
              r = en.beginRenderPass({
                colorAttachments: [
                  {
                    view: tW.createView({
                      dimension: '2d',
                      baseMipLevel: 0,
                      mipLevelCount: 1,
                      baseArrayLayer: 4 + i * 4 + l,
                      arrayLayerCount: 1,
                    }),
                    loadOp: 'clear',
                    storeOp: 'store',
                    clearValue: [0, 0, 0, 0],
                  },
                ],
                depthStencilAttachment: {
                  view: z.createView(),
                  depthClearValue: 1,
                  depthLoadOp: 'clear',
                  depthStoreOp: 'discard',
                },
              }),
              q = this.M.tree[i][1];
            r.setPipeline(p);
            r.setBindGroup(0, sg(lay(i * 2, 2)));
            r.setBindGroup(1, D.createBindGroup({ layout: shl, entries: [{ binding: 0, resource: { buffer: b } }] }));
            r.setVertexBuffer(0, q.v);
            r.setIndexBuffer(q.i, 'uint32');
            r.drawIndexed(q.n);
            r.end();
            D.queue.submit([en.finish()]);
          }
      mips(tW, 12, 8, 'rgba8unorm', 1.07, 4);
    }
    this.shV = [0, 1, 2].map(i => this.tSh.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }));
    this.paint = () => {
      const old = shade.now;
      shade.paint(mips);
      show(now);
      for (const t of old) t.destroy();
    };
    this.paint();
    this.eye = [0, 1].map(() => this.tex(1, 1, HDR, { u: TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING | TU.COPY_SRC }));
    this.none = this.tex(1, 1, HDR);
    this.fr = 0;
    this.flip = 0;
    this.prev = null;
    this.ctx = this.cv.getContext('webgpu');
    this.ctx.configure({ device: D, format: this.fmt, usage: TU.RENDER_ATTACHMENT | TU.COPY_SRC });
    if (this.ts) {
      this.qs = D.createQuerySet({ type: 'timestamp', count: 2 });
      this.qb = D.createBuffer({ size: 16, usage: BU.QUERY_RESOLVE | BU.COPY_SRC });
      this.qr = [0, 1, 2].map(() => ({ b: D.createBuffer({ size: 16, usage: BU.MAP_READ | BU.COPY_DST }), busy: false }));
    }
    this.gpuMs = 0;
    await D.queue.onSubmittedWorkDone();
    return this;
  }
  // what stands at the two ends of the line
  ends() {
    this.built = stand(
      this.L,
      this.stock,
      (m, a) => ({ v: this.buf(m.v, BU.VERTEX), i: this.buf(m.i, BU.INDEX), n: m.i.length, b: this.buf(a, BU.VERTEX) }),
      w => this.D.queue.writeBuffer(w.b, 0, w.a),
    );
  }
  // another line has been taken: all that moves there, and its shade with it
  turned() {
    const where = () => this.built.map(w => [w.name, ...w.a.subarray(0, 3)]).join(),
      was = where();
    this.ends();
    if (where() !== was) this.paint();
  }
  size(cw, ch, rs = 1) {
    const D = this.D,
      w = Math.max(64, Math.round(cw * rs)),
      h = Math.max(64, Math.round(ch * rs));
    if (this.S?.cw === cw && this.S.ch === ch && this.S.w === w) return;
    if (this.S) for (const t of this.S.all) t.destroy();
    this.cv.width = cw;
    this.cv.height = ch;
    const all = [],
      N = (...a) => {
        const t = this.tex(...a);
        all.push(t);
        return t;
      },
      v = t => t.createView();
    const cs = { u: TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING | TU.COPY_SRC },
      col = N(w, h, HDR, cs),
      vl = N(w, h, 'rg16float'),
      dep = N(w, h, 'depth32float', cs),
      his = [N(w, h, HDR), N(w, h, HDR)],
      mb = N(w, h, HDR),
      vol = N(Math.ceil(w / 4), Math.ceil(h / 4), HDR),
      bd = [],
      bu = [];
    for (let i = 1; i <= 7; i++) {
      const a = Math.max(2, w >> i),
        b = Math.max(2, h >> i);
      bd.push(N(a, b, HDR));
      bu.push(N(a, b, HDR));
    }
    const g = (a, b, c) =>
        D.createBindGroup({
          layout: this.ogl,
          entries: [{ buffer: this.fB }, this.sE, v(a), v(b || this.none), v(c || this.none), v(dep)].map(
            (resource, binding) => ({ binding, resource }),
          ),
        }),
      d = t =>
        D.createBindGroup({
          layout: this.dgl,
          entries: [
            { binding: 0, resource: v(dep) },
            { binding: 1, resource: v(t) },
          ],
        });
    this.S = {
      cw,
      ch,
      w,
      h,
      all,
      colT: col,
      depT: dep,
      col: v(col),
      vl: v(vl),
      dep: v(dep),
      his: his.map(v),
      mb: v(mb),
      vol: v(vol),
      bd: bd.map(v),
      bu: bu.map(v),
      eye: this.eye.map(v),
      d0: d(this.none),
      d1: d(vol),
      taa: [0, 1].map(k => g(col, his[1 - k], vl)),
      blur: [0, 1].map(k => g(his[k], null, vl)),
      down: bd.map((_, i) => g(i ? bd[i - 1] : mb)),
      up: bd.map((_, i) => (i < 6 ? g(bd[i], i === 5 ? bd[6] : bu[i + 1]) : null)),
      meter: [0, 1].map(k => g(bd[4], this.eye[1 - k])),
      comp: [0, 1].map(k => g(mb, bu[0], this.eye[k])),
    };
    this.prev = null;
  }
  frameNumbers(cam, dt, time, o) {
    const F = this.F,
      L = this.L,
      S = this.S || { w: 1280, h: 720 },
      put = (i, a) => F.set(a, i),
      fx = 1 / Math.tan((cam.fov * Math.PI) / 360),
      fy = (fx * S.w) / S.h,
      p = this.prev,
      n = this.fr || 0,
      jn = (n % 16) + 1,
      jx = o.still ? 0 : halton(jn, 2) - 0.5,
      jy = o.still ? 0 : halton(jn, 3) - 0.5,
      O = [0, 0, 0];
    this.vpN = viewProj(O, cam.R, cam.U, cam.F, fx, fy, NEAR);
    put(0, viewProj(O, cam.R, cam.U, cam.F, fx, fy, NEAR, (2 * jx) / S.w, (-2 * jy) / S.h));
    put(16, this.vpN);
    put(32, p ? p.vp : this.vpN);
    // shade maps lie on a grid of their own, or their edges would crawl
    const sun = L.sun,
      X = nrm(cross(mul(sun, -1), [0, 1, 0])),
      Y = cross(X, mul(sun, -1)),
      lay = (c, h) => {
        const u = (2 * h) / 2048,
          q = a => {
            const d = dot(c, a);
            return Math.round(d / u) * u - d;
          };
        return add(c, add(mul(X, q(X)), mul(Y, q(Y))));
      },
      rel = (c, h, b, f) => ortho(sub(lay(c, h), cam.c), sun, h, b, f),
      fw = nrm([cam.F[0], cam.F[1] * 0.5, cam.F[2]]);
    this.lights = [
      { c: mad(cam.c, fw, 36), h: 50 },
      { c: mad(cam.c, fw, 250), h: 330 },
    ];
    put(48, rel(this.lights[0].c, 50, 260, 200));
    put(64, rel(this.lights[1].c, 330, 700, 700));
    put(80, ortho(sub(o.me || cam.c, cam.c), sun, 1.75, 3, 3));
    put(96, [...cam.c, time]);
    put(100, [...(p ? sub(cam.c, p.c) : O), p ? dt : -1]);
    const lk = this.look,
      rock = lk.rock || [0.36, 0.355, 0.34, 0.5],
      sky = lk.sky || [4200, 0.4];
    put(104, [...mul(cam.R, 1 / fx), sky[0]]);
    put(108, [...mul(cam.U, 1 / fy), sky[1]]);
    put(112, [...cam.F, lk.grass || 0]);
    put(116, [...sun, lk.around || 0]);
    put(120, [S.w, S.h, 1 / S.w, 1 / S.h]);
    const k = this.look;
    put(124, [n, k.kind, L.c.water, k.snow]);
    put(128, k.fog);
    put(132, [Math.min(3, 1 / 120 / Math.max(dt, 1 / 240)) * (o.blur ?? 1), o.rush || 0, o.veil || 0, k.ev * (o.ev || 1)]);
    put(136, [...k.tint, rock[3]]);
    put(140, [...this.codes, k.autumn || 0, 1]);
    put(144, [jx, jy, ...(o.focus || [0.5, 0.55])]);
    put(148, [rock[0], rock[1], rock[2], o.agl || 0]);
    put(152, [MESH[this.mesh || 0][1], MESH[this.mesh || 0][0], ...(L.spot && !L.raft ? [L.spot[0], L.spot[2]] : [-1e5, -1e5])]);
    if (this.grow > 0 && this.grow < 1) this.grow = Math.min(1, this.grow + dt / 4);
    const g = sst(0, 1, (this.grow || 0) * 1.25);
    put(156, [
      WOODS[this.mesh || 0] ?? 9500,
      ...(this.grow > 0 ? [12 * (1 - g) ** 2, sst(0.6, 1, this.grow), Math.max(g, 0.001)] : [0, 0, 0]),
    ]);
    put(160, this.cloudAt);
    put(164, [SIZE / this.wide, 0, 0, 0]);
    this.half = [1 / fx, 1 / fy];
  }
  // what stands on the inner square besides trees and never moves, for the shadow map in F.lb
  stands(k) {
    const { M, P } = this,
      one = (m, inst, n = 1) => {
        k.setVertexBuffer(0, m.v);
        k.setIndexBuffer(m.i, 'uint32');
        k.setVertexBuffer(1, inst);
        k.drawIndexed(m.n, n);
      };
    k.setPipeline(P.houseS1);
    if (this.nH) one(M.house, this.iH, this.nH);
    for (const w of this.built) one(w, w.b);
    if (M.arch.length) k.setPipeline(P.archS1);
    for (const a of M.arch) one(a.nets.at(-2) || a.nets[0], a.inst);
  }
  // is a ball inside the picture? c relative to the camera
  sees(x, y, z, r) {
    return inView(this.cam, this.half, x, y, z, r);
  }
  // which squares of land, and how fine
  land() {
    const L = this.L,
      c = this.cam.c,
      o = this.dyn.land;
    o.n = 0;
    const R0 = this.R0 || MESH[this.mesh][1],
      deep = this.deep ?? -2,
      top = 10,
      add_ = (x, z, s, l) => {
        if (o.n * 4 < o.a.length) o.a.set([x, z, s, l], o.n++ * 4);
      },
      dist = (x, z, s, l, i, j) => {
        const m = L.mm[l],
          k = j * m.n + i,
          dx = Math.max(x - c[0], 0, c[0] - x - s),
          dz = Math.max(z - c[2], 0, c[2] - z - s),
          dy = Math.max(m.lo[k] - c[1], 0, c[1] - m.hi[k]);
        return Math.hypot(dx, dy, dz);
      },
      seen = (x, z, s, l, i, j) => {
        const m = L.mm[l],
          k = j * m.n + i,
          y0 = m.lo[k] - 4,
          y1 = m.hi[k] + 4;
        return this.sees(x + s / 2 - c[0], (y0 + y1) / 2 - c[1], z + s / 2 - c[2], Math.hypot(s * 0.7072, (y1 - y0) / 2));
      };
    // the squares nearest to the eye are cut twice more
    const fine = (x, z, s, l, i, j) => {
      if (l > deep) {
        const dx = Math.max(x - c[0], 0, c[0] - x - s),
          dz = Math.max(z - c[2], 0, c[2] - z - s),
          k = j * L.mm[0].n + i,
          dy = Math.max(L.mm[0].lo[k] - c[1], 0, c[1] - L.mm[0].hi[k]);
        if (Math.hypot(dx, dy, dz) < R0 * 2 ** (l - 1)) {
          for (let k = 0; k < 4; k++) fine(x + ((k & 1) * s) / 2, z + ((k >> 1) * s) / 2, s / 2, l - 1, i, j);
          return;
        }
      }
      add_(x, z, s, l);
    };
    const go = (i, j, l) => {
      const s = 40 * 2 ** l,
        x = FOFF + i * s,
        z = FOFF + j * s,
        d = dist(x, z, s, l, i, j);
      if (l < top && d > R0 * 2 ** l) return false;
      if (!seen(x, z, s, l, i, j)) return true;
      if (l === 0) {
        for (let k = 0; k < 4; k++) fine(x + ((k & 1) * s) / 2, z + ((k >> 1) * s) / 2, s / 2, 0, i, j);
        return true;
      }
      if (d > R0 * 2 ** (l - 1)) {
        for (let k = 0; k < 4; k++) add_(x + ((k & 1) * s) / 2, z + ((k >> 1) * s) / 2, s / 2, l);
        return true;
      }
      for (let k = 0; k < 4; k++)
        if (!go(i * 2 + (k & 1), j * 2 + (k >> 1), l - 1)) add_(x + ((k & 1) * s) / 2, z + ((k >> 1) * s) / 2, s / 2, l);
      return true;
    };
    go(0, 0, top);
    if (!this.R0) {
      // the nearest first: what they hide need not be worked out
      const Q = Array.from({ length: o.n }, (_, i) => {
        const [x, z, s, l] = o.a.subarray(i * 4, i * 4 + 4);
        return [x, z, s, l, Math.hypot(x + s / 2 - c[0], z + s / 2 - c[2])];
      }).sort((a, b) => a[4] - b[4]);
      Q.forEach((v, i) => {
        for (let k = 0; k < 4; k++) o.a[i * 4 + k] = v[k];
      });
    }
  }
  // trees and stones, sorted by how much of them can be seen
  plants() {
    const d = this.dyn,
      { tb, sb, r0, r1, rs } = d,
      L = this.L,
      c = this.cam.c,
      T_ = L.treeSet,
      R = L.stoneSet,
      put = (d, a, o, f, g) => {
        if ((d.n + 1) * 8 <= d.a.length) {
          const n = d.n * 8;
          for (let k = 0; k < 7; k++) d.a[n + k] = a[o + k];
          if (g) d.a[n + 3] *= g;
          d.a[n + 7] = f || 0;
          d.n++;
        }
      },
      near = [d.t00, d.t01],
      mid = [d.t10, d.t11],
      wide = [d.t20, d.t21],
      sa = [d.sa0, d.sa1];
    for (const k in d) if (k !== 'land' && k !== 'puff') d[k].n = 0;
    this.runs = [];
    // where one shape hands over to the next, and over how many metres. both are drawn there, dot by dot
    const far =
        this.reach ||
        (this.reach =
          L.c.name === 'rift'
            ? [
                [20, 58, 230],
                [20, 58, 230],
              ]
            : [
                [76, 200, 420],
                [70, 180, 400],
              ]),
      W = [9, 18, 30],
      D1 = Math.min(far[0][2], far[1][2]) + 20,
      sun = L.sun,
      X = nrm(cross(mul(sun, -1), [0, 1, 0])),
      Y = cross(X, mul(sun, -1)),
      inL = (q, x, y, z, r) => {
        const v = [x - q.c[0], y - q.c[1], z - q.c[2]];
        return Math.abs(dot(v, X)) < q.h + r && Math.abs(dot(v, Y)) < q.h + r && Math.abs(dot(v, sun)) < 700;
      },
      n = L.gn * L.gn;
    const show = (a, o, g) => {
      const k = a[o + 5] ? 1 : 0,
        e = Math.hypot(a[o] - c[0], a[o + 1] + 8 * a[o + 3] - c[1], a[o + 2] - c[2]),
        D = far[k],
        B = [near[k], mid[k], wide[k], tb];
      for (let i = 0; i < 3; i++) {
        if (e < D[i] - W[i]) return put(B[i], a, o, 0, g);
        if (e < D[i] + W[i]) {
          const t = clamp((e - D[i] + W[i]) / (2 * W[i]), 0.02, 0.98);
          put(B[i], a, o, 1 - t, g);
          return put(B[i + 1], a, o, -t, g);
        }
      }
      put(tb, a, o, 0, g);
    };
    for (let k = 0; k < n; k++) {
      const a = T_.at[k],
        b = T_.at[k + 1];
      if (b > a) {
        const x = T_.ball[k * 4],
          y = T_.ball[k * 4 + 1],
          z = T_.ball[k * 4 + 2],
          r = T_.ball[k * 4 + 3],
          rx = x - c[0],
          ry = y - c[1],
          rz = z - c[2],
          d = Math.hypot(rx, ry, rz),
          vis = this.sees(rx, ry, rz, r);
        if (vis && d - r > D1) {
          const e = d > 2600 ? a + Math.ceil((b - a) * clamp(1.5 - d / 5200, 0.35, 1)) : b,
            q = this.runs.at(-1);
          if (q && q[1] === a) q[1] = e;
          else this.runs.push([a, e]);
        } else if (vis) for (let i = a; i < b; i++) show(T_.o, i * 8);
        const A = inL(this.lights[0], x, y, z, r),
          B_ = inL(this.lights[1], x, y, z, r);
        if (A)
          for (let i = a; i < b; i++) {
            const o = i * 8;
            if (inL(this.lights[0], T_.o[o], T_.o[o + 1] + 8, T_.o[o + 2], 12)) put(sa[T_.o[o + 5] ? 1 : 0], T_.o, o);
          }
        if (B_) for (let i = a; i < b; i++) put(sb, T_.o, i * 8);
      }
      const a2 = R.at[k],
        b2 = R.at[k + 1];
      for (let i = a2; i < b2; i++) {
        const o = i * 8,
          x = R.o[o],
          y = R.o[o + 1],
          z = R.o[o + 2],
          s = R.o[o + 3],
          d = Math.hypot(x - c[0], y - c[1], z - c[2]);
        if (d < 420 * Math.max(0.4, s) && this.sees(x - c[0], y - c[1], z - c[2], s * 1.3))
          put(d < 34 * s + 18 ? r0 : r1, R.o, o);
        if (d < 240 && inL(this.lights[0], x, y, z, s * 1.3)) put(rs, R.o, o);
      }
    }
    // the ring: whole tiles of trees, fewer and fewer of them the farther off they are. next to the inner square they may still
    // come close
    const Rg = L.ringSet;
    this.ringRuns = [];
    this.ringN = 0;
    if (Rg && this.iY) {
      const D2 = WOODS[this.mesh] ?? 9500,
        B = Rg.ball,
        A = Rg.at;
      for (let k = 0; k * 2 < A.length; k++) {
        const rx = B[k * 4] - c[0],
          rz = B[k * 4 + 2] - c[2],
          h = Math.hypot(rx, rz);
        if (h > D2) continue;
        const ry = B[k * 4 + 1] - c[1],
          r = B[k * 4 + 3];
        if (!this.sees(rx, ry, rz, r)) continue;
        const a = A[k * 2],
          b = A[k * 2 + 1],
          d = Math.hypot(h, ry);
        if (d - r < D1) {
          for (let i = a; i < b; i++) show(Rg.o, i * 8, this.F[158]);
          continue;
        }
        const t = h / D2,
          e = t < 0.45 ? b : a + Math.ceil((b - a) * mix(1, 0.3, (t - 0.45) / 0.55)),
          q = this.ringRuns.at(-1);
        this.ringN += e - a;
        if (q && q[1] === a) q[1] = e;
        else this.ringRuns.push([a, e]);
      }
    }
    // stones of one shape lie together, so that each shape is one call
    for (const d of [r0, r1, rs]) {
      const q = [];
      for (let i = 0; i < d.n; i++) q.push(d.a.slice(i * 8, i * 8 + 8));
      q.sort((a, b) => a[5] - b[5]);
      d.by = [0, 0, 0, 0];
      q.forEach((x, i) => {
        d.a.set(x, i * 8);
        d.by[x[5] - 1] = i + 1;
      });
      for (let i = 1; i < 4; i++) d.by[i] = Math.max(d.by[i], d.by[i - 1]);
    }
  }
  // the lines that show how the air moves. drawn when the picture has been steadied and blurred, or they would smear
  // the flight path (way.js). its points are sent once, what changes is a handful of numbers
  way(k, o) {
    const D = this.D,
      S = this.S,
      q = ribbon(this.L),
      t = (this.rib ??= { b: D.createBuffer({ size: (HEAD + BACK + MOST) * 16, usage: BU.STORAGE | BU.COPY_DST }) });
    if (t.q !== q) {
      t.q = q;
      D.queue.writeBuffer(t.b, (HEAD + BACK) * 16, q.o);
    }
    D.queue.writeBuffer(t.b, 0, o);
    if (t.S !== S) {
      t.S = S;
      t.g = D.createBindGroup({
        layout: this.agl,
        entries: [
          { binding: 0, resource: S.dep },
          { binding: 1, resource: { buffer: t.b } },
        ],
      });
    }
    k.setPipeline(this.P.way);
    k.setBindGroup(1, t.g);
    k.draw(6 * (q.n - 1), 1);
    if (o[5] > 0) k.draw(6 * (BACK - 1), 1, 0, 1);
  }
  airflow(k, cam) {
    const L = this.L,
      S = this.S,
      D = this.D;
    if (!this.flow) {
      const q = new Streaks(L, 7000, 6000);
      q.b = D.createBuffer({ size: 16 + q.data.byteLength, usage: BU.STORAGE | BU.COPY_DST });
      this.flow = q;
    }
    const q = this.flow;
    for (const [a, n] of q.step(cam.c, cam.F, this.time))
      D.queue.writeBuffer(q.b, 16 + a * ROW * 16, q.data, a * ROW * 4, n * ROW * 4);
    D.queue.writeBuffer(q.b, 0, new Float32Array([q.now, ...q.look, q.sets[0].n]));
    if (q.S !== S) {
      q.S = S;
      q.g = D.createBindGroup({
        layout: this.agl,
        entries: [
          { binding: 0, resource: S.dep },
          { binding: 1, resource: { buffer: q.b } },
        ],
      });
    }
    k.setPipeline(this.P.airflow);
    k.setBindGroup(1, q.g);
    k.draw(48, q.n);
  }
  // o: {pilots:[{bones, old, flutter, air, t, feet, chute}], puffs: Float32Array rows, n, me, rush, veil}
  draw(cam, dt, time, o) {
    const D = this.D,
      S = this.S,
      P = this.P,
      M = this.M,
      d = this.dyn;
    this.cam = cam;
    this.time = time;
    this.frameNumbers(cam, dt, time, o);
    D.queue.writeBuffer(this.fB, 0, this.F);
    this.land();
    this.plants();
    const up = q => {
      if (q.n) D.queue.writeBuffer(q.b, 0, q.a, 0, q.n * (q === d.land ? 4 : q === d.puff ? 12 : 8));
    };
    d.puff.n = Math.min(o.np || 0, 1600);
    if (d.puff.n) d.puff.a.set(o.puffs.subarray(0, d.puff.n * 12));
    for (const q of Object.values(d)) up(q);
    for (const w of this.built)
      if (w.turn) {
        w.a[6] = w.turn(time, w.a);
        D.queue.writeBuffer(w.b, 0, w.a);
      }
    o.pilots.forEach((p, i) => {
      const b = i * this.WF;
      for (let k = 0; k < 11; k++) {
        this.wA.set(p.bones[k], b + k * 16);
        this.wA.set((p.old || p.bones)[k], b + 176 + k * 16);
      }
      this.wA.set([p.flutter, p.air, i, p.t, p.loose || 0, p.feet?.[0] || 0, p.feet?.[1] || 0, 0], b + 352);
      this.wA.set(p.look || (i ? JUNO : SUITS[0].look), b + 360);
    });
    D.queue.writeBuffer(this.wB, 0, this.wA);
    const ch = o.pilots[0]?.chute;
    if (ch) {
      D.queue.writeBuffer(this.cB, 0, ch.a);
      D.queue.writeBuffer(this.cB, ROOM * 4, ch.old);
      D.queue.writeBuffer(this.cB, ROOM * 8, this.wA, 360, 40);
    }
    {
      const l = ch?.laid;
      if (l || this.laid) D.queue.writeBuffer(this.cB, LAID_AT, l || NOTHING);
      this.laid = !!l;
    }
    const e = D.createCommandEncoder(),
      dep = (v, x) => ({ view: v, depthClearValue: x, depthLoadOp: 'clear', depthStoreOp: 'store' });
    this.air(e);
    this.sea?.step(e, time, o);
    const mesh = (k, m, inst, n, at = 0) => {
        k.setVertexBuffer(0, m.v);
        k.setIndexBuffer(m.i, 'uint32');
        if (inst) k.setVertexBuffer(1, inst);
        k.drawIndexed(m.n, n, 0, 0, at);
      },
      pilots = (k, near, far) => {
        const m = M.pilot;
        k.setVertexBuffer(0, m.v);
        k.setIndexBuffer(m.i, 'uint32');
        o.pilots.forEach((p, i) => {
          for (const l of [level(m.L, p.bones, near, far), ...extras(m.L, p.parts, p.bones)]) k.drawIndexed(l.n, 1, l.at, 0, i);
        });
      },
      parachute = (k, l, skins) => {
        const m = M.chute[l],
          a = ch.small ? m.small : 0;
        k.setBindGroup(1, this.cg);
        k.setVertexBuffer(0, m.v);
        k.setIndexBuffer(m.i, 'uint32');
        k.drawIndexed((skins && !ch.small ? m.skin : m.n) - a, 1, a);
      },
      // shade: thrown by the middle net, nobody can tell which one it was
      arch = (k, shade) => {
        for (const a of M.arch)
          if (shade || this.sees(...sub(a.ball, cam.c), a.ball[3])) {
            const m = netOf(a, cam.c, shade ? [-1e9, 900] : undefined);
            k.setPipeline(shade ? P.archS0 : P.arch);
            k.setVertexBuffer(0, m.v);
            k.setIndexBuffer(m.i, 'uint32');
            k.setVertexBuffer(1, a.inst);
            for (const [from, n] of shade
              ? [[0, m.n]]
              : seen(m, (x, y, z, r) => this.sees(x - cam.c[0], y - cam.c[1], z - cam.c[2], r)))
              k.drawIndexed(n, 1, from);
          }
      },
      stones = (k, q, l) => {
        for (let s = 0; s < 3; s++) {
          const a = s ? q.by[s] : 0,
            b = q.by[s + 1];
          if (b > a) mesh(k, M.stone[s][l], q.b, b - a, a);
        }
      };
    {
      const k = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: dep(this.shV[0], 1) });
      k.setBindGroup(0, this.sg);
      for (const i of [0, 1])
        if (d['sa' + i].n) {
          k.setPipeline(P.treeS0);
          mesh(k, M.tree[i][1], d['sa' + i].b, d['sa' + i].n);
        }
      if (this.nH) {
        k.setPipeline(P.houseS);
        mesh(k, M.house, this.iH, this.nH);
      }
      if (this.built.length) {
        k.setPipeline(P.houseS);
        for (const w of this.built) mesh(k, w, w.b, 1);
      }
      k.setPipeline(P.rockS0);
      stones(k, d.rs, 1);
      arch(k, true);
      k.setPipeline(P.pilotS0);
      k.setBindGroup(1, this.wg);
      pilots(k, 0, 40);
      if (ch) {
        k.setPipeline(P.chuteS);
        parachute(k, 1);
      }
      k.end();
    }
    {
      const k = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: dep(this.shV[1], 1) });
      k.setBindGroup(0, this.sg);
      if (d.sb.n) {
        k.setPipeline(P.boardS1);
        k.setVertexBuffer(0, d.sb.b);
        k.draw(6, d.sb.n);
      }
      this.stands(k);
      k.end();
    }
    {
      const k = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: dep(this.shV[2], 1) });
      k.setBindGroup(0, this.sg);
      k.setBindGroup(1, this.wg);
      k.setPipeline(P.pilotS2);
      pilots(k);
      k.end();
    }
    {
      const k = e.beginRenderPass({
        colorAttachments: [S.col, S.vl].map(view => ({ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] })),
        depthStencilAttachment: dep(S.dep, 0),
        ...(this.ts ? { timestampWrites: { querySet: this.qs, beginningOfPassWriteIndex: 0 } } : {}),
      });
      k.setBindGroup(0, this.bg);
      if (!o.hide) {
        k.setBindGroup(1, this.wg);
        k.setPipeline(P.pilot);
        pilots(k);
        if (ch) {
          k.setPipeline(P.chute);
          const d = Math.hypot(...ch.mid);
          parachute(k, d < 16 ? 0 : d < 50 ? 1 : 2);
        }
      }
      k.setPipeline(P.rock);
      stones(k, d.r0, 0);
      stones(k, d.r1, 1);
      arch(k);
      k.setPipeline(P.tree);
      for (const i of [0, 1])
        for (const l of [0, 1, 2]) {
          const q = d['t' + l + i];
          if (q.n) mesh(k, M.tree[i][l], q.b, q.n);
        }
      if (this.nHa) {
        k.setPipeline(P.house);
        mesh(k, M.house, this.iH, this.nHa);
      }
      if (this.built.length) {
        k.setPipeline(P.house);
        for (const w of this.built) mesh(k, w, w.b, 1);
      }
      k.setPipeline(P.land);
      mesh(k, M.grid[MESH[this.mesh][0]], d.land.b, d.land.n);
      // grass and small stones, only while the ground is near enough to see them
      if ((o.agl ?? 99) < 130 && this.fine !== false) {
        k.setBindGroup(1, this.cg);
        k.setPipeline(P.grass1);
        k.draw(45, 200 * 200);
        k.setPipeline(P.pebble);
        k.setVertexBuffer(0, M.pebble.v);
        k.setIndexBuffer(M.pebble.i, 'uint32');
        k.drawIndexed(M.pebble.n, 100 * 100);
        if ((o.agl ?? 99) < 60) {
          k.setPipeline(P.grass0);
          k.draw(45, 250 * 250);
        }
      }
      k.setPipeline(P.board);
      if (d.tb.n) {
        k.setVertexBuffer(0, d.tb.b);
        k.draw(6, d.tb.n);
      }
      k.setVertexBuffer(0, this.iT);
      for (const [a, b] of this.runs) k.draw(6, b - a, 0, a);
      k.setBindGroup(1, this.lumps);
      if (this.ringRuns.length) {
        k.setPipeline(P.ring);
        k.setVertexBuffer(0, this.iY);
        for (const [a, b] of this.ringRuns) k.draw(6, b - a, 0, a);
      }
      if (this.look.deck) {
        k.setPipeline(P.deck);
        k.draw(48 * 6 * 32);
      }
      k.setPipeline(P.sky);
      k.draw(3);
      k.end();
    }
    if (!this.dry) this.sea?.draw(e, S);
    {
      const c = cam.c,
        b = this.banks,
        far = q => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]);
      b.sort((x, y) => far(y) - far(x));
      this.bkA[0] = this.fine === false ? 0 : b.length;
      b.forEach((q, i) => this.bkA.set(q, 4 + i * 8));
      D.queue.writeBuffer(this.bkB, 0, this.bkA);
    }
    const full = (v, p, g, g1, load) => {
        const k = e.beginRenderPass({ colorAttachments: [{ view: v, loadOp: load ? 'load' : 'clear', storeOp: 'store' }] });
        k.setPipeline(p);
        k.setBindGroup(0, g);
        if (g1) k.setBindGroup(1, g1);
        if (p === P.haze) k.setBindGroup(2, this.hg);
        k.draw(3);
        k.end();
      },
      f = this.flip,
      L_ = this.L.wind;
    full(S.vol, P.haze, this.bg, S.d0);
    {
      const k = e.beginRenderPass({ colorAttachments: [{ view: S.col, loadOp: 'load', storeOp: 'store' }] });
      k.setBindGroup(0, this.bg);
      k.setBindGroup(1, S.d1);
      k.setPipeline(P.hazeUp);
      k.draw(3);
      if (d.puff.n) {
        k.setBindGroup(1, S.d0);
        k.setPipeline(P.puff);
        k.setVertexBuffer(0, d.puff.b);
        k.draw(6, d.puff.n);
      }
      k.end();
    }
    full(S.his[f], P.taa, S.taa[f]);
    full(S.mb, P.blur, S.blur[f]);
    if ((L_ && air.level) || o.way) {
      const k = e.beginRenderPass({ colorAttachments: [{ view: S.mb, loadOp: 'load', storeOp: 'store' }] });
      k.setBindGroup(0, this.bg);
      if (L_ && air.level) this.airflow(k, cam);
      if (o.way) this.way(k, o.way);
      k.end();
    }
    S.bd.forEach((v, i) => full(v, P.down, S.down[i]));
    for (let i = 5; i >= 0; i--) full(S.bu[i], P.up, S.up[i]);
    full(S.eye[f], P.meter, S.meter[f]);
    {
      const k = e.beginRenderPass({
        colorAttachments: [{ view: this.ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }],
        ...(this.ts ? { timestampWrites: { querySet: this.qs, endOfPassWriteIndex: 1 } } : {}),
      });
      k.setPipeline(P.comp);
      k.setBindGroup(0, S.comp[f]);
      k.draw(3);
      k.end();
    }
    let r = null;
    if (this.ts) {
      r = this.qr.find(x => !x.busy);
      if (r) {
        r.busy = true;
        e.resolveQuerySet(this.qs, 0, 2, this.qb, 0);
        e.copyBufferToBuffer(this.qb, 0, r.b, 0, 16);
      }
    }
    D.queue.submit([e.finish()]);
    if (r)
      r.b
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          const a = new BigInt64Array(r.b.getMappedRange());
          this.gpuMs = mix(this.gpuMs, Number(a[1] - a[0]) / 1e6, 0.1);
          r.b.unmap();
          r.busy = false;
        })
        .catch(() => {});
    this.prev = { vp: this.vpN, c: [...cam.c] };
    this.flip = 1 - f;
    this.fr++;
  }
}
// four soft patterns that repeat without a seam, one in each colour
export const soft = N => {
  const o = new Uint8Array(N * N * 4);
  for (let c = 0; c < 4; c++) {
    const R = rng(91 + c * 7),
      v = new Float32Array(N * N);
    let amp = 1;
    for (let f = 4; f <= 64; f *= 2, amp *= 0.56) {
      const g = Array.from({ length: f * f }, () => {
        const a = R() * 6.2832;
        return [Math.cos(a), Math.sin(a)];
      });
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const X = (x / N) * f,
            Y = (y / N) * f,
            i = X | 0,
            j = Y | 0,
            u = X - i,
            w = Y - j,
            s = t => t * t * t * (t * (t * 6 - 15) + 10),
            d = (a, b) => {
              const q = g[((j + b) % f) * f + ((i + a) % f)];
              return q[0] * (u - a) + q[1] * (w - b);
            };
          v[y * N + x] += amp * mix(mix(d(0, 0), d(1, 0), s(u)), mix(d(0, 1), d(1, 1), s(u)), s(w));
        }
    }
    const q = Float32Array.from(v).sort(),
      lo = q[(N * N * 0.01) | 0],
      hi = q[(N * N * 0.99) | 0];
    for (let i = 0; i < N * N; i++) o[i * 4 + c] = clamp((v[i] - lo) / (hi - lo), 0, 1) * 255;
  }
  return o;
};
