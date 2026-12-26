// The wardrobe: every suit turning in the light, how it flies and how it is won. Opened from the start page; what is put on here
// is worn from the next jump on.
import { SUITS, bars, mine, free, goal, share, soFar, progress, chosen, choose, demo, setDemo, shapes } from './suits.js';
import { TONE, NOISE } from './glsl.js';
import { SKIN_GLSL, SUIT_VS, SUIT_FS } from './suit.js';
import { STRIDE, levels, level, extras } from './pilot.js';
import { pose, FLAT } from './pose.js';
import { clamp, damp, add, mul, sub, nrm, cross, viewProj } from './math.js';
import { picture } from './courses.js';
import { best } from './records.js';
import { el } from './dom.js';
import { program } from './program.js';
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const HTML = `<div id="w_pic"></div><canvas id="w_3d" aria-hidden="true"></canvas><header><h1>Suits</h1><p id="w_sum"></p></header><button id="w_demo" type="button" role="switch"><span>Demo<small>all suits, but nothing counts</small></span><i></i></button>
<div id="w_list" role="radiogroup" aria-label="Suit"></div><section id="w_text"><h2 id="w_name" aria-live="polite"></h2><p id="w_say"></p><div id="w_bars"></div><div id="w_goal"></div><div id="w_do"><button id="w_wear" type="button"></button><button id="w_back" type="button">Back</button></div></section>`;
// a small picture of a suit from above, in its colours
const LOCK =
  '<svg class="l" viewBox="0 0 16 18" aria-hidden="true"><rect x="2" y="8" width="12" height="9" rx="2"/><path d="M5 8V5.5a3 3 0 0 1 6 0V8"/></svg>';
const icon = s =>
  `<svg class="s" viewBox="-17 -10 34 21" aria-hidden="true">${shapes(s)
    .map(([d, c]) => `<path d="${d}" fill="${c}"/>`)
    .join('')}</svg>`;
// ---------- the picture: the same shaders as in the headset, but with a light of its own that comes from over the shoulder of
// whoever looks
const LIGHT = `#version 300 es
precision highp float; precision highp int;
#define LITE 0
#define ROUGH 1.
uniform mat4 vp; uniform vec4 cam,sun; const float PI=3.14159265; const vec4 misc=vec4(0.,0.,1.,0.);
const vec4 amb[4]=vec4[4](vec4(.5),vec4(.5),vec4(.85,1.,1.3,0.),vec4(.34,.27,.23,0.));
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));} float sat(float x){return clamp(x,0.,1.);}
vec3 sunC(float y){return vec3(4.3,3.75,3.05);}
vec3 ambient(vec3 n){return mix(amb[3].rgb,amb[2].rgb,smoothstep(-.9,.9,n.y));}
vec3 skyL(vec3 d) {
  float y=max(d.y,0.); vec3 c=mix(vec3(1.5,1.25,1.05),vec3(.16,.30,.62),smoothstep(0.,.55,y)); float s=dot(d,sun.xyz);
  return c+vec3(5.,4.5,3.8)*smoothstep(.90,.97,s)+vec3(.8,.9,1.)*smoothstep(.55,.62,d.x)*smoothstep(.1,.2,y)*smoothstep(.75,.5,y);
}
${TONE}`;
class Show {
  constructor(cv, mesh) {
    this.cv = cv;
    const g = (this.g = cv.getContext('webgl2', {
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    }));
    if (!g) throw new Error('no WebGL2');
    const p = (this.p = program(
      g,
      LIGHT + SKIN_GLSL + '#define SUN_AT(q) 1.\n' + SUIT_VS,
      LIGHT + NOISE + '#define END(L) o=vec4(tone(L),1.);\n' + SUIT_FS,
    ));
    p.check();
    const buf = (k, d) => {
        const b = g.createBuffer();
        g.bindBuffer(k, b);
        g.bufferData(k, d, g.STATIC_DRAW);
      },
      q = levels(mesh.data, mesh.nv);
    this.L = q.L;
    g.bindVertexArray(g.createVertexArray());
    buf(g.ARRAY_BUFFER, q.v);
    buf(g.ELEMENT_ARRAY_BUFFER, q.i);
    for (const [l, n, t, z, s] of [
      [0, 3, g.FLOAT, false, 0],
      [1, 4, g.SHORT, true, 12],
      [2, 4, g.UNSIGNED_BYTE, true, 20],
      [4, 4, g.UNSIGNED_BYTE, true, 28],
    ]) {
      g.enableVertexAttribArray(l);
      g.vertexAttribPointer(l, n, t, z, STRIDE, s);
    }
    g.enableVertexAttribArray(3);
    g.vertexAttribIPointer(3, 4, g.UNSIGNED_BYTE, STRIDE, 24);
    this.J = mesh.J;
    this.fine = matchMedia('(pointer:fine)').matches;
    this.u = Object.fromEntries(['vp', 'cam', 'sun', 'B[0]', 'a', 'D[0]', 'inside'].map(n => [n, g.getUniformLocation(p, n)]));
    this.yaw = -2.55;
    this.up = 0.62;
    this.fold = 0;
    this.spin = 0;
    this.t = 0;
  }
  // room: the middle of the free part of the page and how far it reaches from there, in dots of the page
  draw(dt, s, room) {
    const g = this.g,
      u = this.u,
      k = Math.min(2, devicePixelRatio || 1),
      W = Math.round(innerWidth * k),
      H = Math.round(innerHeight * k);
    if (this.cv.width !== W || this.cv.height !== H) {
      this.cv.width = W;
      this.cv.height = H;
    }
    this.t += dt;
    this.fold = damp(this.fold, 0, 3.4, dt);
    const D = 5.2,
      c = [D * Math.cos(this.up) * Math.sin(this.yaw), D * Math.sin(this.up), D * Math.cos(this.up) * Math.cos(this.yaw) + 0.1],
      F = nrm(sub([0, 0, 0.1], c)),
      R = nrm(cross(F, [0, 1, 0])),
      U = cross(R, F),
      f = ((D * room.r) / (s.parts?.includes('foil') ? 1.36 : 1.16)) * (1 - 0.2 * Math.sin(this.up) ** 2),
      sun = nrm(add(add(mul(R, -0.42), mul(U, 0.62)), mul(F, -0.55)));
    g.viewport(0, 0, W, H);
    g.clearColor(0, 0, 0, 0);
    g.clearDepth(0);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.GREATER);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.useProgram(this.p);
    g.uniformMatrix4fv(
      u.vp,
      false,
      viewProj(
        c,
        R,
        U,
        F,
        (f / innerWidth) * 2,
        (f / innerHeight) * 2,
        0.5,
        (room.x / innerWidth) * 2 - 1,
        1 - (room.y / innerHeight) * 2,
      ),
    );
    g.uniform4f(u.cam, 0, 0, 0, this.t);
    g.uniform4f(u.sun, ...sun, 1);
    // the shaders count from the eye, so the suit is moved instead of the camera
    const w = this.fold,
      T = this.t,
      B = pose(this.J, {
        ...FLAT,
        arch: 0.1,
        sweep: 0.02 + 1.15 * w,
        up: 0.05 + Math.sin(T * 1.1) * 0.012,
        twist: Math.sin(T * 0.6) * 0.035,
        spread: -0.16 * w,
        knee: 0.07 + 0.2 * w,
        elbow: 0.05,
        look: [Math.sin(T * 0.37) * 0.1, 0.16],
        t: T,
      });
    g.uniformMatrix4fv(
      u['B[0]'],
      false,
      B.reduce((o, m, i) => (o.set(m, i * 16), o), new Float32Array(176)),
    );
    g.uniform4f(u.a, 0.42, 1 - 0.85 * w, 0, T);
    g.uniform4fv(u['D[0]'], s.look);
    g.uniform1f(u.inside, 0);
    const near = [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, this.fine ? 0 : 20]];
    for (const l of [level(this.L, near), ...extras(this.L, s.parts, near)])
      g.drawElements(g.TRIANGLES, l.n, g.UNSIGNED_INT, l.at * 4);
  }
}
// button: opens the page. files: fetches [pilot.json, points and triangles of pilot.bin]. after: called when it closes
export const wardrobe = (button, files, after = () => {}) => {
  const W = el('div');
  W.id = 'ward';
  W.hidden = true;
  W.setAttribute('role', 'dialog');
  W.setAttribute('aria-label', 'Suits');
  W.innerHTML = HTML;
  const sign = el('div', 'hud', 'Demo');
  sign.id = 'demo';
  document.body.append(sign, W);
  const $ = n => W.querySelector('#w_' + n),
    START = document.getElementById('start');
  let at = chosen(),
    open = false,
    show = null,
    last = 0,
    hold = null,
    rest = 0,
    stick = 0,
    was = {};
  const names = ['Glide', 'Speed', 'Turning', 'Ease'],
    B = names.map((n, i) => {
      const b = el('i');
      b.style.setProperty('--u', bars(SUITS[0])[i] / 10);
      b.setAttribute('role', 'img');
      $('bars').append(el('span', '', n), b);
      return b;
    }),
    rows = SUITS.map(s => {
      const b = el('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.onclick = () => set(s);
      b.ondblclick = () => wear();
      return b;
    });
  for (const [t, k] of [
    ['They look different', false],
    ['They fly differently', true],
  ]) {
    const d = el('div');
    d.append(el('h3', '', t), ...rows.filter((_, i) => !!SUITS[i].special === k));
    $('list').append(d);
  }
  const mark = () => {
    sign.hidden = !demo();
    button.textContent = demo() ? 'Suits (demo)' : 'Suits';
  };
  const write = () => {
    const p = progress(),
      on = chosen(),
      own = mine(at, p),
      can = free(at, p);
    $('sum').textContent = `${SUITS.filter(s => mine(s, p)).length} of ${SUITS.length} are yours`;
    $('demo').setAttribute('aria-checked', demo());
    rows.forEach((b, i) => {
      const s = SUITS[i],
        ok = free(s, p),
        me = s === at;
      b.setAttribute('aria-checked', me);
      b.tabIndex = me ? 0 : -1;
      b.className = (s === on ? 'worn' : '') + (ok ? '' : ' no');
      b.innerHTML = `${ok ? '' : LOCK}<span>${s.name}</span>${icon(s)}`;
      b.setAttribute('aria-label', s.name + (ok ? (s === on ? ', worn' : '') : ', locked'));
    });
    $('name').textContent = at.name;
    $('say').textContent = at.say;
    bars(at).forEach((v, i) => {
      B[i].style.setProperty('--k', v / 10);
      B[i].setAttribute('aria-label', `${v} of 10`);
    });
    const G = $('goal');
    G.replaceChildren();
    if (at.goal) {
      const n = soFar(at, p);
      G.append(
        el('b', '', own ? 'Yours' : can ? 'Not yours yet, only in the demo' : 'Locked'),
        own ? `For this: ${at.goal[0].toLowerCase() + at.goal.slice(1)}` : goal(at, p),
      );
      if (!own && n) {
        const f = el('div');
        f.id = 'w_far';
        f.style.setProperty('--k', share(at, p));
        G.append(f);
      }
    } else G.append(el('b', '', 'Yours'), 'From the first day on');
    const w = $('wear');
    w.disabled = !can || at === on;
    w.textContent = at === on ? 'You wear this one' : can ? 'Wear it' : 'Locked';
    mark();
  };
  const set = s => {
      if (s === at) return;
      at = s;
      if (show) {
        show.fold = still() ? 0 : 1;
        show.spin = still() ? 0 : 1.6;
      }
      write();
      const b = rows[SUITS.indexOf(s)];
      if (open) {
        b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
        b.focus({ preventScroll: true });
      }
    },
    go = d => set(SUITS[(SUITS.indexOf(at) + d + SUITS.length) % SUITS.length]),
    wear = () => {
      if (!free(at) || at === chosen()) return;
      choose(at);
      write();
    };
  const room = () => {
    const w = innerWidth,
      h = innerHeight,
      t = $('text').getBoundingClientRect(),
      l = $('list').getBoundingClientRect();
    if (w < h) {
      const y = t.top - 10,
        o = h * 0.1;
      return { x: w / 2, y: (y + o) / 2 + 6, r: Math.min(w * 0.47, (y - o) * 0.62) };
    }
    const a = t.left + t.width * 0.62,
      b = l.left - 14;
    return { x: (a + b) / 2 + w * 0.01, y: h * 0.44, r: Math.min((b - a) * 0.56, h * 0.46) };
  };
  // while the page is open, keys and pads belong to it alone
  const pads = () => [...(Navigator.prototype.getGamepads?.call(navigator) || [])].filter(Boolean),
    keys = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopImmediatePropagation();
      const f = document.activeElement,
        other = f?.tagName === 'BUTTON' && W.contains(f) && !rows.includes(f),
        k = e.code;
      if (k === 'Tab') return;
      if ((k === 'Enter' || k === 'Space') && other) return;
      const d = { ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1, ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1 }[k];
      if (d) go(d);
      else if ((k === 'Enter' || k === 'NumpadEnter' || k === 'Space') && !e.repeat) wear();
      else if (k === 'Escape') close();
      else return;
      e.preventDefault();
    };
  const loop = now => {
    if (!open) return;
    const dt = clamp((now - last) / 1e3, 0.001, 0.05);
    last = now;
    const p = pads()[0];
    if (p) {
      const ax =
        (p.buttons[13]?.pressed | 0) - (p.buttons[12]?.pressed | 0) ||
        (p.buttons[15]?.pressed | 0) - (p.buttons[14]?.pressed | 0) ||
        (Math.abs(p.axes[1] || 0) > 0.5 ? Math.sign(p.axes[1]) : 0);
      if (ax && ax !== stick) go(ax);
      stick = ax;
      for (const [i, f] of [
        [0, wear],
        [1, close],
      ]) {
        const x = !!p.buttons[i]?.pressed;
        if (x && was[i] === false) f();
        was[i] = x;
      }
      if (show && Math.abs(p.axes[2] || 0) > 0.2) {
        show.yaw -= p.axes[2] * dt * 2.4;
        rest = 2;
      }
    }
    if (show && open) {
      rest = Math.max(0, rest - dt);
      show.spin = damp(show.spin, 0, 2.2, dt);
      if (!hold && !still()) show.yaw += dt * (rest ? 0 : 0.32) + show.spin * dt;
      show.draw(dt, at, room());
    }
    requestAnimationFrame(loop);
  };
  const close = () => {
    if (!open) return;
    open = false;
    removeEventListener('keydown', keys, true);
    START.inert = false;
    W.classList.remove('on');
    setTimeout(() => {
      if (!open) W.hidden = true;
    }, 360);
    mark();
    after();
    button.focus({ preventScroll: true });
    const free_ = () => {
      if (open) return;
      pads().some(p => p.buttons.some(b => b.pressed)) ? setTimeout(free_, 40) : delete navigator.getGamepads;
    };
    free_();
  };
  const enter = () => {
    if (open) return;
    open = true;
    at = chosen();
    was = {};
    stick = 0;
    navigator.getGamepads = () => [];
    addEventListener('keydown', keys, true);
    START.inert = true;
    const n = /^[a-z]+/.exec(best('line') || '')?.[0] || 'churfirsten',
      v = START.querySelector('#s_view img.on')?.src || `assets/${picture(n)}`;
    $('pic').style.backgroundImage = `url("${v}")`;
    W.hidden = false;
    write();
    W.offsetWidth;
    W.classList.add('on');
    const b = rows[SUITS.indexOf(at)];
    b.scrollIntoView({ block: 'nearest', inline: 'center' });
    b.focus({ preventScroll: true });
    last = performance.now();
    requestAnimationFrame(loop);
    if (!show && !show_)
      show_ = files()
        .then(([j, d]) => {
          show = new Show($('3d'), { data: d, nv: j.nv, J: j.J });
          show.fold = still() ? 0 : 1;
          $('3d').classList.add('on');
        })
        .catch(e => {
          console.warn('The suit cannot be shown:', e);
          show_ = null;
        });
  };
  let show_ = null;
  const cv = $('3d');
  cv.onpointerdown = e => {
    hold = [e.clientX, e.clientY];
    cv.setPointerCapture(e.pointerId);
  };
  cv.onpointermove = e => {
    if (!hold || !show) return;
    show.yaw -= (e.clientX - hold[0]) * 0.0075;
    show.up = clamp(show.up + (e.clientY - hold[1]) * 0.006, -1.3, 1.4);
    hold = [e.clientX, e.clientY];
    rest = 2.5;
  };
  cv.onpointerup = cv.onpointercancel = () => {
    hold = null;
  };
  $('wear').onclick = wear;
  $('back').onclick = close;
  $('demo').onclick = () => {
    setDemo(!demo());
    if (!free(at)) at = chosen();
    write();
  };
  button.onclick = enter;
  mark();
  return { enter, close };
};
