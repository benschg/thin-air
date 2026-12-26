// Before the jump: the mountain as a model on the table, every line down it as a rope, and the one that is chosen drawn from the
// side.
import { FINE, CELL, DS, linesOf } from './courses.js';
import { LOOK } from './look.js';
import { unpack } from './land.js';
import { study, faces, LEVEL } from './study.js';
import { best, keep, record, medals, goals, coins } from './records.js';
import { tag, chosen } from './suits.js';
import { $, el } from './dom.js';
import { program } from './program.js';
import { clamp, mix, cross, sub, dot, nrm, wrap } from './math.js';
const NS = 'http://www.w3.org/2000/svg',
  n0 = x => Math.round(x).toLocaleString('en'),
  SUN = [1, 0.77, 0.42],
  INK = [1, 0.97, 0.91],
  SWAY = 0.62,
  TILT = 0.52,
  big = () => clamp(innerHeight / 1000, 1, 2); // big: lines and numbers grow with a large window
const svg = (t, a) => {
    const e = document.createElementNS(NS, t);
    for (const k in a) e.setAttribute(k, a[k]);
    return e;
  },
  touch = () => matchMedia('(pointer:coarse)').matches;
// ---------- the model: one pass that works out slopes, hollows and shadows once, then land, sides, ropes
const VQ = `#version 300 es
out vec2 u;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);u=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D; uniform sampler2D tH; const float N=${FINE}.,C=${CELL}.;
float H(vec2 p) {
  vec2 q=clamp(p/C,vec2(0.),vec2(N-1.01)); ivec2 i=ivec2(q); vec2 f=fract(q);
  return mix(mix(texelFetch(tH,i,0).r,texelFetch(tH,i+ivec2(1,0),0).r,f.x),
    mix(texelFetch(tH,i+ivec2(0,1),0).r,texelFetch(tH,i+ivec2(1,1),0).r,f.x),f.y);
}
`;
const FBAKE =
  HEAD +
  `
in vec2 u; out vec4 o; uniform vec3 sun; uniform float water; uniform int far;
void main() {
  vec2 p=u*N*C; float w=water,h=max(H(p),w),e=4.;
  vec3 n=normalize(vec3(max(H(p-vec2(e,0)),w)-max(H(p+vec2(e,0)),w),2.*e,max(H(p-vec2(0,e)),w)-max(H(p+vec2(0,e)),w)));
  float a=0.; for(int k=0;k<16;k++){float t=float(k)*2.39996,r=k<8?45.:150.;a+=clamp((H(p+vec2(cos(t),sin(t))*r)-h)/r,-.2,1.2);}
  a=clamp(1.-a/16.*1.5,.25,1.);
  float s=1.,t=7.;
  for(int k=0;k<far;k++) {
    vec3 q=vec3(p.x,h+2.,p.y)+sun*t; if(q.x<0.||q.z<0.||q.x>N*C||q.z>N*C)break; s=min(s,1.+(q.y-H(q.xz))/(t*.05+3.));
    if(s<=0.)break; t*=1.115;
  }
  o=vec4(n.xz*.5+.5,a,clamp(s,0.,1.));
}`;
const VLAND =
  HEAD +
  `
uniform mat4 m; uniform vec4 box; uniform float base; uniform ivec2 n; out vec2 xz; out float hh;
void main() {
  ivec2 g=ivec2(gl_VertexID%(n.x+1),gl_VertexID/(n.x+1)); xz=box.xy+box.zw*vec2(g)/vec2(n); hh=H(xz);
  gl_Position=m*vec4(xz.x,max(hh,base),xz.y,1.);
}`;
const FLAND = `#version 300 es
precision highp float; uniform sampler2D tN,tP; uniform vec3 sun; uniform float water,snow; uniform int kind; in vec2 xz;
in float hh; out vec4 o;
float line(float h,float d,float w){float f=(.5-abs(fract(h/d)-.5))*d/max(fwidth(h),1e-4);return smoothstep(w+.6,w-.4,f);}
void main() {
  vec4 b=texture(tN,(xz/${CELL}.+.5)/${FINE}.); vec2 e=b.xy*2.-1.; vec3 n=normalize(vec3(e.x,sqrt(max(.02,1.-dot(e,e))),e.y));
  vec3 c;
  if(kind==3) {
    c=texture(tP,(xz/1.5+1.)/4096.).rgb; float l=dot(c,vec3(.3,.55,.15)); c=mix(vec3(l),c,.80);
    c=mix(c,vec3(.52,.51,.48)*(.45+l),.16)*1.12;
  }
  else {
    vec3 rock=kind==1?vec3(.62,.36,.23):vec3(.50,.49,.47); float lim=kind==2?980.:2230.;
    vec3 low=kind==1?vec3(.74,.52,.34):mix(vec3(.50,.47,.40),vec3(.31,.41,.22),smoothstep(lim+150.,lim-150.,hh));
    c=mix(rock,low,smoothstep(.55,.78,n.y));
    if(kind==0)c=mix(c,vec3(.16,.25,.15),smoothstep(2150.,1850.,hh)*smoothstep(.62,.80,n.y)*.7);
    if(kind==2)c=mix(c,vec3(.17,.26,.17),smoothstep(700.,420.,hh)*smoothstep(.62,.80,n.y)*.6);
    c=mix(c,vec3(.90,.93,.97),smoothstep(snow-120.,snow+200.,hh)*smoothstep(.48,.66,n.y));
    if(kind==1)c*=.93+.07*sin(hh*.17+sin(hh*.043)*2.);
  }
  float d=max(0.,dot(n,sun))*b.w; vec3 lit=vec3(.44,.49,.58)*(.45+.55*b.z)*(.75+.25*n.y)+vec3(1.10,1.02,.88)*d*.98; c*=lit;
  bool wet=hh<=water; if(wet)c=vec3(.13,.22,.30)+.05*d;
  float k=wet?0.:line(hh,100.,.35)*.20+line(hh,500.,.75)*.22; k*=1.-smoothstep(22.,60.,fwidth(hh)); c=mix(c,vec3(.04,.05,.07),k);
  o=vec4(pow(c,vec3(.94)),1.);
}`;
const VFLAT = `#version 300 es
precision highp float;uniform mat4 m;layout(location=0)in vec4 a;out float k;void main(){k=a.w;gl_Position=m*vec4(a.xyz,1.);}`,
  FSIDE = `#version 300 es
precision highp float;in float k;out vec4 o;void main(){o=vec4(mix(vec3(.050,.062,.082),vec3(.17,.185,.205),k),1.);}`,
  FWALL = `#version 300 es
precision highp float;uniform vec3 col;in float k;out vec4 o;void main(){float a=.07+.21*k*k;o=vec4(col*a,a);}`;
// a rope is as wide on the glass wherever it is
const VROPE = `#version 300 es
precision highp float; uniform mat4 m; uniform vec2 res; uniform float wide,push; layout(location=0)in vec4 a;
layout(location=1)in vec4 t; out float s,e;
void main() {
  vec4 p=m*vec4(a.xyz,1.),q=m*vec4(a.xyz+t.xyz*6.,1.); vec2 d=(q.xy/q.w-p.xy/p.w)*res; float l=length(d);
  d=l>1e-5?d/l:vec2(1.,0.); p.xy+=vec2(-d.y,d.x)*t.w*wide/res*p.w; p.z-=push*p.w; s=a.w; e=t.w; gl_Position=p;
}`;
const FROPE = `#version 300 es
precision highp float; uniform vec4 col; uniform vec3 done; uniform float upto,wide; in float s,e; out vec4 o;
void main(){float a=col.a*smoothstep(1.,1.-1.4/wide,abs(e));vec3 c=s<upto?done:col.rgb;o=vec4(c*a,a);}`;
class Model {
  constructor(cv) {
    this.cv = cv;
    const g = (this.g = cv.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' }));
    if (!g) throw new Error('This browser draws no model');
    this.P = {};
    this.mine = [];
    for (const [k, v, f] of [
      ['bake', VQ, FBAKE],
      ['land', VLAND, FLAND],
      ['side', VFLAT, FSIDE],
      ['wall', VFLAT, FWALL],
      ['rope', VROPE, FROPE],
    ]) {
      const p = program(g, v, f, k);
      p.check();
      const u = {};
      for (let i = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
        const n = g.getActiveUniform(p, i).name;
        u[n] = g.getUniformLocation(p, n);
      }
      this.P[k] = { p, u };
    }
  }
  tex(one) {
    const g = this.g,
      t = g.createTexture();
    this.mine.push(() => g.deleteTexture(t));
    g.bindTexture(g.TEXTURE_2D, t);
    if (one) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, one);
    for (const [k, v] of [
      [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE],
      [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE],
      [g.TEXTURE_MIN_FILTER, g.LINEAR],
      [g.TEXTURE_MAG_FILTER, g.LINEAR],
    ])
      g.texParameteri(g.TEXTURE_2D, k, v);
    return t;
  }
  buf(a, k) {
    const g = this.g,
      b = g.createBuffer();
    this.mine.push(() => g.deleteBuffer(b));
    g.bindBuffer(k, b);
    g.bufferData(k, a, g.STATIC_DRAW);
  }
  vao(L) {
    const g = this.g,
      v = g.createVertexArray();
    this.mine.push(() => g.deleteVertexArray(v));
    g.bindVertexArray(v);
    L.forEach((a, i) => {
      this.buf(a, g.ARRAY_BUFFER);
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, 4, g.FLOAT, false, 0, 0);
    });
    return v;
  }
  clear() {
    for (const f of this.mine) f();
    this.mine = [];
    this.ropes = null;
  }
  // the land inside box, with the lines on it
  land(c, H, box, lines, at) {
    this.clear();
    const g = this.g,
      small = touch();
    this.c = c;
    this.box = box;
    const a = c.sun.az / 57.29578,
      e = Math.max(27, c.sun.el) / 57.29578;
    this.sun = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
    this.water = c.water > -1e3 ? c.water : -1e4;
    this.tP = this.tex(new Uint8Array([120, 122, 112, 255]));
    this.tH = this.tex();
    g.texStorage2D(g.TEXTURE_2D, 1, g.R32F, FINE, FINE);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, FINE, FINE, g.RED, g.FLOAT, H);
    this.tN = this.tex();
    g.texStorage2D(g.TEXTURE_2D, Math.log2(FINE) + 1, g.RGBA8, FINE, FINE);
    const f = g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER, f);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.tN, 0);
    g.viewport(0, 0, FINE, FINE);
    g.disable(g.BLEND);
    g.disable(g.DEPTH_TEST);
    const q = this.use('bake');
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.tH);
    g.uniform3fv(q.sun, this.sun);
    g.uniform1f(q.water, this.water);
    g.uniform1i(q.far, small ? 26 : 52);
    g.bindVertexArray(null);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.deleteFramebuffer(f);
    this.sharp(this.tN);
    const st = small ? 18 : 9,
      nx = (this.nx = Math.round((box[2] - box[0]) / st)),
      nz = (this.nz = Math.round((box[3] - box[1]) / st)),
      I = new Uint32Array(nx * nz * 6);
    for (let j = 0, k = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const o = j * (nx + 1) + i,
          p = o + nx + 1;
        I[k++] = o;
        I[k++] = p;
        I[k++] = o + 1;
        I[k++] = o + 1;
        I[k++] = p;
        I[k++] = p + 1;
      }
    this.vLand = this.vao([]);
    this.buf(I, g.ELEMENT_ARRAY_BUFFER);
    this.nLand = I.length;
    let lo = 1e9,
      hi = -1e9;
    for (let j = 0; j <= nz; j += 2)
      for (let i = 0; i <= nx; i += 2) {
        const h = Math.max(this.water, at(mix(box[0], box[2], i / nx), mix(box[1], box[3], j / nz)));
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
    this.lo = lo;
    this.hi = hi;
    const foot = (this.foot = lo - Math.max(90, (hi - lo) * 0.09));
    // the cut edges of the block
    const S = [],
      ring = [];
    for (let i = 0; i <= nx; i++) ring.push([mix(box[0], box[2], i / nx), box[1]]);
    for (let j = 1; j <= nz; j++) ring.push([box[2], mix(box[1], box[3], j / nz)]);
    for (let i = nx - 1; i >= 0; i--) ring.push([mix(box[0], box[2], i / nx), box[3]]);
    for (let j = nz - 1; j >= 0; j--) ring.push([box[0], mix(box[1], box[3], j / nz)]);
    for (const [x, z] of ring) S.push(x, Math.max(at(x, z), lo), z, 1, x, foot, z, 0);
    this.vSide = this.vao([new Float32Array(S)]);
    this.nSide = ring.length * 2;
    this.ropes = lines.map(l => {
      const P = l.path.P,
        n = l.n,
        A = [],
        T = [],
        W = [];
      for (let i = 0; i <= n; i++) {
        const p = P[i],
          d = nrm(sub(P[Math.min(n, i + 2)], P[Math.max(0, i - 2)]));
        for (const e of [-1, 1]) {
          A.push(p[0], p[1], p[2], i * DS);
          T.push(...d, e);
        }
        W.push(p[0], p[1], p[2], 1, p[0], Math.min(p[1], l.G[i]), p[2], 0);
      }
      return { v: this.vao([new Float32Array(A), new Float32Array(T)]), n: (n + 1) * 2, w: this.vao([new Float32Array(W)]) };
    });
    g.bindVertexArray(null);
  }
  sharp(t) {
    const g = this.g,
      x = g.getExtension('EXT_texture_filter_anisotropic');
    g.bindTexture(g.TEXTURE_2D, t);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    if (x) g.texParameterf(g.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  photo(im) {
    const g = this.g,
      t = this.tex();
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, im);
    this.sharp(t);
    this.tP = t;
  }
  use(k) {
    const { p, u } = this.P[k];
    this.g.useProgram(p);
    return u;
  }
  // where a place stands on the glass, in css pixels
  see(p) {
    const m = this.m,
      w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [
      (0.5 + (0.5 * (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12])) / w) * this.w,
      (0.5 - (0.5 * (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13])) / w) * this.h,
      w,
    ];
  }
  // the eye turns round the point aim. stage: the part of the window that is free for the model
  look(yaw, pitch, dist, stage, aim) {
    const F = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)],
      R = [Math.cos(yaw), 0, Math.sin(yaw)],
      U = cross(R, F),
      e = aim.map((v, i) => v - F[i] * dist),
      h = this.h,
      w = this.w,
      fy = (stage[3] - stage[1]) / h / Math.tan(0.3),
      fx = (fy * h) / w,
      ox = (stage[0] + stage[2]) / w - 1,
      oy = 1 - (stage[1] + stage[3]) / h,
      n = dist * 0.12,
      f = dist * 4,
      A = (f + n) / (f - n),
      B = (-2 * f * n) / (f - n),
      m = new Float32Array(16),
      d = [-dot(R, e), -dot(U, e), -dot(F, e)];
    for (let j = 0; j < 4; j++) {
      const r = j < 3 ? R[j] : d[0],
        u = j < 3 ? U[j] : d[1],
        v = j < 3 ? F[j] : d[2];
      m[j * 4] = fx * r + ox * v;
      m[j * 4 + 1] = fy * u + oy * v;
      m[j * 4 + 2] = A * v + (j === 3 ? B : 0);
      m[j * 4 + 3] = v;
    }
    this.m = m;
  }
  size() {
    const cv = this.cv,
      k = Math.min(devicePixelRatio || 1, 2);
    this.w = cv.clientWidth;
    this.h = cv.clientHeight;
    const w = Math.max(1, Math.round(this.w * k)),
      h = Math.max(1, Math.round(this.h * k));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
  }
  draw(at, over, upto) {
    const g = this.g,
      m = this.m,
      b = this.box;
    g.viewport(0, 0, this.cv.width, this.cv.height);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LEQUAL);
    g.disable(g.BLEND);
    let u = this.use('land');
    const K = LOOK[this.c.name];
    g.uniformMatrix4fv(u.m, false, m);
    g.uniform4f(u.box, b[0], b[1], b[2] - b[0], b[3] - b[1]);
    g.uniform1f(u.base, this.water);
    g.uniform2i(u.n, this.nx, this.nz);
    g.uniform1i(u.tH, 0);
    g.uniform1i(u.tN, 1);
    g.uniform1i(u.tP, 2);
    g.uniform3fv(u.sun, this.sun);
    g.uniform1f(u.water, this.water);
    g.uniform1i(u.kind, K.kind);
    g.uniform1f(u.snow, K.snow);
    [this.tH, this.tN, this.tP].forEach((t, i) => {
      g.activeTexture(g.TEXTURE0 + i);
      g.bindTexture(g.TEXTURE_2D, t);
    });
    g.bindVertexArray(this.vLand);
    g.drawElements(g.TRIANGLES, this.nLand, g.UNSIGNED_INT, 0);
    u = this.use('side');
    g.uniformMatrix4fv(u.m, false, m);
    g.bindVertexArray(this.vSide);
    g.drawArrays(g.TRIANGLE_STRIP, 0, this.nSide);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.depthMask(false);
    u = this.use('wall');
    g.uniformMatrix4fv(u.m, false, m);
    g.uniform3fv(u.col, SUN);
    g.bindVertexArray(this.ropes[at].w);
    g.drawArrays(g.TRIANGLE_STRIP, 0, this.ropes[at].n);
    u = this.use('rope');
    g.uniformMatrix4fv(u.m, false, m);
    g.uniform2f(u.res, this.w, this.h);
    const rope = (i, wide, col, a, hid, done = col, to = -1) => {
      g.uniform1f(u.wide, wide * big());
      g.uniform4f(u.col, ...col, a);
      g.uniform3fv(u.done, done);
      g.uniform1f(u.upto, to);
      g.uniform1f(u.push, hid ? 0 : 0.0011);
      g.depthFunc(hid ? g.ALWAYS : g.LEQUAL);
      g.bindVertexArray(this.ropes[i].v);
      g.drawArrays(g.TRIANGLE_STRIP, 0, this.ropes[i].n);
    };
    // first faintly, also where the mountain hides them, then what can be seen
    this.ropes.forEach((r, i) => {
      if (i === at) return;
      const o = i === over;
      rope(i, 1.9, INK, 0.22, true);
      rope(i, o ? 5.6 : 4.2, [0.03, 0.05, 0.09], 0.5, false);
      rope(i, o ? 3.4 : 2.2, INK, o ? 1 : 0.82, false);
    });
    rope(at, 6, [0.03, 0.05, 0.09], 0.22, true);
    rope(at, 3, SUN, 0.55, true);
    rope(at, 7, [0.03, 0.05, 0.09], 0.6, false);
    if (upto >= 0) rope(at, 4, INK, 0.55, false, SUN, upto);
    else rope(at, 4, SUN, 1, false);
    g.depthMask(true);
    g.bindVertexArray(null);
  }
  free() {
    this.g.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
export class Plan {
  // o: {near(c), photo(c), way(c,id)}: the same files as for the flight, nothing is fetched twice
  constructor(o) {
    this.o = o;
    this.box = $('plan');
    this.open = false;
    this.over = -1;
    this.tags = [];
    const cv = $('p_model');
    let drag = null,
      pts = new Map(),
      pin = 0;
    cv.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      drag = { x: e.clientX, y: e.clientY, go: 0 };
      cv.setPointerCapture(e.pointerId);
      pin = 0;
    });
    cv.addEventListener('pointermove', e => {
      if (pts.size === 2 && pts.has(e.pointerId)) {
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        const [a, b] = [...pts.values()],
          d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pin) this.near(pin / d);
        pin = d;
        if (drag) drag.go = 99;
        return;
      }
      if (!drag) {
        this.hover(this.pick(e.clientX, e.clientY));
        return;
      }
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      drag.go += Math.abs(dx) + Math.abs(dy);
      if (drag.go > 5) this.turn(dx * 0.0058, dy * 0.0045);
      drag.x = e.clientX;
      drag.y = e.clientY;
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (drag && drag.go <= 5 && e.type === 'pointerup') {
        const i = this.pick(e.clientX, e.clientY, e.pointerType === 'touch' ? 26 : 14);
        if (i >= 0) this.set(i);
      }
      if (!pts.size) drag = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => this.hover(-1));
    cv.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        this.near(Math.exp(clamp(e.deltaY, -120, 120) * 0.0011));
      },
      { passive: false },
    );
    const pr = $('p_side'),
      cur = e => {
        const r = pr.getBoundingClientRect();
        if (this.L) this.point = clamp((e.clientX - r.left - this.X0) / (r.width - this.X0 - this.X1), 0, 1);
      };
    pr.addEventListener('pointermove', cur);
    pr.addEventListener('pointerdown', cur);
    pr.addEventListener('pointerleave', () => (this.point = null));
    addEventListener('resize', () => {
      if (this.open && this.L) {
        this.side();
        this.fit();
      }
    });
  }
  // resolves with the line that is to be flown, or with nothing: back to the mountains
  show(c, base) {
    Object.assign(this, {
      c,
      lines: linesOf(c),
      open: true,
      L: null,
      on: false,
      point: null,
      busy: false,
      upto: -1,
      zoom: 1,
      yaw: 0,
      pitch: TILT,
      still: 0,
      sway: 0,
      over: -1,
      t0: performance.now(),
    });
    const was = best('ways')?.[c.name] || '';
    this.at = Math.max(
      0,
      this.lines.findIndex(l => l.id === was),
    );
    $('p_name').textContent = c.title;
    $('p_pic').style.backgroundImage = `url(assets/start_${c.name}.webp)`;
    $('p_go').hidden = false;
    $('p_load').hidden = true;
    $('p_note').textContent = '';
    $('p_tags').replaceChildren();
    this.tags = [];
    $('p_side').replaceChildren();
    $('p_dot').hidden = true;
    this.rows();
    this.box.hidden = false;
    this.box.classList.remove('gone', 'load', 'seen');
    void this.box.offsetWidth;
    this.box.classList.add('on');
    this.box.focus({ preventScroll: true });
    const my = (this.turnNo = (this.turnNo || 0) + 1),
      mine = () => this.open && this.turnNo === my;
    this.load(c, base, mine).catch(e => {
      console.warn(e);
      if (mine()) $('p_note').textContent = 'The model cannot be shown here. The lines can still be chosen and flown.';
    });
    return new Promise(f => (this.end = f));
  }
  async load(c, base, mine) {
    const photo = c.real
      ? this.o.photo(c).then(b =>
          createImageBitmap(new Blob([b], { type: 'image/webp' }), {
            colorSpaceConversion: 'none',
            ...(touch() ? { resizeWidth: 2048, resizeHeight: 2048 } : {}),
          }),
        )
      : null;
    photo?.catch(() => {});
    const [near, ...more] = await Promise.all([this.o.near(c), ...this.lines.map(l => (l.id ? this.o.way(c, l.id) : base))]);
    if (!mine()) return;
    const [low, q] = base.near || [0, 12],
      H = unpack(near, FINE, q, low),
      at = (x, z) => {
        x = clamp(x / CELL, 0, FINE - 1.01);
        z = clamp(z / CELL, 0, FINE - 1.01);
        const i = x | 0,
          j = z | 0,
          u = x - i,
          v = z - j,
          o = j * FINE + i;
        return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + FINE] * (1 - u) + H[o + FINE + 1] * u) * v;
      };
    this.L = this.lines.map((l, i) => study(l, more[i], at, c.water > -1e3 ? c.water : -1e4));
    for (const l of this.L) if (l.spot) l.land = [l.spot[0], Math.max(c.water, at(...l.spot)), l.spot[1]];
    this.rows();
    this.side();
    // the piece of land that is shown: all lines and what lies beside them
    let b = [1e9, 1e9, -1e9, -1e9];
    for (const l of this.L)
      for (let i = 0; i <= l.n + (l.land ? 1 : 0); i++) {
        const p = i > l.n ? l.land : l.path.P[i];
        b = [Math.min(b[0], p[0]), Math.min(b[1], p[2]), Math.max(b[2], p[0]), Math.max(b[3], p[2])];
      }
    const M = 650;
    b = [b[0] - M, b[1] - M, b[2] + M, b[3] + M];
    const wide = b[2] - b[0],
      deep = b[3] - b[1],
      need = 0.74 * Math.max(wide, deep),
      dx = Math.max(0, need - wide) / 2,
      dz = Math.max(0, need - deep) / 2;
    b = [b[0] - dx, b[1] - dz, b[2] + dx, b[3] + dz].map(v => clamp(v, 24, 6120));
    this.model = this.model || new Model($('p_model'));
    this.model.land(c, H, b, this.L, at);
    // look at the face the lines come down, from the valley
    this.faces = faces(this.L, at, 0.42);
    this.yaw0 = this.faces[this.at];
    this.fit();
    this.marks();
    this.last = performance.now();
    this.on = true;
    requestAnimationFrame(t => this.frame(t, mine));
    setTimeout(
      () => {
        if (mine()) this.box.classList.add('seen');
      },
      photo ? 700 : 0,
    );
    if (photo) {
      const im = await photo;
      if (mine()) {
        this.model.photo(im);
        this.box.classList.add('seen');
      }
      im.close();
    }
  }
  frame(now, mine) {
    if (!mine()) return;
    if (this.asleep) {
      requestAnimationFrame(t => this.frame(t, mine));
      return;
    }
    const dt = clamp((now - this.last) / 1e3, 0, 0.05),
      calm = matchMedia('(prefers-reduced-motion:reduce)').matches,
      m = this.model,
      off = wrap(this.faces[this.at] - this.yaw0);
    this.last = now;
    this.yaw0 += calm ? off : clamp(off * (1 - Math.exp(-4 * dt)), -2.2 * dt, 2.2 * dt);
    this.still -= dt;
    if (this.still < 0 && !calm && !this.busy) this.sway += dt;
    m.size();
    m.look(this.yaw0 + this.yaw + Math.sin(this.sway * 0.1) * SWAY, this.pitch, this.dist * this.zoom, this.stage, this.aim);
    m.draw(this.at, this.over, this.upto);
    // somebody flies down the chosen line, or stands where the pointer is
    const l = this.L[this.at],
      k = this.point ?? (calm || this.busy ? null : (Math.max(0, now - this.t0) / 14e3) % 1.12),
      show = k !== null && k <= 1,
      dot_ = $('p_dot');
    dot_.hidden = !show;
    $('p_cur').setAttribute('visibility', show ? 'visible' : 'hidden');
    if (show) {
      const i = k * l.n,
        s = m.see(l.path.at(i * DS));
      dot_.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px)`;
      this.cursor(i);
    }
    $('p_read').textContent = this.point !== null && show ? this.said(k) : '';
    // numbers where the lines begin, rings where they end. numbers that would lie on each other move apart
    const put = [];
    this.tags.forEach(([a, b, g], i) => {
      const q = this.L[i],
        s = m.see(q.path.P[0]),
        e = m.see(q.path.P[q.n]);
      const k = big();
      let x = s[0],
        y = s[1] - 21 * k;
      for (const o of put) if (Math.abs(o[0] - x) < 28 * k && Math.abs(o[1] - y) < 26 * k) x = o[0] + (x >= o[0] ? 29 : -29) * k;
      put.push([x, y]);
      a.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      b.style.transform = `translate(${e[0].toFixed(1)}px,${e[1].toFixed(1)}px)`;
      if (g) {
        const o = m.see(q.land);
        g.style.transform = `translate(${o[0].toFixed(1)}px,${o[1].toFixed(1)}px)`;
      }
    });
    requestAnimationFrame(t => this.frame(t, mine));
  }
  // the free part of the window, and how far away the eye must be for the block to fit into it
  fit() {
    const m = this.model;
    if (!m?.ropes) return;
    m.size();
    const r = $('p_stage').getBoundingClientRect(),
      b = m.box,
      lo = m.foot,
      hi = Math.max(m.hi, ...this.L.map(l => l.path.P[0][1]));
    this.stage = [r.left, r.top, r.right, r.bottom];
    this.aim = [(b[0] + b[2]) / 2, mix(lo, hi, 0.42), (b[1] + b[3]) / 2];
    const fits = d => {
      for (const y of new Set(this.faces))
        for (const o of [-SWAY, -SWAY / 2, 0, SWAY / 2, SWAY]) {
          m.look(y + o, TILT, d, this.stage, this.aim);
          const out = (p, y) => {
            const q = m.see(p);
            return q[2] <= 0 || q[0] < r.left || q[0] > r.right || q[1] < r.top + y || q[1] > r.bottom;
          };
          for (let k = 0; k < 8; k++)
            if (out([b[k & 1 ? 2 : 0], k & 4 ? mix(lo, hi, 0.55) : lo, b[k & 2 ? 3 : 1]], 0)) return false;
          for (const l of this.L) if (out(l.path.P[0], 32)) return false;
        }
      return true;
    };
    let a = 2e3,
      z = 6e4;
    for (let k = 0; k < 18; k++) {
      const d = (a + z) / 2;
      if (fits(d)) z = d;
      else a = d;
    }
    this.dist = z * 0.94;
  }
  marks() {
    const host = $('p_tags');
    this.tags = this.L.map((l, i) => {
      const a = el('button', 'p_no', i + 1);
      a.type = 'button';
      a.tabIndex = -1;
      a.title = l.name;
      a.onclick = () => this.set(i);
      a.onmouseenter = () => this.hover(i);
      a.onmouseleave = () => this.hover(-1);
      return [a, el('i', 'p_end'), l.land ? el('i', 'p_land') : null].filter(Boolean);
    });
    host.replaceChildren(...this.tags.flat());
    this.tint();
  }
  tint() {
    this.tags.forEach((t, i) =>
      t.forEach(e => {
        e.classList.toggle('on', i === this.at);
        e.classList.toggle('over', i === this.over);
      }),
    );
    [...$('p_list').children].forEach((r, i) => r.classList.toggle('over', i === this.over));
  }
  // the list. the chosen line says more about itself
  rows() {
    $('p_list').replaceChildren(
      ...this.lines.map((l, i) => {
        const L = this.L?.[i],
          b = el('button'),
          on = i === this.at,
          t = el('span', 'p_t'),
          q = record(this.c, l, tag({ suit: chosen() })),
          won = medals(this.c, l),
          f = el('span', 'p_facts'),
          add = (x, k = '') => f.append(el('span', k, x));
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', on);
        b.tabIndex = on ? 0 : -1;
        const top = el('span', 'p_top');
        top.append(el('b', '', l.name));
        if (!on && won) top.append(coins([won], 'Medal'));
        t.append(top);
        if (on) t.append(el('span', 'p_say', l.say));
        if (L) {
          add(`${(L.p.finish / 1000).toFixed(1)} km`);
          add(`${n0(L.p.down)} m down`);
        }
        if (l.level) add(LEVEL[l.level]);
        if (L && on) {
          add(`${this.c.rival} takes ${Math.round(L.time)} s`, 'more');
          add(`${Math.max(1, Math.round(L.gap))} m of air at the tightest place`, 'more');
        }
        t.append(f);
        if (on) {
          const g = el('span', 'p_goals');
          goals(this.c, l).forEach((x, m) => {
            if (!m) return;
            const e = el('span', won >= m ? 'won' : '');
            e.append(el('i', 'coin m' + (won >= m ? m : 0) + ' w' + m), x);
            g.append(e);
          });
          t.append(g);
        }
        if (on && q.t) t.append(el('span', 'p_best', `your best ${q.t.toFixed(1)} s${q.pts ? `, ${n0(q.pts)} points` : ''}`));
        b.append(el('i', '', i + 1), t);
        b.onclick = () => this.set(i);
        b.onmouseenter = () => this.hover(i);
        b.onmouseleave = () => this.hover(-1);
        return b;
      }),
    );
    $('p_count').textContent =
      this.lines.length > 1
        ? `${['', '', 'Two', 'Three', 'Four', 'Five', 'Six'][this.lines.length] || this.lines.length} lines down`
        : 'One line down';
  }
  hover(i) {
    if (i === this.over || this.busy) return;
    this.over = i;
    $('p_model').style.cursor = i >= 0 ? 'pointer' : '';
    this.tint();
  }
  set(i) {
    if (this.busy || i === this.at || i < 0 || i >= this.lines.length) return;
    const had = $('p_list').contains(document.activeElement),
      f = this.L && this.faces;
    if (f && f[i] !== f[this.at]) {
      this.yaw0 += this.yaw;
      this.yaw = 0;
    }
    this.at = i;
    this.t0 = performance.now();
    this.point = null;
    this.rows();
    if (had) $('p_list').children[i].focus();
    this.tint();
    if (this.L) this.side();
    keep('ways', { ...best('ways'), [this.c.name]: this.lines[i].id });
  }
  move(d) {
    this.set((this.at + d + this.lines.length) % this.lines.length);
  }
  turn(a, b = 0) {
    this.yaw -= a;
    this.pitch = clamp(this.pitch + b, 0.12, 1.42);
    this.still = 5;
  }
  near(k) {
    this.zoom = clamp(this.zoom * k, 0.35, 1.7);
    this.still = 3;
  }
  pick(x, y, reach = 14) {
    if (!this.on) return -1;
    let d = reach,
      k = -1;
    this.L.forEach((l, i) => {
      let a = null;
      for (let j = 0; j <= l.n; j += 6) {
        const b = this.model.see(l.path.P[j]);
        if (a) {
          const ux = b[0] - a[0],
            uy = b[1] - a[1],
            t = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1),
            e = Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t) + (i === this.at ? 0 : -2);
          if (e < d) {
            d = e;
            k = i;
          }
        }
        a = b;
      }
    });
    return k;
  }
  // ---------- the chosen line from the side: the ground under it, the flight above, where it gets tight
  side() {
    const l = this.L[this.at],
      s = $('p_side'),
      w = s.clientWidth,
      h = s.clientHeight;
    if (!w || !h) return;
    const small = w < 560,
      K = big(),
      X0 = (this.X0 = small ? 38 : 50 * K),
      X1 = (this.X1 = small ? 8 : 16 * K),
      T = small ? 20 : 26 * K,
      B = small ? 18 : 22 * K,
      n = l.n,
      Y = [...l.G, ...l.path.P.slice(0, n + 1).map(p => p[1])];
    let lo = Math.min(...Y),
      hi = Math.max(...Y);
    lo -= (hi - lo) * 0.05;
    const x = i => X0 + ((w - X0 - X1) * i) / n,
      y = v => T + (h - T - B) * (1 - (v - lo) / (hi - lo)),
      st = Math.max(1, Math.floor(n / (w / 2))),
      pts = f => {
        const o = [];
        for (let i = 0; i < n; i += st) o.push(`${x(i).toFixed(1)} ${f(i).toFixed(1)}`);
        o.push(`${x(n).toFixed(1)} ${f(n).toFixed(1)}`);
        return o.join('L');
      };
    s.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const G = [],
      word = (t, a) => {
        const e = svg('text', a);
        e.textContent = t;
        G.push(e);
      };
    const range = hi - lo,
      dy = [50, 100, 200, 250, 500, 1000].find(q => range / q <= (h < 120 ? 2.6 : 4.2)) || 1000;
    for (let v = Math.ceil(lo / dy) * dy; v < hi; v += dy) {
      const yy = y(v);
      if (yy > h - B - 6) continue;
      G.push(svg('line', { x1: X0, x2: w - X1, y1: yy, y2: yy, class: 'grid' }));
      word(n0(v), { x: X0 - 8 * K, y: yy + 4 * K, class: 'ax', 'text-anchor': 'end' });
    }
    const km = (n * DS) / 1000,
      dk = km > 3 ? 1 : 0.5;
    for (let k = dk; k < km - 0.12; k += dk)
      word(`${+k.toFixed(1)} km`, { x: x((k * 1000) / DS), y: h - 4 * K, class: 'ax', 'text-anchor': 'middle' });
    const ground = pts(i => y(l.G[i])),
      flight = pts(i => y(l.path.P[i][1]));
    G.push(
      svg('path', { d: `M${x(0)} ${h - B}L${ground}L${x(n)} ${h - B}Z`, class: 'ground' }),
      svg('path', { d: 'M' + ground, class: 'top' }),
      ...['fly dim', 'fly'].map((c, i) =>
        svg('path', { d: 'M' + flight, class: c, pathLength: 1, ...(i ? { id: 'p_fly' } : {}) }),
      ),
    );
    // where less than 15 m of air is left, the line is thick
    let a = -1;
    for (let i = 40; i <= n; i++) {
      const t = l.D[i] < 15 && i < n;
      if (t && a < 0) a = i;
      if (!t && a >= 0) {
        if (i - a > 2) {
          const o = [];
          for (let k = a; k < i; k += 2) o.push(`${x(k).toFixed(1)} ${y(l.path.P[k][1]).toFixed(1)}`);
          G.push(svg('path', { d: 'M' + o.join('L'), class: 'tight' }));
        }
        a = -1;
      }
    }
    // two places are worth a word: the tightest one and the fastest one
    const say = (i, t) => {
      const px = x(i),
        py = y(l.path.P[i][1]);
      G.push(
        svg('line', { x1: px, x2: px, y1: py - 4 * K, y2: Math.max(15 * K, py - 12 * K), class: 'tick' }),
        svg('circle', { cx: px, cy: py, r: 3.4 * K, class: 'pt' }),
      );
      word(t, {
        x: clamp(px, X0 + 48 * K, w - X1 - 46 * K),
        y: Math.max(12 * K, py - 16 * K),
        class: 'say',
        'text-anchor': 'middle',
      });
    };
    say(l.gapAt, `${Math.max(1, Math.round(l.gap))} m of air`);
    if (Math.abs(x(l.topAt) - x(l.gapAt)) > (small ? 92 : 120 * K)) say(l.topAt, `${n0(l.top)} km/h`);
    const cur = svg('g', { id: 'p_cur', visibility: 'hidden' });
    cur.append(svg('line', { y1: T - 6, y2: h - B, class: 'cur' }), svg('circle', { r: 4.6 * K, class: 'me' }));
    s.replaceChildren(...G, cur);
    this.xy = i => [x(i), y(mix(l.path.P[i | 0][1], l.path.P[Math.min(n, (i | 0) + 1)][1], i % 1))];
  }
  cursor(i) {
    const g = $('p_cur').children,
      [a, b] = this.xy(i);
    g[0].setAttribute('x1', a);
    g[0].setAttribute('x2', a);
    g[1].setAttribute('cx', a);
    g[1].setAttribute('cy', b);
    g[0].style.display = this.point === null ? 'none' : '';
  }
  said(k) {
    const l = this.L[this.at],
      i = Math.round(k * l.n);
    return `${((i * DS) / 1000).toFixed(1)} km, ${n0(l.path.P[i][1])} m high, ${n0(l.path.P[i][1] - l.G[i])} m over the ground, ${n0(l.V[i])} km/h`;
  }
  // ---------- off it goes: the rope fills up while the mountain is loading
  get chosen() {
    return this.lines[this.at];
  }
  go() {
    if (!this.busy) this.leave(this.chosen);
  }
  back() {
    if (this.busy) return;
    this.open = false;
    this.box.classList.remove('on');
    setTimeout(() => {
      if (!this.open) this.box.hidden = true;
    }, 400);
    this.leave(null);
  }
  leave(l) {
    const f = this.end;
    this.end = null;
    f?.(l);
  }
  wait() {
    this.busy = true;
    this.over = -1;
    this.point = null;
    this.box.classList.add('load');
    $('p_go').hidden = true;
    $('p_load').hidden = false;
    this.fill(0);
  }
  fill(k) {
    if (this.L) this.upto = k * this.L[this.at].p.finish;
    const f = $('p_fly');
    if (f) f.style.strokeDasharray = `${k} 2`;
    $('p_load').setAttribute('aria-valuenow', Math.round(k * 100));
  }
  close() {
    this.box.classList.add('gone');
    setTimeout(() => {
      this.open = false;
      this.box.hidden = true;
      this.model?.free();
      this.model = null;
    }, 850);
  }
}
