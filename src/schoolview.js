// The flight school on the screen: what Juno shows is written at the top, with the keys, the stick or the finger that do it, and
// drawn over them what he does himself. main.js opens it and asks it once for every picture.
import { School, KNOWS } from './school.js';
import { $ } from './dom.js';
import { keep } from './records.js';
const NS = 'http://www.w3.org/2000/svg';
const make = (name, o = {}, ...inside) => {
  const e = document.createElement(name);
  for (const k in o) k in e ? (e[k] = o[k]) : e.setAttribute(k, o[k]);
  e.append(...inside);
  return e;
};
const draw = (name, o, ...inside) => {
  const e = document.createElementNS(NS, name);
  for (const k in o) e.setAttribute(k, o[k]);
  e.append(...inside);
  return e;
};
// ---------- the picture beside the text: 132 by 96. show(what is asked for: l r u d a, what he does: {x, y, a}). for looking around it
// is another one: show({look: -1..1}, {look})
const cap = (x, y, w, t) => {
  const g = draw('g', { class: 'cap', transform: `translate(${x} ${y})` }, draw('rect', { width: w, height: 28, rx: 6 }));
  if (t) g.append(draw('path', { d: t, transform: `translate(${w / 2} 14)` }));
  return g;
};
const ARROW = { u: 'M-5 3 0-3 5 3', d: 'M-5-3 0 3 5-3', l: 'M3-5-3 0 3 5', r: 'M-3-5 3 0-3 5' };
const SIDES = () => draw('path', { class: 'sides', d: 'M12 42 6 48 12 54M120 42 126 48 120 54' });
// what turns the view, g, and he himself as a ring, both go to the side as far as the view does
const looking = (g, own, wide, back = []) => {
  let x = 0;
  return [
    draw('g', {}, SIDES(), ...back, own, g),
    (k, o) => {
      x += ((k.look || 0) - x) * 0.2;
      g.setAttribute('transform', `translate(${66 + x * wide} 48)`);
      own.setAttribute('transform', `translate(${66 + o.look * wide} 48)`);
      own.setAttribute('opacity', Math.abs(o.look) > 0.03 ? 1 : 0);
    },
  ];
};
const LOOKS = {
  keys: () =>
    looking(
      draw(
        'g',
        { class: 'cap mouse' },
        draw('rect', { x: -18, y: -29, width: 36, height: 58, rx: 18 }),
        draw('path', { class: 'left', d: 'M-18-5V-11A18 18 0 0 1 0-29V-5Z' }),
      ),
      draw('rect', { class: 'mine', x: -22, y: -33, width: 44, height: 66, rx: 22 }),
      24,
    ),
  pad: () =>
    looking(draw('circle', { class: 'go', r: 14 }), draw('circle', { class: 'mine', r: 18 }), 22, [
      draw('circle', { class: 'well', cx: 66, cy: 48, r: 38 }),
      draw('text', { x: 66, y: 6, 'text-anchor': 'middle' }, 'R'),
    ]),
  touch: () =>
    looking(draw('circle', { class: 'go', cx: 14, r: 10 }), draw('circle', { class: 'mine', cx: 14, r: 14 }), 26, [
      draw('rect', { class: 'well', x: 18, y: 14, width: 96, height: 68, rx: 9 }),
      draw('circle', { class: 'rest', cx: 36, cy: 60, r: 9 }),
    ]),
};
const PICTURES = {
  keys: () => {
    const K = {
        u: cap(51, 0, 30, ARROW.u),
        l: cap(18, 32, 30, ARROW.l),
        d: cap(51, 32, 30, ARROW.d),
        r: cap(84, 32, 30, ARROW.r),
        a: cap(18, 68, 96, ''),
      },
      on = draw('g', {}, ...Object.values(K));
    return [
      on,
      (k, o) => {
        const own = { l: o.x < -0.1, r: o.x > 0.1, u: o.y > 0.1, d: o.y < -0.1, a: o.a };
        for (const n in K) K[n].setAttribute('class', `cap${k[n] ? ' go' : ''}${own[n] ? ' own' : ''}`);
      },
    ];
  },
  pad: () => {
    const stick = draw('circle', { class: 'go', r: 14 }),
      own = draw('circle', { class: 'mine', r: 18 }),
      a = draw(
        'g',
        { class: 'cap round', transform: 'translate(108 48)' },
        draw('circle', { r: 16 }),
        draw('text', { y: 6, 'text-anchor': 'middle' }, 'A'),
      );
    let x = 0,
      y = 0;
    return [
      draw('g', {}, draw('circle', { class: 'well', cx: 42, cy: 48, r: 38 }), own, stick, a),
      (k, o) => {
        x += ((k.r ? 1 : 0) - (k.l ? 1 : 0) - x) * 0.16;
        y += ((k.d ? 1 : 0) - (k.u ? 1 : 0) - y) * 0.16;
        stick.setAttribute('transform', `translate(${42 + x * 22} ${48 + y * 22})`);
        own.setAttribute('transform', `translate(${42 + o.x * 22} ${48 - o.y * 22})`);
        a.setAttribute('class', `cap round${k.a ? ' go' : ''}${o.a ? ' own' : ''}`);
      },
    ];
  },
  touch: () => {
    const finger = draw('circle', { class: 'go', r: 10 }),
      wave = draw('circle', { class: 'wave', r: 18 }),
      own = draw('circle', { class: 'mine', r: 14 }),
      way = draw('path', { class: 'way' });
    let x = 0,
      y = 0,
      w = 0;
    return [
      draw('g', {}, draw('rect', { class: 'well', x: 8, y: 14, width: 116, height: 68, rx: 9 }), way, wave, own, finger),
      (k, o) => {
        const q = k.l || k.r || k.u || k.d;
        x += ((k.r ? 1 : 0) - (k.l ? 1 : 0) - x) * (q ? 0.09 : 0.3);
        y += ((k.d ? 1 : 0) - (k.u ? 1 : 0) - y) * (q ? 0.09 : 0.3);
        w = k.a ? 1 : w * 0.88;
        const at = [66 + x * 34, 48 + y * 22];
        finger.setAttribute('transform', `translate(${at})`);
        finger.setAttribute('opacity', q || w > 0.05 || Math.hypot(x, y) > 0.1 ? 1 : 0);
        way.setAttribute('d', `M66 48L${at}`);
        wave.setAttribute('transform', `translate(66 48) scale(${2 - w})`);
        wave.setAttribute('opacity', w.toFixed(2));
        own.setAttribute('transform', `translate(${66 + o.x * 34} ${48 - o.y * 22})`);
        own.setAttribute('opacity', Math.hypot(o.x, o.y) > 0.05 || o.a ? 1 : 0);
      },
    ];
  },
};
// what is written with arrows stands on keys
const keyed = t => t.split(/(↑|↓|←|→|\bspace\b)/).map(p => (/^(↑|↓|←|→|space)$/.test(p) ? make('kbd', { textContent: p }) : p));
export class Lessons {
  // o: {fly(): the line for real, leave(): back to the mountains, again(): the flight to the edge, inp: what the hands say}
  constructor(run, o) {
    this.o = o;
    this.run = run;
    const b = document.body.classList;
    this.school = new School(run, {
      device: () => (b.contains('pad') ? 'pad' : b.contains('touch') ? 'touch' : 'keys'),
      moved: () => o.moved(),
      view: () => [run.around.yaw, run.around.up],
      restart: () => this.restart(),
      over: () => {
        keep('school', 1);
        this.end();
      },
    });
    b.add('school');
    const hit = f => e => {
      e.stopPropagation();
      f();
    };
    this.E = {
      name: make('b', { id: 'sc_name' }),
      text: make('p', { id: 'sc_text' }),
      hint: make('p', { id: 'sc_hint' }),
      bar: make('i', { id: 'sc_bar' }),
      n: make('span', { id: 'sc_n' }),
      svg: draw('svg', { id: 'sc_pic', viewBox: '-2 -2 136 102', 'aria-hidden': 'true' }),
      dark: make('div', { id: 'sc_dark' }),
    };
    const E = this.E,
      key = (k, p, t, f) =>
        make(
          'button',
          { type: 'button', onclick: hit(f) },
          make('kbd', { className: 'kb', textContent: k }),
          ...(p ? [make('kbd', { className: 'gp', textContent: p })] : []),
          t,
        );
    E.card = make(
      'div',
      { id: 'sc_card', className: 'hud', role: 'status' },
      E.svg,
      make('div', { id: 'sc_say' }, make('div', { id: 'sc_head' }, E.name, E.n), E.text, E.hint, E.bar),
    );
    E.go = make(
      'div',
      { id: 'sc_go', className: 'hud' },
      key('enter', 'Y', 'Skip', () => this.school.skip()),
      key('R', 'X', 'Once more', () => this.school.redo()),
      key('N', 'B', 'Leave', () => o.leave()),
    );
    E.end = make('div', { id: 'sc_end', className: 'hud off' });
    document.body.append(E.dark, E.card, E.go, E.end);
    this.pic = '';
    this.was = {};
  }
  restart() {
    this.clear();
    this.o.again();
    this.school.again();
  }
  // the keys that belong to the lessons. it takes them away, so that they mean nothing else
  keys(press) {
    const S = this.school,
      take = k => {
        const q = press[k];
        delete press[k];
        return q;
      };
    // these belong to a flight for points
    for (const k of ['KeyL', 'KeyT']) take(k);
    const N = take('KeyN'),
      R = take('KeyR');
    if (N) return this.o.leave();
    if (S.over) {
      const go = take('Enter') || take('Space');
      if (R) this.restart();
      else if (go && performance.now() > this.ends + 900) this.o.fly();
      return;
    }
    if (R) S.redo();
    if (take('Enter') || (document.body.classList.contains('pad') && take('KeyV'))) S.skip();
  }
  set(e, k, v) {
    const n = e.id + k;
    if (this.was[n] === v) return false;
    this.was[n] = v;
    return true;
  }
  // once for every picture
  show() {
    const S = this.school,
      E = this.E,
      c = S.card,
      looks = S.keys.look !== undefined || /look|seek/.test(S.goal.move),
      d = S.device();
    if (this.set(E.dark, 'o', S.dark.toFixed(2))) E.dark.style.opacity = S.dark.toFixed(2);
    if (S.over) return;
    if (this.pic !== d + looks) {
      this.pic = d + looks;
      const [g, f] = (looks ? LOOKS : PICTURES)[d]();
      E.svg.replaceChildren(g);
      this.move = f;
    }
    if (this.set(E.name, 't', c.name)) E.name.textContent = c.name;
    if (this.set(E.n, 't', c.n)) E.n.textContent = `${c.n} of ${c.of}`;
    if (this.set(E.text, 't', c.text)) E.text.replaceChildren(...keyed(c.text));
    if (this.set(E.hint, 't', c.hint)) E.hint.replaceChildren(...keyed(c.hint));
    const k = `hud${c.good ? ' good' : c.todo ? ' todo' : ''}`;
    if (this.set(E.card, 'c', k)) E.card.className = k;
    if (this.set(E.bar, 'k', c.got.toFixed(2))) E.bar.style.setProperty('--k', c.got.toFixed(2));
    const pts = /line|low/.test(S.lesson.id) ? 'pts' : '';
    if (this.set(E.card, 'p', pts)) document.body.classList.toggle('sc_pts', !!pts);
    const i = this.o.inp;
    if (i.a) this.tap = 10;
    this.tap = Math.max(0, (this.tap || 0) - 1);
    this.move(S.keys, { x: i.x, y: i.y, a: this.tap > 0, look: Math.max(-1, Math.min(1, S.view[0] / 0.75)) });
  }
  end() {
    const S = this.school,
      E = this.E,
      go = (t, k, p, f, id) =>
        make(
          'button',
          { type: 'button', id, onclick: f },
          t,
          make('kbd', { className: 'kb', textContent: k }),
          make('kbd', { className: 'gp', textContent: p }),
        );
    this.ends = performance.now();
    document.body.classList.add('sc_over');
    E.end.replaceChildren(
      make('b', { id: 'sc_can', textContent: 'You can fly' }),
      make(
        'div',
        { id: 'sc_list' },
        ...KNOWS.flatMap(([a, b]) => [make('b', { textContent: a }), make('span', {}, ...keyed(S.say(b)))]),
      ),
      make('p', {
        textContent: `Now for real: “${this.run.land.info.name}”, the easiest line here. Juno waits for you at the edge. Points: stay on the line, fly low, land on the cross.`,
      }),
      make(
        'div',
        { id: 'sc_next' },
        go(`Fly ${this.run.land.info.name}`, 'space', 'A', () => this.o.fly(), 'sc_fly'),
        go('School again', 'R', 'X', () => this.restart()),
        go('All mountains', 'N', 'B', () => this.o.leave()),
      ),
    );
    E.end.classList.remove('off');
  }
  // the lessons are over or start again: away with the last page
  clear() {
    document.body.classList.remove('sc_over');
    this.E.end.classList.add('off');
  }
  close() {
    this.school.close();
    const b = document.body.classList;
    for (const k of ['school', 'sc_pts', 'sc_over']) b.remove(k);
    for (const k of ['card', 'go', 'end', 'dark']) this.E[k].remove();
  }
}
