// Puts it together: files, keys, the loop, and what stands on the glass.
import { COURSES, linesOf, wayOf } from './courses.js';
import { Gpu, MESH } from './gpu.js';
import { outside } from './outside.js';
import { Run } from './game.js';
import { Sound } from './sound.js';
import { Start, keep, best } from './start.js';
import { flew } from './records.js';
import { Plan } from './plan.js';
import { Level } from './level.js';
import { Curtain } from './curtain.js';
import { result, early } from './result.js';
import { ended, WORD, num, TIME } from './score.js';
import { since } from './edge.js';
import { path } from './way.js';
import { away, todo } from './spot.js';
import { wardrobe } from './wardrobe.js';
import { air } from './wind.js';
import { clamp, sst, damp, dot } from './math.js';
import { $ } from './dom.js';
const Q = new URLSearchParams(location.search),
  TEST = Q.has('test'),
  cv = $('c');
const say = (t, bad) => {
  $('msg').textContent = t;
  $('msg').hidden = !t;
  if (bad) window.BAD = (window.BAD || '') + t + '\n';
};
// ---------- files. each says at once what it weighs, so that the line fills up evenly. what a mountain needs that the player has
// turned away from is not fetched to the end
let tell = () => {};
const weight = new Map(),
  cuts = new Map(),
  came = names => {
    let a = 0,
      b = 0;
    for (const n of names) {
      const w = weight.get(n) || [0, 2e6];
      a += w[0];
      b += w[1];
    }
    return a / b;
  };
const bytes = async (n, priority = 'auto') => {
  const [place, rest] = n.split('/'),
    cut = rest && (cuts.get(place) || cuts.set(place, new AbortController()).get(place));
  for (let t = 1; ; t++) {
    let mine = 0;
    try {
      // no-cache: what is there already is used, but only after asking whether it is still the same
      const r = await fetch('assets/' + n, { priority, signal: cut?.signal, cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      const all = +r.headers.get('content-length') || 0;
      const R = r.body.getReader(),
        P = [];
      for (;;) {
        const { done, value } = await R.read();
        if (done) break;
        P.push(value);
        mine += value.length;
        weight.set(n, [mine, Math.max(mine, all)]);
        tell();
      }
      weight.set(n, [mine, mine]);
      const o = new Uint8Array(mine);
      let k = 0;
      for (const p of P) {
        o.set(p, k);
        k += p.length;
      }
      return o;
    } catch {
      weight.delete(n);
      if (cut?.signal.aborted) throw new Error('No longer wanted.');
      if (t > 2) throw new Error(`"${n}" did not arrive. Please check the connection and reload.`);
      await new Promise(f => setTimeout(f, 500 * t));
    }
  }
};
const unzip = async n =>
    new Uint8Array(
      await new Response(new Blob([await bytes(n)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    ),
  json = async n => JSON.parse(new TextDecoder().decode(await bytes(n))),
  kept = new Map(),
  once = (k, f) => {
    if (!kept.has(k)) {
      const p = f();
      p.catch(() => {});
      kept.set(k, p);
    }
    return kept.get(k);
  };
// only this place still matters
const only = c => {
  for (const q of COURSES)
    if (q !== c) {
      cuts.get(q.name)?.abort();
      cuts.delete(q.name);
      for (const k of kept.keys()) if (k.startsWith(q.name)) kept.delete(k);
    }
};
const img = n =>
  once(n, async () => createImageBitmap(new Blob([await bytes(n)]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));
// some places have finer ground and a finer photo, for computers with a good graphics chip: 30 MB more to fetch, 1.2 GB more on
// the chip. if anything goes wrong with them, the usual ones do
let coarse = Q.get('fine') === '0',
  finePlaces = new Set(),
  ringPlaces = new Map(),
  known;
const chip = new Promise(ok => (known = ok)); // chip: settled once the graphics chip is known
const strong = () => {
    const i = gpu?.info || {};
    return (
      !!gpu &&
      matchMedia('(hover:hover) and (pointer:fine)').matches &&
      !/Android|Mobile|Quest|Pico/i.test(navigator.userAgent) &&
      (navigator.deviceMemory ?? 8) >= 8 &&
      !i.isFallbackAdapter &&
      !(i.vendor === 'intel' && !/hp/.test(i.architecture)) &&
      !/^(google|microsoft)$/.test(i.vendor)
    );
  },
  fineOn = c => !coarse && finePlaces.has(c.name) && (Q.get('fine') === '1' || strong());
// real places have a finer country outside for the same computers, another 30 MB and 1.4 GB on the chip. it is fetched last, and
// the flight does not wait for it
const ringOn = c =>
    ringPlaces.has(c.name) &&
    !!gpu?.room &&
    Q.get('ring') !== '0' &&
    (Q.get('ring') === '1' || (strong() && !navigator.connection?.saveData)),
  beyond = c => (ringOn(c) ? outside(c, ringPlaces.get(c.name)) : null);
const photo = (c, k) => once(c.name + k + 'jpg', () => bytes(`${c.name}/${k}.webp`, 'low'));
// what the headset needs of a place. land: it is there already
const files = (c, fine, land) => {
  const n = fine ? 'fine' : 'near';
  return Promise.all([
    once('pj', () => json('pilot.json')),
    once('pilot_lite.bin', () => unzip('pilot_lite.bin')),
    ...[n, 'far', 'cover', 'things'].map(k => land || once(c.name + k, () => unzip(`${c.name}/${k}.bin`))),
    ...(c.real ? [n, 'far'].map(k => photo(c, k)) : []),
  ]).catch(e => {
    if (!fine) throw e;
    console.warn(e);
    coarse = true;
    return files(c, false);
  });
};
// ---------- hands
const K = new Set(),
  inp = { x: 0, y: 0, a: false },
  press = {};
let padWas = [],
  touch = null,
  mouse = null; // what turns the view: a mouse that is dragged, or a second finger
const CODE = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (CODE[e.code] || e.code === 'Space') e.preventDefault();
  if (!e.repeat) press[e.code] = 1;
  if (CODE[e.code]) K.add(CODE[e.code]);
  document.body.classList.remove('pad', 'touch');
  snd.start();
});
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
addEventListener('keyup', e => K.delete(CODE[e.code]));
addEventListener('blur', () => {
  K.clear();
  if (run && !TEST && (run.phase === 'fly' || run.phase === 'edge')) pause(true);
});
cv.addEventListener('pointerdown', e => {
  const finger = e.pointerType === 'touch',
    q = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: performance.now() };
  if (finger) document.body.classList.add('touch');
  if (finger && !touch) touch = q;
  else mouse ||= q;
  cv.setPointerCapture(e.pointerId);
  snd.start();
});
cv.addEventListener('pointermove', e => {
  for (const q of [touch, mouse])
    if (q?.id === e.pointerId) {
      q.dx = e.clientX - q.x;
      q.dy = e.clientY - q.y;
    }
});
const lift = e => {
  for (const q of [touch, mouse])
    if (q?.id === e.pointerId && e.type === 'pointerup' && performance.now() - q.t < 260 && Math.hypot(q.dx, q.dy) < 14)
      press.Space = 1;
  if (touch?.id === e.pointerId) touch = null;
  if (mouse?.id === e.pointerId) mouse = null;
};
cv.addEventListener('pointerup', lift);
cv.addEventListener('pointercancel', lift);
// the right stick, the mouse or a second finger: they turn the view (around.js)
const looks = (pad, dt) => {
  const A = run?.around;
  if (!A) return;
  const dz = v => (Math.abs(v || 0) < 0.14 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.14) / 0.86) ** 1.6),
    x = dz(pad?.axes[2]),
    y = dz(pad?.axes[3]),
    inside = run.camK === 1;
  A.held = !!mouse;
  if (x || y) A.move(x * 2.9 * dt, -y * 2 * dt, inside);
  if (mouse && (mouse.dx !== mouse.wx || mouse.dy !== mouse.wy)) {
    const k = 3.4 / Math.min(innerWidth, innerHeight);
    A.move((mouse.dx - (mouse.wx || 0)) * k, -(mouse.dy - (mouse.wy || 0)) * k, inside);
    mouse.wx = mouse.dx;
    mouse.wy = mouse.dy;
  }
  if (pad?.buttons[11]?.pressed) A.home();
};
const hands = () => {
  const p = [...(navigator.getGamepads?.() || [])].find(g => g?.connected);
  let x = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0),
    y = (K.has('u') ? 1 : 0) - (K.has('d') ? 1 : 0);
  if (p) {
    const dz = v => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86),
      px = dz(p.axes[0] || 0),
      py = -dz(p.axes[1] || 0);
    if (px || py || p.buttons.some(b => b.pressed)) {
      document.body.classList.add('pad');
      document.body.classList.remove('touch');
    }
    x = x || Math.sign(px) * Math.abs(px) ** 1.4 || (p.buttons[15]?.pressed | 0) - (p.buttons[14]?.pressed | 0);
    y = y || py || (p.buttons[12]?.pressed | 0) - (p.buttons[13]?.pressed | 0);
    const now = p.buttons.map(b => b.pressed);
    [
      ['0', 'Space'],
      ['1', 'KeyN'],
      ['2', 'KeyR'],
      ['3', 'KeyV'],
      ['4', 'KeyL'],
      ['9', 'KeyP'],
    ].forEach(([b, k]) => {
      if (now[b] && !padWas[b]) press[k] = 1;
    });
    padWas = now;
  }
  if (touch) {
    const R = Math.min(innerWidth, innerHeight) * 0.16;
    x = clamp(touch.dx / R, -1, 1);
    y = clamp(-touch.dy / R, -1, 1);
  }
  inp.x = x;
  inp.y = y;
  inp.a = !!press.Space;
};
// ---------- the flight school (schoolview.js). it has the place to itself: its address begins it, on the page or by the button
const LEARN = '?line=churfirsten_rim&go&school';
let school = null;
const teach = async () => {
  const { Lessons } = await import('./schoolview.js'),
    out = () => location.assign(location.pathname);
  school = new Lessons(run, {
    inp,
    again: () => again(),
    moved: () => {
      gpu.prev = null;
      run.around.home();
    },
    leave: out,
    fly: () => {
      school.close();
      school = null;
      inp.a = false; // the key that was pressed here is no jump
      history.replaceState(null, '', location.pathname);
      again();
    },
  });
};
// ---------- the glass
let gpu,
  run,
  land,
  held = false,
  last = 0,
  scale = +(Q.get('scale') || 0) || 1,
  slowT = 0,
  fastT = 0,
  restT = 0,
  frameMs = 16,
  popT = 0,
  shown = {},
  hint = 0,
  snd = new Sound();
const put = (id, t) => {
    if (shown[id] !== t) {
      shown[id] = t;
      $(id).textContent = t;
    }
  },
  off = (id, x) => {
    const k = id + '!';
    if (shown[k] !== x) {
      shown[k] = x;
      $(id).classList.toggle('off', x);
    }
  },
  css = (id, k, v) => {
    const q = id + k;
    if (shown[q] !== v) {
      shown[q] = v;
      $(id).style.setProperty(k, v);
    }
  };
let mapTo = p => p;
const chart = () => {
  const P = land.path,
    n = Math.floor(land.finish / P.ds),
    L = P.P.slice(0, n + 1),
    Q = land.spot,
    E = Q ? [...L, Q] : L,
    x = E.map(p => p[0]),
    z = E.map(p => p[2]),
    a = Math.min(...x),
    b = Math.max(...x),
    c = Math.min(...z),
    d = Math.max(...z),
    k = 92 / Math.max(b - a, d - c),
    ox = 4 + (92 - (b - a) * k),
    oy = 4;
  mapTo = p => [ox + (p[0] - a) * k, oy + (p[2] - c) * k];
  const D =
    'M' +
    L.filter((_, i) => i % 8 === 0 || i === n)
      .map(p =>
        mapTo(p)
          .map(v => v.toFixed(1))
          .join(' '),
      )
      .join('L');
  for (const q of ['m1', 'm2']) $(q).setAttribute('d', D);
  const o = Q ? mapTo(Q) : [-99, 0];
  $('ms').setAttribute('cx', o[0].toFixed(1));
  $('ms').setAttribute('cy', o[1].toFixed(1));
};
// how the line stands: a quiet word at the points while he is on it, and one at the side where it is when he has lost it. after
// the finish a ring over the landing place with the way to it
const line = r => {
  const w = r.way,
    fly = r.phase === 'fly',
    lost = fly && r.done === null && !!w.say && (path.on || w.costs);
  css('on', '--k', fly && r.done === null && r.t > 3 ? ((Math.round(w.k * 10) / 10) * 0.95).toFixed(2) : '0');
  off('way', !lost);
  if (lost) {
    put('wayw', WORD[w.say]);
    put('ways', w.costs ? '−50 a second' : '');
    const c = `hud ${w.say}${w.costs ? ' costs' : ''}`;
    if (shown.way_ !== c) {
      shown.way_ = c;
      $('way').className = c;
    }
  }
  const to = land.spot && r.done !== null && !r.touch && r.phase !== 'crash';
  off('spot', !to);
  if (!to) return;
  const c = r.cam,
    q = [land.spot[0] - c.c[0], land.spot[1] + 3 - c.c[1], land.spot[2] - c.c[2]],
    h = Math.tan((c.fov * Math.PI) / 360), // c.fov is how wide it sees, not how high
    a = innerWidth / innerHeight;
  let z = dot(q, c.F),
    x = dot(q, c.R),
    y = dot(q, c.U);
  if (z < 1) {
    const k = 1 / Math.max(0.01, Math.hypot(x, y));
    x *= k * 99;
    y = y * k * 99 - 20;
    z = 1;
  }
  const X = clamp(x / z / h, -0.92, 0.92),
    top = Math.abs(X) > 0.62 ? 0.54 : 0.84,
    Y = clamp((y / z / h) * a, -0.62, top),
    d = away(r);
  /* the clock and the map are in the upper corners */ put('spotm', `${d < 10 ? Math.round(d) : Math.round(d / 5) * 5} m`);
  css(
    'spot',
    'transform',
    `translate(${((X * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - Y * 0.5) * innerHeight).toFixed(1)}px) translate(-50%,-${z > 1 && Math.abs(X) < 0.92 && Y > -0.62 && Y < top ? 100 : 50}%)`,
  );
};
// on the edge: a ring that runs out while he may still jump, and then what every second costs
const start = r => {
  const on = r.phase === 'edge',
    g = since(r),
    gone = g >= 0,
    late = g > TIME;
  off('go', !(on && r.begun && r.push === null));
  if (!on) return;
  put('go_n', gone ? (late ? `+${Math.floor(g - TIME)}` : String(Math.ceil(TIME - g))) : '');
  css('go', '--k', gone ? (late ? '1' : ((TIME - g) / TIME).toFixed(3)) : '0');
  put(
    'go_t',
    gone ? (late ? (g < TIME + 10 ? '−100 a second' : 'Jump') : `Follow ${land.c.rival}`) : `${land.c.rival} goes first`,
  );
  const c = `hud${gone ? ' now' : ''}${late ? ' late' : ''}`;
  if (shown.go_ !== c) {
    shown.go_ = c;
    $('go').className = c;
  }
};
const glass = dt => {
  const r = run,
    f = r.me,
    v = f.speed * 3.6,
    edge = r.phase === 'edge';
  if (shown.edge !== edge) {
    shown.edge = edge;
    document.body.classList.toggle('edge', edge);
  }
  start(r);
  put('kmh', Math.round(v));
  put(
    'alt',
    `${Math.max(0, Math.round(f.p[1] - Math.max(land.c.floor, land.c.water))).toLocaleString('en')} m above the ${land.c.water > -1e3 ? 'water' : 'valley'}`,
  );
  put('pts', Math.round(r.pts).toLocaleString('en'));
  put('x', r.x > 1 ? `×${r.x}` : '');
  put('ct', (r.done ?? r.clock).toFixed(1));
  const g = r.mate.s - r.s,
    tg = g / Math.max(20, f.speed);
  put(
    'cg',
    r.t < 2 || r.phase !== 'fly' || r.done !== null
      ? ''
      : g > 6
        ? `${land.c.rival} ${tg.toFixed(1)} s ahead`
        : g < -6
          ? `${land.c.rival} ${(-tg).toFixed(1)} s behind`
          : `level with ${land.c.rival}`,
  );
  const past = r.done !== null,
    d = past ? Math.max(10, r.near.under) : r.near.d,
    show = (r.phase === 'fly' || (r.phase === 'canopy' && !r.touch)) && r.t > 3 && (d < 26 || past);
  off('gap', !show);
  if (show) {
    put('gapm', d < 10 ? `${Math.max(0, d).toFixed(1)} m` : `${Math.round(d)} m`);
    const hot = past ? sst(190, 70, d) : sst(20, 5, d);
    $('gapm').style.color = `color-mix(in srgb,#ffb04d ${Math.round(hot * 100)}%,#fff7e8)`;
    css('gap', '--bar', past ? '0' : '1');
    $('gap').style.setProperty('--k', (r.heat % 1 || (r.x >= 8 ? 1 : 0)).toFixed(2));
  }
  line(r);
  const m = mapTo(f.p),
    h = f.heading * 57.2958;
  $('me').setAttribute('transform', `translate(${m[0].toFixed(1)} ${m[1].toFixed(1)}) rotate(${h.toFixed(0)})`);
  const q = mapTo(r.mate.p);
  $('mm').setAttribute('cx', q[0].toFixed(1));
  $('mm').setAttribute('cy', q[1].toFixed(1));
  if (r.pops.length && popT <= 0) {
    const p = r.pops.shift(),
      e = $('pop');
    e.children[0].textContent = p.b;
    e.children[1].textContent = p.s;
    popT = p.w;
    popW = p.w;
    snd.hit('pop');
  }
  if (popT > 0) {
    popT -= dt;
    const e = popW - popT,
      a = sst(0, 0.1, e) * sst(0, 0.35, popT);
    css('pop', 'opacity', a.toFixed(3));
    css('pop', 'transform', `scale(${(1 + 0.1 * Math.exp(-e * 9)).toFixed(4)})`);
  } else css('pop', 'opacity', '0');
  off('tip', !(hint < 2 && (edge || (r.t < 9 && r.phase === 'fly'))));
  {
    const now = r.done !== null && r.phase === 'fly' ? todo(r, r.near.under) : '';
    off('pull', now !== 'pull');
    off('fly', now !== 'on');
  }
  school?.show();
  const over = !school && ended(r);
  if (over !== shown.over) {
    shown.over = over;
    document.body.classList.toggle('over', over);
    off('end', !over);
    if (over) finish();
  }
};
let popW = 1;
const finish = () => {
  hint++;
  const q = result(run, land);
  $('e_who').textContent = q.who;
  $('e_by').textContent = q.by;
  $('e_list').replaceChildren(
    ...(q.list || []).flatMap(([a, b, n]) => {
      const x = document.createElement('b'),
        y = document.createElement('span'),
        z = document.createElement('i');
      x.textContent = a;
      y.textContent = b;
      z.textContent = num(n);
      if (n < 0) z.className = 'minus';
      return [x, y, z];
    }),
  );
  $('e_sums').replaceChildren(
    ...q.rows.map(([v, t, n]) => {
      const e = document.createElement('div'),
        x = document.createElement('b'),
        y = document.createElement('span');
      x.textContent = v;
      y.textContent = t;
      if (n) x.className = 'new';
      e.append(x, y);
      return e;
    }),
  );
};
// back to the edge. the first time the start is given from outside, when there is something to be seen
const again = () => {
  early(run, land);
  const went = run.went;
  run.reset();
  if (went) run.begin(true);
  run.pops = [];
  popT = 0;
  shown = {};
  document.body.classList.remove('over');
  off('end', true);
  for (const i of ['speed', 'points', 'clock', 'map']) off(i, false);
  gpu.prev = null;
};
const pause = x => {
    held = x;
    $('hold').hidden = !x;
    snd.volume(x ? 0 : 0.9);
  },
  leave = () => {
    if (school) return school.o.leave();
    early(run, land);
    keep('line', land.c.name);
    history.replaceState(null, '', location.pathname + '#plan');
    location.reload();
  };
document.querySelectorAll('.leave').forEach(e => (e.onclick = leave));
$('e_again').onclick = () => again();
// ---------- one picture. slow machines get fewer dots, never fewer pictures
const size = () => {
  const dpr = Math.min(devicePixelRatio || 1, 2),
    w = Math.round(innerWidth * dpr),
    h = Math.round(innerHeight * dpr),
    cap = Math.min(1, Math.sqrt(3.8e6 / (w * h)));
  gpu.size(w, h, cap * scale);
};
const tick = (dt, draw = true) => {
  hands();
  looks(
    [...(navigator.getGamepads?.() || [])].find(g => g?.connected),
    dt,
  );
  const o = !!shown.over;
  if (!held || press.KeyN) school?.keys(press);
  if (press.KeyP || press.Escape) {
    pause(!held);
  } else if (held && Object.keys(press).length && !press.KeyN) pause(false);
  if (press.KeyN) leave();
  if (press.KeyR || (o && (press.Space || press.Enter))) {
    again();
    press.Space = 0;
    inp.a = false;
  } else if (press.Enter && run.phase === 'crash') inp.a = true;
  if (press.KeyV) run.camK = (run.camK + 1) % 4;
  if (press.KeyM) {
    snd.mute = !snd.mute;
    snd.volume(0.9);
  }
  if (press.KeyT) {
    air.next();
    run.pops.unshift({
      b: `Moving air ${air.name}`,
      s: [
        'still air for you and ' + land.c.rival + ' from the next jump on',
        'gold lines rise, blue ones sink',
        'more and brighter lines',
      ][air.level],
      w: 1.6,
    });
    popT = 0;
  }
  if (press.KeyL) {
    path.next();
    run.pops.unshift({ b: `Flight path ${path.name}`, s: '', w: 1.1 });
    popT = 0;
  }
  if (press.KeyH) document.body.classList.toggle('clean');
  if (press.KeyF) $('fps').hidden = !$('fps').hidden;
  for (const k in press) delete press[k];
  if (held) return;
  const n = Math.max(1, Math.ceil(dt * 120 - 1e-6));
  for (let i = 0; i < n; i++) {
    run.step(dt / n, inp);
    inp.a = false;
  }
  if (draw) {
    size();
    gpu.draw(run.cam, dt, run.age, run.view());
    glass(dt);
  }
  const r = run.near,
    c = run.cam;
  snd.set({
    v: run.blow,
    wing: run.para?.rustle || 0,
    d: run.phase === 'fly' && run.t > 1 ? r.d : 30,
    g: run.me.g,
    side: -dot(r.n, c.R) * 0.8,
    flut: run.body.flut,
    quiet: run.phase !== 'fly' && run.canopy > 0.5,
  });
};
const loop = now => {
  const dt = clamp((now - last) / 1e3, 0.001, 0.05);
  last = now;
  tick(dt);
  frameMs = damp(frameMs, dt * 1000, 3, dt);
  if (!Q.has('scale') && !held && !gpu.ts) {
    slowT = frameMs > 21 ? slowT + dt : 0;
    if (slowT > 1.2 && (gpu.mesh || scale > 0.4)) {
      if (gpu.mesh) gpu.mesh--;
      else scale = Math.max(0.4, scale * 0.84);
      slowT = -1;
    }
  } else if (!Q.has('scale') && !held && gpu.gpuMs) {
    // too slow for a while: a wider net of land, then fewer dots. room to spare for longer: more dots again, then a denser net
    const ms = gpu.gpuMs,
      m = gpu.mesh,
      net = n => {
        gpu.mesh = n;
        keep('mesh', n);
        slowT = fastT = 0;
      };
    restT = Math.max(0, restT - dt);
    slowT = ms > (m ? 8.5 : 13.5) ? slowT + dt : 0;
    fastT = ms < (scale < 1 ? 7.5 : 4.6) ? fastT + dt : 0;
    if (slowT > 0.7) {
      if (m) {
        net(m - 1);
        restT = 40;
      } else if (scale > 0.5) {
        scale = Math.max(0.5, scale * 0.86);
        slowT = 0;
      }
    } else if (fastT > (scale < 1 ? 4 : 1.5)) {
      if (scale < 1) {
        scale = Math.min(1, scale * 1.1);
        fastT = 0;
      } else if (m < MESH.length - 1 && !restT) net(m + 1);
    }
  }
  if (!$('fps').hidden)
    $('fps').textContent =
      `${(1 / dt).toFixed(0)} fps  gpu ${gpu.gpuMs.toFixed(1)} ms\n${gpu.S.w}×${gpu.S.h}\n${gpu.dyn.land.n} squares of ${MESH[gpu.mesh].join('/')}  ${gpu.dyn.t00.n + gpu.dyn.t01.n}+${gpu.dyn.t10.n + gpu.dyn.t11.n}+${gpu.dyn.t20.n + gpu.dyn.t21.n} trees\n${run.s.toFixed(0)} m  side ${run.side.toFixed(0)}  ${run.near.d.toFixed(1)} m`;
  requestAnimationFrame(loop);
};
// ---------- the headset. its part of the game is only fetched where there is one
let vr = null,
  plan = null,
  level = null, // the place that is being made ready while the player still looks at it
  mayVR = null, // the module of the headset, once one is connected
  eyes = null; // what draws for it
const HEADSET = /Quest|Pico|OculusBrowser/i.test(navigator.userAgent);
const wayFile = (c, id) => once(`${c.name}_${id}`, () => json(`${c.name}/path_${id}.json`)),
  flyVR = async (V, infos, c, line, learn) => {
    const cover = x => {
      $('invr').hidden = !x;
      for (const k of ['start', 'plan']) $(k).classList.toggle('gone', x);
      if (plan) plan.asleep = x;
    };
    snd.start();
    cover(true);
    vr = window.VRGAME = new V({
      e: eyes,
      infos,
      line,
      learn,
      way: async (c, l) => wayOf(c, l, infos[COURSES.indexOf(c)], l.id ? await wayFile(c, l.id) : null),
      sound: snd,
      img,
      say: t => say(t, true),
      end: () => {
        location.href = location.pathname;
      },
      files: async (c, p) => {
        // the land of the place may be there already, only what was meant for the screen is of no use here
        const l = level,
          fine = !vr.lite && fineOn(c),
          ours = l?.c === c && !!l.o.fine === fine && !!l.o.more === (!vr.lite && ringOn(c)) ? l : null;
        level = null;
        l?.drop(!!ours);
        only(c);
        const n = fine ? 'fine' : 'near',
          names = [n + '.bin', 'far.bin', 'cover.bin', 'things.bin', ...(c.real ? [n + '.webp', 'far.webp'] : [])];
        let m = 0;
        tell = () => p((m = Math.max(m, came([...names.map(k => `${c.name}/${k}`), 'pilot_lite.bin']))));
        tell();
        if (!vr.lite) await chip;
        const land = await ours?.land.catch(() => null),
          [pj, lite, near, far, cover, things, pn, pf] = await files(c, fine, land);
        tell = () => {};
        return {
          pj,
          lite,
          near,
          far,
          cover,
          things,
          photo: { near: pn, far: pf },
          land,
          more: (land && ours.ring) || (vr.lite ? null : beyond(c)),
        };
      },
    });
    try {
      await vr.open(c);
      keep('head', true);
    } catch (e) {
      console.error(e);
      vr = null;
      cover(false);
      note(
        /NotAllowed|Security/.test(e.name)
          ? 'The headset did not allow it. Please try once more.'
          : 'The headset did not answer. Is it connected and awake?',
      );
    }
  },
  // the headset has programs of its own, and the first time building them takes longest of all. they come after the picture for
  // the screen, but whoever flew in the headset last will do so again
  headset = async l => {
    const m = mayVR;
    if (!m || vr || l.warm) return;
    l.warm = true;
    if (!best('head')) await l.ready?.catch(() => {});
    await new Promise(f => (window.requestIdleCallback || setTimeout)(f));
    if (level !== l || vr) return;
    try {
      eyes ??= new m.Eyes({ lite: m.LITE });
      eyes.warm(l.size, l.o.more);
    } catch (e) {
      console.warn(e);
    }
  },
  note = t => {
    for (const k of ['s_note', 'p_note']) $(k).textContent = t;
  };
(async () => {
  // whoever is quicker than the page has said it all the same
  $('s_jump').onclick = () => (press.Enter = 1);
  const infos = await Promise.all(COURSES.map(c => json(c.name + '/path.json'))),
    st = new Start(infos);
  wardrobe(
    $('s_suits'),
    () => Promise.all([once('pj', () => json('pilot.json')), once('pilot.bin', () => unzip('pilot.bin'))]),
    () => st.set(st.at),
  );
  $('s_school').onclick = () => location.assign(location.pathname + LEARN);
  $('s_learn').classList.toggle('new', !flew() && !best('school'));
  infos.forEach((p, i) => {
    if (p.fine) finePlaces.add(COURSES[i].name);
    if (p.ring) ringPlaces.set(COURSES[i].name, p.ring);
  });
  let c = null,
    none = '';
  plan = new Plan({
    near: c => once(c.name + 'near', () => unzip(`${c.name}/near.bin`)),
    photo: c => photo(c, 'near'),
    way: wayFile,
  });
  // the button is always there on a computer. the headset may be connected later than the page was opened, so ask again whenever
  // somebody comes back to it
  import('./vr.js')
    .then(m => {
      const B = [$('s_vr'), $('p_vr')],
        own = HEADSET,
        pc = matchMedia('(hover:hover) and (pointer:fine)').matches;
      let ok = false,
        said = false;
      const ask = async () => {
        if (vr || plan.busy) return ok;
        ok = await m.canVR();
        mayVR = ok ? m : null;
        if (ok && plan.open) headset(level);
        for (const b of B) b.hidden = !(ok || own || pc);
        for (const k of ['s_how', 'p_how']) $(k).hidden = B[0].hidden;
        for (const k of ['s_go', 'p_go']) $(k).classList.toggle('head', own && ok);
        if (ok && said) {
          said = false;
          note(none);
        }
        return ok;
      };
      for (const b of B)
        b.onclick = async () => {
          const idle = () => !vr && !plan.busy;
          if (!idle()) return;
          if (ok || (await ask())) {
            if (idle()) flyVR(m.VR, infos, plan.open ? plan.c : COURSES[st.at], plan.open ? plan.chosen : null);
          } else {
            said = true;
            note(
              !navigator.xr
                ? 'This browser has no VR. Please use Chrome or Edge.'
                : own
                  ? 'The browser did not offer VR. Is it allowed in its settings?'
                  : 'No headset found yet. Connect it, start SteamVR and press the button again.',
            );
          }
        };
      // what the arms do there, to be looked at before. and straight on to the lessons
      for (const k of ['s_how', 'p_how'])
        $(k).onclick = async () => {
          const c = COURSES.find(c => LEARN.includes(c.name)),
            l = linesOf(c).find(l => LEARN.includes(`${c.name}_${l.id}&`)),
            go = () => !vr && !st.busy && !plan.busy && flyVR(m.VR, infos, c, l, true);
          (await import('./how.js')).open($(k), ok && go);
        };
      ask();
      navigator.xr?.addEventListener?.('devicechange', ask);
      addEventListener('focus', ask);
    })
    .catch(e => console.warn(e));
  try {
    gpu = await Gpu.open(cv, say);
  } catch (e) {
    none = e.message;
    note(none);
  }
  known();
  let line = null;
  if (Q.has('line') && (TEST || Q.has('go'))) {
    const [n, id = ''] = Q.get('line').split('_');
    c = COURSES.find(c => c.name === n);
    if (c) line = linesOf(c).find(l => l.id === id) || linesOf(c)[0];
  }
  if (c && none) throw new Error(none);
  // first the mountain, then the line down it. as soon as a mountain has been lit for a moment it is made ready
  // flat: it is to be seen on the screen. the browser of a headset gets nothing but the land beforehand
  const flush = () => {
      for (const k in press) delete press[k];
    },
    ways = c =>
      Promise.all(
        linesOf(c).map(async l => ({
          l,
          info: wayOf(c, l, infos[COURSES.indexOf(c)], l.id ? await wayFile(c, l.id) : null),
        })),
      ),
    ahead = (c, flat = !HEADSET) => {
      if (level?.c === c && (level.gpu || !flat || none)) return level;
      level?.drop();
      only(c);
      const fine = fineOn(c),
        more = ringOn(c) ? ringPlaces.get(c.name) : null,
        n = fine ? 'fine' : 'near',
        names = [n + '.bin', 'far.bin', 'cover.bin', 'things.bin', ...(c.real ? [n + '.webp', 'far.webp'] : [])];
      return (level = new Level(c, flat && !none ? gpu : null, {
        files: names.slice(0, 4).map(k => new URL(`assets/${c.name}/${k}`, document.baseURI).href),
        got: (i, ...q) => {
          weight.set(`${c.name}/${names[i]}`, q);
          tell();
        },
        came: () => came([...names.map(k => `${c.name}/${k}`), 'pilot.bin']),
        pilot: async () => {
          const [{ nv, J }, data] = await Promise.all([
            once('pj', () => json('pilot.json')),
            once('pilot.bin', () => unzip('pilot.bin')),
          ]);
          return { nv, J, data };
        },
        photo: () => ({ near: photo(c, n), far: photo(c, 'far') }),
        fine,
        more,
        beyond: () => beyond(c),
        ways: () => ways(c),
        held: () => !!mayVR && !TEST,
        img,
        mesh: TEST
          ? MESH.length - 1
          : clamp(best('mesh') ?? (matchMedia('(pointer:fine)').matches ? (gpu?.ts ? 3 : 1) : 0), 0, MESH.length - 1),
      }));
    };
  let soon = 0;
  const quiet = (ms = 450) => {
    clearTimeout(soon);
    soon = setTimeout(() => {
      if (!vr) ahead(COURSES[st.at]);
    }, ms);
  };
  let pads = 0;
  const stick = () => {
    const w = document.body.classList.contains('pad') && !K.size ? (Math.abs(inp.y) > Math.abs(inp.x) ? -inp.y : inp.x) : 0,
      q = Math.abs(w) > 0.5 ? Math.sign(w) : 0,
      o = q && !pads ? q : 0;
    pads = q;
    return o;
  };
  const mountain = () =>
    new Promise(go => {
      let done = false;
      const pick = () => {
        if (!vr && !done) {
          done = true;
          go();
        }
      };
      $('s_jump').onclick = pick;
      const look = () => {
        if (done) return;
        if (!vr) {
          hands();
          if (press.Space || press.Enter) pick();
          const d =
            press.ArrowLeft || press.ArrowUp || press.KeyA || press.KeyW
              ? -1
              : press.ArrowRight || press.ArrowDown || press.KeyD || press.KeyS
                ? 1
                : stick();
          flush();
          if (d) st.move(d);
        }
        requestAnimationFrame(look);
      };
      look();
    });
  const lineOf = c => {
    const jump = () => {
      if (vr) return;
      if (none) return note(none);
      snd.start();
      plan.go();
    };
    $('p_jump').onclick = jump;
    $('p_back').onclick = () => plan.back();
    clearTimeout(soon);
    const l = ahead(c);
    l.go();
    headset(l);
    const wish = plan.show(c, infos[st.at]);
    let done = false,
      was = 0;
    wish.then(() => (done = true));
    const look = now => {
      if (done) return;
      if (!vr) {
        hands();
        const e = document.activeElement,
          other = e?.tagName === 'BUTTON' && e.id !== 'p_jump' && !$('p_list').contains(e);
        if (press.Escape || press.KeyN) plan.back();
        else if ((press.Space || press.Enter) && !other) jump();
        const n = Object.keys(press).find(k => /^(Digit|Numpad)[1-9]$/.test(k));
        if (n) plan.set(+n.at(-1) - 1);
        const q = stick(),
          d = press.ArrowUp || press.KeyW ? -1 : press.ArrowDown || press.KeyS ? 1 : Math.abs(inp.y) > Math.abs(inp.x) ? q : 0;
        if (d) plan.move(d);
        if (Math.abs(inp.x) > 0.2 && Math.abs(inp.x) > Math.abs(inp.y))
          plan.turn(inp.x * Math.min(0.05, (now - was) / 1e3) * -1.5);
        flush();
      }
      was = now;
      requestAnimationFrame(look);
    };
    look(performance.now());
    return wish;
  };
  if (!c) {
    quiet(0);
    st.lit = () => quiet();
    st.others();
    let at = location.hash === '#plan';
    if (at) history.replaceState(null, '', location.pathname + location.search);
    while (!line) {
      if (!at) await mountain();
      at = false;
      flush();
      keep('line', COURSES[st.at].name);
      line = await lineOf(COURSES[st.at]);
      flush();
    }
    c = COURSES[st.at];
  }
  const info = wayOf(c, line, infos[COURSES.indexOf(c)], line.id ? await wayFile(c, line.id) : null),
    show = TEST ? null : new Curtain();
  flush();
  keep('line', c.name);
  keep('head', false);
  if (plan.open) plan.wait();
  show?.open(c, line, info, plan.open && plan.L?.[plan.at]).then(() => {
    $('start').hidden = true;
    if (plan.open) plan.close();
  });
  // whoever has changed his mind goes back to the lines
  let waits = true;
  const look = () => {
    if (!waits) return;
    hands();
    if (press.Escape || press.KeyN) {
      history.replaceState(null, '', location.pathname + '#plan');
      location.reload();
      return;
    }
    flush();
    requestAnimationFrame(look);
  };
  if (show) look();
  const made = async () => {
    const l = ahead(c, true);
    l.hurry = true;
    l.say = k => show?.fill(k);
    l.tell();
    tell = () => l.tell();
    l.go();
    try {
      await l.ready;
      return l;
    } catch (e) {
      if (coarse || !fineOn(c)) throw e;
      console.warn('Without the fine ground:', e);
      coarse = true;
      level = null;
      l.drop();
      gpu.D.destroy();
      gpu = await Gpu.open(cv, say);
      const o = await made();
      say('');
      window.BAD = '';
      return o;
    }
  };
  const l = await made();
  tell = () => {};
  if (TEST) await l.outer.catch(() => {});
  land = await l.start(line);
  gpu = l.gpu;
  run = new Run(land, l.J);
  run.sound = (k, v) => snd.hit(k, v);
  if (Q.has('school')) await teach();
  chart();
  again();
  window.GAME = {
    run,
    gpu,
    land,
    snd,
    tick,
    again,
    press,
    inp,
    size,
    glass,
    K,
    get school() {
      return school;
    },
    draw(cam, o = {}) {
      size();
      const v = run.view();
      gpu.draw(cam || run.cam, 1 / 60, run.age, { ...v, ...o });
    },
  };
  kept.clear();
  waits = false;
  size();
  gpu.draw(run.cam, 1 / 60, 0, run.view());
  await gpu.D.queue.onSubmittedWorkDone();
  if (TEST) $('start').hidden = true;
  else {
    flush();
    last = performance.now();
    requestAnimationFrame(loop);
    // the first pictures take longest. the curtain opens once they come evenly, and does not wait for that forever
    await new Promise(ok => {
      const T0 = last;
      let was = T0,
        n = 0;
      const look = now => {
        n = now - was < 45 ? n + 1 : 0;
        was = now;
        if (n > 3 || now - T0 > 700) ok();
        else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await show.close();
  }
  // nobody saw what was pressed until now
  flush();
  run.begin();
  window.READY = true;
})().catch(e => {
  console.error(e);
  say(String(e.stack || e.message || e), true);
});
