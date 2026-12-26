// The page of suits in the menu of the headset. Whatever is pointed at is seen on the own arms at once; the trigger puts it on.
import { SUITS, bars, mine, free, goal, progress, chosen, choose, demo, setDemo, shapes } from './suits.js';
const INK = '#fff7e8',
  SUN = '#ffc46b',
  N = SUITS.length,
  HALF = Math.ceil(N / 2);
// v: the VR of vr.js. ledge: still standing there, so the suit is flown with at once and not from the next jump on
const ledge = v => v.from === 'ready',
  undress = v => v.run.wear(chosen(), ledge(v));
export const suitRow = v => ({
  t: 'Suit',
  s: chosen().name + (demo() ? ', demo' : ''),
  go: () => {
    v.turnTo('suits');
    v.row = SUITS.indexOf(chosen());
  },
});
export const suitRows = v => [
  ...SUITS.map(s => ({
    t: s.name,
    see: () => {
      if (v.run.dress !== s) {
        v.run.wear(s, false);
        v.fresh = true;
      }
    },
    go: () => {
      if (free(s)) {
        choose(s);
        undress(v);
      }
    },
  })),
  {
    t: 'Demo',
    go: () => {
      setDemo(!demo());
      undress(v);
    },
  },
  { t: 'Back', go: () => v.turnTo('main') },
];
export const suitsLeft = undress;
// where each row lies: two columns, below them the demo and the way back
export const suitBox = i =>
  i < N ? [56 + ((i / HALF) | 0) * 466, 122 + (i % HALF) * 50, 446, 46] : [56 + (i - N) * 466, 676, 446, 64];
export const suitPage = (v, s) => {
  const g = s.x,
    p = progress(),
    on = chosen(),
    at = v.run.dress,
    T = (...a) => v.text(s, ...a),
    box = (x, y, w, h, r, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fill();
    };
  T('Suits', 72, 96, 60, { w: 700 });
  T(`${SUITS.filter(s => mine(s, p)).length} of ${N} are yours`, 952, 96, 30, { al: 'right', w: 500 });
  for (let i = 0; i < N + 2; i++) {
    const [x, y, w, h] = suitBox(i),
      q = SUITS[i],
      me = i === v.row;
    if (me) box(x, y, w, h, 12, 'rgba(255,196,107,.26)');
    if (!q) {
      const d = i === N;
      T(d ? 'Demo' : 'Back', x + 20, y + h * 0.66, 34, { c: me ? SUN : INK });
      if (d) {
        T('all suits, nothing counts', x + 130, y + h * 0.64, 23, { w: 500, a: 0.85 });
        box(x + w - 60, y + 18, 48, 28, 14, demo() ? SUN : 'rgba(255,247,232,.28)');
        box(x + w - (demo() ? 35 : 57), y + 21, 22, 22, 11, demo() ? '#10141c' : INK);
      }
      continue;
    }
    const ok = free(q, p);
    g.save();
    g.globalAlpha = ok ? 1 : 0.5;
    g.translate(x + 38, y + h / 2);
    g.scale(1.55, 1.55);
    for (const [d, c] of shapes(q)) {
      g.fillStyle = c;
      g.fill(new Path2D(d));
    }
    g.restore();
    T(q.name, x + 80, y + h * 0.72, 31, { c: me ? SUN : INK, a: ok ? 1 : 0.72 });
    if (q === on) T('worn', x + w - 16, y + h * 0.7, 24, { al: 'right', c: SUN, w: 500 });
    else if (!ok) {
      g.strokeStyle = INK;
      g.lineWidth = 2.6;
      g.globalAlpha = 0.8;
      g.beginPath();
      g.roundRect(x + w - 34, y + 21, 18, 14, 3);
      g.moveTo(x + w - 30.5, y + 21);
      g.lineTo(x + w - 30.5, y + 16);
      g.arc(x + w - 25, y + 16, 5.5, Math.PI, 0);
      g.lineTo(x + w - 19.5, y + 21);
      g.stroke();
      g.globalAlpha = 1;
    }
  }
  // the one that is on the arms now: what it is, how it is won, how it flies
  const fit = (t, y, o) => {
    g.font = `600 27px "Segoe UI Variable Display","Segoe UI",Roboto,system-ui,sans-serif`;
    T(t, 72, y, Math.min(27, (27 * 880) / g.measureText(t).width), o);
  };
  fit(at.say, 562, { w: 500 });
  fit(!at.goal ? 'Yours from the first day on' : mine(at, p) ? 'Yours' : goal(at, p), 600, { c: SUN });
  bars(at).forEach((k, i) => {
    const x = 72 + i * 224;
    T(['Glide', 'Speed', 'Turning', 'Ease'][i], x, 644, 25, { w: 500 });
    box(x + 96, 633, 96, 7, 3.5, 'rgba(255,247,232,.24)');
    box(x + 96, 633, 9.6 * k, 7, 3.5, INK);
    box(x + 95 + 9.6 * bars(SUITS[0])[i], 629, 2.5, 15, 1, SUN);
  });
};
