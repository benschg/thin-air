// The flight recorder, for finding out what goes wrong in a headset. It only exists when the game is served with: npm run debug
// Once a second, and whenever something happens, a line goes to vr.log on the computer that serves the game.
const r1 = v => (v === null || v === undefined ? v : Math.round(v * 10) / 10),
  r2 = v => (v === null || v === undefined ? v : Math.round(v * 100) / 100),
  at = (a, k) => (a.length ? r1([...a].sort((x, y) => x - y)[Math.min(a.length - 1, (a.length * k) | 0)]) : null);
export const recorder = () => (document.documentElement.hasAttribute('data-log') ? new Tell() : null);
class Tell {
  constructor() {
    this.t0 = performance.now();
    this.ms = [];
    this.js = [];
    this.lost = 0;
    this.next = 0;
    this.gl = 0;
    this.was = '';
    this.src = '';
    this.sent = 0;
    for (const k of ['error', 'warn']) {
      const f = console[k].bind(console);
      console[k] = (...a) => {
        f(...a);
        this.say(k, {
          text: a
            .map(x => x?.stack || String(x))
            .join(' ')
            .slice(0, 1500),
        });
      };
    }
    addEventListener('error', e => this.say('error', { text: String(e.error?.stack || e.message).slice(0, 1500) }));
    addEventListener('unhandledrejection', e => this.say('error', { text: String(e.reason?.stack || e.reason).slice(0, 1500) }));
  }
  say(what, o = {}) {
    if (this.sent++ > 20000) return;
    const body = JSON.stringify({ what, t: r1((performance.now() - this.t0) / 1e3), ...o });
    fetch('log', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: body.length < 4e4 }).catch(
      () => {},
    );
  }
  start(v) {
    const g = v.e.g,
      x = g.getExtension('WEBGL_debug_renderer_info');
    this.say('start', {
      browser: navigator.userAgent,
      chip: x && g.getParameter(x.UNMASKED_RENDERER_WEBGL),
      lite: v.lite,
      hertz: v.s.frameRate,
      rates: v.s.supportedFrameRates && [...v.s.supportedFrameRates],
      seen: v.s.visibilityState,
      blend: v.s.environmentBlendMode,
    });
    v.s.addEventListener('visibilitychange', () => this.say('seen', { seen: v.s.visibilityState }));
    v.s.addEventListener('end', () => this.say('end'));
  }
  // after every picture. raw: ms since the last one, js: ms of our own work, q: head and hands
  frame(v, raw, js, q, eye) {
    if (!this.size) {
      const l = v.s.renderState.baseLayer;
      this.size = [l.framebufferWidth, l.framebufferHeight];
      this.say('picture', { both: this.size, eyes: q.pose.views.length, foveation: l.fixedFoveation });
    }
    this.ms.push(raw);
    this.js.push(js);
    const now = performance.now(),
      r = v.run,
      p =
        v.state === 'load'
          ? 'load ' + v.c.name
          : `${v.state} ${v.c.name} ${r?.phase || ''}${v.state === 'ready' && v.arms.armed ? ' armed' : ''}${v.wait ? ' waiting' : ''}`;
    const src = JSON.stringify(
      [...v.s.inputSources].map(s => ({
        hand: s.handedness,
        profiles: s.profiles,
        grip: !!s.gripSpace,
        ray: s.targetRayMode,
        fingers: !!s.hand,
        map: s.gamepad?.mapping,
        buttons: s.gamepad?.buttons.length,
        axes: s.gamepad?.axes.length,
      })),
    );
    if (src !== this.src) {
      this.src = src;
      this.say('hands', { sources: JSON.parse(src) });
    }
    const down = [...v.s.inputSources]
      .flatMap(s => (s.gamepad?.buttons || []).map((b, i) => (b.pressed ? s.handedness[0] + i : '')))
      .filter(Boolean)
      .join(' ');
    if (down && down !== this.down) this.say('press', { down });
    this.down = down;
    if (p !== this.was) {
      this.was = p;
      this.say('state', { now: p, ...(v.state === 'fly' && { reach: v.arms.max.map(r2) }), ...(v.over && { over: v.over }) });
    }
    if (now < this.next) return;
    this.next = now + 1000;
    const A = v.arms,
      f = r?.me,
      o = {
        fps: r1((1000 * this.ms.length) / this.ms.reduce((a, b) => a + b, 0)),
        ms: [at(this.ms, 0.5), at(this.ms, 0.95), at(this.ms, 1)],
        js: [at(this.js, 0.5), at(this.js, 0.95), at(this.js, 1)],
        lost: this.lost,
        gpu: r1(v.e.gpuMs),
        eye: [eye.w, eye.h],
        trees: r2(v.e.level),
        dots: r2(v.scale),
        head: q.head.p.map(r2),
        hands: q.hands.map(h => h && h.map(r2)),
        ext: A.ext.map(r2),
        steer: [r2(A.x), r2(A.y)],
        speed: A.vel.map(q => r2(Math.hypot(...q))),
        pull: A.pull.map(r2),
        wide: A.wide,
        wrist: r2(A.wrist),
        held: A.held.map(Number).join(''),
        hip: A.hip,
        feel: v.feel.now.map(r2),
        fold: r2(A.fold),
        view: v.view,
        ...(r &&
          v.state === 'fly' && {
            v: r1(f.speed * 3.6),
            bank: r2(f.bank),
            off: r1(r.near.d),
            s: r1(r.s),
            side: r1(r.side),
            flown: r1(r.t),
          }),
      };
    if (now > this.gl) {
      this.gl = now + 5000;
      const e = v.e.g.getError();
      if (e) o.gl = e;
    }
    this.ms.length = this.js.length = this.lost = 0;
    this.say('tick', o);
  }
}
