// The flight in a headset: WebXR. You stand, your arms are the wings. What it looks like is in gl.js, how the arms steer in
// arms.js.
import { air } from './wind.js';
import { drawn } from './cloth.js';
import { Eyes } from './gl.js';
import { Arms } from './arms.js';
import { Run } from './game.js';
import { ledge, since } from './edge.js';
import { makeLand } from './land.js';
import { join } from './outside.js';
import { COURSES, linesOf } from './courses.js';
import { result, early } from './result.js';
import { ended, WORD, num, TIME } from './score.js';
import { path, wayNow } from './way.js';
import { away, todo } from './spot.js';
import { houseAt } from './ragdoll.js';
import { Meter } from './meter.js';
import { best, keep, record, medals, goals, flew, MEDAL } from './records.js';
import { tag, chosen } from './suits.js';
import { suitRow, suitRows, suitBox, suitPage, suitsLeft } from './suitpage.js';
import { LEVEL, faces } from './study.js';
import { recorder } from './tell.js';
import { Room } from './room.js';
import { Hands, face } from './hands.js';
import { Feel } from './feel.js';
import {
  clamp,
  mix,
  mix3,
  sst,
  add,
  sub,
  mul,
  mad,
  dot,
  cross,
  nrm,
  len,
  damp,
  damp3,
  wrap,
  mm,
  basis,
  xfp,
  xfv,
  rotAxis,
} from './math.js';
drawn.micro = false; // the headset draws the ground without the smallest bumps
export const canVR = async () => {
  try {
    return !!navigator.xr && (await navigator.xr.isSessionSupported('immersive-vr'));
  } catch {
    return false;
  }
};
const inv = m => {
  const o = new Float32Array(16),
    [a, b, c, d, e, f, g, h, i, j, k, l, q, n, r, p] = m,
    A = a * f - b * e,
    B = a * g - c * e,
    C = a * h - d * e,
    D = b * g - c * f,
    E = b * h - d * f,
    F = c * h - d * g,
    G = i * n - j * q,
    H = i * r - k * q,
    I = i * p - l * q,
    J = j * r - k * n,
    K = j * p - l * n,
    L = k * p - l * r,
    t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
  o.set([
    (f * L - g * K + h * J) * t,
    (c * K - b * L - d * J) * t,
    (n * F - r * E + p * D) * t,
    (k * E - j * F - l * D) * t,
    (g * I - e * L - h * H) * t,
    (a * L - c * I + d * H) * t,
    (r * C - q * F - p * B) * t,
    (i * F - k * C + l * B) * t,
    (e * K - f * I + h * G) * t,
    (b * I - a * K - d * G) * t,
    (q * E - n * C + p * A) * t,
    (j * C - i * E - l * A) * t,
    (f * H - e * J - g * G) * t,
    (a * J - b * H + c * G) * t,
    (n * B - q * D - r * A) * t,
    (i * D - j * B + k * A) * t,
  ]);
  return o;
};
const FONT = '"Segoe UI Variable Display","Segoe UI",Roboto,system-ui,sans-serif',
  INK = '#fff7e8',
  SUN = '#ffc46b',
  WAY = h => [Math.sin(h), 0, -Math.cos(h)];
const BAD = '#ff9c7d',
  MINE = [1, 0.55, 0.12],
  HERS = [0.24, 0.86, 0.9],
  TEAL = '#6fe3e8'; // the player and the rival on the small mountain, and what is written about her
// the settings of the menu: title, its name here, its name where it is kept, and the values with what is written for each. the
// first value is the one to begin with
const SETTINGS = [
  [
    'View',
    'view',
    'vr-view',
    [
      ['in', 'your own eyes'],
      ['out', 'from behind'],
    ],
  ],
  [
    'Map of the mountain',
    'map',
    'vr-map',
    [
      [true, 'on'],
      [false, 'off'],
    ],
  ],
  [
    'Numbers in flight',
    'show',
    'vr-show',
    [
      ['air', 'in the air'],
      ['wrist', 'on the wrist only'],
      ['none', 'none'],
    ],
  ],
  [
    'Arms steer',
    'steer',
    'vr-steer',
    [
      ['normal', 'normally'],
      ['soft', 'softly'],
      ['sharp', 'sharply'],
    ],
  ],
  [
    'Right stick turns',
    'spins',
    'vr-spin',
    [
      ['flow', 'smoothly'],
      ['step', 'in steps'],
    ],
  ],
  [
    'Feeling in the hands',
    'feels',
    'vr-feel',
    [
      ['soft', 'soft'],
      ['strong', 'strong'],
      ['off', 'off'],
    ],
  ],
  [
    'Horizon',
    'level_',
    'vr-level',
    [
      [true, 'stays level'],
      [false, 'leans with you'],
    ],
  ],
  [
    'Tunnel in turns',
    'tunnel',
    'vr-tunnel',
    [
      [true, 'on'],
      [false, 'off'],
    ],
  ],
];
const SCHOOL = ['churfirsten', 'rim']; // where the flight school is, PLACE in school.js
const COIN = ['', '#c8814e', '#c3ccd6', '#ffc23d']; // bronze, silver, gold
export const LITE = /Android|Quest|Pico|OculusBrowser|Mobile/i.test(navigator.userAgent);
export { Eyes };
const STEER = { soft: 0.72, normal: 1, sharp: 1.35 };
const NONE = { x: 0, y: 0, a: false };
// a bone taken along by v
const carried = (m, v) => {
  for (let i = 0; i < 3; i++) m[12 + i] += v[i];
  return m;
};
export class VR {
  // o: {e: what draws, if it is there already, files(course) -> what a place is made of, infos, sound, img, pilot, say, end}
  constructor(o) {
    Object.assign(this, o);
    this.arms = new Arms();
    this.feel = new Feel();
    this.riser = [false, false]; // under the parachute: which hand holds the front riser, not the toggle
    this.hung = 0; // 0: stands on his feet, 1: hangs from his shoulders
    this.lean = [0, 0, 0]; // how far the body has followed the head from where it began
    this.state = 'load';
    for (const [, n, k, v] of SETTINGS) {
      const b = best(k);
      this[n] = v.some(x => x[0] === b) ? b : v[0][0];
    }
    this.inp = { x: 0, y: 0, a: false, fold: 0 };
    this.was = {};
    this.E = [0, 0, 0];
    this.psi = 0;
    this.spin = this.rise = this.spun = 0; // where the right stick has turned the view to, how high it has taken one, how fast it turns
    this.pos0 = null;
    this.yaw0 = null;
    this.big = 0;
    this.wait = false;
    this.go_ = 1;
    this.T = 0;
    this.hold = 0;
    this.dark = 1;
    this.turn = 0;
    this.slow = 0;
    this.fast = 0;
    this.popT = 0;
    this.scale = 1;
    this.hudT = 0;
    this.spin = 0;
    this.row = 0;
    this.ms = 14;
    this.lite = o.lite ?? LITE;
  }
  async open(c) {
    this.next = c;
    this.log ??= recorder();
    const s = (this.s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] }));
    s.addEventListener('end', () => {
      this.over_ = true;
      this.end?.();
    });
    s.addEventListener('visibilitychange', () => {
      this.hidden = s.visibilityState !== 'visible';
      this.sound.volume(this.hidden ? 0 : 0.9);
    });
    const e = (this.e ||= new Eyes({ lite: this.lite })),
      g = e.g;
    await g.makeXRCompatible?.();
    e.cv.addEventListener('webglcontextlost', v => {
      v.preventDefault();
      this.fail(new Error('The connection to the graphics chip was lost.'));
    });
    this.layer();
    this.ref = await s.requestReferenceSpace('local-floor').catch(() => s.requestReferenceSpace('local'));
    this.sg = {
      main: e.sign(1024, 768),
      hud: e.sign(1024, 320),
      pop: e.sign(1024, 256),
      name: e.sign(256, 96),
      go: e.sign(768, 512),
      way: e.sign(512, 192),
      wrist: Object.assign(e.sign(256, 256), { w: 0.088, h: 0.088 }),
      grips: [0, 1].map(() => Object.assign(e.sign(128, 128), { w: 0.11, h: 0.11 })),
      spot: e.sign(256, 192),
      no: [0, 1, 2, 3].map(() => Object.assign(e.sign(128, 128), { w: 0.082, h: 0.082 })),
    };
    this.sg.way.w = 0.85;
    this.sg.way.h = 0.32;
    this.sg.main.w = 1.7;
    this.sg.main.h = 1.275;
    this.sg.hud.w = 1.25;
    this.sg.hud.h = 0.39;
    this.sg.go.w = 1.2;
    this.sg.go.h = 0.8;
    this.sg.pop.w = 1.7;
    this.sg.pop.h = 0.425;
    this.sg.name.w = 0.15;
    this.sg.name.h = 0.056;
    this.lobby = new Room(e, (...a) => this.text(...a));
    try {
      const f = s.supportedFrameRates;
      if (f?.length && this.lite)
        await s.updateTargetFrameRate([...f].filter(x => x >= 72).sort((a, b) => a - b)[0] || Math.max(...f));
    } catch {}
    s.addEventListener('select', v => {
      if (v.inputSource.hand) this.pinch = true;
    }); // hands without controllers: two fingers together
    this.log?.start(this);
    s.requestAnimationFrame((t, f) => this.tick(t, f));
    this.go(c, this.line);
    return s;
  }
  layer() {
    const l = new XRWebGLLayer(this.s, this.e.g, {
      antialias: true,
      depth: true,
      stencil: false,
      alpha: false,
      framebufferScaleFactor: this.lite ? 1 : 1.2,
    });
    if ('fixedFoveation' in l && l.fixedFoveation !== null)
      try {
        l.fixedFoveation = 0.6;
      } catch {}
    this.s.updateRenderState({ baseLayer: l, depthNear: 0.15, depthFar: 60000 });
  }
  fail(x) {
    console.error(x);
    this.say?.(String(x.message || x));
    this.s?.end().catch(() => {});
  }
  // ---------- another place. l: which line down it. without one the player is asked, if there are several
  async go(c, l) {
    if (this.busy) return;
    this.busy = true;
    try {
      early(this.run, this.land);
      this.state = 'load';
      this.dark = 1;
      this.c = c;
      this.done_ = 0;
      const all = linesOf(c),
        was = l ? l.id : best('ways')?.[c.name] || '',
        first = all.find(l => l.id === was) || all[0];
      this.named = l || all.length < 2 ? first : null;
      this.write_();
      const way = this.way(c, first);
      way.catch(() => {});
      this.lobby.open(c, way, this.img).catch(x => console.warn(x));
      keep('line', c.name);
      if (this.learn)
        this.lessons()
          .then(m => m.figure(this))
          .catch(() => {});
      const F = await this.files(c, k => (this.done_ = k * 0.45));
      const W = (
          await Promise.all(
            all.map(l =>
              this.way(c, l).catch(x => {
                console.warn(x);
                return null;
              }),
            ),
          )
        )
          .map((info, i) => ({ info, l: all[i] }))
          .filter(w => w.info),
        info =
          W[
            (this.at = Math.max(
              0,
              W.findIndex(w => w.l.id === was),
            ))
          ].info,
        asks = !l && W.length > 1;
      this.done_ = 0.5;
      const L =
        F.land ||
        (await makeLand(
          c,
          F.near,
          F.far,
          F.cover,
          F.things,
          info,
          W.map(w => w.info),
          F.more?.ring,
        ));
      L.photo = F.photo;
      W.forEach((w, i) => {
        L.take(w.info);
        Object.assign(w, { path: L.path, finish: L.finish }, L.flights?.[i]);
      });
      L.take(info);
      this.ways = W;
      L.lines = asks ? W : undefined;
      this.shown = asks ? 'all' : this.at;
      this.done_ = 0.62;
      this.lobby.ground(L);
      // the finer country outside comes before the flight here: in a headset the picture must not stop for it later
      if (F.more) {
        F.more.say = k => (this.done_ = 0.5 + 0.12 * k);
        F.more.land(L);
        await F.more.done
          .then(o => join(L, o))
          .catch(e => {
            console.warn('Without the finer country outside:', e);
            L.out = null;
          });
      }
      this.run = null;
      let n = 0;
      await this.e.load(L, { data: F.lite, nv: F.pj.lite.nv, ni: F.pj.lite.ni }, this.img, () => {
        this.done_ = 0.62 + 0.38 * (++n / 8);
      });
      this.lobby.close();
      L.photo = L.pics = L.grows = L.Sr = null;
      this.land = L;
      this.eye = new Meter(L, this.e.air, this.e.look);
      this.J = F.pj.J;
      this.own = new Hands(this.J);
      this.take(this.at);
      {
        const s = this.sg.name;
        s.x.clearRect(0, 0, 256, 96);
        this.text(s, c.rival, 128, 68, 64, { al: 'center', w: 700, c: TEAL, sh: 14 });
        s.send();
      }
      if (asks) this.pick(null);
      else this.ready(null);
      if (this.learn) await this.teach();
    } catch (x) {
      this.fail(x);
    } finally {
      this.busy = false;
    }
  }
  // ---------- the flight school (schoolvr.js), fetched when somebody wants it. it has a place of its own
  lessons() {
    return (this.school_ ??= import('./schoolvr.js'));
  }
  async study() {
    this.learn = true;
    const c = COURSES.find(c => c.name === SCHOOL[0]),
      i = c === this.c ? this.ways.findIndex(w => w.l.id === SCHOOL[1]) : -1;
    if (i < 0)
      return this.go(
        c,
        linesOf(c).find(l => l.id === SCHOOL[1]),
      );
    this.take(i);
    this.e.stands();
    this.ready();
    await this.teach().catch(x => this.fail(x));
  }
  async teach() {
    this.learn = false;
    const { Guide } = await this.lessons();
    this.guide = new Guide(this);
  }
  // a flight down line i of this place. the land stays as it is
  take(i) {
    this.guide?.close();
    const L = this.land,
      w = this.ways[(this.at = i)];
    L.take(w.info);
    L.ref = w.ref || null;
    L.par = w.par;
    const r = new Run(L, this.J);
    r.sound = (k, v) => {
      this.sound.hit(k, v);
      this.buzz(
        k === 'crash' || k === 'open'
          ? 1
          : k === 'scrape' || k === 'thud' || k === 'splash'
            ? 0.7
            : k === 'brush' || k === 'cells'
              ? 0.45
              : k === 'step'
                ? 0.35
                : k === 'tick'
                  ? 0.4
                  : k === 'late'
                    ? 0.6
                    : 0.2,
        k === 'crash' || k === 'open' ? 320 : k === 'step' || k === 'tick' ? 40 : 140,
      );
    };
    this.run = r;
  }
  // the small mountain: cut for all lines together, or for the one that is flown
  cut(k) {
    if (this.shown === k) return;
    this.shown = k;
    this.big = 0;
    this.e.mountain(k === 'all' ? this.ways : undefined);
  }
  // ---------- which line? the mountain stands in front of you with all of them on it, you see it from the valley. you are on the
  // edge of the line you last flew, and the world around is dimmed
  pick(yaw) {
    this.ready(yaw, 'all');
    this.state = 'pick';
    this.going = false;
    this.aim = this.aimed = -1;
    this.sg.main.a = 0;
    const M = this.e.mini;
    this.faces = faces(this.ways, (x, z) => this.land.h(x, z), 0.35);
    for (const w of this.ways) {
      w.dots = [];
      for (let s = 0; s <= w.finish; s += 24) w.dots.push(M.at(w.path.at(s)));
    }
    this.numbers();
  }
  // while the model turns it slides away under the pointer: that chooses nothing
  // the trigger takes the line, it does not jump. for that you have to stand on its edge first
  choose(q, dt) {
    const h = q.hit,
      n = this.ways.length,
      was = this.at;
    this.dark = damp(this.dark, this.going ? 1 : 0.55, this.going ? 12 : 3, dt);
    this.body(dt);
    if (this.going) {
      if (this.dark > 0.97) {
        keep('ways', { ...best('ways'), [this.c.name]: this.ways[this.at].l.id });
        this.take(this.at);
        this.e.stands();
        this.ready();
      }
      return;
    }
    if (h.up || h.left) this.at = (was + n - 1) % n;
    else if (h.down || h.right) this.at = (was + 1) % n;
    const p = this.point ? this.lines().findIndex(([y, h]) => this.point[1] >= y && this.point[1] <= y + h) : this.aim;
    if (p !== this.aimed) {
      this.aimed = p;
      if (p >= 0 && (this.point || Math.abs(wrap((this.at_?.turn || 0) - this.spot().turn)) < 0.04)) this.at = p;
    }
    if (this.at !== was) {
      this.fresh = true;
      this.numbers();
      this.buzz(0.12, 20);
    }
    if ((h.trigger || this.pinch) && this.T > 0.6) {
      this.sound.start();
      this.buzz(0.4, 60);
      this.going = true;
    }
    this.pinch = false;
    if (h.b) this.study();
  }
  numbers() {
    this.ways.forEach((w, i) => {
      const s = this.sg.no[i],
        g = s.x,
        on = i === this.at;
      g.clearRect(0, 0, 128, 128);
      g.beginPath();
      g.arc(64, 64, on ? 58 : 46, 0, 7);
      g.fillStyle = on ? SUN : INK;
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = 'rgba(8,13,24,.9)';
      g.stroke();
      this.text(s, String(i + 1), 64, on ? 90 : 84, on ? 74 : 58, { al: 'center', w: 700, c: '#14110c', sh: 0 });
      s.send();
    });
  }
  // the rows of the list: where they begin and how high they are. the chosen one says more
  lines() {
    let y = 142;
    return this.ways.map((w, i) => {
      const h = i === this.at ? 230 + (w.say_?.length > 1 ? 36 : 0) : 84,
        o = [y, h];
      y += h + 10;
      return o;
    });
  }
  // yaw: which way is ahead in the room, if the arms have just shown it. model: how the small mountain is cut
  ready(yaw, model = this.at) {
    const r = this.run,
      L = this.land;
    early(r, L);
    this.cut(model);
    r.arms = [1, 1];
    r.reset();
    r.pops = [];
    this.popT = 0;
    this.state = 'ready';
    this.hold = 0;
    this.arms.rest();
    this.wait = false;
    this.go_ = 1;
    this.pos0 = null;
    if (yaw !== undefined) this.yaw0 = yaw;
    this.over = null;
    this.T = 0;
    const q = ledge(L);
    this.h0 = q.h;
    this.stand = add(q.he, [0, 1.65, 0]);
    this.E = [...this.stand];
    this.psi = this.h0;
    this.psiF = this.h0;
    this.spin = this.rise = this.spun = 0;
    this.dark = 1;
    this.turn = 0;
    r.body.f = [0, 1, 0];
    r.body.u = mul(WAY(this.h0), -1);
    this.fresh = true;
    this.lift = null;
    this.away = null;
  }
  // nothing in the picture jumps: the head starts where it is, and the way ahead turns to where the arms pointed
  jump(q) {
    const A = this.arms,
      y = A.armed ? A.aim : A.measure(q.head, q.hands, false);
    this.E = this.room().at(q.head.p);
    this.lift = sub(this.E, this.seat());
    this.psi = wrap(this.front + y - this.yaw0);
    this.spin = 0;
    this.yaw0 = y;
    this.pos0 = [...q.head.p];
    this.state = 'fly';
    this.sound.start();
    this.buzz(0.5, 120);
    this.fresh = true;
  }
  // where the head belongs while flying
  seat() {
    const f = this.run.me;
    return add(f.p, [0, 0.32, 0]);
  }
  // i: in which hand, 0 left, 1 right, 2 both
  buzz(k, ms, i = 2) {
    this.feel.hit(this.s.inputSources, k, ms, i);
  }
  // ---------- hands and head
  sense(fr) {
    const p = fr.getViewerPose(this.ref);
    if (!p) return null;
    const m = p.transform.matrix,
      head = { p: [m[12], m[13], m[14]], f: [-m[8], -m[9], -m[10]], m },
      hands = [null, null],
      turned = [null, null],
      held = [false, false],
      rays = [];
    // sx, sy: whichever stick is moved, for lists. left, right: each by itself
    const b = { trigger: 0, a: 0, b: 0, sx: 0, sy: 0, left: [0, 0], right: [0, 0], home: 0 };
    for (const s of this.s.inputSources) {
      const i = s.handedness === 'left' ? 0 : s.handedness === 'right' ? 1 : -1,
        g = s.gripSpace && fr.getPose(s.gripSpace, this.ref),
        t = fr.getPose(s.targetRaySpace, this.ref);
      if (i >= 0 && (g || t)) {
        const q = (g || t).transform.position;
        hands[i] = [q.x, q.y, q.z];
        turned[i] = (g || t).transform.matrix;
      }
      if (t) {
        const k = t.transform.matrix;
        rays.push({ p: [k[12], k[13], k[14]], d: [-k[8], -k[9], -k[10]], i });
      }
      const G = s.gamepad;
      if (G) {
        if (G.buttons[0]?.pressed) b.trigger |= i === 0 ? 1 : 2;
        if (i >= 0 && G.buttons[1]?.pressed) held[i] = true;
        if (G.buttons[4]?.pressed || (i < 0 && G.buttons[1]?.pressed)) b.a = 1;
        if (G.buttons[5]?.pressed) b.b = 1;
        const dz = v => (Math.abs(v || 0) < 0.18 ? 0 : v),
          x = dz(G.axes[2] ?? G.axes[0]),
          y = dz(G.axes[3] ?? G.axes[1]);
        if (Math.abs(x) > Math.abs(b.sx)) b.sx = x;
        if (Math.abs(y) > Math.abs(b.sy)) b.sy = y;
        b[i === 1 ? 'right' : 'left'] = [x, y];
        if (i === 1 && G.buttons[3]?.pressed) b.home = 1;
      } else if (s.hand && !G);
    }
    const w = this.was,
      hit = {
        trigger: (b.trigger & ~(w.trigger || 0)) > 0,
        by: b.trigger & ~(w.trigger || 0),
        a: b.a && !w.a,
        b: b.b && !w.b,
        up: b.sy < -0.6 && !(w.sy < -0.6),
        down: b.sy > 0.6 && !(w.sy > 0.6),
        left: b.sx < -0.6 && !(w.sx < -0.6),
        right: b.sx > 0.6 && !(w.sx > 0.6),
      };
    this.was = b;
    return { pose: p, head, hands, turned, held, rays, b, hit };
  }
  // where one looks without turning the head: the way ahead, or where the right stick has turned the view
  get front() {
    return this.psi + this.spin;
  }
  // the right stick turns the view, as in most games. it stays that way until it is turned back or the stick is pressed. behind the
  // pilot it also takes one up and down
  look(b, dt) {
    const [x, y] = b.right,
      was = this.spin;
    this.spun = 0;
    if (this.spins === 'step') {
      if (Math.abs(x) > 0.6 && !this.stepped) {
        this.spin += (Math.sign(x) * Math.PI) / 6;
        this.stepped = true;
      } else if (Math.abs(x) < 0.3) this.stepped = false;
    } else {
      this.spin += Math.sign(x) * Math.abs(x) ** 1.6 * 1.9 * dt;
      this.spun = Math.abs(this.spin - was) / Math.max(dt, 1e-3);
    }
    this.rise = clamp(this.rise - Math.sign(y) * Math.abs(y) ** 1.6 * 1.1 * dt, -0.15, 1.15);
    if (b.home && (this.spin || this.rise)) {
      this.spin = this.rise = 0;
      this.dark = 0.9;
    }
    this.spin = wrap(this.spin);
  }
  // from the room into the world: turned about the head as it was when the arms were measured. body: as his body feels it, wherever
  // the stick has turned the view
  room(body) {
    const t = -((body ? this.psi : this.front) - this.yaw0),
      c = Math.cos(t),
      s = Math.sin(t),
      b = this.roll || 0,
      R = new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
    let M = R;
    if (b) {
      const f = WAY(this.psi),
        k = Math.cos(b),
        q = Math.sin(b),
        C = 1 - k,
        [x, y, z] = f;
      M = mm(
        new Float32Array([
          k + x * x * C,
          y * x * C + z * q,
          z * x * C - y * q,
          0,
          x * y * C - z * q,
          k + y * y * C,
          z * y * C + x * q,
          0,
          x * z * C + y * q,
          y * z * C - x * q,
          k + z * z * C,
          0,
          0,
          0,
          0,
          1,
        ]),
        R,
      );
    }
    const o = this.pos0,
      v = xfv(M, o);
    return {
      M,
      at: p => {
        const q = xfv(M, p);
        return [this.E[0] + q[0] - v[0], this.E[1] + q[1] - v[1], this.E[2] + q[2] - v[2]];
      },
      way: d => xfv(M, d),
    };
  }
  // ---------- one picture
  tick(now, fr) {
    if (this.over_) return;
    const t0 = performance.now();
    this.s.requestAnimationFrame((t, f) => this.tick(t, f));
    const dt = clamp((now - (this.last || now - 14)) / 1e3, 0.001, 0.05),
      raw = now - (this.last || now - 14);
    this.last = now;
    const l = this.s.renderState.baseLayer,
      q = this.sense(fr);
    if (!q || !l) {
      if (this.log) this.log.lost++;
      return;
    }
    this.T += dt;
    this.ms = damp(this.ms, Math.min(raw, 60), 2, dt);
    const here = () => {
      if (!this.pos0) {
        this.pos0 = [...q.head.p];
        this.yaw0 ??= Math.atan2(q.head.f[0], -q.head.f[2]);
      }
    };
    here();
    this.arms.gain = STEER[this.steer];
    this.arms.may = this.pulls();
    this.arms.look(q.head, q.hands, dt, { ...q, trigger: [q.b.trigger & 1, q.b.trigger & 2] });
    this.think(q, dt);
    if (this.over_) return;
    here();
    this.touches(q, dt);
    this.pace(dt);
    const w = this.room(),
      c = w.at(q.head.p),
      hm = q.head.m,
      F = nrm(w.way(q.head.f)),
      R = nrm(w.way([hm[0], hm[1], hm[2]])),
      U = cross(R, F),
      cam = { c, F, R, U };
    let hx = 0,
      hy = 0;
    const eyes = q.pose.views.map(v => {
      if (v.requestViewportScale) v.requestViewportScale(this.scale);
      const t = v.transform.matrix,
        P = v.projectionMatrix,
        r = mm(w.M, new Float32Array([t[0], t[1], t[2], 0, t[4], t[5], t[6], 0, t[8], t[9], t[10], 0, 0, 0, 0, 1])),
        e = sub(w.at([t[12], t[13], t[14]]), c),
        o = new Float32Array(r);
      o[12] = e[0];
      o[13] = e[1];
      o[14] = e[2];
      const V = inv(o),
        vp = mm(P, V),
        iP = inv(P);
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          const k = xfp(iP, [sx, sy, 1]),
            d = xfv(r, k),
            z = dot(d, F) || 1;
          hx = Math.max(hx, Math.abs(dot(d, R) / z));
          hy = Math.max(hy, Math.abs(dot(d, U) / z));
        }
      const x = l.getViewport(v);
      return { vp, iv: mm(r, iP), x: x.x, y: x.y, w: x.width, h: x.height, hp: mm(P, mm(V, basis(R, U, mul(F, -1), [0, 0, 0]))) };
    });
    this.follow(q, w, c, dt);
    const seen = this.run && this.state !== 'load' ? this.scene(cam, q, w, dt) : null,
      s = this.signs(q, w, c, dt),
      o = {
        signs: s.signs,
        rays: s.rays,
        map: s.map,
        tunnel: this.tun || 0,
        veil: [0, 0, 0, this.dark],
        shows: this.guide?.shows,
      };
    if (seen)
      ((this.e.ev = this.eye.look(cam, dt, this.eye.ev === null ? 27 : 2)),
        this.e.clock(() =>
          this.e.draw(l.framebuffer, eyes, cam, [hx + 0.02, hy + 0.02], this.run.t + this.T * 0.3, { ...seen, ...o }),
        ));
    else this.e.blank(l.framebuffer, eyes, o);
    this.log?.frame(this, raw, performance.now() - t0, q, eyes[0]);
  }
  // too slow for a while: fewer trees, then fewer dots. room to spare: back again
  // a computer goes by the work of its graphics chip. how often it is asked for a picture says nothing there: streaming to the
  // headset may hold that at half the rate
  pace(dt) {
    if (this.state === 'load') return;
    const e = this.e,
      pc = !this.lite && e.gpuMs > 0,
      want = 1000 / (this.s.frameRate || (this.lite ? 72 : 90)),
      k = pc ? e.gpuMs / want : this.ms / want,
      most = this.lite ? 1 : 1.5;
    this.rest = Math.max(0, (this.rest || 0) - dt);
    this.slow = k > (pc ? 0.8 : 1.22) && !this.rest ? this.slow + dt : 0;
    this.fast = k < (pc ? 0.5 : 1.06) ? this.fast + dt : 0;
    const less = () => {
      if (e.level > 0.55) e.level = Math.max(0.55, e.level - 0.15);
      else this.scale = Math.max(0.6, this.scale - 0.1);
    };
    if (this.slow > 1.2) {
      this.slow = 0;
      this.fast = -20;
      const w = (this.held ??= { ms: this.ms, level: e.level, scale: this.scale, n: 0 });
      less();
      // four steps down and no faster: it is held back by something else. then it may as well look good
      if (!pc && ++w.n >= 4) {
        if (this.ms > w.ms * 0.93) {
          e.level = w.level;
          this.scale = w.scale;
          this.rest = 60;
        }
        this.held = null;
      }
    } else if (this.fast > (pc ? 2 : 12)) {
      this.fast = 0;
      this.held = null;
      if (this.scale < 1) this.scale = Math.min(1, this.scale + 0.1);
      else e.level = Math.min(most, e.level + 0.1);
    }
  }
  think(q, dt) {
    const r = this.run,
      A = this.arms,
      h = q.hit;
    if (this.state === 'load' || !r || this.hidden) return;
    if (h.a || (h.b && this.state === 'menu')) {
      if (this.state !== 'menu') {
        this.from = this.state;
        this.state = 'menu';
        this.turnTo('main');
      } else if (this.page !== 'main') this.turnTo('main');
      else this.state = this.from;
      this.fresh = true;
      return;
    }
    if (this.state === 'menu') return this.menu(q);
    if (this.state === 'pick') return this.choose(q, dt);
    if (h.b && this.guide) this.guide.skip();
    else if (h.b && this.state !== 'over') {
      this.view = this.view === 'in' ? 'out' : 'in';
      keep('vr-view', this.view);
      this.dark = 1;
    }
    this.look(q.b, dt);
    if (this.state === 'ready') {
      this.dark = damp(this.dark, 0, 2.2, dt);
      if (this.T < 0.8) A.rest();
      const was = this.hold;
      this.hold = A.out;
      if (this.hold === 1 && was < 1) this.buzz(0.6, 90);
      if (this.hold !== was && (this.hold === 1 || was === 1 || Math.abs(this.hold - (this.shownHold || 0)) > 0.05)) {
        this.shownHold = this.hold;
        this.fresh = true;
      }
      // she goes as soon as his arms have been measured, or when he pulls the trigger. then he follows (edge.js)
      const pull = (h.trigger && this.T > 0.6) || !!this.guide?.wants;
      if (pull) this.sound.start();
      r.arms = [A.ext[1], A.ext[0]];
      if (!r.begun) {
        if (this.hold === 1 || pull) {
          r.begin(true);
          this.said = '';
        }
      } else if ((A.swing || pull) && r.jump(true)) return this.jump(q);
      r.step(dt, NONE);
      this.sound.set({ v: r.blow, d: 30, g: 1, side: 0, flut: r.body.flut });
      this.body(dt);
      return;
    }
    // ---------- in the air
    // no hands to be seen: nobody can steer like that. the flight waits until they are back, or until a button is pressed
    if (!A.lost) this.blind = false;
    if (this.wait) {
      this.back = A.lost ? 0 : (this.back || 0) + dt;
      if (this.back > 0.4 || q.b.trigger) {
        this.wait = false;
        this.blind = A.lost > 0;
        this.go_ = 0;
        this.sound.volume(0.9);
        this.buzz(0.4, 80);
      } else {
        this.tun = damp(this.tun || 0, 0, 6, dt);
        this.dark = damp(this.dark, 0, 4, dt);
        return;
      }
    } else if (
      A.lost > 0.5 &&
      !this.blind &&
      this.state === 'fly' &&
      (r.phase === 'fly' || (r.phase === 'canopy' && !r.landed))
    ) {
      this.wait = true;
      this.back = 0;
      this.sound.volume(0.15);
      return;
    }
    this.go_ = Math.min(1, this.go_ + dt / 0.8);
    const can = r.phase === 'canopy',
      i = this.inp;
    i.fold = can || A.lost > 0.6 ? 0 : A.fold;
    r.own = can && this.view === 'in';
    i.pull = null;
    if (can) {
      // each hand holds the toggle of its side, wherever it is. the left stick turns too, and pushed forward it
      // pulls the front risers
      const w = this.room(true);
      // with the grip squeezed it is the front riser of that side: faster down, and round more sharply. at 14 m over the ground the
      // riser goes back, and a hand that is still a fist brakes from 5 m on, in time for the landing and too late for a stall
      const low = r.near.under;
      A.held.forEach((on, k) => {
        this.riser[k] = on && low > 5 && !r.touch && A.lost < 0.6 && (this.riser[k] || low > 14);
      });
      i.pull = A.lost > 0.6 ? [0, 0] : A.pull.map((p, k) => (this.riser[k] ? 0 : p));
      i.front = A.pull.map((p, k) => (this.riser[k] && low > 14 ? clamp((p - 0.12) / 0.8, 0, 1) : 0));
      i.grip = r.own && A.lost < 0.6 ? q.hands.map(h => h && w.way(sub(h, this.eyes(q)))) : null;
      const l = this.room().way(q.head.f);
      i.look = Math.atan2(l[0], -l[2]);
      i.x = q.b.left[0];
      i.y = -q.b.left[1];
    } else {
      i.x = clamp(A.x + q.b.left[0], -1, 1);
      i.y = clamp(A.y - q.b.left[1], -1, 1);
    }
    // a trigger pulls, or rolls. at the hip it takes hold of the handle first: then the hand has to come away
    if (h.trigger && !(A.grab !== null && h.by === A.grab + 1)) i.a = true;
    if (A.drew) i.a = true;
    if (A.threw && r.phase === 'fly' && r.done === null) {
      i.a = true;
      i.roll = A.threw;
      this.buzz(0.5, 90);
    }
    r.arms = A.lost < 0.6 ? [A.ext[1], A.ext[0]] : null;
    const n = Math.max(1, Math.ceil(dt * 120 - 1e-6));
    for (let k = 0; k < n; k++) {
      r.step((dt / n) * this.go_, i);
      i.a = false;
    }
    i.roll = 0;
    const f = r.me,
      d = r.near;
    this.sound.set({
      v: r.blow,
      wing: r.para?.rustle || 0,
      d: r.phase === 'fly' && r.t > 1 ? d.d : 30,
      g: f.g,
      side: -dot(d.n, [Math.cos(this.psi), 0, Math.sin(this.psi)]) * 0.8,
      flut: r.body.flut,
      quiet: r.phase !== 'fly' && r.canopy > 0.5,
    });
    this.body(dt);
    this.where(dt);
    if (this.guide) this.dark = Math.max(this.dark, this.guide.dark);
    const end = !this.guide && ended(r);
    if (end && this.state === 'fly') {
      this.state = 'over';
      this.over = result(r, this.land);
      this.fresh = true;
      this.T = 0;
    }
    if (this.state === 'over' && h.trigger && this.T > 0.6) this.guide ? this.guide.fly() : this.ready();
  }
  // past the finish the parachute can be pulled
  pulls() {
    const r = this.run;
    return this.state === 'fly' && r?.phase === 'fly' && r.done !== null && r.t > r.doneT + 0.25;
  }
  // where the eyes would be if he held his head level: the body hangs from there and does not nod along
  eyes(q) {
    const n = this.arms.neck,
      f = q.head.f,
      l = Math.hypot(f[0], f[2]) || 1;
    return [n[0] + (f[0] / l) * 0.09, n[1] + 0.19, n[2] + (f[2] / l) * 0.09];
  }
  // in his own view the body comes along when he takes a step, or his arms would grow
  follow(q, w, c, dt) {
    let v = sub(add(c, w.way(sub(this.eyes(q), q.head.p))), this.E);
    if (/ready|pick/.test(this.state === 'menu' ? this.from : this.state)) v[1] = 0;
    const l = len(v);
    if (l > 0.6) v = mul(v, 0.6 / l);
    this.lean = this.T < 0.1 ? v : damp3(this.lean, v, 9, dt);
  }
  // what the hands feel
  touches(q, dt) {
    const r = this.run,
      A = this.arms,
      F = this.feel,
      from = this.s.inputSources;
    F.much = this.feels;
    if (this.state !== 'fly' || this.wait || !r) {
      F.step(from, dt, null);
      this.strayed = '';
      return;
    }
    const f = r.me,
      can = r.phase === 'canopy',
      R = [Math.cos(this.psi), 0, Math.sin(this.psi)],
      say = r.phase === 'fly' && r.done === null ? r.way.say : '';
    // the handle of the parachute: found, and in the hand
    const at = A.may ? (A.grab !== null ? `!${A.grab}` : A.hip !== null ? `${A.hip}` : '') : '';
    if (at !== this.felt) {
      this.felt = at;
      if (at) this.buzz(at[0] === '!' ? 0.7 : 0.4, at[0] === '!' ? 70 : 35, +at.at(-1));
    }
    // off the line: the hand on the side where it is. back on it: both
    if (!say !== !this.strayed) {
      // once is enough when he flies along the border
      if (say) {
        if (Math.abs(r.t - (this.told ?? -9)) > 5) {
          this.told = r.t;
          this.buzz(0.4, 110, say === 'left' ? 0 : say === 'right' ? 1 : 2);
        }
      } else if (r.phase === 'fly' && r.way.k > 0.45) F.row([0.3, 40], [0.45, 45]);
    }
    this.strayed = say;
    F.step(
      from,
      dt,
      r.touch || (r.phase !== 'fly' && !can)
        ? null
        : {
            v: can ? 22 : f.speed,
            ext: can ? [0.5, 0.5] : A.ext,
            lift: this.wind ? F.air(this.land, f.p, WAY(this.psi), R, r.t) : [0, 0],
            near: can || r.t < 2 ? { d: 99, n: [0, 1, 0] } : r.near,
            R,
            deep: can ? sst(1, 2.9, r.para.c.deep) : 0,
          },
    );
    this.wind = !r.calm;
  }
  body(dt) {
    const r = this.run,
      b = r.body;
    if (this.state === 'ready' || this.state === 'pick') {
      const A = this.arms.ext;
      r.bodyAt(dt, [A[1], A[0]]);
      b.f = [0, 1, 0];
      b.u = mul(WAY(this.h0), -1);
    }
  }
  // where the head is in the world, and which way ahead is
  where(dt) {
    const r = this.run,
      f = r.me,
      L = this.land;
    if (this.outside()) {
      this.watch(dt);
      return;
    }
    const v = f.v,
      flat = Math.hypot(v[0], v[2]);
    if (r.phase === 'canopy') {
      if (!r.touch) this.psiF = r.para.c.h;
    } else if (flat > 6) this.psiF = f.heading;
    const e = wrap(this.psiF - this.psi),
      was = this.psi;
    this.psi = wrap(this.psi + e * (1 - Math.exp(-(r.phase === 'canopy' ? 2.2 : 4.5) * dt)));
    this.turn = damp(this.turn, Math.abs(wrap(this.psi - was)) / dt + this.spun * 0.3, 5, dt);
    let E;
    if (this.view === 'in') {
      if (r.phase !== 'canopy') E = this.seat();
      else {
        // at his eyes. once he stands the steps are felt, but softly
        const y = f.p[1] + r.para.eye[1];
        this.ey = r.touch ? clamp(damp(this.ey ?? y, y, 7, dt), y - 0.4, y + 0.4) : y;
        E = mix3(this.seat(), [f.p[0] + r.para.eye[0], this.ey, f.p[2] + r.para.eye[2]], sst(0.1, 1.1, r.para.c.t));
      }
    } else {
      const w = WAY(this.front),
        can = r.phase === 'canopy',
        // from above, but never so high that the canopy hides the ground
        dist = Math.min(can ? mix(4.6, 10.5, sst(0.4, 2.5, r.hang)) : 4.6, can && this.rise > 0 ? 1.6 / Math.sin(this.rise) : 99);
      E = add(mad(f.p, w, -dist * Math.cos(this.rise)), [
        0,
        dist * Math.sin(this.rise) + 1.7 - clamp(v[1] / Math.max(20, f.speed), -1, 0) * 2.2,
        0,
      ]);
      const g = L.near(E, 8);
      if (g.d < 1.3) E = mad(E, g.n, 1.3 - g.d);
      if (this.eb) E = damp3(add(this.eb, mul(v, dt)), E, 7, dt);
      this.eb = E;
    }
    if (this.view === 'in') this.eb = null;
    if (this.lift) {
      const k = Math.exp(-2.6 * r.t);
      E = mad(E, this.lift, k);
      if (k < 0.003) this.lift = null;
    }
    this.E = E;
    this.dark = damp(this.dark, 0, 4, dt);
    this.roll = this.level_ || r.phase !== 'fly' ? 0 : damp(this.roll || 0, -f.bank * 0.45, 5, dt);
    this.tun = damp(this.tun || 0, this.tunnel && !r.touch ? sst(0.25, 1.0, this.turn) * 0.9 : 0, 4, dt);
  }
  // whoever rolls over the ground or goes under does not want to see that with his own eyes
  outside() {
    const r = this.run;
    return r.phase === 'crash' || (!!r.touch && /roll|splash|tree/.test(r.touch.how));
  }
  // after a crash you look on from a few metres away, with a level horizon, and glide along as softly as in flight. where you
  // stand and which way you look changes only behind a blink: when a hill, a house or a tree comes between, and never without
  // end
  watch(dt) {
    const r = this.run,
      f = r.me,
      L = this.land,
      rest = !r.doll || r.doll.rest,
      mid = [f.p[0], f.p[1] + 0.3, f.p[2]];
    const hidden = e => {
      let h = 0;
      for (const q of [0.2, 0.4, 0.6, 0.8]) {
        const p = mix3(e, mid, q);
        h = Math.max(h, L.h(p[0], p[2]) + 0.3 - p[1], L.tree(p).d < 0.3 ? 1.5 : 0, houseAt(L, p, 4).d < 0.2 ? 3 : 0);
      }
      return Math.max(h, L.tree(e).d < 0.9 ? 4 : 0);
    };
    const place = () => {
      let best = null,
        least = 1e9;
      for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1])
        for (const [b, up] of [
          [6.5, 1.5],
          [4.6, 1.3],
          [9, 3],
          [3.3, 1.1],
        ]) {
          let e = add(mad(mid, WAY(this.psi + a), -b), [0, up, 0]);
          e[1] = Math.max(e[1], L.h(e[0], e[2]) + 1.7, L.c.water + 1.6);
          const g = L.near(e, 8);
          if (g.d < 1.5) e = mad(e, g.n, 1.5 - g.d);
          const x = mid[0] - e[0],
            z = mid[2] - e[2],
            flat = Math.hypot(x, z),
            pitch = Math.atan2(e[1] - mid[1], flat),
            cost =
              hidden(e) * 2 +
              Math.abs(a) * 0.5 +
              Math.max(0, Math.abs(pitch) - 0.33) * 7 +
              Math.max(0, 2.6 - flat) * 2 +
              Math.abs(b - 6.5) * 0.15 +
              Math.max(0, -dot(f.v, [x / flat, 0, z / flat]) - 3) * 0.2;
          if (cost < least) {
            least = cost;
            best = [e, Math.atan2(x, -z)];
          }
        }
      this.away = best[0];
      this.psi = this.psiF = best[1];
      this.off = sub(best[0], f.p);
      this.av = mul(f.v, r.slow);
      this.dark = 1;
      this.stood = this.lost = this.blink = 0;
    };
    // the blow itself is dark: only then is it clear which way he goes
    if (!this.away) {
      this.away = [...this.E];
      this.psi = wrap(this.front);
      this.spin = this.rise = 0;
      this.off = sub(this.E, f.p);
      this.av = [0, 0, 0];
      this.moves = 0;
      this.stood = this.lost = 0;
      this.blink = 0.001;
      this.dark = 1;
      this.hold_ = 0.24;
    }
    this.stood += dt;
    // slowly after him: his speed, smoothed, and a soft pull towards the place beside him
    this.av = damp3(this.av, mul(f.v, rest ? 0 : r.slow), 3, dt);
    if (this.hold_) this.av = [0, 0, 0];
    let e = mad(this.away, this.av, dt),
      to = this.hold_ ? this.away : add(f.p, this.off);
    to[1] = Math.max(to[1], L.h(to[0], to[2]) + 1.6);
    if (!rest || this.stood < 2) e = damp3(e, to, 1.6, dt);
    const g = L.near(e, 8);
    if (g.d < 1.2) e = mad(e, g.n, (1.2 - g.d) * (1 - Math.exp(-9 * dt)));
    e[1] = Math.max(e[1], L.h(e[0], e[2]) + 0.5, L.c.water + 1);
    this.away = e;
    const q = sub(f.p, e),
      far = len(q),
      w = WAY(this.psi),
      bad = far > 19 || dot(q, w) < far * 0.72 || hidden(e) > 0.4;
    this.lost = bad ? this.lost + dt : 0;
    if (!this.blink && this.lost > 0.3 && this.stood > 1.3 && this.moves < (rest ? 9 : 7)) {
      this.blink = 1e-3;
      this.moves += rest ? 3 : 1;
    }
    if (this.blink) {
      this.blink += dt;
      this.dark = Math.max(this.dark, sst(0, 0.14, this.blink));
      if (this.blink > (this.hold_ || 0.16)) {
        this.hold_ = 0;
        place();
      }
    } else if (this.stood > 0.07) this.dark = damp(this.dark, 0, 5.5, dt);
    this.E = [...this.away];
    this.turn = 0;
    this.roll = 0;
    this.tun = damp(this.tun || 0, this.tunnel ? sst(8, 30, len(this.av)) * 0.75 : 0, 4, dt);
  }
  // everything there is to see, relative to the head
  scene(cam, q, w, dt) {
    const r = this.run,
      state = this.state === 'menu' ? this.from : this.state,
      pick = state === 'pick',
      stand = pick || state === 'ready',
      inside = (this.view === 'in' && !this.outside()) || stand,
      b = r.body,
      M = b.model([0, 0, 0]),
      c = cam.c,
      rel = (q, p) => q.bones(sub(p, c)),
      E = add(this.E, this.lean);
    const u = r.para;
    let at = r.me.p,
      own = null;
    if (inside) {
      // on the edge the feet stay on the ground. in the air his shoulders are as low as the player's own, or an upper arm would lie
      // before the eye, and a little farther back, because he lies: straight down there is only the valley
      const on = xfv(M, [0, -0.02, -0.84]);
      this.hung = stand ? 0 : damp(this.hung, 1, 7, dt);
      let e = on;
      if (this.hung > 0 && !(u?.c.t > 1.1)) {
        own = b.bones([0, 0, 0]);
        const m = own[1],
          [R, L] = this.own.rig.S;
        e = mix3(on, add(mad(mix3(xfp(m, R.sh), xfp(m, L.sh), 0.5), WAY(this.psi), 0.24), [0, 0.25, 0]), this.hung);
      }
      at = sub(E, u && !stand ? mix3(e, u.rig.eyes(u.B), sst(0.1, 1.1, u.c.t)) : e);
    }
    const me = {
        bones: own ? own.map(m => carried(m, sub(at, c))) : rel(b, at),
        flutter: stand ? 0.15 : b.flut,
        air: b.air ?? 1,
        t: r.age + this.T * 0.2,
        feet: u && r.phase === 'canopy' ? u.rig.feet : null,
        loose: b.loose || 0,
        chute: u?.view(c, at),
        who: 0,
        look: r.dress.look,
        parts: r.dress.parts,
      },
      pilots = [me];
    // his arms are where his hands are. under the parachute landing.js does that, because the lines hang on them
    this.on = null;
    if (inside) {
      const A = this.arms,
        W = this.room(true);
      this.own.wear(
        me.bones,
        q.hands.map((h, i) => {
          if (!h || r.phase === 'crash') return null;
          const b = A.back(i);
          return { p: W.way(sub(h, q.head.p)), back: b && W.way(b) };
        }),
        dt,
        r.phase !== 'canopy',
      );
      if (r.phase !== 'crash' && !pick) this.on = this.own.watch(me.bones, cam.F);
    }
    if (!pick && !r.mate.gone)
      pilots.push({
        bones: rel(r.mateBody, r.mate.p),
        flutter: r.mateBody.flut,
        air: r.mateBody.air ?? 1,
        t: r.age + 9,
        feet: r.mateBody.feet,
        who: 1,
      });
    r.puffs.pack({ c, F: cam.F }, r.me.v, 1 / 60, r.phase === 'fly' && !stand ? 0.8 : 0.15);
    return {
      pilots,
      way: path.on && wayNow(r, this.land, 1, { c, f: WAY(this.psi) }),
      puffs: r.puffs.out,
      np: pick ? 0 : r.puffs.n,
      me: at,
      wet: r.puffs.wet,
      inside,
      agl: stand ? 2 : r.near.under,
    };
  }
  // ---------- what is written in the air
  // the menu is short: what one wants most stands first, places and settings have a page each
  turnTo(page) {
    if (this.page === 'suits') suitsLeft(this);
    this.page = page;
    this.row = page === 'places' ? COURSES.indexOf(this.c) : 0;
    this.fresh = true;
  }
  menuRows() {
    const back = () => {
        this.state = this.from;
      },
      again = () => {
        back();
        this.ready();
      },
      lines = () => (this.ways.length > 1 ? this.pick() : again()),
      to = p => () => this.turnTo(p);
    if (this.page === 'places')
      return COURSES.map(c => ({ t: c.title, s: c === this.c ? 'here' : '', go: () => (c === this.c ? lines() : this.go(c)) }));
    if (this.page === 'suits') return suitRows(this);
    if (this.page === 'settings')
      return [
        ...SETTINGS.map(([t, n, k, v]) => {
          const i = v.findIndex(x => x[0] === this[n]);
          return { t, s: v[i][1], go: () => keep(k, (this[n] = v[(i + 1) % v.length][0])) };
        }),
        { t: 'Flight path', s: path.name, go: () => path.next() },
        { t: 'Moving air', s: air.name, go: () => air.next() },
        { t: 'Back', s: '', go: to('main') },
      ];
    const last = [
      { t: 'Settings', s: '', go: to('settings') },
      { t: 'Take off the headset', s: '', go: () => this.s.end().catch(() => {}) },
    ];
    if (this.guide) return this.guide.rows(back, last);
    return [
      ...(this.from === 'over' ? [] : [{ t: 'Carry on', s: '', go: back }]),
      ...(/ready|pick/.test(this.from) ? [] : [{ t: 'Start again', s: '', go: again }]),
      ...(this.from === 'pick' || this.ways.length < 2 ? [] : [{ t: 'Another line', s: '', go: lines }]),
      { t: 'Another place', s: '', go: to('places') },
      { t: 'Flight school', s: '', go: () => this.study() },
      suitRow(this),
      ...last,
    ];
  }
  menu(q) {
    const R = this.menuRows(),
      h = q.hit,
      w = this.row,
      B = R.map((_, i) => [...this.rowBox(i), i]),
      b = B[w],
      col = B.filter(q => q[0] === b[0]).sort((p, q) => p[1] - q[1]),
      k = col.indexOf(b);
    if (h.up) this.row = col[(k + col.length - 1) % col.length][4];
    if (h.down) this.row = col[(k + 1) % col.length][4];
    if (h.left || h.right)
      this.row = B.filter(q => q[0] !== b[0]).sort((p, q) => Math.abs(p[1] - b[1]) - Math.abs(q[1] - b[1]))[0]?.[4] ?? w;
    const p = this.point;
    if (p) {
      const i = this.rowAt(p[0], p[1]);
      if (i >= 0) this.row = i;
    }
    if (w !== this.row) {
      this.fresh = true;
      this.buzz(0.12, 20);
    }
    R[this.row].see?.();
    if (h.trigger) {
      this.sound.start();
      R[this.row].go();
      this.fresh = true;
    }
  }
  // the places stand in two columns, everything else in one
  rowBox(i) {
    if (this.page === 'suits') return suitBox(i);
    const half = Math.ceil(COURSES.length / 2),
      k = this.page === 'settings' ? Math.min(94, 592 / (SETTINGS.length + 3)) : Math.min(84, 600 / this.menuRows().length);
    return this.page === 'places'
      ? [56 + ((i / half) | 0) * 466, 156 + (i % half) * 104, 446, 88]
      : [56, 150 + i * k, 912, k - 10];
  }
  rowAt(x, y) {
    const R = this.menuRows();
    for (let i = 0; i < R.length; i++) {
      const [a, b, w, h] = this.rowBox(i);
      if (x >= a && x <= a + w && y >= b && y <= b + h) return i;
    }
    return -1;
  }
  text(s, t, x, y, size, o = {}) {
    const g = s.x;
    g.font = `${o.w || 600} ${size}px ${FONT}`;
    g.textAlign = o.al || 'left';
    g.fillStyle = o.c || INK;
    g.globalAlpha = o.a ?? 1;
    if (o.sh !== 0) {
      g.shadowColor = 'rgba(8,16,34,.85)';
      g.shadowBlur = o.sh || 10;
    }
    g.fillText(t, x, y);
    g.shadowBlur = 0;
    g.globalAlpha = 1;
  }
  write_() {
    const s = this.sg?.main;
    if (!s) return;
    const g = s.x,
      W = 1024,
      H = 768;
    g.clearRect(0, 0, W, H);
    const card = (y = 0, h = H) => {
        g.fillStyle = 'rgba(8,13,24,.80)';
        g.beginPath();
        g.roundRect(8, y + 8, W - 16, h - 16, 34);
        g.fill();
      },
      T = (...a) => this.text(s, ...a),
      bar = (y, k) => {
        g.fillStyle = 'rgba(255,247,232,.20)';
        g.beginPath();
        g.roundRect(72, y, 880, 14, 7);
        g.fill();
        if (k > 0.01) {
          g.fillStyle = SUN;
          g.beginPath();
          g.roundRect(72, y, Math.max(14, 880 * Math.min(1, k)), 14, 7);
          g.fill();
        }
      };
    if (this.state === 'load') {
      T(this.c.title, 8, 430, 112, { w: 700 });
      const line = this.named && this.named.name !== this.c.title ? this.named.name : '',
        t = line || this.c.say;
      g.font = `600 40px ${FONT}`;
      T(t, 10, 490, Math.min(40, (40 * 1000) / g.measureText(t).width), line ? { c: SUN } : {});
    } else if (this.state === 'menu' && this.page === 'suits') {
      card();
      suitPage(this, s);
    } else if (this.state === 'menu') {
      card();
      T({ places: 'Where to?', settings: 'Settings' }[this.page] || this.c.title, 72, 108, 64, { w: 700 });
      this.menuRows().forEach((r, i) => {
        const [x, y, w, h] = this.rowBox(i),
          on = i === this.row;
        if (on) {
          g.fillStyle = 'rgba(255,196,107,.24)';
          g.beginPath();
          g.roundRect(x, y, w, h, 14);
          g.fill();
        }
        T(r.t, x + 20, y + h * (h < 60 ? 0.71 : 0.66), this.page === 'places' ? 36 : h < 60 ? 34 : 42, { c: on ? SUN : INK });
        T(r.s, x + w - 20, y + h * (h < 60 ? 0.71 : 0.66), this.page === 'places' ? 26 : h < 60 ? 29 : 34, {
          al: 'right',
          a: 0.8,
          w: 500,
        });
      });
    } else if (this.state === 'ready') {
      card(150, 470);
      const b = record(this.c, this.land.info.id, tag(this.run)),
        n = linesOf(this.c).length > 1;
      T(this.c.title, 72, n ? 246 : 268, n ? 80 : 92, { w: 700 });
      if (n) T(this.land.info.name, 72, 290, 36, { c: SUN });
      T(
        `${(this.land.finish / 1000).toFixed(1)} km, ${this.land.info.down.toLocaleString('en')} m down${b.t ? `, your best ${b.t.toFixed(1)} s` : ''}`,
        72,
        n ? 334 : 322,
        32,
      );
      T('Hold both arms out wide and keep still', 72, 396, 42, { c: SUN, w: 700 });
      bar(418, this.hold);
      T(`Then ${this.c.rival} goes. Swing both arms to follow within ${TIME} seconds.`, 72, 478, 31);
      T('Both arms in: fall fast.  One in: turn.  Hands tilted up or down: flatter, steeper.', 72, 516, 25, { a: 0.9 });
      T('One arm thrown up, the other down: roll.', 72, 550, 25, { a: 0.9 });
      T('The trigger does it without arms, and rolls in the air.  A or X: menu', 72, 592, 25, { a: 0.8, w: 500 });
    } else if (this.state === 'pick') {
      card();
      this.write_lines(s, g);
    } else if (this.state === 'over' && this.guide) {
      card();
      this.guide.last(T);
    } else if (this.state === 'over' && this.over) {
      card();
      const o = this.over;
      const list = o.list?.length;
      T(o.who, 72, list ? 118 : 150, list ? 76 : 96, { w: 700 });
      T(o.by, 72, list ? 162 : 208, list ? 34 : 40);
      if (list) {
        o.rows.slice(0, 3).forEach((r, i) => {
          const x = 72 + i * 300;
          T(r[0], x, 240, 48, { c: r[2] ? SUN : INK });
          T(r[1], x, 274, 23, { w: 500, a: 0.9 });
        });
        o.list.forEach(([a, b, n], i) => {
          const y = 340 + i * 47;
          T(a, 72, y, 33, { w: 700 });
          T(b, 282, y, 27, { w: 500, a: 0.9 });
          T(num(n), 952, y, 33, { al: 'right', w: 700, c: n < 0 ? BAD : INK });
        });
      } else
        o.rows.forEach((r, i) => {
          const x = 72 + (i % 2) * 450,
            y = o.rows.length > 6 ? 294 + (i >> 1) * 96 : 318 + (i >> 1) * 118;
          T(r[0], x, y, 58, { c: r[2] ? SUN : INK });
          T(r[1], x, y + 38, 28, { w: 500 });
        });
      T('Pull the trigger to jump again', 72, H - 92, 46, { c: SUN, w: 700 });
      T('A or X: menu', 72, H - 42, 28, { a: 0.8, w: 500 });
    }
    s.send();
  }
  // the choice: every line with its length and drop, the chosen one also with how hard it is, the rival's time and the next medal
  write_lines(s, g) {
    const T = (...a) => this.text(s, ...a),
      n0 = x => Math.round(x).toLocaleString('en'),
      coin = (x, y, m) => {
        g.beginPath();
        g.arc(x, y, 12, 0, 7);
        g.fillStyle = COIN[m];
        g.fill();
      },
      wide = (t, size, w = 600) => {
        g.font = `${w} ${size}px ${FONT}`;
        return g.measureText(t).width;
      };
    T(this.c.title, 56, 104, 64, { w: 700 });
    for (const w of this.ways)
      if (!w.say_) {
        w.say_ = [''];
        for (const k of w.l.say.split(' ')) {
          const t = (w.say_.at(-1) + ' ' + k).trim();
          if (wide(t, 29) > 800) w.say_.push(k);
          else w.say_[w.say_.length - 1] = t;
        }
      }
    this.lines().forEach(([y, h], i) => {
      const w = this.ways[i],
        { l, info } = w,
        on = i === this.at,
        won = medals(this.c, l),
        b = record(this.c, l, tag({ suit: chosen() })),
        long = `${(w.finish / 1000).toFixed(1)} km`,
        drop = `${n0(info.down)} m down`,
        size = on ? 46 : 36,
        x = 126;
      if (on) {
        g.fillStyle = 'rgba(255,196,107,.20)';
        g.beginPath();
        g.roundRect(40, y, 944, h, 20);
        g.fill();
      }
      const cy = y + (on ? 46 : 42);
      g.beginPath();
      g.arc(82, cy, 24, 0, 7);
      g.fillStyle = on ? SUN : 'rgba(255,247,232,.24)';
      g.fill();
      T(String(i + 1), 82, cy + 11, 30, { al: 'center', w: 700, c: on ? '#14110c' : INK, sh: 0 });
      T(l.name, x, cy + size * 0.34, size, { c: on ? SUN : INK, w: on ? 700 : 600 });
      if (won) coin(x + wide(l.name, size, on ? 700 : 600) + 30, cy, won);
      if (!on) return T(`${long}, ${drop}`, 960, cy + 10, 28, { al: 'right', a: 0.8, w: 500 });
      let q = cy + 58;
      for (const t of w.say_) {
        T(t, x, q, 29);
        q += 36;
      }
      q += 6;
      let u = x;
      for (const t of [long, drop, LEVEL[l.level], w.par ? `${this.c.rival} ${Math.round(w.par)} s` : ''])
        if (t) {
          T(t, u, q, 29, { a: 0.85, w: 500 });
          u += wide(t, 29, 500) + 36;
        }
      q += 46;
      const next = Math.min(3, won + 1);
      let z = x;
      if (b.t) {
        const t = `Your best ${b.t.toFixed(1)} s`;
        T(t, z, q, 29);
        z += wide(t, 29) + 36;
      }
      if (won < 3) {
        coin(z + 12, q - 10, next);
        T(`${MEDAL[next]}: ${goals(this.c, l)[next].replace(/^./, x => x.toLowerCase())}`, z + 36, q, 29);
      } else T(`${n0(b.pts)} points`, z, q, 29);
    });
    T('Point at a line and pull the trigger', 56, 700, 40, { c: SUN, w: 700 });
    const first = !flew() && !best('school');
    T(`${first ? 'Your first flight?  ' : ''}B or Y: flight school`, 56, 740, 28, { a: first ? 1 : 0.8, w: first ? 700 : 500 });
  }
  hud() {
    const s = this.sg.hud,
      g = s.x,
      r = this.run,
      f = r.me,
      L = this.land,
      d = r.near;
    g.clearRect(0, 0, 1024, 320);
    const T = (...a) => this.text(s, ...a);
    if (this.guide) {
      this.guide.hud(T);
      return s.send();
    }
    if (r.phase === 'canopy') {
      if (r.touch) return s.send();
      const now = r.near.under < 5.5;
      T(
        r.para.c.t < 2.6
          ? 'Hands up'
          : now
            ? 'Both hands down, now'
            : r.near.under < 30
              ? 'Wait with the brakes'
              : (r.para.c.t - 2.6) % 13 < 4
                ? 'Right stick: look around'
                : (r.para.c.t - 2.6) % 13 < 9
                  ? 'Pull one hand down to turn'
                  : 'Grip squeezed: that hand dives',
        512,
        120,
        46,
        { al: 'center', c: now ? SUN : INK },
      );
      if (this.show === 'air') T(`${Math.max(0, Math.round(d.under))} m`, 512, 220, 84, { al: 'center', w: 700 });
      return s.send();
    }
    const past = r.done !== null;
    if (past) {
      const A = this.arms;
      T(
        A.grab !== null
          ? 'Now pull it away'
          : todo(r, r.near.under) === 'on'
            ? 'Fly on to the cross'
            : A.hip !== null
              ? 'Squeeze the grip'
              : 'Hand to the hip: pull',
        512,
        300,
        50,
        { al: 'center', c: SUN },
      );
    }
    if (this.show !== 'air') return s.send();
    T(String(Math.round(f.speed * 3.6)), 60, 190, 150, { w: 700, sh: 16 });
    T('km/h', 66, 244, 38);
    const near = past ? Math.max(0, d.under) : d.d;
    if (r.t > 3 && (near < 30 || past)) {
      const hot = past ? near < 190 : near < 8;
      T(near < 10 ? `${Math.max(0, near).toFixed(1)} m` : `${Math.round(near)} m`, 512, 190, 104, {
        al: 'center',
        w: 700,
        c: hot ? '#ffb04d' : INK,
        sh: 16,
      });
      g.fillStyle = 'rgba(255,247,232,.25)';
      g.fillRect(412, 226, 200, 9);
      if (!past) {
        g.fillStyle = SUN;
        g.fillRect(412, 226, 200 * (r.x >= 8 ? 1 : r.heat % 1), 9);
      }
    }
    T(Math.round(r.pts).toLocaleString('en'), 964, 190, 84, { al: 'right', w: 650, sh: 14 });
    if (!past && r.t > 3 && r.way.k > 0.15)
      T('on the line', 964, 290, 32, { al: 'right', c: SUN, a: Math.min(1, r.way.k * 1.1) });
    if (r.x > 1) T(`×${r.x}`, 964, 100, 58, { al: 'right', c: SUN, w: 700 });
    const gap = (r.mate.s - r.s) / Math.max(20, f.speed);
    if (r.t > 2 && !past)
      T(
        Math.abs(gap) < 0.15
          ? `level with ${L.c.rival}`
          : `${L.c.rival} ${Math.abs(gap).toFixed(1)} s ${gap > 0 ? 'ahead' : 'behind'}`,
        964,
        244,
        34,
        { al: 'right', c: TEAL },
      );
    s.send();
  }
  // the instrument on the forearm, and past the finish a ring at each hip where the handle is
  worn(r, on, o, put, dt) {
    const s = this.sg.wrist,
      W = this.show !== 'none' && on && this.on;
    s.a = damp(s.a, W ? W.a : 0, 14, dt);
    if (W && s.a > 0.02) {
      s.m = W.m;
      this.faceT = (this.faceT || 0) - dt;
      if (this.faceT <= 0) {
        this.faceT = 0.15;
        const p = r.phase === 'edge' ? r.me.p : null,
          under = p ? p[1] - this.land.path.at(this.land.path.len)[1] : r.near.under;
        this.from_ = Math.max(200, this.land.info.down);
        face(
          s.x,
          {
            high: under,
            from: this.from_,
            kmh: p ? 0 : r.me.speed * 3.6,
            pts: r.phase === 'fly' ? r.pts : null,
            warn: !p && r.phase === 'fly' && r.done !== null && under < 110,
          },
          FONT,
          INK,
          SUN,
          BAD,
        );
        s.send();
      }
      o.push(s);
    }
    const A = this.arms,
      may = A.may && this.view === 'in';
    this.sg.grips.forEach((g, i) => {
      const k = A.grab === i ? 2 : A.hip === i ? 1 : 0;
      if (may && g.k !== k) {
        g.k = k;
        const x = g.x;
        x.clearRect(0, 0, 128, 128);
        x.beginPath();
        x.arc(64, 64, k ? 44 : 36, 0, 7);
        x.lineWidth = 12;
        x.strokeStyle = 'rgba(8,16,34,.55)';
        x.stroke();
        x.lineWidth = 7;
        x.strokeStyle = k ? SUN : INK;
        x.stroke();
        if (k === 2) {
          x.fillStyle = SUN;
          x.beginPath();
          x.arc(64, 64, 26, 0, 7);
          x.fill();
        }
        g.send();
      }
      put(g, i ? 0.27 : -0.27, -0.76, 0.14, may && (A.grab === null || A.grab === i) ? 0.9 : 0, 1.05);
    });
  }
  // on the edge: the seconds he has to follow, and then what every second costs
  count(r) {
    const s = this.sg.go,
      g = s.x,
      e = since(r),
      late = e > TIME,
      k = e < 0 ? 0 : late ? 1 : (TIME - e) / TIME,
      n = e < 0 ? '' : late ? `+${Math.floor(e - TIME)}` : String(Math.ceil(TIME - e)),
      t =
        e < 0
          ? `${this.c.rival} goes first`
          : late && e < TIME + 10
            ? '−100 a second'
            : this.arms.armed
              ? 'Swing both arms'
              : 'Arms out, then swing',
      key = n + t + (late ? '' : Math.round(k * 60));
    if (key === this.said) return;
    this.said = key;
    g.clearRect(0, 0, 768, 512);
    if (n) {
      const ring = (a, b, c) => {
        g.beginPath();
        g.arc(384, 200, 150, a, b);
        g.lineWidth = 22;
        g.lineCap = 'round';
        g.strokeStyle = c;
        g.stroke();
      };
      g.fillStyle = 'rgba(8,16,34,.3)';
      g.beginPath();
      g.arc(384, 200, 150, 0, 7);
      g.fill();
      ring(0, 7, 'rgba(255,247,232,.25)');
      ring(-1.5708, -1.5708 + 6.2832 * k, late ? BAD : SUN);
      this.text(s, n, 384, 264, 180, { al: 'center', w: 700, c: late ? BAD : INK, sh: 16 });
    }
    this.text(s, t, 384, n ? 450 : 300, 70, { al: 'center', w: 700, c: late ? BAD : INK, sh: 16 });
    s.send();
  }
  signs(q, w, c, dt) {
    const S = this.sg,
      o = [],
      rays = [],
      h = this.front,
      f = WAY(h),
      R = [Math.cos(h), 0, Math.sin(h)],
      E = this.E,
      put = (s, x, y, z, a, tilt = 0, yaw = 0) => {
        const p = add(add(mad(E, f, z), mul(R, x)), [0, y, 0]),
          to = add(mul(f, Math.cos(yaw)), mul(R, Math.sin(yaw))),
          X = add(mul(R, Math.cos(yaw)), mul(f, -Math.sin(yaw))),
          Z = nrm(add(mul(to, -Math.cos(tilt)), [0, Math.sin(tilt), 0])),
          Y = cross(Z, X);
        s.a = damp(s.a, a, 9, dt);
        s.p = p;
        s.X = X;
        s.Y = Y;
        s.Z = Z;
        s.m = basis(X, Y, Z, sub(p, c));
        if (s.a > 0.01) o.push(s);
      };
    const st = this.state,
      r = this.run,
      flying = st === 'fly' && r && r.phase !== 'crash';
    if (this.fresh) {
      this.fresh = false;
      this.write_();
    }
    this.lobby.step(this.done_, dt, put, c, st === 'load' ? S.main : null);
    const beside = st === 'pick';
    S.main.w = beside ? 1.3 : 1.7;
    S.main.h = S.main.w * 0.75;
    if (st === 'load');
    else if (beside) put(S.main, -0.61, 0.02, 1.5, this.going ? 0 : 1, 0, -0.39);
    else
      put(
        S.main,
        0,
        st === 'ready' ? 0.1 : st === 'over' && r?.phase === 'crash' ? 0.56 : 0.05,
        st === 'menu' ? 1.5 : 2.1,
        (st === 'ready' && !r?.begun && !this.guide) || st === 'menu' || st === 'over' ? 1 : 0,
      );
    if (flying) {
      this.hudT -= dt;
      if (this.hudT <= 0) {
        this.hudT = 0.12;
        this.hud();
      }
    }
    put(S.hud, 0, -0.66, 1.75, flying ? 1 : 0, 0.32);
    this.worn(r, flying || st === 'ready', o, put, dt);
    const edge = st === 'ready' && r?.begun && !this.guide;
    if (edge) this.count(r);
    put(S.go, 0, 0.2, 2.5, edge ? 1 : 0);
    if (flying && this.wait) {
      if (!this.asked) {
        this.asked = true;
        const g = S.pop.x;
        g.clearRect(0, 0, 1024, 256);
        g.fillStyle = 'rgba(8,13,24,.80)';
        g.beginPath();
        g.roundRect(8, 30, 1008, 200, 34);
        g.fill();
        this.text(S.pop, 'Where are your controllers?', 512, 118, 62, { al: 'center', w: 700, c: SUN });
        this.text(S.pop, 'The flight waits until the headset sees both of them', 512, 186, 36, { al: 'center' });
        S.pop.send();
      }
      this.popT = 0.4;
    } else this.asked = false;
    if (r && (st === 'fly' || edge) && !this.wait) {
      if (r.pops.length && this.popT <= 0) {
        const p = r.pops.shift(),
          g = S.pop.x;
        g.clearRect(0, 0, 1024, 256);
        this.text(S.pop, p.b, 512, 120, p.b.length > 18 ? 76 : 104, { al: 'center', w: 700, sh: 16 });
        this.text(S.pop, p.s, 512, 190, 40, { al: 'center' });
        S.pop.send();
        this.popT = p.w;
        this.sound.hit('pop');
        if (/^[+]|, [+]/.test(p.s)) this.feel.row([0.35, 45], [0.6, 70]);
      }
      this.popT -= dt;
    }
    put(
      S.pop,
      0,
      this.wait ? 0.12 : 0.62,
      this.wait ? 2.2 : 2.6,
      (flying || edge) && this.popT > 0 ? 1 : 0,
      this.wait ? 0 : -0.12,
    );
    if (r) this.course(r, c, flying && !this.wait && (this.guide?.tells ?? true), o, put, dt);
    this.guide?.signs(put, q, w, c, dt);
    const map = this.chart(c, dt, o);
    this.point = null;
    this.aim = -1;
    if (st === 'menu' || st === 'pick') {
      const s = S.main;
      for (const y of q.rays) {
        const a = w.at(y.p),
          d = nrm(w.way(y.d)),
          z = dot(d, s.Z),
          t = z ? dot(sub(s.p, a), s.Z) / z : -1;
        let l = 1.2;
        if (t > 0) {
          const p = mad(a, d, t),
            v = sub(p, s.p),
            x = (dot(v, s.X) / s.w + 0.5) * 1024,
            yy = (0.5 - dot(v, s.Y) / s.h) * 768;
          if (x > 0 && x < 1024 && yy > 0 && yy < 768) {
            this.point = [x, yy];
            l = t;
          }
        }
        if (st === 'pick' && !this.point) {
          const h = this.touch(sub(a, c), d);
          if (h) {
            this.aim = h[0];
            l = h[1];
          }
        }
        rays.push({ a: sub(a, c), d: mul(d, l), c: [1, 0.85, 0.55] });
      }
    }
    return { signs: o, rays, map };
  }
  // one word at the side where the line is when he has lost it, and after the finish a ring over the landing place with the way
  // to it
  course(r, c, on, o, put, dt) {
    const S = this.sg,
      w = r.way,
      s = S.way,
      lost = on && r.phase === 'fly' && r.done === null && !!w.say && (path.on || w.costs),
      key = lost ? w.say + (w.costs ? '!' : '') : '';
    if (lost && key !== this.told) {
      this.told = key;
      s.x.clearRect(0, 0, 512, 192);
      this.text(s, WORD[w.say], 256, 88, 84, { al: 'center', w: 700, sh: 16, c: w.costs ? BAD : INK });
      if (w.costs) this.text(s, '−50 a second', 256, 150, 48, { al: 'center', c: BAD });
      s.send();
      this.sideX = w.say === 'left' ? -0.78 : w.say === 'right' ? 0.78 : 0;
    }
    put(s, this.sideX || 0, 0.2, 2.3, lost ? 1 : 0);
    const q = this.land.spot,
      t = S.spot;
    if (!q) return;
    const v = sub([q[0], q[1] + 1, q[2]], c),
      e = len(v),
      D = Math.min(40, e),
      aside = clamp(wrap(Math.atan2(v[0], -v[2]) - this.front), -0.72, 0.72),
      el = clamp(Math.asin(v[1] / e), -0.62, 0.3);
    // before the pull the path leads there. and it gives way to the numbers
    const d = away(r),
      to =
        on &&
        r.done !== null &&
        !r.touch &&
        (r.phase === 'canopy' || !path.on) &&
        d > 45 &&
        !(Math.abs(aside) < 0.2 && el > -0.5 && el < -0.27);
    t.a = damp(t.a, to ? 1 : 0, 6, dt);
    if (t.a < 0.02) return;
    const m = `${d < 10 ? Math.round(d) : Math.round(d / 5) * 5} m`;
    if (m !== this.metres) {
      this.metres = m;
      const g = t.x;
      g.clearRect(0, 0, 256, 192);
      g.lineWidth = 9;
      g.strokeStyle = 'rgba(8,16,34,.6)';
      g.beginPath();
      g.arc(128, 52, 30, 0, 7);
      g.stroke();
      g.lineWidth = 5.5;
      g.strokeStyle = '#ff8a3c';
      g.stroke();
      g.fillStyle = '#ff8a3c';
      g.beginPath();
      g.arc(128, 52, 7, 0, 7);
      g.fill();
      this.text(t, m, 128, 150, 62, { al: 'center', w: 700, sh: 14 });
      t.send();
    }
    // it stands where the place is, or at the edge of the view on that side when the place lies behind him or right below
    const az = this.front + aside,
      n = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)],
      Z = mul(n, -1),
      X = nrm(cross([0, 1, 0], Z)),
      Y = cross(Z, X);
    t.w = D * 0.11;
    t.h = t.w * 0.75;
    t.m = basis(X, Y, Z, mad(mul(n, D), Y, t.h * 0.5));
    o.push(t);
  }
  // which line on the small mountain a pointer meets: [line, how far away], or null. a: where it begins, seen from the head, d:
  // its way
  touch(a, d) {
    const m = this.lies;
    if (!m || this.big < 1) return null;
    let o = null,
      best = 0.05;
    this.ways.forEach((w, i) => {
      for (const p of w.dots || []) {
        const v = sub(xfp(m, p), a),
          t = dot(v, d),
          e = len(mad(v, d, -t));
        if (t > 0.2 && e < best) {
          best = e;
          o = [i, t];
        }
      }
    });
    return o;
  }
  // where the small mountain is, seen from the head: metres to the right, up and ahead, how large (1: half a metre long) and how
  // far it is tilted towards you. to the lower left, so that it covers neither the way nor the numbers
  // turn: how far it is turned round. 0: it lies the way the real one lies around you
  spot() {
    if (this.state === 'pick')
      return { x: 0.5, y: -0.36, z: 1.42, size: 1.95, tilt: 0.42, turn: wrap(this.faces[this.at] - this.psi) };
    return { turn: 0, x: -0.78, y: -0.5, z: 1.25, size: this.state === 'fly' ? 1 : 1.2, tilt: 0.78 };
  }
  // when its spot changes it glides there
  chart(c, dt, signs, spot = this.spot()) {
    const M = this.e.mini,
      r = this.run,
      st = this.state;
    if (st === 'load' || !M || !r) {
      this.big = 0;
      return null;
    }
    const fly = st === 'fly',
      on = st === 'pick' ? !this.going : this.map && !this.guide && (st === 'ready' || (fly && r.phase !== 'crash'));
    const was = this.big > 0.03 ? this.at_ : null,
      at = (this.at_ = { ...spot });
    if (was) {
      for (const n in at) at[n] = damp(was[n], spot[n], 4, dt);
      at.turn = was.turn + clamp(wrap(spot.turn - was.turn) * (1 - Math.exp(-4 * dt)), -2.2 * dt, 2.2 * dt);
    }
    this.big = damp(this.big, on ? spot.size : 0, on ? 5 : 12, dt);
    const k = this.big;
    if (k < 0.03) return null;
    const h = this.front,
      f = WAY(h),
      R = [Math.cos(h), 0, Math.sin(h)],
      T = rotAxis(R, at.tilt),
      ca = Math.cos(at.turn),
      sa = Math.sin(at.turn),
      X = mul(
        [0, 1, 2].map(i => T[i] * ca - T[8 + i] * sa),
        k,
      ),
      Y = mul([T[4], T[5], T[6]], k),
      Z = mul(
        [0, 1, 2].map(i => T[i] * sa + T[8 + i] * ca),
        k,
      ),
      o = sub(add(add(mad(this.E, f, at.z), mul(R, at.x)), [0, at.y, 0]), c),
      m = basis(X, Y, Z, mad(o, Y, -M.mid)),
      who = [],
      // an arrow over the place where somebody is, turned the way he flies
      mark = (p, v, size, col) => {
        const z = nrm([-v[0], -v[1] * 0.35, -v[2]]),
          x = nrm(cross([0, 1, 0], z)),
          y = cross(z, x),
          q = add(M.at(p), [0, size * 0.42, 0]);
        who.push({ m: mm(m, basis(mul(x, size), mul(y, size), mul(z, size), q)), c: col });
        return xfp(m, add(q, [0, size * 0.62 + 0.012, 0]));
      };
    this.lies = m;
    if (st === 'pick') {
      const put = [];
      this.ways.forEach((w, i) => {
        const s = this.sg.no[i];
        let p = xfp(m, add(w.dots[0], [0, 0.03, 0]));
        const z = nrm(mul(p, -1)),
          x = nrm(cross([0, 1, 0], z)),
          y = cross(z, x);
        for (const o of put) {
          const d = sub(p, o);
          if (len(d) < 0.085) p = mad(o, x, dot(d, x) < 0 ? -0.085 : 0.085);
        }
        put.push(p);
        s.a = Math.min(1, k);
        s.m = basis(x, y, z, p);
        signs.push(s);
      });
      return { m, flown: -1, who, lit: this.at, tone: [1, 0.72, 0.32, 1] };
    }
    if ((fly || st === 'ready') && !r.mate.gone) {
      const p = mark(r.mate.p, r.mate.v, 0.036, HERS),
        s = this.sg.name,
        z = nrm(mul(p, -1)),
        x = nrm(cross([0, 1, 0], z)),
        y = cross(z, x);
      s.a = Math.min(1, k);
      s.m = basis(x, y, z, mad(p, y, 0.022));
      signs.push(s);
    }
    mark(r.me.p, r.me.v, 0.048, MINE);
    return { m, flown: fly ? r.s : -1, who };
  }
}
