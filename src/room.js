// The room in the headset where one waits for a mountain: its picture, the ground below the line, and somebody who glides down
// it as far as the loading has got, Juno a little ahead. The signs are painted once each and then only moved, so it costs next
// to nothing and the head stays free
import { clamp, damp, mix, add, sub, mul, basis } from './math.js';
import { picture } from './courses.js';
import { best, keep } from './records.js';
import { even, FLYER, LEAD } from './curtain.js';
const W = 1280,
  H = 720,
  WIDE = 3, // m
  AWAY = 2.4,
  UP = 0.02,
  TOP = 90, // dots above the line and below it
  FOOT = 120,
  STAY = 6; // s for one tip
const TIPS = rival => [
  ['Spread both arms, then swing them', `${rival} goes first. Follow within three seconds`],
  ['Both arms in: you fall fast', 'One arm in: you turn to that side'],
  ['Tilt both hands up or down', 'for a flatter or a steeper glide'],
  ['One arm up, the other down, fast', 'and you roll'],
  ['Points come from flying low', 'Over rock, over snow, over treetops'],
  ['Stay on the line', 'Every second far away from it costs points'],
  [`Stay behind ${rival}`, 'and you see where the line goes'],
  ['Past the finish, reach for your hip', 'Squeeze the grip and pull the hand away: the parachute opens'],
  ['Land on the cross', 'and brake just before you touch the ground'],
  ['The air moves', 'It rises along sunny walls and sinks over shade and water'],
];
export class Room {
  constructor(e, text) {
    this.text = text;
    const flat = (w, h, m) => Object.assign(e.sign(w, h), { w: m, h: (m * h) / w });
    this.pic = flat(W, H, WIDE);
    this.earth = flat(W, H, WIDE);
    this.flown = flat(W, H, WIDE);
    this.juno = flat(128, 80, 0.105);
    this.you = flat(128, 80, 0.18);
    this.tip = flat(1024, 160, 1.75);
    for (const [s, c] of [
      [this.you, '#fff7e8'],
      [this.juno, '#6fe3e8'],
    ]) {
      const x = s.x;
      x.translate(64, 40);
      x.scale(1.75, 1.75);
      x.shadowColor = 'rgba(6,11,23,.8)';
      x.shadowBlur = 5;
      x.fillStyle = c;
      x.fill(new Path2D(FLYER));
      x.beginPath();
      x.ellipse(18, 0, 4.4, 3.6, 0, 0, 7);
      x.fill();
      s.send();
    }
    this.at = 0;
    this.on = false;
  }
  // c: the place, info: the line, as soon as it is known, img: loads a picture
  async open(c, info, img) {
    const my = (this.my = {});
    this.on = true;
    this.at = 0;
    this.way = null;
    this.there = false;
    this.tips = TIPS(c.rival);
    this.left = 0;
    this.pic.a = this.earth.a = this.flown.a = this.you.a = this.juno.a = 0;
    const [q, m] = await Promise.all([info, img(picture(c.name)).catch(() => null)]);
    if (this.my !== my) return;
    const n = Math.floor(q.finish / q.ds),
      Y = Array.from({ length: n + 1 }, (_, i) => q.line[i * 4 + 1]),
      hi = Math.max(...Y),
      lo = Math.min(...Y) - 30,
      y = v => TOP + (H - TOP - FOOT) * (1 - (v - lo) / (hi - lo));
    this.way = { n, ds: q.ds, Y: Y.map(y), y };
    this.paint(m);
    if (this.L) this.ground(this.L);
  }
  trace(x, Y) {
    x.beginPath();
    Y.forEach((v, i) => x.lineTo((i / (Y.length - 1)) * W, v));
  }
  paint(m) {
    const { Y } = this.way,
      x = this.pic.x;
    x.clearRect(0, 0, W, H);
    if (m) {
      const k = Math.max(W / m.width, H / m.height);
      x.drawImage(m, (W - m.width * k) / 2, (H - m.height * k) / 2, m.width * k, m.height * k);
    }
    // dark below, for what is written there, and no hard edge anywhere
    const dark = x.createLinearGradient(0, H * 0.45, 0, H);
    dark.addColorStop(0, 'rgba(6,11,23,0)');
    dark.addColorStop(1, 'rgba(6,11,23,.86)');
    x.fillStyle = dark;
    x.fillRect(0, 0, W, H);
    x.setLineDash([2, 8]);
    x.lineCap = 'round';
    x.lineWidth = 3;
    x.strokeStyle = 'rgba(255,247,232,.85)';
    this.trace(x, Y);
    x.stroke();
    x.setLineDash([]);
    this.soft(x);
    this.pic.send();
    const f = this.flown.x;
    f.clearRect(0, 0, W, H);
    f.lineJoin = 'round';
    for (const [w, c] of [
      [15, 'rgba(255,196,107,.28)'],
      [5, '#ffc46b'],
    ]) {
      f.lineWidth = w;
      f.strokeStyle = c;
      this.trace(f, Y);
      f.stroke();
    }
    this.soft(f);
    this.flown.send();
  }
  // everything fades towards its border
  soft(x) {
    x.globalCompositeOperation = 'destination-in';
    for (const [w, h, r] of [
      [W, 0, 150],
      [0, H, 110],
    ]) {
      const g = x.createLinearGradient(0, 0, w, h),
        k = r / (w || h);
      for (let i = 0; i <= 8; i++) {
        const t = i / 8,
          a = t * t * (3 - 2 * t);
        g.addColorStop(t * k, `rgba(0,0,0,${a})`);
        g.addColorStop(1 - t * k, `rgba(0,0,0,${a})`);
      }
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
    }
    x.globalCompositeOperation = 'source-over';
  }
  // the land is there: now the ground below the line can be seen
  ground(L) {
    this.L = L;
    if (!this.way) return;
    this.L = null;
    const { n, ds, y } = this.way,
      G = even(
        Array.from({ length: n + 1 }, (_, i) => {
          const p = L.path.at(i * ds);
          return y(L.h(p[0], p[2]));
        }),
        Math.ceil(n / 90),
      ),
      x = this.earth.x,
      f = x.createLinearGradient(0, TOP, 0, H);
    x.clearRect(0, 0, W, H);
    f.addColorStop(0, 'rgba(6,11,23,.74)');
    f.addColorStop(1, 'rgba(6,11,23,.95)');
    this.trace(x, G);
    x.strokeStyle = 'rgba(255,247,232,.4)';
    x.lineWidth = 2;
    x.stroke();
    x.lineTo(W, H);
    x.lineTo(0, H);
    x.fillStyle = f;
    x.fill();
    this.soft(x);
    this.earth.send();
    this.earth.a = 0;
    this.there = true;
  }
  close() {
    this.on = this.there = false;
    this.my = this.L = null;
  }
  // done: how far the loading is, 0 to 1. put: places a sign, c: where the eyes are. text: the sign with the names, which end 520
  // dots below its upper edge
  step(done, dt, put, c, text) {
    const w = this.way,
      on = this.on && w ? 1 : 0,
      at = (s, x, y, a) => put(s, (x / W - 0.5) * WIDE, UP + (0.5 - y / H) * this.pic.h, AWAY, a);
    if (this.on) this.at = clamp(this.at + clamp((done * 0.97 - this.at) * 1.7, 0.012, 2.4) * dt, 0, 1);
    at(this.pic, W / 2, H / 2, on);
    at(this.earth, W / 2, H / 2, on && this.there ? 1 : 0);
    at(this.flown, W / 2, H / 2, on);
    this.flown.k = this.at;
    if (w)
      for (const [s, lead] of [
        [this.juno, LEAD],
        [this.you, 0],
      ]) {
        const k = clamp(this.at + lead, 0, 1) * w.n,
          h = q => {
            const i = clamp(q, 0, w.n - 1e-3) | 0;
            return mix(w.Y[i], w.Y[i + 1], clamp(q - i, 0, 1));
          },
          d = w.n / 60,
          r = -Math.atan2(h(k + d) - h(k - d), ((Math.min(w.n, k + d) - Math.max(0, k - d)) * W) / w.n);
        // at the two ends the picture is faint, and so are they
        at(s, (k / w.n) * W, h(k) - 9, on * clamp(Math.min(k, w.n - k) / w.n / 0.05, 0.15, 1));
        const X = add(mul(s.X, Math.cos(r)), mul(s.Y, Math.sin(r))),
          Y = add(mul(s.Y, Math.cos(r)), mul(s.X, -Math.sin(r)));
        s.m = basis(X, Y, s.Z, sub(s.p, c));
      }
    // one tip after the other. it fades, is written anew, and comes back
    this.left -= dt;
    if (this.on && this.left <= 0 && this.tip.a < 0.03) {
      const i = (best('tip') ?? -1) + 1,
        [a, b] = this.tips[i % this.tips.length],
        s = this.tip;
      keep('tip', i);
      s.x.clearRect(0, 0, 1024, 160);
      this.text(s, a, 8, 62, 50, { w: 700 });
      this.text(s, b, 8, 122, 38, { a: 0.9 });
      s.send();
      this.left = STAY;
    }
    const left = s => 96 + (s.w / WIDE) * W * 0.5;
    if (text) at(text, left(text), H - 158 - (((520 / 768 - 0.5) * text.h) / WIDE) * W, 1); // the names do not wait for the picture
    at(this.tip, left(this.tip), H - 92, this.on && this.left > 0.5 ? 1 : 0);
  }
}
