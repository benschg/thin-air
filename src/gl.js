// Draws the world for a headset: WebGL2, one pass for each eye, everything lit and toned as it is drawn. The flat picture is made
// in gpu.js.
import * as S from './glsl.js';
import { program } from './program.js';
import { CHUTE_GL, CHUTE_SHADE, chuteMesh } from './chute.js';
import { ARCH_GL, CAST_GL, CORNER, corners } from './archgl.js';
import { arches, netOf, seen } from './arch.js';
import { NU, NV } from './canopy.js';
import { ROWS_GL } from './laid.js';
import { SeaGL, seaPrograms } from './water.js';
import { SIZE, FAR } from './courses.js';
import * as T from './things.js';
import { LOOK, LAYERS } from './look.js';
import { TREES, house, tuft } from './trees.js';
import { airOf } from './air.js';
import { stand } from './works.js';
import { soft, Gpu } from './gpu.js';
import { STRIDE, levels, level, extras, full } from './pilot.js';
import { SUITS, JUNO } from './suits.js';
import { windOf, air } from './wind.js';
import { Streaks, ROW } from './streaks.js';
import { ribbon, HEAD, BACK, MOST } from './way.js';
import { relief } from './relief.js';
import { banks } from './banks.js';
import { cloudAt, SKY } from './shade.js';
import { inView, clamp, mix, mul, add, sub, cross, nrm, len } from './math.js';
// how dense the net of the land is, for a headset on a computer: points along the side of a square, and how far, m, the finest
// squares reach. see MESH in gpu.js
const NETS = [
  [24, 88],
  [24, 124],
  [48, 88],
  [48, 124],
  [48, 176],
];
// how far off the trees outside the inner square are still drawn one by one, for each of these
const WOODS = [3000, 4500, 6000, 8000, 10000];
export class Eyes {
  constructor(o = {}) {
    const cv = (this.cv = document.createElement('canvas'));
    cv.width = cv.height = 16;
    const g = (this.g = cv.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      xrCompatible: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }));
    if (!g) throw new Error('This browser has no WebGL2.');
    if (!g.getExtension('EXT_color_buffer_float') && !g.getExtension('EXT_color_buffer_half_float'))
      throw new Error('This graphics chip cannot draw into fine-grained pictures.');
    this.an = g.getExtension('EXT_texture_filter_anisotropic');
    this.lite = !!o.lite;
    this.level = 1;
    this.own = [];
    this.stats = {};
    this.early = new Map(); // programs built beforehand
    this.ub = g.createBuffer();
    g.bindBuffer(g.UNIFORM_BUFFER, this.ub);
    g.bufferData(g.UNIFORM_BUFFER, 1024, g.DYNAMIC_DRAW);
    this.U = new Float32Array(256);
    this.fb = g.createFramebuffer();
    this.va = g.createVertexArray();
    g.bindVertexArray(this.va);
    this.R0 = this.lite ? 62 : 88;
    this.deep = this.lite ? -1 : -2;
    this.QN = this.lite ? 16 : 24;
    this.near = {};
    if (!this.lite) this.level = 1.2;
    this.kind = 0;
    this.units = [];
    this.base = [];
    const B = (this.B0 = {});
    for (const n of ['PANEL', 'LINE', 'TUNNEL', 'VEIL']) {
      B[n.toLowerCase()] = this.prog(S[n]);
      B[n.toLowerCase()].done();
    }
  }
  // pictures for the headset may have been drawn in between: put everything back as the loading left it
  clean() {
    const g = this.g;
    g.bindVertexArray(this.va);
    for (const k of [g.BLEND, g.DEPTH_TEST, g.CULL_FACE, g.SCISSOR_TEST, g.SAMPLE_ALPHA_TO_COVERAGE]) g.disable(k);
    g.depthMask(true);
    g.bindBufferRange(g.UNIFORM_BUFFER, 0, this.ub, 0, 512);
    this.off();
    this.units.forEach((u, i) => {
      if (u) {
        g.activeTexture(g.TEXTURE0 + i);
        g.bindTexture(u[1], u[0]);
      }
    });
  }
  // ---------- small helpers
  prog(q) {
    const g = this.g,
      head = S.HEAD({ kind: this.kind, lite: this.lite, ...this.near }),
      key = head + q.vs + q.fs,
      was = this.early.get(key);
    this.early.delete(key);
    if (was) return was;
    const p = program(g, head + q.vs, head + q.fs);
    p.key = key;
    p.done = () => {
      p.check();
      g.useProgram(p);
      const i = g.getUniformBlockIndex(p, 'Fr');
      if (i !== g.INVALID_INDEX) g.uniformBlockBinding(p, i, 0);
      S.NAMES.forEach((n, k) => {
        const l = g.getUniformLocation(p, n);
        if (l) g.uniform1i(l, k);
      });
      {
        const l = g.getUniformLocation(p, 'ONE');
        if (l) g.uniform1i(l, 1);
      }
      const c = {};
      p.u = n => (n in c ? c[n] : (c[n] = g.getUniformLocation(p, n)));
    };
    return p;
  }
  bind(unit, t, kind) {
    const g = this.g;
    g.activeTexture(g.TEXTURE0 + unit);
    g.bindTexture(kind || g.TEXTURE_2D, t);
    this.units[unit] = [t, kind || g.TEXTURE_2D];
  }
  tex(kind, f, w, h, o = {}) {
    const g = this.g,
      t = g.createTexture(),
      k = kind || g.TEXTURE_2D;
    g.activeTexture(g.TEXTURE15);
    g.bindTexture(k, t);
    const mips = o.mips || 1;
    if (k === g.TEXTURE_2D_ARRAY) g.texStorage3D(k, mips, f, w, h, o.n);
    else g.texStorage2D(k, mips, f, w, h);
    const p = (a, b) => g.texParameteri(k, a, b),
      lin = o.near ? g.NEAREST : g.LINEAR;
    p(g.TEXTURE_MIN_FILTER, mips > 1 ? (o.near ? g.NEAREST_MIPMAP_NEAREST : g.LINEAR_MIPMAP_LINEAR) : lin);
    p(g.TEXTURE_MAG_FILTER, lin);
    const w_ = o.wrap ? g.REPEAT : g.CLAMP_TO_EDGE;
    p(g.TEXTURE_WRAP_S, w_);
    p(g.TEXTURE_WRAP_T, w_);
    if (o.an && this.an) g.texParameterf(k, this.an.TEXTURE_MAX_ANISOTROPY_EXT, o.an);
    (o.keep ? this.base : this.own).push(() => g.deleteTexture(t));
    return t;
  }
  buf(a, ix) {
    const g = this.g,
      b = g.createBuffer(),
      k = ix ? g.ELEMENT_ARRAY_BUFFER : g.ARRAY_BUFFER;
    g.bindBuffer(k, b);
    g.bufferData(k, a, g.STATIC_DRAW);
    this.own.push(() => g.deleteBuffer(b));
    return b;
  }
  into(t, o = {}) {
    const g = this.g;
    g.bindFramebuffer(g.FRAMEBUFFER, this.fb);
    if (o.layer !== undefined) g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, t, o.level || 0, o.layer);
    else g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, o.face || g.TEXTURE_2D, t, o.level || 0);
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, o.depth || null);
  }
  free() {
    for (const f of this.own) f();
    this.own = [];
  }
  sharp(N) {
    return N > FAR && this.g.getParameter(this.g.MAX_TEXTURE_SIZE) >= 8192;
  }
  // all programs of a place, handed over at once, so that the driver can work on them side by side
  programs({ c, N, cell, rough }, out) {
    const g = this.g,
      f32 = !this.lite && !!g.getExtension('EXT_color_buffer_float') && !!g.getExtension('OES_texture_float_linear');
    this.kind = LOOK[c.name].kind;
    this.near = { N, cell, rough, pb: this.sharp(N) ? 1 : 0, ring: out, f32 };
    const P = {
      ...this.B0,
      land: this.prog({ vs: S.LAND.vs, fs: this.lite ? S.LAND.fs : this.kind === 1 ? S.LAND.rift : S.LAND.rich }),
    };
    for (const n of [
      'LUMPS',
      ...(this.lite ? [] : ['BANK']),
      'SKYBAKE',
      ...(this.lite ? [] : ['SKYSHADE']),
      'SKY',
      'DECK',
      'TREE',
      'BOARD',
      'SHOT',
      'SHADE',
      'SHADEBOX',
      'GRASS',
      'ROCK',
      'HOUSE',
      'PILOT',
      'MYSHADE',
      'PUFF',
      'AIRFLOW',
      'WAY',
      'PACK',
      'SLOPE',
      'MINI',
    ])
      P[n.toLowerCase()] = this.prog(S[n]);
    P.chute = this.prog(CHUTE_GL);
    P.chuteshade = this.prog(CHUTE_SHADE);
    if (c.arches.length) {
      P.arch = this.prog(ARCH_GL);
      P.cast = this.prog(CAST_GL);
    }
    if (out) P.ringtree = this.prog(S.RINGTREE);
    return P;
  }
  // the first time the driver needs many seconds for them. so they are built while the player is still choosing: load() finds them
  warm(world, out) {
    const P = this.programs(world, this.lite ? null : out),
      all = Object.entries(P).flatMap(([n, p]) => (this.B0[n] ? [] : [p]));
    if (world.c.water > -1000) all.push(...seaPrograms(this));
    for (const p of this.early.values()) this.g.deleteProgram(p);
    this.early = new Map(all.map(p => [p.key, p]));
  }
  // ---------- a place is made ready. pilot: {data, nv, ni}, img: loads a picture, step: called as it goes along
  async load(world, pilot, img, step = () => {}) {
    const g = this.g;
    this.free();
    this.flow = this.rib = null;
    await windOf(world);
    this.base = this.own;
    this.units = [];
    const L = (this.L = world),
      c = world.c,
      look = (this.look = LOOK[c.name]);
    const N1 = L.N,
      sharp = this.sharp(N1),
      out = (!this.lite && L.out) || null;
    const kinds = (c.trees || ['fir', 'shrub']).map(k => TREES[k]);
    this.kinds = kinds;
    // a pause, so that the headset can show a picture. nothing of ours may be bound meanwhile: whoever clears the screen would
    // clear it too
    this.codes = kinds.map(k => k.code);
    const rest = async ms => {
        g.bindFramebuffer(g.FRAMEBUFFER, null);
        await new Promise(f => setTimeout(f, ms));
        this.clean();
      },
      A2 = g.TEXTURE_2D_ARRAY;
    g.disable(g.BLEND);
    g.disable(g.DEPTH_TEST);
    g.disable(g.CULL_FACE);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 4);
    this.top = world.path.at(0)[1];
    this.hSky = (this.top * 0.6 + Math.max(c.floor, 0) * 0.4) * 0.001;
    const light = airOf(world.sun, this.hSky, look.fog[3], look.tint);
    const P = (this.P = this.programs(L, out));
    // the photos are unpacked meanwhile
    const as = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' },
      open = async (b, n) => {
        const m = await createImageBitmap(new Blob([b]), as);
        if (m.width === n) return m;
        const s = await createImageBitmap(m, { resizeWidth: n, resizeHeight: n, resizeQuality: 'high', ...as });
        m.close();
        return s;
      },
      near = c.real && open(world.photo.near, sharp ? 8192 : 4096),
      far = c.real && !out && open(world.photo.far, this.lite ? 2048 : 4096);
    for (const q of [near, far]) if (q) q.catch(() => {});
    this.sea = c.water > -1000 ? new SeaGL(this) : null;
    // ---------- ground pictures
    const names = this.lite ? LAYERS[c.name].slice(0, 10) : LAYERS[c.name],
      nl = names.length,
      mean = (this.mean = new Float32Array(16)),
      gm = (this.gm = [0.1, 0.1, 0.1]),
      small = new OffscreenCanvas(16, 16).getContext('2d', { willReadFrequently: true }),
      gs = 512;
    const tD = this.tex(A2, g.SRGB8_ALPHA8, 1024, 1024, { n: nl, mips: 11, wrap: 1, an: 4 }),
      tDn = this.tex(A2, g.RGBA8, gs, gs, { n: nl, mips: 10, wrap: 1, an: 2 });
    const pic = await Promise.all(names.flatMap(n => [img(`tex/${n}_d.webp`), img(`tex/${n}_n.webp`)]));
    for (let z = 0; z < nl; z++) {
      const d = pic[z * 2],
        n = pic[z * 2 + 1],
        ns =
          n.width === gs
            ? n
            : await createImageBitmap(n, {
                resizeWidth: gs,
                resizeHeight: gs,
                resizeQuality: 'high',
                premultiplyAlpha: 'none',
                colorSpaceConversion: 'none',
              });
      g.bindTexture(A2, tD);
      g.texSubImage3D(A2, 0, 0, 0, z, 1024, 1024, 1, g.RGBA, g.UNSIGNED_BYTE, d);
      g.bindTexture(A2, tDn);
      g.texSubImage3D(A2, 0, 0, 0, z, gs, gs, 1, g.RGBA, g.UNSIGNED_BYTE, ns);
      small.drawImage(d, 0, 0, 16, 16);
      const q = small.getImageData(0, 0, 16, 16).data,
        s = [0, 0, 0];
      for (let i = 0; i < 1024; i += 4) for (let k = 0; k < 3; k++) s[k] += (q[i + k] / 255) ** 2.2 / 256;
      mean[z] = Math.max(0.02, s[0] * 0.2126 + s[1] * 0.7152 + s[2] * 0.0722);
      if (z === 2) gm.splice(0, 3, ...s);
      if (z % 3 === 2) await rest();
    }
    g.bindTexture(A2, tD);
    g.generateMipmap(A2);
    g.bindTexture(A2, tDn);
    g.generateMipmap(A2);
    step('ground');
    await rest();
    const one = () => {
      const t = this.tex(0, g.RGBA8, 1, 1);
      return t;
    };
    let tP = one(),
      tPf = one();
    if (c.real) {
      const im = async m => {
          const n = m.width,
            t = this.tex(0, g.SRGB8_ALPHA8, n, n, { mips: Math.log2(n) + 1, an: 4 });
          for (let y = 0; y < n; y += 1024) {
            g.activeTexture(g.TEXTURE15);
            g.bindTexture(g.TEXTURE_2D, t);
            g.pixelStorei(g.UNPACK_SKIP_ROWS, y);
            g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, n, 1024, g.RGBA, g.UNSIGNED_BYTE, m);
            g.pixelStorei(g.UNPACK_SKIP_ROWS, 0);
            await rest();
          }
          m.close();
          g.activeTexture(g.TEXTURE15);
          g.bindTexture(g.TEXTURE_2D, t);
          g.generateMipmap(g.TEXTURE_2D);
          return t;
        },
        strips = async l => {
          const n = out.photo,
            t = this.tex(0, g.SRGB8_ALPHA8, n, n, { mips: Math.log2(n) + 1, an: 4 });
          let y = 0;
          for (const m of l) {
            g.activeTexture(g.TEXTURE15);
            g.bindTexture(g.TEXTURE_2D, t);
            g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, n, m.height, g.RGBA, g.UNSIGNED_BYTE, m);
            y += m.height;
            m.close();
            await rest();
          }
          g.activeTexture(g.TEXTURE15);
          g.bindTexture(g.TEXTURE_2D, t);
          g.generateMipmap(g.TEXTURE_2D);
          return t;
        };
      tP = await im(await near);
      await rest();
      if (out) {
        tPf = await strips(world.pics.wide);
        await rest();
        this.bind(18, await strips(world.pics.ring));
      } else tPf = await im(await far);
    }
    const tZ = this.tex(0, g.RGBA8, 256, 256, { mips: 9, wrap: 1 });
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 256, 256, g.RGBA, g.UNSIGNED_BYTE, soft(256));
    g.generateMipmap(g.TEXTURE_2D);
    const M = 1048576,
      cq = new Uint8Array(M * 4),
      cn = Math.min(4, (world.cover.length / M) | 0);
    for (let k = 0; k < cn; k++) for (let i = 0; i < M; i++) cq[i * 4 + k] = world.cover[k * M + i];
    const tC = this.tex(0, g.RGBA8, 1024, 1024, { mips: 11 });
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 1024, 1024, g.RGBA, g.UNSIGNED_BYTE, cq);
    g.generateMipmap(g.TEXTURE_2D);
    // what lies on the land outside: wood, how much of it bears leaves, water, ice. and the trees of the ring in a table, two
    // dots each
    this.nR = 0;
    this.ringFar = 0;
    if (out) {
      const N = 2048,
        tF = this.tex(A2, g.RGBA8, N, N, { n: 2 });
      g.bindTexture(A2, tF);
      g.texSubImage3D(A2, 0, 0, 0, 0, N, N, 2, g.RGBA, g.UNSIGNED_BYTE, world.grows);
      this.bind(19, tF, A2);
      await rest();
      const o = world.ringSet.o,
        h = Math.max(1, Math.ceil(o.length / 16384)),
        t = this.tex(0, g.RGBA32F, 4096, h, { near: 1 }),
        full = new Float32Array(h * 16384);
      full.set(o);
      g.bindTexture(g.TEXTURE_2D, t);
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 4096, h, g.RGBA, g.FLOAT, full);
      this.bind(20, t);
      this.nR = o.length / 8;
      this.multi = g.getExtension('WEBGL_multi_draw');
    }
    step('photo');
    await rest();
    // ---------- the light
    this.air = await light;
    this.clean();
    const sky = this.tex(0, g.RGBA16F, this.air.sky.w, this.air.sky.h);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, this.air.sky.w, this.air.sky.h, g.RGBA, g.FLOAT, this.air.sky.d);
    await rest();
    // whoever asks for a program that the driver is still working on waits for it, and with him the headset
    const quick = g.getExtension('KHR_parallel_shader_compile'),
      ours = [...Object.entries(P).flatMap(([n, p]) => (this.B0[n] ? [] : [p])), ...Object.values(this.sea?.p || {})];
    for (const p of ours) {
      while (quick && !g.isContextLost() && !g.getProgramParameter(p, quick.COMPLETION_STATUS_KHR)) await rest(12);
      p.done();
    }
    step('shaders');
    this.cloudAt = cloudAt(world, look);
    this.frame({ c: [SIZE / 2, this.top, SIZE / 2] }, 0, {});
    g.bindBuffer(g.UNIFORM_BUFFER, this.ub);
    g.bufferSubData(g.UNIFORM_BUFFER, 0, this.U.subarray(0, 128));
    g.bindBufferRange(g.UNIFORM_BUFFER, 0, this.ub, 0, 512);
    this.bind(5, tD, A2);
    this.bind(6, tDn, A2);
    this.bind(7, tZ);
    this.bind(4, tC);
    this.bind(10, tP);
    this.bind(11, tPf);
    // lumps for the clouds, slice by slice
    {
      const n = this.lite ? 64 : 96,
        t = g.createTexture(),
        p = P.lumps;
      g.activeTexture(g.TEXTURE21);
      g.bindTexture(g.TEXTURE_3D, t);
      g.texStorage3D(g.TEXTURE_3D, 1, g.RGBA8, n, n, n);
      for (const [k, v] of [
        [g.TEXTURE_MIN_FILTER, g.LINEAR],
        [g.TEXTURE_MAG_FILTER, g.LINEAR],
        [g.TEXTURE_WRAP_S, g.REPEAT],
        [g.TEXTURE_WRAP_T, g.REPEAT],
        [g.TEXTURE_WRAP_R, g.REPEAT],
      ])
        g.texParameteri(g.TEXTURE_3D, k, v);
      this.own.push(() => g.deleteTexture(t));
      for (let z = 0; z < n; z++) {
        g.useProgram(p);
        g.uniform1f(p.u('Z'), z);
        g.uniform1f(p.u('N'), n);
        g.bindFramebuffer(g.FRAMEBUFFER, this.fb);
        g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, t, 0, z);
        g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, null);
        g.viewport(0, 0, n, n);
        g.drawArrays(g.TRIANGLES, 0, 3);
        if (this.lite && z % 16 === 15) {
          g.flush();
          await rest();
        }
      }
      this.bind(21, t, g.TEXTURE_3D);
      this.banks = this.lite ? [] : banks(world, look);
      if (P.skyshade) {
        const t = this.tex(0, g.R8, SKY, SKY);
        this.into(t);
        g.viewport(0, 0, SKY, SKY);
        g.useProgram(P.skyshade);
        g.drawArrays(g.TRIANGLES, 0, 3);
        this.bind(22, t);
      }
    }
    const N = this.lite ? 768 : 2048,
      tSky = this.tex(g.TEXTURE_CUBE_MAP, g.R11F_G11F_B10F, N, N, { mips: Math.floor(Math.log2(N)) + 1 });
    this.bind(15, sky);
    const sides = [
      [
        [0, 0, -1],
        [0, -1, 0],
        [1, 0, 0],
      ],
      [
        [0, 0, 1],
        [0, -1, 0],
        [-1, 0, 0],
      ],
      [
        [1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
      ],
      [
        [1, 0, 0],
        [0, 0, -1],
        [0, -1, 0],
      ],
      [
        [1, 0, 0],
        [0, -1, 0],
        [0, 0, 1],
      ],
      [
        [-1, 0, 0],
        [0, -1, 0],
        [0, 0, -1],
      ],
    ];
    for (let i = 0; i < 6; i++) {
      const [X, Y, Z] = sides[i];
      g.useProgram(P.skybake);
      g.uniform3fv(P.skybake.u('at'), [SIZE / 2, this.top * 0.6, SIZE / 2]);
      g.uniform3fv(P.skybake.u('up'), this.air.up);
      this.into(tSky, { face: g.TEXTURE_CUBE_MAP_POSITIVE_X + i });
      g.viewport(0, 0, N, N);
      ['X', 'Y', 'Z'].forEach((n, k) => g.uniform3fv(P.skybake.u(n), [X, Y, Z][k]));
      g.drawArrays(g.TRIANGLES, 0, 3);
      if (this.lite) {
        g.flush();
        await rest();
      }
    }
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    this.bind(12, tSky, g.TEXTURE_CUBE_MAP);
    g.generateMipmap(g.TEXTURE_CUBE_MAP);
    step('sky');
    await rest();
    // ---------- heights, packed so that they can be filtered, and the slopes
    const raise = async (H, Sh, n, cell) => {
      const up = async a => {
          const t = this.tex(0, g.R32F, n, n, { near: 1 });
          for (let y = 0; y < n; y += 1024) {
            const h = Math.min(1024, n - y);
            g.activeTexture(g.TEXTURE15);
            g.bindTexture(g.TEXTURE_2D, t);
            g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, n, h, g.RED, g.FLOAT, a.subarray(y * n, (y + h) * n));
            await rest();
          }
          return t;
        },
        a = await up(H),
        b = await up(Sh),
        L1 = n > FAR ? 10 : 8,
        t = this.tex(0, this.near.f32 ? g.RG32F : g.RGBA16F, n, n, { mips: L1 }),
        s = this.tex(0, g.RGB10_A2, n, n, { mips: L1 + 1 });
      g.useProgram(P.pack);
      const ua = P.pack.u('a'),
        ub = P.pack.u('b');
      g.uniform1i(ua, 13);
      g.uniform1i(ub, 14);
      for (let l = 0; l < L1; l++) {
        g.uniform1i(P.pack.u('lv'), l);
        this.bind(13, l ? t : a);
        this.bind(14, b);
        if (l) {
          g.activeTexture(g.TEXTURE13);
          g.texParameteri(g.TEXTURE_2D, g.TEXTURE_BASE_LEVEL, l - 1);
          g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LEVEL, l - 1);
        }
        this.into(t, { level: l });
        g.viewport(0, 0, n >> l, n >> l);
        if (l) g.uniform1i(P.pack.u('lv'), l);
        g.drawArrays(g.TRIANGLES, 0, 3);
      }
      g.activeTexture(g.TEXTURE13);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_BASE_LEVEL, 0);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LEVEL, L1 - 1);
      // in strips, so that the headset can go on showing its picture
      g.useProgram(P.slope);
      g.uniform1i(P.slope.u('a'), 13);
      g.uniform1f(P.slope.u('STEP'), cell);
      this.bind(13, t);
      g.enable(g.SCISSOR_TEST);
      for (let y = 0; y < n; y += 256) {
        this.into(s);
        g.viewport(0, 0, n, n);
        g.scissor(0, y, n, 256);
        g.useProgram(P.slope);
        this.bind(13, t);
        g.drawArrays(g.TRIANGLES, 0, 3);
        g.flush();
        if (this.lite) await rest();
      }
      g.disable(g.SCISSOR_TEST);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.activeTexture(g.TEXTURE15);
      g.bindTexture(g.TEXTURE_2D, s);
      g.generateMipmap(g.TEXTURE_2D);
      g.deleteTexture(a);
      g.deleteTexture(b);
      this.units[13] = this.units[14] = undefined;
      return [t, s];
    };
    const [tH, tN] = await raise(world.H, world.S, N1, L.cell);
    step('heights');
    const [tHf, tNf] = await raise(world.F, world.Sf, world.FN, world.Fc);
    if (out) {
      await rest();
      const [a, b] = await raise(world.R, world.Sr, out.ring.n, out.ring.cell);
      this.bind(16, a);
      this.bind(17, b);
    }
    this.bind(0, tH);
    this.bind(1, tHf);
    this.bind(2, tN);
    this.bind(3, tNf);
    step('heights');
    await rest();
    // ---------- shapes
    const mesh = (m, st) => ({ v: this.buf(m.v), i: this.buf(m.i, 1), n: m.i.length, st });
    this.M = {
      tree: kinds.map((k, i) =>
        world.treeKinds[i] ? ((!this.lite && k.fine) || k.mesh).map((f, l) => (l || !this.lite ? mesh(f(), 32) : null)) : null,
      ),
      house: mesh(house(), 28),
      stone: [0, 1, 2].map(s => [mesh(T.stone(s, 1), 24), mesh(T.stone(s, 2), 24)]),
      arch: arches(world, mesh, a => a, !this.lite && (() => this.L === world)),
      chute: (this.lite ? [2] : [0, 1]).map(l => {
        const m = chuteMesh(l);
        return { ...mesh(m, 32), skin: m.skin, small: m.small };
      }),
      tuft: mesh(tuft(), 20),
    };
    await rest();
    this.M.grid = {};
    for (const n of this.lite ? [this.QN] : [24, 48]) {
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
      this.M.grid[n] = mesh({ v: new Float32Array(q), i: new Uint32Array(ix) }, 8);
    }
    {
      const p = (!this.lite && (await full())) || pilot,
        q = levels(p.data, p.nv);
      this.M.pilot = { v: this.buf(q.v), i: this.buf(q.i, 1), L: q.L };
    }
    this.iT = this.buf(world.treeSet.o);
    this.nT = world.treeSet.o.length / 8;
    this.dyn = {};
    for (const [k, n] of Object.entries({
      land: 4 * (this.lite ? 4000 : 9000),
      t00: 8 * 300,
      t01: 8 * 300,
      t10: 8 * 1500,
      t11: 8 * 1500,
      t20: 8 * 4000,
      t21: 8 * 4000,
      tb: 8 * 14000,
      r0: 8 * 1200,
      r1: 8 * 1200,
      puff: 12 * 1600,
    })) {
      const b = g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, b);
      g.bufferData(g.ARRAY_BUFFER, n * 4, g.DYNAMIC_DRAW);
      this.own.push(() => g.deleteBuffer(b));
      this.dyn[k] = { a: new Float32Array(n), n: 0, b };
    }
    if (world.houses?.length || world.ringHouses?.length) {
      const H = [...world.houses, ...(world.ringHouses || [])],
        o = new Float32Array((H.length / 6) * 8);
      for (let i = 0, k = 0; i < H.length; i += 6, k += 8)
        o.set([H[i], world.h(H[i], H[i + 1]), H[i + 1], H[i + 4], H[i + 2], H[i + 3], H[i + 5], (i * 0.61803) % 1], k);
      this.iH = this.buf(o);
      this.nH = H.length / 6;
    } else this.nH = 0;
    this.stock = new Map();
    this.stands();
    await rest();
    // ---------- branches, and the picture of every tree from four heights
    const w = 512,
      hh = 1024,
      tW = this.tex(A2, g.RGBA8, w, hh, { n: 5, mips: 11, an: 2 });
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const put = (z, cv) => g.texSubImage3D(A2, 0, 0, 0, z, w, hh, 1, g.RGBA, g.UNSIGNED_BYTE, cv);
    kinds.forEach((k, i) => {
      if (this.M.tree[i]) k.pics.forEach((f, j) => put(i * 2 + j, f(w, hh)));
    });
    put(4, tuft.pic(w, hh));
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    g.generateMipmap(A2);
    this.bind(8, tW, A2);
    await rest();
    const bw = this.lite ? 256 : 512,
      bh = bw * 2,
      tB = this.tex(A2, g.RGBA8, bw, bh, { n: 8, mips: 9 }),
      rb = g.createRenderbuffer();
    g.bindRenderbuffer(g.RENDERBUFFER, rb);
    g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, bw, bh);
    g.useProgram(P.shot);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LESS);
    g.depthMask(true);
    for (let i = 0; i < 2; i++)
      if (this.M.tree[i])
        for (let l = 0; l < 4; l++) {
          const e = l * 0.4,
            s = Math.sin(e),
            k = Math.cos(e);
          this.into(tB, { layer: i * 4 + l, depth: rb });
          g.viewport(0, 0, bw, bh);
          g.clearColor(0, 0, 0, 0);
          g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
          // the picture lies upside down in the texture, as the ones that are loaded do
          g.uniformMatrix4fv(P.shot.u('m'), false, [
            1 / 0.3,
            0,
            0,
            0,
            0,
            -k / 0.6,
            -s,
            0,
            0,
            s / 0.6,
            -k,
            0,
            0,
            (0.5 * k) / 0.6,
            0.5 * s,
            1,
          ]);
          g.uniformMatrix4fv(P.shot.u('k'), false, [1, 0, 0, 0, 0, k, s, 0, 0, -s, k, 0, 0, 0, 0, 1]);
          g.uniform1f(P.shot.u('slot'), i);
          const m = this.M.tree[i][1];
          this.at(m, [
            [0, 3, 0],
            [1, 3, 12],
            [2, 2, 24],
          ]);
          g.drawElements(g.TRIANGLES, m.n, g.UNSIGNED_INT, 0);
        }
    g.deleteRenderbuffer(rb);
    g.bindFramebuffer(g.FRAMEBUFFER, this.fb);
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, null);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.activeTexture(g.TEXTURE15);
    g.bindTexture(A2, tB);
    g.generateMipmap(A2);
    this.bind(9, tB, A2);
    g.disable(g.DEPTH_TEST);
    // ---------- the small model of the mountain
    this.mountain(world.lines);
    await rest();
    // ---------- the shade of the trees on the ground
    const sn = this.lite ? 2048 : 4096,
      tTs = this.tex(0, g.R8, sn, sn, { mips: Math.log2(sn) + 1, an: 4 });
    this.into(tTs);
    g.viewport(0, 0, sn, sn);
    g.clear(g.COLOR_BUFFER_BIT);
    g.enable(g.BLEND);
    g.blendEquation(g.MAX);
    g.blendFunc(g.ONE, g.ONE);
    if (this.nT) {
      g.useProgram(P.shade);
      const sz = k => (k === 1 ? [0.24, 0.13] : k === 2 ? [0.95, 0.34] : k === 3 ? [0.95, 0.22] : [0.98, 0.17]);
      g.uniform2fv(P.shade.u('size[0]'), [...sz(this.codes[0]), ...sz(this.codes[1])]);
      for (let i = 0; i < this.nT; i += 4000) {
        this.inst(this.iT, i);
        g.drawArraysInstanced(g.TRIANGLES, 0, 6, Math.min(4000, this.nT - i));
        if (this.lite) {
          g.flush();
          await rest();
          this.into(tTs);
          g.viewport(0, 0, sn, sn);
          g.useProgram(P.shade);
          g.enable(g.BLEND);
          g.blendEquation(g.MAX);
        }
      }
    }
    if (this.nH) {
      g.useProgram(P.shadebox);
      this.inst(this.iH);
      g.drawArraysInstanced(g.TRIANGLES, 0, 6, this.nH);
    }
    for (const { rock } of world.arches) {
      const { x, z, w, h, cell, m } = rock.shade;
      this.tex(0, g.R8, w, h);
      g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, w, h, g.RED, g.UNSIGNED_BYTE, m);
      g.pixelStorei(g.UNPACK_ALIGNMENT, 4);
      g.useProgram(P.cast);
      g.uniform4f(P.cast.u('box'), x, z, w * cell, h * cell);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
    g.blendEquation(g.FUNC_ADD);
    g.disable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.activeTexture(g.TEXTURE15);
    g.bindTexture(g.TEXTURE_2D, tTs);
    g.generateMipmap(g.TEXTURE_2D);
    this.bind(13, tTs);
    const ms = (this.ms = this.lite ? 256 : 512);
    this.tMe = this.tex(0, g.R8, ms, ms, { mips: this.lite ? 9 : 10 });
    this.tCh = this.tex(0, g.RGBA32F, NU, NV + 2 + ROWS_GL, { near: 1 });
    this.cA = new Float32Array(NU * (NV + 2 + ROWS_GL) * 4);
    this.into(this.tMe);
    g.viewport(0, 0, ms, ms);
    g.clear(g.COLOR_BUFFER_BIT);
    this.bind(14, this.tMe);
    this.sea?.ready();
    this.off();
    step('trees');
    const e = g.getError();
    if (e && !g.isContextLost()) console.warn('gl error while loading', e);
    return this;
  }
  // ---------- which numbers belong to which corner
  at(m, l) {
    const g = this.g;
    g.bindBuffer(g.ARRAY_BUFFER, m.v);
    for (const [i, n, o] of l) {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, n, g.FLOAT, false, m.st, o);
      g.vertexAttribDivisor(i, 0);
    }
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i);
  }
  inst(b, first = 0, l = 3) {
    const g = this.g;
    g.bindBuffer(g.ARRAY_BUFFER, b);
    for (const k of [0, 1]) {
      g.enableVertexAttribArray(l + k);
      g.vertexAttribPointer(l + k, 4, g.FLOAT, false, 32, first * 32 + k * 16);
      g.vertexAttribDivisor(l + k, 1);
    }
  }
  off() {
    const g = this.g;
    for (let i = 0; i < 5; i++) {
      g.disableVertexAttribArray(i);
      g.vertexAttribDivisor(i, 0);
    }
  }
  // the numbers of one picture
  frame(cam, time, o) {
    const U = this.U,
      L = this.L,
      k = this.look,
      a = this.air,
      s = L.sun,
      p = (i, v) => U.set(v, i),
      X = nrm(cross(mul(s, -1), [0, 1, 0])),
      Y = cross(X, mul(s, -1));
    this.SX = X;
    this.SY = Y;
    p(16, [...cam.c, time]);
    p(20, [...s, this.hSky]);
    p(24, [L.c.water, k.snow, (this.ev || 0.5) * (k.evx ?? k.ev), this.farTrees || 4000]);
    p(28, k.fog);
    p(32, [...k.tint, 1]);
    p(36, [...this.codes, k.autumn || 0, 0]);
    if (a) {
      p(40, a.lo);
      p(44, a.hi);
      p(48, a.ms);
      U[51] = this.ringFar || 0;
      a.amb.forEach((c, i) => p(52 + i * 4, c));
    }
    p(76, this.mean.subarray(0, 12));
    p(88, this.gm);
    p(104, this.mean.subarray(12));
    p(108, k.rock || [0.36, 0.355, 0.34, 0.5]);
    p(112, [k.grass || 0, k.around || 0, ...(k.sky || [4200, 0.4])]);
    p(116, this.cloudAt);
    const h = o.pilots?.[0]?.chute,
      m = o.me ? (h ? mul(add(h.mid, sub(o.me, cam.c)), 0.5) : sub(o.me, cam.c)) : [0, 0, 0];
    p(92, [...m, o.me ? (h ? Math.max(4.6, Math.hypot(...sub(h.mid, m)) + 3.6) : 1.7) : 0]);
    p(96, [...X, L.spot && !L.raft ? L.spot[0] : -1e5]);
    p(100, [...Y, L.spot && !L.raft ? L.spot[2] : -1e5]);
  }
  sees(x, y, z, r) {
    return inView(this.cam, this.half, x, y, z, r);
  }
  plants() {
    const d = this.dyn,
      { tb, r0, r1 } = d,
      L = this.L,
      c = this.cam.c,
      T_ = L.treeSet,
      R = L.stoneSet,
      near = [d.t00, d.t01],
      mid = [d.t10, d.t11],
      wide = [d.t20, d.t21];
    for (const k in d) if (k !== 'land' && k !== 'puff') d[k].n = 0;
    this.runs = [];
    const put = (d, a, o, f) => {
      if ((d.n + 1) * 8 <= d.a.length) {
        const n = d.n * 8;
        for (let k = 0; k < 7; k++) d.a[n + k] = a[o + k];
        d.a[n + 7] = f;
        d.n++;
      }
    };
    const q = this.level,
      D = this.lite ? [0, 34 * q, 105 * q] : [34 * q, 95 * q, 210 * q],
      W = [4, 6, 12],
      last = D[2] + W[2] + 2,
      far = (this.farTrees = this.lite ? 1500 + 900 * q : 5200),
      n = L.gn * L.gn;
    const show = (a, o) => {
      const k = a[o + 5] ? 1 : 0,
        e = Math.hypot(a[o] - c[0], a[o + 1] + 8 * a[o + 3] - c[1], a[o + 2] - c[2]),
        B = [near[k], mid[k], wide[k], tb];
      for (let i = 0; i < 3; i++) {
        if (e < D[i] - W[i]) return put(B[i], a, o, 0);
        if (e < D[i] + W[i] && D[i]) {
          const t = clamp((e - D[i] + W[i]) / (2 * W[i]), 0.02, 0.98);
          put(B[i], a, o, 1 - t);
          return put(B[i + 1], a, o, -t);
        }
      }
      put(tb, a, o, 0);
    };
    for (let k = 0; k < n; k++) {
      const a = T_.at[k],
        b = T_.at[k + 1];
      if (b > a) {
        const x = T_.ball[k * 4] - c[0],
          y = T_.ball[k * 4 + 1] - c[1],
          z = T_.ball[k * 4 + 2] - c[2],
          r = T_.ball[k * 4 + 3],
          e = Math.hypot(x, y, z);
        if (e - r < far && this.sees(x, y, z, r)) {
          if (e - r > last) {
            const m = a + Math.ceil((b - a) * clamp(1.35 - e / far, 0.4, 1)),
              u = this.runs.at(-1);
            if (u && u[1] === a) u[1] = m;
            else this.runs.push([a, m]);
          } else for (let i = a; i < b; i++) show(T_.o, i * 8);
        }
      }
      const a2 = R.at[k],
        b2 = R.at[k + 1];
      for (let i = a2; i < b2; i++) {
        const o = i * 8,
          x = R.o[o] - c[0],
          y = R.o[o + 1] - c[1],
          z = R.o[o + 2] - c[2],
          s = R.o[o + 3],
          e = Math.hypot(x, y, z);
        if (e < 300 * q * Math.max(0.4, s) && this.sees(x, y, z, s * 1.3)) put(e < 30 * s + 14 ? r0 : r1, R.o, o, 0);
      }
    }
    // the trees of the ring: tile by tile, fewer of each the farther off it lies. they stand there in chance order
    const G = L.ringSet;
    this.ringN = 0;
    if (G && this.nR) {
      const B = G.ball,
        A = G.at,
        F_ = (this.rF ??= new Int32Array(A.length)),
        C_ = (this.rC ??= new Int32Array(A.length)),
        D2 = this.ringFar;
      let m = 0;
      for (let k = 0; k * 2 < A.length; k++) {
        const x = B[k * 4] - c[0],
          z = B[k * 4 + 2] - c[2],
          h = Math.hypot(x, z);
        if (h > D2) continue;
        const y = B[k * 4 + 1] - c[1],
          r = B[k * 4 + 3];
        if (!this.sees(x, y, z, r)) continue;
        const a = A[k * 2],
          b = A[k * 2 + 1];
        if (Math.hypot(h, y) - r < last) {
          for (let i = a; i < b; i++) show(G.o, i * 8);
          continue;
        }
        const t = h / D2,
          e = t < 0.45 ? b : a + Math.ceil((b - a) * mix(1, 0.3, (t - 0.45) / 0.55));
        this.ringN += e - a;
        if (m && F_[m - 1] + C_[m - 1] === a * 6) C_[m - 1] += (e - a) * 6;
        else {
          F_[m] = a * 6;
          C_[m++] = (e - a) * 6;
        }
      }
      this.rM = m;
    }
    for (const d of [r0, r1]) {
      const l = [];
      for (let i = 0; i < d.n; i++) l.push(d.a.slice(i * 8, i * 8 + 8));
      l.sort((a, b) => a[5] - b[5]);
      d.by = [0, 0, 0, 0];
      l.forEach((x, i) => {
        d.a.set(x, i * 8);
        d.by[x[5] - 1] = i + 1;
      });
      for (let i = 1; i < 4; i++) d.by[i] = Math.max(d.by[i], d.by[i - 1]);
    }
    // the nearest squares of land first: what they hide need not be worked out
    const l = d.land,
      Q = [];
    for (let i = 0; i < l.n; i++) {
      const o = i * 4;
      Q.push([
        l.a[o],
        l.a[o + 1],
        l.a[o + 2],
        l.a[o + 3],
        Math.hypot(l.a[o] + l.a[o + 2] / 2 - c[0], l.a[o + 1] + l.a[o + 2] / 2 - c[2]),
      ]);
    }
    Q.sort((a, b) => a[4] - b[4]);
    Q.forEach((v, i) => {
      l.a[i * 4] = v[0];
      l.a[i * 4 + 1] = v[1];
      l.a[i * 4 + 2] = v[2];
      l.a[i * 4 + 3] = v[3];
    });
  }
  // what stands at the two ends of the line. after another one has been taken it moves there
  stands() {
    const g = this.g;
    this.built = stand(
      this.L,
      this.stock,
      (m, a) => ({ v: this.buf(m.v), i: this.buf(m.i, 1), n: m.i.length, st: 28, b: this.buf(a) }),
      w => {
        g.bindBuffer(g.ARRAY_BUFFER, w.b);
        g.bufferSubData(g.ARRAY_BUFFER, 0, w.a);
      },
    );
  }
  // how long the graphics chip itself works on a picture, where it can say so
  clock(f) {
    const g = this.g,
      X = (this.tx ??= g.getExtension('EXT_disjoint_timer_query_webgl2') || false);
    if (!X) return f();
    const Q = (this.tq ??= []);
    while (Q.length && g.getQueryParameter(Q[0], g.QUERY_RESULT_AVAILABLE)) {
      const q = Q.shift(),
        ms = g.getQueryParameter(q, g.QUERY_RESULT) / 1e6;
      g.deleteQuery(q);
      if (!g.getParameter(X.GPU_DISJOINT_EXT) && ms < 200) this.gpuMs = this.gpuMs ? this.gpuMs + (ms - this.gpuMs) * 0.1 : ms;
    }
    if (Q.length > 5) return f();
    const q = g.createQuery();
    g.beginQuery(X.TIME_ELAPSED_EXT, q);
    f();
    g.endQuery(X.TIME_ELAPSED_EXT);
    Q.push(q);
  }
  // eyes: [{vp, x, y, w, h, hp}] pictures side by side in frame buffer fb. cam: {c,R,U,F} where the head is. o: pilots, puffs,
  // me, inside, agl, signs, rays, tunnel, veil
  draw(fb, eyes, cam, half, time, o) {
    const g = this.g,
      P = this.P,
      M = this.M,
      d = this.dyn;
    if (g.isContextLost()) return;
    if (!this.lite) {
      const k = clamp(Math.floor((this.level - 0.5) * 5), 0, 4);
      [this.QN, this.R0] = NETS[k];
      this.ringFar = this.nR ? WOODS[k] : 0;
    }
    this.cam = cam;
    this.half = half;
    Gpu.prototype.land.call(this);
    this.plants();
    this.frame(cam, time, o);
    this.airstep(cam, time);
    if (o.way) this.waystep(o.way);
    d.puff.n = Math.min(o.np || 0, 1600);
    if (d.puff.n) d.puff.a.set(o.puffs.subarray(0, d.puff.n * 12));
    for (const [k, q] of Object.entries(d))
      if (q.n) {
        g.bindBuffer(g.ARRAY_BUFFER, q.b);
        g.bufferSubData(g.ARRAY_BUFFER, 0, q.a, 0, q.n * (k === 'land' ? 4 : k === 'puff' ? 12 : 8));
      }
    g.bindVertexArray(this.va);
    this.units.forEach((u, i) => {
      if (u && i !== 14 && i !== 15) {
        g.activeTexture(g.TEXTURE0 + i);
        g.bindTexture(u[1], u[0]);
      }
    });
    g.colorMask(true, true, true, true);
    g.disable(g.BLEND);
    g.disable(g.CULL_FACE);
    g.disable(g.SCISSOR_TEST);
    g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
    eyes.forEach((e, i) => {
      this.U.set(e.vp, 0);
      g.bindBuffer(g.UNIFORM_BUFFER, this.ub);
      g.bufferSubData(g.UNIFORM_BUFFER, i * 512, this.U, 0, 120);
    });
    g.bindBufferRange(g.UNIFORM_BUFFER, 0, this.ub, 0, 512);
    const me = o.pilots[0],
      wear = (p, q, near, far) => {
        const L = M.pilot.L;
        let n = 0;
        for (const l of [level(L, q.bones, near, far), ...extras(L, q.parts, q.bones)]) {
          g.drawElements(g.TRIANGLES, l.n, g.UNSIGNED_INT, l.at * 4);
          n += l.n / 3;
        }
        return n;
      },
      bones = (p, q) => {
        g.uniform4fv(p.u('D[0]'), q.look || (q.who ? JUNO : SUITS[0].look));
        const B = this.B || (this.B = new Float32Array(176));
        for (let k = 0; k < 11; k++) B.set(q.bones[k], k * 16);
        g.uniformMatrix4fv(p.u('B[0]'), false, B);
        g.uniform2f(p.u('ft'), q.feet?.[0] || 0, q.feet?.[1] || 0);
        g.uniform1f(p.u('loose'), q.loose || 0);
      },
      ch = me?.chute,
      TC = [
        [0, 4, 0],
        [1, 4, 16],
      ],
      chute = (p, l, skins) => {
        const m = M.chute[Math.min(l, M.chute.length - 1)],
          a = ch.small ? m.small : 0;
        g.useProgram(p);
        g.activeTexture(g.TEXTURE15);
        g.bindTexture(g.TEXTURE_2D, this.tCh);
        this.at(m, TC);
        const n = (skins && !ch.small ? m.skin : m.n) - a;
        g.drawElements(g.TRIANGLES, n, g.UNSIGNED_INT, a * 4);
        this.off();
        return n / 3;
      },
      skin = () => {
        const m = M.pilot;
        g.bindBuffer(g.ARRAY_BUFFER, m.v);
        [
          [0, 3, g.FLOAT, false, 0],
          [1, 4, g.SHORT, true, 12],
          [2, 4, g.UNSIGNED_BYTE, true, 20],
          [4, 4, g.UNSIGNED_BYTE, true, 28],
        ].forEach(([l, n, t, z, s]) => {
          g.enableVertexAttribArray(l);
          g.vertexAttribDivisor(l, 0);
          g.vertexAttribPointer(l, n, t, z, STRIDE, s);
        });
        g.enableVertexAttribArray(3);
        g.vertexAttribDivisor(3, 0);
        g.vertexAttribIPointer(3, 4, g.UNSIGNED_BYTE, STRIDE, 24);
        g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i);
      };
    // where every point of the parachute is, for the shaders to read
    if (ch) {
      const A = this.cA,
        a = ch.a;
      for (let i = 0, k = 0; i < NU; i++)
        for (let j = 0; j < NV; j++, k += 4) {
          const q = (j * NU + i) * 4;
          A[q] = a[k];
          A[q + 1] = a[k + 1];
          A[q + 2] = a[k + 2];
          A[q + 3] = a[k + 3];
        }
      A.set(a.subarray(NU * NV * 4), NU * NV * 4);
      A.set(me.look || SUITS[0].look, NU * (NV + 1) * 4);
      g.activeTexture(g.TEXTURE15);
      g.bindTexture(g.TEXTURE_2D, this.tCh);
      if (ch.laid) {
        const q = new Uint16Array(ch.laid.buffer, 16),
          o = NU * (NV + 2) * 4;
        for (let i = 0; i < q.length; i++) A[o + i] = q[i];
      }
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, NU, NV + 2 + (ch.laid ? ROWS_GL : 0), g.RGBA, g.FLOAT, A);
    }
    this.sea?.step(time, o);
    // the player's shadow
    if (o.me && o.agl < 160) {
      this.into(this.tMe);
      g.activeTexture(g.TEXTURE14);
      g.bindTexture(g.TEXTURE_2D, null);
      g.viewport(0, 0, this.ms, this.ms);
      g.disable(g.DEPTH_TEST);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      g.useProgram(P.myshade);
      bones(P.myshade, me);
      g.uniform4f(P.myshade.u('a'), me.flutter, me.air, 0, me.t);
      skin();
      wear(P.myshade, me, 0, 99);
      this.off();
      if (ch) chute(P.chuteshade, 1);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.activeTexture(g.TEXTURE14);
      g.bindTexture(g.TEXTURE_2D, this.tMe);
      g.generateMipmap(g.TEXTURE_2D);
    } else {
      g.activeTexture(g.TEXTURE14);
      g.bindTexture(g.TEXTURE_2D, this.tMe);
    }
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.clearColor(0, 0, 0, 1);
    g.depthMask(true);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const draw = (m, n) => {
        if (n > 0) g.drawElementsInstanced(g.TRIANGLES, m.n, g.UNSIGNED_INT, 0, n);
      },
      T3 = [
        [0, 3, 0],
        [1, 3, 12],
      ];
    let tris = 0;
    const A2C = o.msaa !== false;
    eyes.forEach((e, i) => {
      g.viewport(e.x, e.y, e.w, e.h);
      g.bindBufferRange(g.UNIFORM_BUFFER, 0, this.ub, i * 512, 512);
      g.enable(g.DEPTH_TEST);
      g.depthFunc(g.LEQUAL);
      g.depthMask(true);
      g.disable(g.BLEND);
      // the pilots first: they hide much of what comes after
      g.useProgram(P.pilot);
      skin();
      o.pilots.forEach((q, k) => {
        const p = P.pilot;
        bones(p, q);
        g.uniform4f(p.u('a'), q.flutter, q.air, 0, q.t);
        g.uniform1f(p.u('inside'), k === 0 && o.inside ? 1 : 0);
        tris += wear(p, q);
      });
      this.off();
      if (ch) {
        g.useProgram(P.chute);
        g.uniform1f(P.chute.u('px'), (2 * this.half[1]) / e.h);
        tris += chute(P.chute, Math.hypot(...ch.mid) < 22 ? 0 : 1);
      }
      g.useProgram(P.rock);
      for (const [q, l] of [
        [d.r0, 0],
        [d.r1, 1],
      ])
        for (let s = 0; s < 3; s++) {
          const a = s ? q.by[s] : 0,
            b = q.by[s + 1];
          if (b > a) {
            const m = M.stone[s][l];
            this.at(m, T3);
            this.inst(q.b, a);
            draw(m, b - a);
            tris += (m.n / 3) * (b - a);
          }
        }
      this.off();
      if (A2C) g.enable(g.SAMPLE_ALPHA_TO_COVERAGE);
      for (const a of M.arch)
        if (this.sees(...sub(a.ball, cam.c), a.ball[3])) {
          const m = netOf(a, cam.c, [120, 700]);
          g.useProgram(P.arch);
          g.uniform4fv(P.arch.u('put[0]'), a.inst);
          g.bindBuffer(g.ARRAY_BUFFER, m.v);
          for (const [i, n, kind, from] of corners(g)) {
            g.enableVertexAttribArray(i);
            g.vertexAttribPointer(i, n, kind, true, CORNER, from);
          }
          g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i);
          for (const [from, n] of seen(m, (x, y, z, r) => this.sees(x - cam.c[0], y - cam.c[1], z - cam.c[2], r))) {
            g.drawElements(g.TRIANGLES, n, g.UNSIGNED_INT, from * 4);
            tris += n / 3;
          }
        }
      this.off();
      if (A2C) g.enable(g.SAMPLE_ALPHA_TO_COVERAGE);
      g.useProgram(P.tree);
      for (const l of [0, 1, 2])
        for (const k of [0, 1]) {
          const q = d['t' + l + k],
            m = M.tree[k]?.[l];
          if (q.n && m) {
            this.at(m, [...T3, [2, 2, 24]]);
            this.inst(q.b);
            draw(m, q.n);
            tris += (m.n / 3) * q.n;
          }
        }
      g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
      if (this.nH) {
        g.useProgram(P.house);
        this.at(M.house, [...T3, [2, 1, 24]]);
        this.inst(this.iH);
        draw(M.house, this.nH);
        tris += (M.house.n / 3) * this.nH;
      }
      for (const w of this.built) {
        g.useProgram(P.house);
        if (w.turn) {
          w.a[6] = w.turn(time, w.a);
          g.bindBuffer(g.ARRAY_BUFFER, w.b);
          g.bufferSubData(g.ARRAY_BUFFER, 0, w.a);
        }
        this.at(w, [...T3, [2, 1, 24]]);
        this.inst(w.b);
        draw(w, 1);
        tris += w.n / 3;
      }
      this.off();
      g.useProgram(P.land);
      g.uniform1f(P.land.u('QN'), this.QN);
      g.uniform1f(P.land.u('R0'), this.R0);
      const net = M.grid[this.QN];
      this.at(net, [[0, 2, 0]]);
      g.bindBuffer(g.ARRAY_BUFFER, d.land.b);
      g.enableVertexAttribArray(1);
      g.vertexAttribPointer(1, 4, g.FLOAT, false, 16, 0);
      g.vertexAttribDivisor(1, 1);
      draw(net, d.land.n);
      tris += (net.n / 3) * d.land.n;
      this.off();
      if (A2C) g.enable(g.SAMPLE_ALPHA_TO_COVERAGE);
      if ((o.agl ?? 99) < 55 && this.kind !== 1) {
        const N = this.lite ? Math.round(56 * this.level) : 110,
          s = this.lite ? 0.8 : 0.62;
        g.useProgram(P.grass);
        g.uniform2f(P.grass.u('G'), N, s);
        {
          const l = ch?.laid;
          if (l) {
            g.activeTexture(g.TEXTURE15);
            g.bindTexture(g.TEXTURE_2D, this.tCh);
          }
          g.uniform4f(P.grass.u('laid'), l ? l[0] : 0, l ? l[1] : 0, l ? l[2] : 1, l ? 1 : 0);
        }
        this.at(M.tuft, [
          [0, 3, 0],
          [1, 2, 12],
        ]);
        draw(M.tuft, N * N);
        tris += (M.tuft.n / 3) * N * N;
        this.off();
      }
      g.useProgram(P.board);
      if (d.tb.n) {
        this.inst(d.tb.b);
        g.drawArraysInstanced(g.TRIANGLES, 0, 6, d.tb.n);
        tris += d.tb.n * 2;
      }
      for (const [a, b] of this.runs) {
        this.inst(this.iT, a);
        g.drawArraysInstanced(g.TRIANGLES, 0, 6, b - a);
        tris += (b - a) * 2;
      }
      this.off();
      if (this.ringN) {
        g.useProgram(P.ringtree);
        if (this.multi) this.multi.multiDrawArraysWEBGL(g.TRIANGLES, this.rF, 0, this.rC, 0, this.rM);
        else for (let i = 0; i < this.rM; i++) g.drawArrays(g.TRIANGLES, this.rF[i], this.rC[i]);
        tris += this.ringN * 2;
      }
      g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
      this.sea?.draw(e, half);
      if (this.look.deck) {
        if (A2C) g.enable(g.SAMPLE_ALPHA_TO_COVERAGE);
        g.useProgram(P.deck);
        g.uniform1f(P.deck.u('DK'), this.look.deck);
        g.drawArrays(g.TRIANGLES, 0, 48 * 6 * 32);
        g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
      }
      g.depthMask(false);
      g.useProgram(P.sky);
      g.uniformMatrix4fv(P.sky.u('iv'), false, e.iv);
      g.drawArrays(g.TRIANGLES, 0, 3);
      if (this.banks.length) this.bank(cam);
      g.enable(g.BLEND);
      g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
      this.airflow(e);
      if (o.way) this.way(e, o.way, sub(o.me, cam.c));
      if (d.puff.n) {
        g.useProgram(P.puff);
        g.bindBuffer(g.ARRAY_BUFFER, d.puff.b);
        for (const k of [0, 1, 2]) {
          g.enableVertexAttribArray(k);
          g.vertexAttribPointer(k, 4, g.FLOAT, false, 48, k * 16);
          g.vertexAttribDivisor(k, 1);
        }
        g.drawArraysInstanced(g.TRIANGLES, 0, 6, d.puff.n);
        this.off();
      }
      this.glass(e, o);
      g.depthMask(true);
    });
    this.stats = {
      tris: (tris / eyes.length) | 0,
      land: d.land.n,
      near: d.t00.n + d.t01.n,
      mid: d.t10.n + d.t11.n,
      wide: d.t20.n + d.t21.n,
      boards: d.tb.n,
      runs: this.runs.length,
      ring: this.ringN || 0,
      rr: this.ringN ? this.rM : 0,
    };
  }
  // the lines that show how the air moves: new ones are worked out once for both eyes
  airstep(cam, time) {
    const g = this.g,
      L = this.L;
    this.windy = !!L.wind && air.level > 0;
    if (!this.windy) return;
    if (!this.flow) {
      const q = (this.flow = this.lite ? new Streaks(L, 700, 700) : new Streaks(L, 5000, 5000));
      q.tex = this.tex(0, g.RGBA32F, ROW, q.n, { near: 1 });
    }
    const q = this.flow;
    g.activeTexture(g.TEXTURE15);
    g.bindTexture(g.TEXTURE_2D, q.tex);
    for (const [a, n] of q.step(cam.c, cam.F, time, this.lite ? 60 : 700))
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, a, ROW, n, g.RGBA, g.FLOAT, q.data, a * ROW * 4);
  }
  airflow(e) {
    if (!this.windy) return;
    const g = this.g,
      q = this.flow,
      p = this.P.airflow;
    g.useProgram(p);
    g.activeTexture(g.TEXTURE15);
    g.bindTexture(g.TEXTURE_2D, q.tex);
    g.uniform4f(p.u('now'), q.now, ...q.look, q.sets[0].n);
    g.uniform1f(p.u('px'), (2 * this.half[1]) / e.h);
    g.drawArraysInstanced(g.TRIANGLES, 0, this.lite ? 30 : 48, q.n);
  }
  // the flight path (way.js). its points are sent once, what changes is a handful of numbers. then once in front of everything,
  // and a hint of it through what hides it
  waystep(o) {
    const g = this.g,
      q = ribbon(this.L);
    this.rib ??= { t: this.tex(0, g.RGBA32F, HEAD + BACK + MOST, 1, { near: 1 }) };
    g.activeTexture(g.TEXTURE15);
    g.bindTexture(g.TEXTURE_2D, this.rib.t);
    if (this.rib.q !== q) {
      this.rib.q = q;
      g.texSubImage2D(g.TEXTURE_2D, 0, HEAD + BACK, 0, q.n, 1, g.RGBA, g.FLOAT, q.o);
    }
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, HEAD + BACK, 1, g.RGBA, g.FLOAT, o);
  }
  way(e, o, b) {
    const g = this.g,
      p = this.P.way,
      n = this.rib.q.n,
      l = len(b);
    g.useProgram(p);
    g.activeTexture(g.TEXTURE15);
    g.bindTexture(g.TEXTURE_2D, this.rib.t);
    g.uniform1f(p.u('px'), (2 * this.half[1]) / e.h);
    g.uniform4f(p.u('body'), ...mul(b, 1 / (l || 1)), l > 2 ? Math.cos(Math.min(1.2, 1.6 / l)) : 2);
    for (const hid of [1, 0]) {
      g.depthFunc(hid ? g.GREATER : g.LEQUAL);
      g.uniform1f(p.u('hid'), hid);
      g.uniform1f(p.u('which'), 0);
      g.drawArrays(g.TRIANGLES, 0, 6 * (n - 1));
      if (o[5] > 0) {
        g.uniform1f(p.u('which'), 1);
        g.drawArrays(g.TRIANGLES, 0, 6 * (BACK - 1));
      }
    }
  }
  // banks of cloud, the farthest first. from outside one sees the front of a box, and what stands before it hides it. from inside
  // only its back is there
  bank(cam) {
    const g = this.g,
      p = this.P.bank,
      c = cam.c;
    g.useProgram(p);
    g.enable(g.BLEND);
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    g.enable(g.CULL_FACE);
    g.activeTexture(g.TEXTURE21);
    g.bindTexture(...[...this.units[21]].reverse());
    const far = q => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]);
    for (const q of [...this.banks].sort((a, b) => far(b) - far(a))) {
      if (!this.sees(q[0] - c[0], q[1] - c[1], q[2] - c[2], Math.hypot(q[3], q[4], q[5]))) continue;
      const x = c[0] - q[0],
        z = c[2] - q[2],
        in_ =
          Math.abs(x * q[6] + z * q[7]) < q[4] + 2 &&
          Math.abs(z * q[6] - x * q[7]) < q[5] + 2 &&
          Math.abs(c[1] - q[1]) < q[3] + 2;
      g.cullFace(in_ ? g.FRONT : g.BACK);
      if (in_) g.disable(g.DEPTH_TEST);
      g.uniform4f(p.u('a'), q[0], q[1], q[2], q[3]);
      g.uniform4f(p.u('b'), q[4], q[5], q[6], q[7]);
      g.drawArrays(g.TRIANGLES, 0, 36);
      if (in_) g.enable(g.DEPTH_TEST);
    }
    g.cullFace(g.BACK);
    g.disable(g.CULL_FACE);
  }
  // what lies over the picture: the tunnel, a veil, signs and pointers
  glass(e, o) {
    const g = this.g;
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.disable(g.DEPTH_TEST);
    if (o.tunnel > 0.01) {
      g.useProgram(this.B0.tunnel);
      g.uniformMatrix4fv(this.B0.tunnel.u('hp'), false, e.hp);
      g.uniform2f(this.B0.tunnel.u('ring'), 1.15 - 0.62 * o.tunnel, Math.min(1, o.tunnel * 3));
      g.drawArrays(g.TRIANGLES, 0, 480);
    }
    if (o.veil?.[3] > 0.002) {
      g.useProgram(this.B0.veil);
      g.uniform4f(this.B0.veil.u('tone_'), ...o.veil);
      g.drawArrays(g.TRIANGLES, 0, 3);
    }
    if (o.map && this.mini) this.model(o.map);
    // the figure of the flight school (schoolvr.js), before everything that is far away
    if (o.shows) {
      g.depthRange(0, 0.01);
      o.shows(e.vp);
      g.depthRange(0, 1);
      g.depthMask(false);
      g.disable(g.DEPTH_TEST);
      g.bindVertexArray(this.va);
    }
    for (const s of o.signs || []) {
      if (s.a <= 0.01) continue;
      g.useProgram(this.B0.panel);
      g.activeTexture(g.TEXTURE15);
      g.bindTexture(g.TEXTURE_2D, s.t);
      g.uniformMatrix4fv(this.B0.panel.u('m'), false, s.m);
      g.uniform4f(this.B0.panel.u('box'), s.w, s.h, s.k ?? 1, 0);
      g.uniform4f(this.B0.panel.u('tone_'), 1, 1, 1, s.a);
      g.drawArrays(g.TRIANGLES, 0, 6);
    }
    for (const r of o.rays || []) {
      g.useProgram(this.B0.line);
      g.uniform3fv(this.B0.line.u('A'), r.a);
      g.uniform3fv(this.B0.line.u('D'), r.d);
      g.uniform4f(this.B0.line.u('tone_'), ...r.c, r.w || 0.0035);
      g.drawArrays(g.TRIANGLES, 0, 6);
    }
  }
  // builds the small model anew, for other lines: [{path, finish}], or the one line of the place
  mountain(lines) {
    const g = this.g,
      m = this.mini;
    if (m) {
      g.deleteBuffer(m.v);
      g.deleteBuffer(m.i);
    }
    const r = relief(this.L, this.look, lines, this.lite ? 110 : 200);
    return (this.mini = { ...r, v: this.buf(r.v), i: this.buf(r.i, 1) });
  }
  // the small model. it hides itself as it should, but nothing in the world hides it: it has the nearest hundredth of the depth
  // to itself. m: where it is and how big, lit: which line is meant (the others are drawn greyer), tone: its colour if not its
  // own, flown: metres of that line, who: [{m, c}] the arrows
  model(o) {
    const g = this.g,
      p = this.P.mini,
      M = this.mini,
      part = (a, b) => g.drawElements(g.TRIANGLES, b - a, g.UNSIGNED_INT, a * 4),
      U = (m, tone, thin) => {
        g.uniformMatrix4fv(p.u('m'), false, m);
        g.uniform4f(p.u('tone_'), ...tone);
        g.uniform1f(p.u('thin'), thin);
      };
    g.useProgram(p);
    g.uniform3fv(p.u('from'), M.from);
    g.uniform1f(p.u('flown'), o.flown);
    g.bindBuffer(g.ARRAY_BUFFER, M.v);
    [
      [0, 3, g.FLOAT, false, 0],
      [1, 4, g.UNSIGNED_BYTE, true, 12],
      [2, 1, g.FLOAT, false, 16],
    ].forEach(([l, n, t, z, s]) => {
      g.enableVertexAttribArray(l);
      g.vertexAttribDivisor(l, 0);
      g.vertexAttribPointer(l, n, t, z, 20, s);
    });
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, M.i);
    g.enable(g.DEPTH_TEST);
    g.depthMask(true);
    g.depthRange(0, 0.01);
    U(o.m, [0, 0, 0, 0], 1);
    g.enable(g.CULL_FACE);
    part(0, M.ground);
    g.disable(g.CULL_FACE);
    part(M.ground, M.edge);
    // what lies behind a ridge shows through it faintly
    const rest = thin => {
      M.parts.forEach(([a, b], k) => {
        if (k === (o.lit || 0)) U(o.m, o.tone || [0, 0, 0, 0], thin);
        else if (thin < 1) return;
        else U(o.m, [0.5, 0.58, 0.7, 1], 1);
        part(a, b);
      });
      for (const w of o.who) {
        U(w.m, [...w.c, 1], thin);
        part(M.flag, M.all);
      }
    };
    g.depthFunc(g.GREATER);
    g.depthMask(false);
    rest(0.38);
    g.depthFunc(g.LEQUAL);
    g.depthMask(true);
    rest(1);
    g.depthMask(false);
    g.depthRange(0, 1);
    g.disable(g.DEPTH_TEST);
    this.off();
  }
  // nothing there yet but the signs
  blank(fb, eyes, o) {
    const g = this.g;
    if (g.isContextLost()) return;
    g.bindVertexArray(this.va);
    this.off();
    g.disable(g.CULL_FACE);
    g.disable(g.SCISSOR_TEST);
    g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.depthMask(true);
    g.clearColor(0.02, 0.03, 0.05, 1);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.depthMask(false);
    eyes.forEach(e => {
      g.viewport(e.x, e.y, e.w, e.h);
      g.bindBuffer(g.UNIFORM_BUFFER, this.ub);
      g.bufferSubData(g.UNIFORM_BUFFER, 512, e.vp);
      g.bindBufferRange(g.UNIFORM_BUFFER, 0, this.ub, 512, 512);
      this.glass(e, { ...o, veil: null, tunnel: 0 });
    });
    g.depthMask(true);
    g.disable(g.BLEND);
  }
  // a sign: a canvas that can be shown in the air
  sign(w, h) {
    const g = this.g,
      cv = new OffscreenCanvas(w, h),
      x = cv.getContext('2d');
    g.activeTexture(g.TEXTURE15);
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    g.texStorage2D(g.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, g.RGBA8, w, h);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    return {
      x,
      cv,
      t,
      a: 0,
      w: 1,
      h: h / w,
      m: null,
      send: () => {
        g.activeTexture(g.TEXTURE15);
        g.bindTexture(g.TEXTURE_2D, t);
        g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, cv);
        g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        g.generateMipmap(g.TEXTURE_2D);
      },
    };
  }
}
