// What the hands feel in the headset: the wind on each of them, air that rises or sinks beside him, the ground on its side, the
// shiver before a stall, and short beats for what happens.
import { clamp, sst } from './math.js';
import { vn3 } from './noise.js';
// how much of it, for each setting: what goes on all the time, and the beats
const MUCH = { off: [0, 0], soft: [0.6, 0.8], strong: [1.15, 1.2] },
  EVERY = 0.055, // seconds from one push to the next, and how long each lasts, ms
  LONG = 75,
  WIDE = 14; // m to each side where the air is asked: farther out than the hands are, or both would feel the same
const send = (s, k, ms) => {
  const h = s.gamepad?.hapticActuators?.[0] || s.gamepad?.vibrationActuator;
  try {
    const p = h?.pulse ? h.pulse(k, ms) : h?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k });
    p?.catch?.(() => {});
  } catch {}
};
const side = s => (s.handedness === 'left' ? 0 : s.handedness === 'right' ? 1 : -1);
export class Feel {
  constructor() {
    this.much = 'soft';
    this.t = 0;
    this.next = 0;
    this.busy = [0, 0]; // until when a beat goes on in each hand
    this.beats = [];
    this.w = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    this.now = [0, 0];
  }
  // one beat: strength 0..1, ms, and in which hand: 0 left, 1 right, 2 both
  hit(from, k, ms, i = 2) {
    k = clamp(k * MUCH[this.much][1], 0, 1);
    if (!k) return;
    for (const s of from) {
      const j = side(s);
      if (i !== 2 && j !== i) continue;
      send(s, k, ms);
      if (j >= 0) this.busy[j] = this.t + ms / 1000;
    }
  }
  // several beats: [strength, ms, hand] one after the other, 90 ms apart
  row(...b) {
    let t = this.t;
    for (const [k, ms, i = 2] of b) {
      this.beats.push({ t, k, ms, i });
      t += ms / 1000 + 0.09;
    }
  }
  // o: null when nothing is to be felt, or {v: m/s, ext: how far each hand is out, lift: air at each side going up, m/s, near: {d,
  // n}, R: which way right is, deep: how close to a stall, 0..1}
  step(from, dt, o) {
    this.t += dt;
    while (this.beats.length && this.beats[0].t <= this.t) {
      const b = this.beats.shift();
      this.hit(from, b.k, b.ms, b.i);
    }
    const m = MUCH[this.much][0];
    if (!o || !m) {
      this.now = [0, 0];
      return;
    }
    if (this.t < this.next) return;
    this.next = this.t + EVERY;
    const t = this.t;
    this.now = [0, 1].map(i => {
      const out = o.ext[i],
        wind = (0.03 + 0.26 * sst(24, 80, o.v)) * out ** 1.3 * (0.55 + 0.9 * vn3(t * 7, i * 9.3, 0.5)),
        w = o.lift[i],
        // rising air patters, sinking air beats slowly. it is felt more on the side where there is more of it
        up = Math.abs(w),
        beat = w > 0 ? (t * 7.5) % 1 < 0.45 : (t * 2.4) % 1 < 0.4,
        air = beat ? 0.24 * sst(0.9, 4, up) * (0.4 + 0.6 * sst(-0.7, 0.7, up - Math.abs(o.lift[1 - i]))) : 0,
        d = o.near.d,
        lean = o.near.n[0] * o.R[0] + o.near.n[2] * o.R[2],
        ground = d < 9 ? (0.08 + 0.36 * sst(9, 1, d)) * clamp(0.72 + (i ? -1 : 1) * lean, 0.1, 1) : 0,
        shiver = o.deep > 0 ? (0.12 + 0.5 * o.deep) * ((t * 13 + i * 0.5) % 1 < 0.55 ? 1 : 0.25) : 0;
      return clamp(m * Math.max(wind, air, ground, shiver), 0, 1);
    });
    for (const s of from) {
      const i = side(s);
      if (i >= 0 && this.now[i] > 0.02 && t >= this.busy[i]) send(s, this.now[i], LONG);
    }
  }
  // how the air moves to the left and to the right of p, a little ahead. gives the part that goes up
  air(L, p, F, R, t) {
    if (!L.wind) return [0, 0];
    return [-1, 1].map(
      (s, i) =>
        L.wind.at(
          [0, 1, 2].map(k => p[k] + R[k] * s * WIDE + F[k] * 8),
          t,
          false,
          this.w[i],
        )[1],
    );
  }
}
