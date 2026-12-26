// The flight school in the headset: what is written in the air over the way ahead, and beside it the figure that shows what the
// arms do (figure.js), with the hands of whoever learns drawn over it. vr.js makes a Guide when the lessons begin (school.js),
// tells it what the hands do, and asks it for what there is to see.
import { School, KNOWS } from './school.js';
import { MOVES, held, blendQ, person } from './moves.js';
import { sculpt, Figure, close } from './figure.js';
import { keep } from './records.js';
import { sst, add, sub, mul, mad, dot, damp, basis } from './math.js';
const SUN = '#ffc46b',
  GREEN = '#9af0b4',
  INK = '#fff7e8';
// where the figure stands: to the left of the way ahead, metres right, up and ahead of the head, how large, and how far it is turned to the
// right, away from him. it looks where he looks, so nothing is the wrong way round
const SPOT = { x: -1.1, y: -0.98, z: 2, size: 0.6, turn: 0.2 },
  // and where the controller is that shows what is pressed, with the word below it
  KEY = { x: -0.46, y: -0.52, z: 1.9, size: 1.5 },
  TURNS = 0.45; // from one movement to the next, s
// how far its hands are from its neck when its arms are out
const REACH = (p => p.hands.map(h => Math.hypot(h[0] - p.neck[0], h[2] - p.neck[2])))(person(held('out', 2)));
// it is computed once, while the place loads or while he reads
export const figure = v => (v.dummy ??= sculpt(v.lite ? 1.6 : 1).then(s => new Figure(v.e.g, s)));
export class Guide {
  constructor(v) {
    this.v = v;
    v.sg.say ??= Object.assign(v.e.sign(1024, 480), { w: 1.6, h: 0.75 });
    v.sg.key ??= Object.assign(v.e.sign(512, 96), { w: 0.52, h: 0.0975 });
    figure(v).then(
      F => (this.F = F),
      x => console.warn('The figure cannot be shown:', x),
    );
    this.a = 0;
    this.id = '';
    this.pose = held('still', 0);
    this.rest = 0;
    this.school = new School(v.run, {
      vr: true,
      arms: v.arms,
      moved: h => {
        // behind the blink: everything is where it belongs at once
        v.psi = v.psiF = h;
        v.turn = v.spin = v.rise = 0;
        v.lift = v.eb = null;
        v.eye.ev = null;
      },
      view: () => [v.spin, v.rise],
      ahead: () => {
        if (!v.spin && !v.rise) return;
        v.spin = v.rise = 0;
        v.dark = 0.9;
      },
      restart: () => this.restart(),
      over: () => {
        keep('school', 1);
        v.state = 'over';
        v.T = 0;
        v.fresh = true;
      },
    });
  }
  get dark() {
    return this.school.dark;
  }
  // he wants to be taken along: it counts like a trigger at the edge
  get wants() {
    return this.school.r.phase === 'edge' && !!this.school.wants;
  }
  // is what the game itself says of any use now? the line at his side, the ring over the cross
  get tells() {
    return /line|pull|steer|land/.test(this.school.lesson.id);
  }
  skip() {
    this.school.skip();
  }
  restart() {
    this.v.ready();
    this.school.again();
  }
  // away with it. what comes next is an ordinary flight
  close() {
    this.school.close();
    this.v.guide = null;
  }
  fly() {
    this.close();
    this.v.ready();
  }
  leave() {
    const v = this.v;
    this.close();
    v.ways.length > 1 ? v.pick() : v.ready();
  }
  // the menu while the lessons last. back: on with it
  rows(back, more) {
    const S = this.school,
      row = (t, f, s = '') => ({ t, s, go: () => (back(), f?.()) });
    return [
      ...(S.over
        ? [row(`Fly ${this.v.land.info.name}`, () => this.fly()), row('School again', () => this.restart())]
        : [row('Carry on'), row('Skip this step', () => S.skip(), 'B or Y'), row('Once more', () => S.redo())]),
      row('Leave the school', () => this.leave()),
      ...more,
    ];
  }
  // ---------- what is written. T: v.text on that sign
  hud(T) {
    const r = this.school.r,
      d = r.near,
      low = this.school.lesson.id === 'low';
    if (r.phase === 'canopy') {
      if (!r.touch) T(`${Math.max(0, Math.round(d.under))} m`, 512, 190, 104, { al: 'center', w: 700, sh: 16 });
      return;
    }
    // where the speed is stands the controller when there is one to be seen
    if (!MOVES[this.id]?.key && !MOVES[this.id]?.near) {
      T(String(Math.round(r.me.speed * 3.6)), 60, 190, 150, { w: 700, sh: 16 });
      T('km/h', 66, 244, 38);
    }
    if (low || r.done !== null) {
      const m = r.done !== null ? d.under : d.d;
      T(m < 10 ? `${Math.max(0, m).toFixed(1)} m` : `${Math.round(m)} m`, 512, 190, 104, {
        al: 'center',
        w: 700,
        c: SUN,
        sh: 16,
      });
    }
    if (!low && this.school.lesson.id !== 'line') return;
    T(Math.round(r.pts).toLocaleString('en'), 964, 190, 84, { al: 'right', w: 650, sh: 14 });
    T(r.way.k > 0.15 && !low ? 'on the line' : 'points', 964, 244, 34, { al: 'right', c: SUN });
  }
  // the last card
  last(T) {
    T('You can fly', 72, 138, 96, { w: 700 });
    KNOWS.forEach(([a, b], i) => {
      const y = 206 + i * 49;
      T(a, 72, y, 34, { w: 700 });
      T(this.school.say(b), 452, y, 34, { w: 500 });
    });
    T(`Now for real: “${this.v.land.info.name}”, the easiest line here.`, 72, 562, 33);
    T('Points: stay on the line, fly low, land on the cross.', 72, 604, 33);
    T('Pull the trigger to fly it', 72, 676, 46, { c: SUN, w: 700 });
    T('A or X: menu, the school again, other lines', 72, 724, 28, { a: 0.8, w: 500 });
  }
  // the card of the lesson, over the way ahead
  write(dt) {
    const v = this.v,
      s = v.sg.say,
      g = s.x,
      c = this.school.card,
      text = [c.n, c.text, c.hint, c.todo].join('|'),
      got = Math.round(c.got * 50);
    this.rest -= dt;
    if (text === this.text && (got === this.got || this.rest > 0)) return;
    this.text = text;
    this.got = got;
    this.rest = 0.1;
    const T = (...a) => v.text(s, ...a),
      // t in lines no longer than 900, from y on
      lines = (t, y, size, step, o) => {
        T('', 0, 0, size, o);
        let l = '';
        for (const k of t.split(' ')) {
          const n = l ? `${l} ${k}` : k;
          if (l && g.measureText(n).width > 900) {
            T(l, 60, y, size, o);
            y += step;
            l = k;
          } else l = n;
        }
        if (l) T(l, 60, y, size, o);
        return y + step;
      };
    g.clearRect(0, 0, 1024, 480);
    g.fillStyle = 'rgba(8,13,24,.66)';
    g.beginPath();
    g.roundRect(8, 8, 1008, 464, 34);
    g.fill();
    T(c.name, 60, 92, 66, { w: 700 });
    T(`${c.n} of ${c.of}`, 964, 88, 32, { al: 'right', a: 0.75, w: 500 });
    const tone = c.good ? GREEN : c.todo ? SUN : INK,
      y = lines(c.good ? `✓ ${c.text}` : c.text, 162, 46, 56, { c: tone, w: c.todo ? 700 : 600 });
    if (c.hint) lines(c.hint, Math.max(y + 2, 232), 36, 45, { w: 500 });
    if (c.todo || c.good) {
      g.fillStyle = 'rgba(255,247,232,.2)';
      g.beginPath();
      g.roundRect(60, 370, 904, 14, 7);
      g.fill();
      if (got) {
        g.fillStyle = tone;
        g.beginPath();
        g.roundRect(60, 370, Math.max(14, 904 * c.got), 14, 7);
        g.fill();
      }
    }
    T('B or Y: skip', 60, 436, 30, { a: 0.75, w: 500 });
    T('A or X: menu', 964, 436, 30, { al: 'right', a: 0.75, w: 500 });
    s.send();
  }
  // ---------- once for every picture. put: a sign so far to the right, up and ahead (vr.js). q: hands and head, w: from the room
  // into the world, c: where the head is
  signs(put, q, w, c, dt) {
    const v = this.v,
      S = this.school,
      on = /ready|fly/.test(v.state) && !S.over;
    if (on) this.write(dt);
    put(v.sg.say, 0, 0.62, 2.5, on ? 1 : 0, -0.12);
    if (on) this.step(dt);
    this.a = damp(this.a, on && this.F ? 1 : 0, on ? 5 : 12, dt);
    const M = MOVES[this.id],
      key = on && this.F && !v.wait ? M.key || M.near : null;
    if (key) {
      const lit = this.F.lit > 0.4,
        k = key + lit;
      this.M = M;
      if (this.word !== k) {
        this.word = k;
        v.sg.key.x.clearRect(0, 0, 512, 96);
        v.text(v.sg.key, key, 256, 66, 62, { al: 'center', w: 700, c: lit ? SUN : INK, sh: 14 });
        v.sg.key.send();
      }
    }
    this.k = damp(this.k || 0, key ? 1 : 0, 9, dt);
    // under the parachute the height over the ground stands beside it
    const y = KEY.y + (S.r.phase === 'canopy' ? 0.2 : 0);
    put(v.sg.key, KEY.x, y - 0.23, KEY.z, key ? 1 : 0);
    this.shows = null;
    if (this.a < 0.02 || !this.F) return;
    const h = v.front,
      f = [Math.sin(h), 0, -Math.cos(h)],
      R = [Math.cos(h), 0, Math.sin(h)],
      at = o => sub(add(add(mad(v.E, f, o.z), mul(R, o.x)), [0, o.y, 0]), c),
      k = SPOT.size,
      [C, D] = [Math.cos(SPOT.turn) * k, Math.sin(SPOT.turn) * k],
      m = basis(sub(mul(R, C), mul(f, D)), [0, k, 0], sub(mul(f, -C), mul(R, D)), at(SPOT)),
      n = v.arms.neck,
      // his own hands, as if he were the figure
      own = q.hands.map((h, i) => {
        if (!h || !n || S.phase === 'good') return null;
        const d = mul(w.way(sub(h, n)), REACH[i] / v.arms.max[i]);
        return [dot(d, R), d[1], -dot(d, f)];
      }),
      big = this.k > 0.04 ? close(this.M, R, [0, 1, 0], mul(f, -1), at({ ...KEY, y }), KEY.size * this.k) : null,
      t = this.t,
      o = { a: this.a, near: false, own, big };
    this.shows = vp => this.F.draw(vp, m, [0, 0, 0], this.id, t, this.u < 1 ? this.pose : null, o);
  }
  // the figure goes from one movement into the next without a jump
  step(dt) {
    const S = this.school,
      id = S.move,
      M = MOVES[id],
      start = (S.phase === 'do' && S.goal.start) || 0;
    if (id + start !== this.at) {
      this.at = id + start;
      this.from = this.pose;
      this.id = id;
      this.u = 0;
      // it need not stand and wait first
      this.t = start || (M.S[0][1] ? 0 : Math.max(0, M.S[0][0] - 0.15));
    }
    if (this.u < 1) {
      this.u = Math.min(1, this.u + dt / TURNS);
      this.pose = blendQ(this.from, held(id, this.t), sst(0, 1, this.u));
    } else this.pose = held(id, (this.t += dt));
  }
}
