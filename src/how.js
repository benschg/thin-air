// How it works in the headset: a page with the figure (figure.js), which shows every movement (moves.js) from half behind, one
// after the other or the one that is chosen. Opened from the start page and from the choice of a line, before one puts the
// headset on.
import { sculpt, Figure, close } from './figure.js';
import { MOVES } from './moves.js';
import { clamp, damp, sst, viewProj, nrm, cross, sub, mul, add, basis } from './math.js';
import { picture } from './courses.js';
import { best } from './records.js';
import { el } from './dom.js';
const GROUPS = [
    ['At the edge', ['hold', 'swing']],
    ['In the air', ['out', 'in', 'right', 'left', 'tiltR', 'up', 'down', 'rollR']],
    ['The parachute', ['pull', 'steerR', 'steerL', 'brake', 'front', 'flare']],
    ['With the fingers', ['look', 'home', 'trigger']],
  ],
  ALL = GROUPS.flatMap(g => g[1]),
  // what it says beside the name in a list
  SHORT = {
    hold: 'Get ready',
    swing: 'Jump',
    out: 'Glide',
    in: 'Fall fast',
    right: 'Turn right',
    left: 'Turn left',
    tiltR: 'Gentle turn',
    up: 'Flatter',
    down: 'Steeper',
    rollR: 'Roll',
    pull: 'Open it',
    steerR: 'Right',
    steerL: 'Left',
    brake: 'Brake',
    front: 'Faster',
    flare: 'Land',
    trigger: 'The trigger',
    look: 'Look around',
    home: 'Look ahead',
  },
  // when: before the name
  MORE = {
    hold: 'Feet apart, like on a surfboard. The headset measures how long your arms are.',
    swing: 'Down and up, forward, whichever way: both at once. Juno goes first, and you follow within three seconds.',
    out: 'This is how you fly most of the time. Bend the arms a little and it goes steeper.',
    in: 'Hands to the chest. Open them again and the wing catches you: the speed carries you up.',
    right: 'The wing of that side drops and pulls you round.',
    left: 'The wing of that side drops and pulls you round.',
    tiltR: 'Like the wings of an aeroplane, to either side. Good for staying on a line.',
    up: 'Arms stay out. The thumbs go up, and so does the nose.',
    down: 'Arms stay out. The thumbs go down, and so does the nose.',
    rollR: 'Both at once and with energy. The other way round it rolls to the left.',
    pull: 'After the finish: reach for your hip like for a pocket, squeeze the grip with your middle finger, and pull the hand away.',
    steerR: 'Your hands hold the brakes of the parachute, one for each side.',
    steerL: 'Your hands hold the brakes of the parachute, one for each side.',
    brake: 'To come down where you want to. All the way down only for the landing.',
    front: 'Squeeze while your hands are up: now they hold the front lines, not the brakes. One alone dives to its side.',
    flare: 'About four metres above the ground, in one go. Not earlier.',
    look: 'Smoothly, or in steps if you like that better (settings). Under the parachute it shows you where the cross is.',
    home: 'Or turn it back yourself. The left stick steers, if you want to rest your arms.',
    trigger: 'At the edge it jumps, in the air it rolls, after the finish it opens the parachute. For whoever has little room.',
  };
const HTML = `<div id="h_pic"></div><canvas id="h_3d" aria-hidden="true"></canvas><header><h1>How it works in the headset</h1></header>
<nav id="h_list" aria-label="Movement"></nav><section id="h_text"><h2 id="h_name" aria-live="polite"></h2><p id="h_does"></p><p id="h_more"></p><p id="h_note">Stand up, make room for both arms on all sides, and put the straps of the controllers round your wrists.</p><div id="h_do"><button id="h_go" type="button" hidden>Flight school in the headset</button><button id="h_back" type="button">Back</button></div></section><b id="h_key"></b>`;
let page = null;
class How {
  constructor() {
    const W = (this.W = el('section'));
    W.id = 'how';
    W.hidden = true;
    W.tabIndex = -1;
    W.setAttribute('aria-label', 'How it works in the headset');
    W.innerHTML = HTML;
    document.body.append(W);
    this.q = Object.fromEntries([...W.querySelectorAll('[id]')].map(e => [e.id.slice(2), e]));
    this.rows = {};
    for (const [t, L] of GROUPS) {
      const g = el('div'),
        h = el('h3', '', t);
      g.append(h);
      for (const id of L) {
        const b = (this.rows[id] = el('button', '', SHORT[id]));
        b.type = 'button';
        b.onclick = () => this.set(id, true);
        g.append(b);
      }
      this.q.list.append(g);
    }
    this.q.back.onclick = () => this.close();
    this.q.go.onclick = () => {
      this.close();
      this.vr();
    };
    const cv = this.q['3d'];
    cv.onpointerdown = e => {
      this.drag = [e.clientX, this.turn];
      cv.setPointerCapture(e.pointerId);
    };
    cv.onpointermove = e => {
      if (this.drag) this.turn = this.drag[1] + (e.clientX - this.drag[0]) * 0.009;
    };
    cv.onpointerup = cv.onpointercancel = () => (this.drag = null);
    this.turn = 0;
  }
  set(id, mine) {
    if (mine) this.mine = true;
    this.id = id;
    this.t = 0;
    this.fade = 0;
    for (const k in this.rows) this.rows[k].setAttribute('aria-current', k === id);
    const M = MOVES[id];
    this.q.name.textContent = M.name;
    this.q.does.textContent = M.does;
    this.q.more.textContent = MORE[id];
    this.rows[id].scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }
  move(d) {
    this.set(ALL[(ALL.indexOf(this.id) + d + ALL.length) % ALL.length], true);
    this.rows[this.id].focus({ preventScroll: true });
  }
  // vr: starts the school in the headset, or null when there is none
  open(from, vr) {
    this.from = from;
    this.vr = vr;
    this.q.go.hidden = !vr;
    this.on = true;
    this.mine = false;
    this.W.hidden = false;
    this.behind = [...document.querySelectorAll('#start,#plan')];
    for (const e of this.behind) e.inert = true;
    const n = /^[a-z]+/.exec(best('line') || '')?.[0] || 'churfirsten';
    this.q.pic.style.backgroundImage = `url("${document.querySelector('#s_view img.on')?.src || `assets/${picture(n)}`}")`;
    this.W.offsetWidth;
    this.W.classList.add('on');
    this.set(this.id || ALL[0]);
    this.W.focus({ preventScroll: true });
    addEventListener('keydown', (this.keys ??= e => this.key(e)), true);
    navigator.getGamepads = () => [];
    this.pads = {};
    this.last = performance.now();
    requestAnimationFrame(t => this.loop(t));
    this.made ??= sculpt(matchMedia('(pointer:coarse)').matches ? 1.3 : 1)
      .then(s => {
        const g = this.q['3d'].getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
        if (!g) throw new Error('no WebGL2');
        this.g = g;
        this.F = new Figure(g, s);
        this.t = 0;
      })
      .catch(e => {
        console.warn('The figure cannot be shown:', e);
        this.made = null;
      });
  }
  close() {
    if (!this.on) return;
    this.on = false;
    removeEventListener('keydown', this.keys, true);
    for (const e of this.behind) e.inert = false;
    this.W.classList.remove('on');
    setTimeout(() => {
      if (!this.on) this.W.hidden = true;
    }, 360);
    this.from?.focus({ preventScroll: true });
    const real = () => [...(Navigator.prototype.getGamepads?.call(navigator) || [])].filter(Boolean),
      free = () => {
        if (this.on) return;
        real().some(p => p.buttons.some(b => b.pressed)) ? setTimeout(free, 40) : delete navigator.getGamepads;
      };
    free();
  }
  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation();
    const k = e.code,
      d = { ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1, ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1 }[k];
    if (d) this.move(d);
    else if (k === 'Escape') this.close();
    else return;
    e.preventDefault();
  }
  loop(now) {
    if (!this.on) return;
    requestAnimationFrame(t => this.loop(t));
    const dt = clamp((now - this.last) / 1e3, 0.001, 0.05);
    this.last = now;
    const p = [...(Navigator.prototype.getGamepads?.call(navigator) || [])].find(Boolean);
    if (p) {
      const x =
        (p.buttons[15]?.pressed | 0) - (p.buttons[14]?.pressed | 0) ||
        (p.buttons[13]?.pressed | 0) - (p.buttons[12]?.pressed | 0) ||
        (Math.abs(p.axes[0] || 0) > 0.5 ? Math.sign(p.axes[0]) : 0);
      if (x && x !== this.pads.x) this.move(x);
      this.pads.x = x;
      if (p.buttons[1]?.pressed && this.pads.b === false) this.close();
      this.pads.b = !!p.buttons[1]?.pressed;
    }
    if (this.F) this.draw(dt);
  }
  draw(dt) {
    const g = this.g,
      cv = this.q['3d'],
      M = MOVES[this.id],
      dpr = Math.min(devicePixelRatio || 1, 2),
      W = innerWidth,
      H = innerHeight,
      w = Math.round(W * dpr),
      h = Math.round(H * dpr);
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    this.t += dt;
    // each one twice, then the next, until somebody chooses
    if (!this.mine && this.t > M.time * 2) this.set(ALL[(ALL.indexOf(this.id) + 1) % ALL.length]);
    this.fade = damp(this.fade, 1, 6, dt);
    if (!this.drag) this.turn = damp(this.turn, 0, 1.2, dt);
    // the free part of the page, in it stands the figure with its arms out
    const T = this.q.text.getBoundingClientRect(),
      L = this.q.list.getBoundingClientRect(),
      tall = H > W,
      a = tall ? [0, W] : [L.right, T.left],
      b = tall ? [this.W.querySelector('header').getBoundingClientRect().bottom, T.top] : [0, H],
      wide = a[1] - a[0],
      high = b[1] - b[0],
      // metres one pixel is wide where he stands
      word = M.key || M.near,
      m = Math.max((word ? 2.2 : 2) / wide, 2.62 / high),
      D = 5.2,
      f = (2 * D) / (m * H),
      cx = (a[0] + a[1]) / 2,
      cy = (b[0] + b[1]) / 2,
      at = [0, 1.13, 0],
      e = 0.13,
      eye = [0, at[1] + D * Math.sin(e), D * Math.cos(e)],
      F = nrm(sub(at, eye)),
      R = [1, 0, 0],
      U = cross(R, F),
      fx = (f * H) / W,
      vp = viewProj(eye, R, U, F, fx, f, 0.5, (cx / W) * 2 - 1, 1 - (cy / H) * 2),
      // half from behind: his left is to the left
      y = 0.42 + this.turn,
      m4 = basis([Math.cos(y), 0, -Math.sin(y)], [0, 1, 0], [Math.sin(y), 0, Math.cos(y)], [word ? -0.12 : 0, 0, 0]);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, w, h);
    g.clearColor(0, 0, 0, 0);
    g.clearDepth(0);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const big = close(M, R, U, mul(F, -1), [0.78, 0.62, 0.5], 2.6);
    this.F.draw(vp, m4, eye, this.id, this.t, null, { big });
    const K = this.q.key;
    K.style.opacity = word ? this.fade.toFixed(2) : '0';
    if (word) {
      const p = add([0.78, 0.62, 0.5], [0, -0.24, 0]),
        c = [0, 1, 3].map(k => vp[k] * p[0] + vp[4 + k] * p[1] + vp[8 + k] * p[2] + vp[12 + k]);
      K.textContent = word;
      // never over the edge of a narrow page
      const x = Math.min(((c[0] / c[2]) * 0.5 + 0.5) * W, W - 14 - K.offsetWidth / 2);
      K.style.transform = `translate(${x}px,${(0.5 - (c[1] / c[2]) * 0.5) * H}px) translate(-50%,0)`;
      K.classList.toggle('on', this.F.lit > 0.5);
    }
    if (window.HOW) window.HOW.drawn = (window.HOW.drawn || 0) + 1;
  }
}
export const open = (from, vr) => (page ??= new How()).open(from, vr);
export const pageOf = () => page;
