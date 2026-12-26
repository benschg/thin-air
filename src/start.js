// The start screen: every mountain with its first line drawn from the side, all to one scale, over a picture of the one that is
// lit.
import { COURSES, linesOf } from './courses.js';
import { best, keep, record, medals, coins } from './records.js';
import { tag, chosen } from './suits.js';
import { $ } from './dom.js';
export { best, keep };
const NS = 'http://www.w3.org/2000/svg',
  W = 150,
  H = 46;
export class Start {
  constructor(infos) {
    this.infos = infos;
    const w = new URLSearchParams(location.search).get('line') || best('line');
    this.at = Math.max(
      0,
      COURSES.findIndex(c => c.name === w?.split('_')[0]),
    );
    this.busy = false;
    this.views = COURSES.map(c => {
      const i = new Image();
      i.alt = '';
      i.src = `assets/start_${c.name}.webp`;
      $('s_view').append(i);
      return i;
    });
    const S = infos.map(q => {
        const n = q.finish / q.ds,
          L = q.line,
          y0 = L[1],
          X = [0],
          Y = [0];
        let run = 0;
        for (let k = 1; k <= n; k++) {
          run += Math.hypot(L[k * 4] - L[k * 4 - 4], L[k * 4 + 2] - L[k * 4 - 2]);
          X.push(run);
          Y.push(y0 - L[k * 4 + 1]);
        }
        return { X, Y };
      }),
      most = Math.max(...S.map(s => s.X.at(-1))),
      deep = Math.max(...S.map(s => Math.max(...s.Y)));
    this.rows = COURSES.map((c, i) => {
      const b = document.createElement('button'),
        v = document.createElementNS(NS, 'svg'),
        t = document.createElement('span');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      v.setAttribute('viewBox', `-4 -4 ${W + 8} ${H + 8}`);
      v.setAttribute('aria-hidden', 'true');
      const d =
        'M' +
        S[i].X.map((x, k) => [(x / most) * W, (S[i].Y[k] / deep) * H])
          .filter((_, k, a) => k % 6 === 0 || k === a.length - 1)
          .map(p => p.map(x => x.toFixed(1)).join(' '))
          .join('L');
      for (const k of ['edge', 'all', 'done']) {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('class', k);
        p.setAttribute('d', d);
        v.append(p);
      }
      t.textContent = c.title;
      b.append(v, t);
      b.onclick = () => this.set(i);
      return b;
    });
    for (const [t, f] of [
      ['Real mountains', c => c.real],
      ['Imagined', c => !c.real],
    ]) {
      const g = document.createElement('div'),
        h = document.createElement('h3');
      h.textContent = t;
      g.append(h, ...this.rows.filter((_, i) => f(COURSES[i])));
      $('s_side').append(g);
    }
    this.set(this.at);
  }
  set(i) {
    if (this.busy) return;
    this.at = i;
    const c = COURSES[i],
      q = this.infos[i],
      L = linesOf(c),
      n = L.length,
      most = Math.max(0, ...L.map(l => record(c, l, tag({ suit: chosen() })).pts || 0));
    $('s_name').textContent = c.title;
    $('s_say').textContent = c.say;
    $('s_sums').replaceChildren(
      ...[
        n > 1 ? `${n} lines down` : 'one line down',
        `${q.down.toLocaleString('en')} m to the valley`,
        ...(most ? [`your best ${most.toLocaleString('en')} points`] : []),
      ].map(t => {
        const e = document.createElement('span');
        e.textContent = t;
        return e;
      }),
      ...(L.some(l => medals(c, l))
        ? [
            coins(
              L.map(l => medals(c, l)),
              'One medal for each line',
            ),
          ]
        : []),
    );
    this.views.forEach((v, j) => v.classList.toggle('on', i === j));
    this.rows.forEach((r, j) => {
      r.setAttribute('aria-checked', i === j);
      r.tabIndex = i === j ? 0 : -1;
    });
  }
  move(d) {
    this.set((this.at + d + COURSES.length) % COURSES.length);
  }
  load() {
    this.busy = true;
    $('start').classList.add('load');
    $('s_go').hidden = true;
    $('s_load').hidden = false;
    this.len = this.rows[this.at].querySelector('.done').getTotalLength();
    this.fill(0);
  }
  fill(k) {
    const p = this.rows[this.at].querySelector('.done');
    p.style.strokeDasharray = `${this.len * k} ${this.len * 2}`;
    $('s_load').setAttribute('aria-valuenow', Math.round(k * 100));
  }
  close() {
    $('start').classList.add('gone');
    setTimeout(() => ($('start').hidden = true), 850);
  }
}
