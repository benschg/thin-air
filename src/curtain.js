// Between the jump and the first live picture: the mountain comes closer, mist drifts by, and somebody in a wingsuit glides down
// the chosen line as far as the loading has got, Juno a little ahead.
// everything that moves is moved by transform and opacity alone. the browser does that by itself, so it stays smooth while the
// page is busy with the mountain
import { clamp, mix, rng } from './math.js';
import { picture } from './courses.js';
import { best, keep } from './records.js';
import { $, el } from './dom.js';
const NS = 'http://www.w3.org/2000/svg',
  STEPS = 40, // so many places of the line the flight goes through
  FIRST = 550, // ms: so long it is there at least, or it would only flicker
  calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches,
  keys = (kb, gp, tp) => {
    const o = document.createDocumentFragment();
    for (const [k, t] of [
      ['kb', kb],
      ['gp', gp],
      ['tp', tp],
    ])
      if (t) o.append(el('kbd', k, t));
    return o;
  };
export const LEAD = 0.05, // so far ahead is Juno
  // somebody in a wingsuit from the side and a little below, headed right. what sticks out at hands and feet, and the head come extra
  FLYER =
    'M15-2.6C12.8-3.4 11.6-5.4 10.2-8.6L6.6-16.6C6-17.8 4.4-17.8 3.4-16.8C0.6-13.6-4.6-8.8-10.6-5.6C-15-5.2-20.4-6.' +
    '8-25.4-9.2C-26.8-9.8-27.8-8.6-27.3-7.2C-26-2.6-26 2.6-27.3 7.2C-27.8 8.6-26.8 9.8-25.4 9.2C-20.4 6.8-15 5.2-10' +
    '.6 5.6C-4.6 8.8 0.6 13.6 3.4 16.8C4.4 17.8 6 17.8 6.6 16.6L10.2 8.6C11.6 5.4 12.8 3.4 15 2.6Z';
// one of these each time, and the next one if it takes longer
const TIPS = rival => [
  [`${rival} jumps first. Follow within three seconds: `, keys('space', 'A', 'tap')],
  [keys('← →', 'stick', 'drag'), ' banks. Dive for speed, flare to stretch the glide'],
  ['Points come from flying low: over rock, snow and treetops'],
  ['Stay on the line. Every second far away from it costs points'],
  [`Stay behind ${rival} and you see where the line goes`],
  ['Past the finish, pull the parachute: ', keys('space', 'A', 'tap')],
  ['Land on the cross, and brake just before you touch the ground'],
  ['The air moves: it rises along sunny walls and sinks over shade and water'],
];
// a strip of mist that goes on without a seam from left to right. it is a small picture drawn large: a layer that moves over the
// screen as one piece never has to be painted anew
const mist = seed => {
  const w = 512,
    h = 192,
    c = el('canvas'),
    x = Object.assign(c, { width: w, height: h }).getContext('2d'),
    im = x.createImageData(w, h),
    R = rng(seed),
    L = [4, 8, 16, 32, 64].map((n, k) => {
      const m = Math.max(2, Math.round((n * h) / w) + 1);
      return { n, m, a: 0.52 ** k, v: Float32Array.from({ length: n * (m + 1) }, () => R()) };
    });
  const s = t => t * t * (3 - 2 * t);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let v = 0,
        all = 0;
      for (const { n, m, a, v: V } of L) {
        const p = (i / w) * n,
          q = (j / h) * (m - 1),
          a0 = p | 0,
          b0 = q | 0,
          u = s(p - a0),
          t = s(q - b0),
          g = (a, b) => V[b * n + (a % n)];
        v += a * mix(mix(g(a0, b0), g(a0 + 1, b0), u), mix(g(a0, b0 + 1), g(a0 + 1, b0 + 1), u), t);
        all += a;
      }
      const e = Math.sin((Math.PI * (j + 0.5)) / h),
        o = (j * w + i) * 4;
      im.data[o] = 246;
      im.data[o + 1] = 249;
      im.data[o + 2] = 255;
      im.data[o + 3] = 255 * clamp((v / all - 0.44) * 3.1, 0, 1) * e * e;
    }
  x.putImageData(im, 0, 0);
  return c;
};
// the mean of r neighbours on each side: a cut through square cells has steps, a mountain has none
export const even = (A, r) =>
  A.map((_, i) => {
    let v = 0,
      m = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(A.length - 1, i + r); j++) {
      const w = r + 1 - Math.abs(i - j);
      v += A[j] * w;
      m += w;
    }
    return v / m;
  });
const svg = (t, a = {}, ...kids) => {
  const e = document.createElementNS(NS, t);
  for (const k in a) e.setAttribute(k, a[k]);
  e.append(...kids);
  return e;
};
const flyer = cls => {
  const o = el('i', 'c_fly ' + cls),
    s = svg('svg', { viewBox: '-34 -20 68 40' });
  s.append(
    svg('path', { d: FLYER }),
    svg('path', { d: 'M-26-7.6L-29.6-9.2M-26 7.6L-29.6 9.2M5.4-16.4L7.4-18.6M5.4 16.4L7.4 18.6', class: 'feet' }),
    svg('ellipse', { cx: 18, cy: 0, rx: 4.4, ry: 3.6 }),
  );
  o.append(s);
  return o;
};
export class Curtain {
  constructor() {
    this.box = $('curtain');
    this.anims = [];
    this.k = 0;
    this.t0 = 0;
  }
  // c, line, info: what is flown. L: its study from the planning page, which knows the ground below it. resolves as soon as
  // nothing behind it can be seen any more
  open(c, line, info, L) {
    this.t0 = performance.now();
    const n = Math.floor(info.finish / info.ds),
      Y = Array.from({ length: n + 1 }, (_, i) => info.line[i * 4 + 1]),
      R = rng(7),
      rough = Array.from({ length: 64 }, () => R()),
      G = even(
        Y.map((y, i) => (L ? L.G[i] : y - 34 - 22 * rough[((i / n) * 63) | 0])),
        Math.ceil(n / 90),
      ),
      hi = Math.max(...Y),
      lo = Math.min(...G);
    this.line = { n, Y, G, hi, lo };
    const view = el('div', 'c_view'),
      pic = el('img'),
      say = el('div', 'c_say'),
      name = el('p', 'c_line', line.name === c.title ? '' : line.name),
      facts = el('span', '', `${(info.finish / 1000).toFixed(1)} km, ${info.down.toLocaleString('en')} m down`);
    this.fog = [0, 1, 2].map(i => el('canvas', `c_mist m${i}`));
    const m = mist(5);
    for (const f of this.fog) {
      f.width = m.width * 2;
      f.height = m.height;
      for (const x of [0, m.width]) f.getContext('2d').drawImage(m, x, 0);
    }
    pic.src = `assets/${picture(c.name)}`;
    pic.alt = '';
    view.append(pic);
    name.append(facts);
    this.tips = TIPS(c.rival);
    this.tip = el('p', 'c_tip');
    say.append(el('h2', '', c.title), name, this.tip);
    this.side = el('div', 'c_side');
    const back = el('p', 'c_back');
    back.append(keys('esc', 'B', ''), ' All lines');
    this.box.replaceChildren(view, this.fog[0], this.fog[1], this.side, this.fog[2], say, back);
    this.box.setAttribute('aria-valuenow', 0);
    this.box.classList.toggle('calm', calm());
    this.box.hidden = false;
    this.next();
    this.draw();
    addEventListener('resize', (this.on = () => this.draw()));
    void this.box.offsetWidth;
    this.box.classList.add('on');
    this.beat = setInterval(() => this.chase(), 90);
    return new Promise(ok => setTimeout(ok, 380));
  }
  // the next tip. which ones have been there is remembered
  next() {
    const i = (best('tip') ?? -1) + 1;
    keep('tip', i);
    const show = () => {
      this.tip.replaceChildren(...this.tips[i % this.tips.length]);
      this.tip.classList.add('on');
    };
    if (this.tip.childNodes.length) {
      this.tip.classList.remove('on');
      setTimeout(show, 320);
    } else show();
    this.tipT = performance.now();
  }
  // ground, line and the two of them
  draw() {
    const w = this.side.clientWidth,
      h = this.side.clientHeight,
      { n, Y, G, hi, lo } = this.line,
      T = 46,
      foot = h * 0.16,
      x = i => (i / n) * w,
      y = v => T + (h - T - foot) * (1 - (v - lo) / (hi - lo)),
      st = Math.max(1, Math.floor(n / 500)),
      path = f => {
        const o = [];
        for (let i = 0; i < n; i += st) o.push(`${x(i).toFixed(1)} ${f(i).toFixed(1)}`);
        o.push(`${w} ${f(n).toFixed(1)}`);
        return o.join('L');
      },
      ground = path(i => y(G[i])),
      flight = 'M' + path(i => y(Y[i])),
      pic = (...k) => svg('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h }, ...k),
      stop = (offset, a) => svg('stop', { offset, 'stop-color': '#060b17', 'stop-opacity': a }),
      base = pic(
        svg('linearGradient', { id: 'c_dark', x1: 0, y1: 0, x2: 0, y2: 1 }, stop(0, 0.78), stop(1, 0.96)),
        svg('path', { d: `M0 ${h}L${ground}L${w} ${h}Z`, fill: 'url(#c_dark)' }),
        svg('path', { d: 'M' + ground, class: 'top' }),
        svg('path', { d: flight, class: 'way' }),
      ),
      done = el('div', 'c_done'),
      inner = el('div');
    // what has been flown shows through a window that moves along, with its content standing still
    inner.append(pic(svg('path', { d: flight, class: 'glow' }), svg('path', { d: flight, class: 'flown' })));
    done.append(inner);
    const you = flyer('you'),
      juno = flyer('juno');
    this.side.replaceChildren(base, done, juno, you);
    for (const a of this.anims) a.cancel();
    const go = (e, F) => {
      const a = e.animate(F, { duration: 1000, fill: 'both' });
      a.pause();
      return a;
    };
    const along = lead =>
      Array.from({ length: STEPS + 1 }, (_, k) => {
        const p = clamp(k / STEPS + lead, 0, 1) * n,
          at = q => Y[clamp(Math.round(q), 0, n)],
          d = Math.max(2, n / 60),
          a = Math.atan2(y(at(p + d)) - y(at(p - d)), (Math.min(n, p + d) - Math.max(0, p - d)) * (w / n));
        return {
          transform: `translate(${(x(p) + 0.001).toFixed(1)}px,${(y(at(p)) - 7).toFixed(1)}px) rotate(${(a * 57.3).toFixed(1)}deg)`,
        };
      });
    this.anims = [
      go(you, along(0)),
      go(juno, along(LEAD)),
      go(done, [{ transform: 'translateX(-100%)' }, { transform: 'none' }]),
      go(inner, [{ transform: 'translateX(100%)' }, { transform: 'none' }]),
    ];
    for (const a of this.anims) a.currentTime = this.at * 1000;
    this.chase();
  }
  at = 0;
  fill(k) {
    this.k = k;
    this.box.setAttribute('aria-valuenow', Math.round(k * 100));
    this.chase();
  }
  // they are always a little behind what is done and glide after it. they never stand still, also when the page has no time to
  // tell them anything
  chase() {
    const a = this.anims[0];
    // a new speed holds from the next frame on. giving another one before that would keep them where they are
    if (!a || (a.pending && !this.ends)) return;
    this.at = clamp((a.currentTime ?? 0) / 1000, 0, 1);
    const v = this.ends ? Math.max(0.5, (1.02 - this.at) / 0.3) : clamp((this.k * 0.97 - this.at) * 1.7, 0.012, 2.4);
    for (const b of this.anims) {
      b.updatePlaybackRate(v);
      if (b.playState === 'paused') b.play();
    }
    if (!this.ends && performance.now() - this.tipT > 5200) this.next();
  }
  // the live picture lies ready behind it. resolves when nothing of this is left
  async close() {
    this.fill(1);
    this.ends = true;
    this.chase();
    const W = ms => new Promise(f => setTimeout(f, ms));
    await W(Math.max(80, FIRST - (performance.now() - this.t0)));
    performance.mark('live');
    this.box.classList.add('gone');
    await W(620);
    clearInterval(this.beat);
    removeEventListener('resize', this.on);
    this.box.hidden = true;
    this.box.replaceChildren();
    this.anims = [];
  }
}
