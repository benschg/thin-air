// The sound of the flight, made from noise: air over the helmet, cloth that shivers, the ground's echo when it is near. Silent
// until the first key.
import { clamp, sst } from './math.js';
export class Sound {
  constructor() {
    this.on = false;
    this.mute = false;
  }
  start() {
    if (this.on) {
      this.c.resume();
      return;
    }
    const C = globalThis.AudioContext;
    if (!C) return;
    const c = (this.c = new C());
    this.on = true;
    const N = c.sampleRate * 4,
      mk = f => {
        const b = c.createBuffer(2, N, c.sampleRate);
        for (let k = 0; k < 2; k++) f(b.getChannelData(k));
        return b;
      };
    const white = mk(d => {
        for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1;
      }),
      pink = mk(d => {
        let a = 0,
          b = 0,
          e = 0;
        for (let i = 0; i < N; i++) {
          const w = Math.random() * 2 - 1;
          a = 0.997 * a + w * 0.03;
          b = 0.963 * b + w * 0.09;
          e = 0.57 * e + w * 0.3;
          d[i] = (a + b + e + w * 0.05) * 0.55;
        }
        for (let i = 0; i < 4000; i++) {
          const t = i / 4000;
          d[i] = d[i] * t + d[N - 4000 + i] * (1 - t);
        }
      });
    this.white = white;
    this.pink = pink;
    const out = (this.out = c.createGain()),
      lim = c.createDynamicsCompressor();
    lim.threshold.value = -14;
    lim.ratio.value = 6;
    out.gain.value = 0;
    out.connect(lim).connect(c.destination);
    out.gain.linearRampToValueAtTime(0.9, c.currentTime + 1.2);
    const loop = (b, type, f, q) => {
      const s = c.createBufferSource(),
        l = c.createBiquadFilter(),
        g = c.createGain();
      s.buffer = b;
      s.loop = true;
      l.type = type;
      l.frequency.value = f;
      l.Q.value = q;
      g.gain.value = 0;
      s.connect(l).connect(g).connect(out);
      s.start(0, Math.random() * 3);
      return { f: l, g, s };
    };
    this.low = loop(pink, 'lowpass', 240, 0.4);
    this.mid = loop(pink, 'bandpass', 620, 0.7);
    this.high = loop(white, 'highpass', 3200, 0.3);
    this.rock = loop(pink, 'bandpass', 1500, 0.9);
    // cloth: noise that is chopped thirty times a second
    this.cloth = loop(white, 'bandpass', 900, 0.8);
    const lfo = c.createOscillator(),
      lg = (this.lg = c.createGain()),
      am = c.createGain();
    lfo.type = 'sawtooth';
    lfo.frequency.value = 31;
    lg.gain.value = 0.5;
    am.gain.value = 0.5;
    this.cloth.g.disconnect();
    this.cloth.g.connect(am).connect(out);
    lfo.connect(lg).connect(am.gain);
    lfo.start();
    this.lfo = lfo;
    this.pan = c.createStereoPanner();
    this.rock.g.disconnect();
    this.rock.g.connect(this.pan).connect(out);
  }
  // v speed, d metres to the ground, g load, side: which side it is on, -1..1, wing: how much the parachute rustles
  set({ v, d, g, side, flut, quiet, wing = 0 }) {
    if (!this.on) return;
    const t = this.c.currentTime,
      k = clamp(v / 75, 0, 1.3),
      to = (p, x, s = 0.08) => p.setTargetAtTime(x, t, s),
      q = quiet ? 0.25 : 1,
      gust = 0.9 + 0.1 * Math.sin(t * 1.7) + 0.08 * Math.sin(t * 4.3);
    to(this.low.g.gain, 0.95 * k * k * q * gust);
    to(this.low.f.frequency, 170 + 320 * k);
    to(this.mid.g.gain, 0.6 * k ** 2.3 * q);
    to(this.mid.f.frequency, 380 + 900 * k * gust);
    to(this.high.g.gain, 0.055 * k ** 3 * q);
    const n = sst(16, 1.5, d) * k * q;
    to(this.rock.g.gain, 1.15 * n, 0.05);
    to(this.rock.f.frequency, 700 + 1900 * sst(12, 1, d));
    to(this.pan.pan, clamp(side, -0.8, 0.8));
    to(this.cloth.g.gain, 0.2 * k * (flut || 0.5) * q + 0.075 * wing * gust);
    to(this.lfo.frequency, wing > 0 ? 9 + 10 * wing : 20 + 30 * k + 6 * g);
  }
  hit(type, k = 1) {
    if (!this.on) return;
    const c = this.c,
      t = c.currentTime,
      noise = (b, ty, f0, f1, a, d, q = 0.8) => {
        const s = c.createBufferSource(),
          l = c.createBiquadFilter(),
          g = c.createGain();
        s.buffer = b;
        l.type = ty;
        l.Q.value = q;
        l.frequency.setValueAtTime(f0, t);
        l.frequency.exponentialRampToValueAtTime(f1, t + d);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(a, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, t + d);
        s.connect(l).connect(g).connect(this.out);
        s.start(t, Math.random() * 2);
        s.stop(t + d);
      },
      tone = (f0, f1, a, d, type = 'sine', at = 0) => {
        const o = c.createOscillator(),
          g = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f0, t + at);
        o.frequency.exponentialRampToValueAtTime(f1, t + at + d);
        g.gain.setValueAtTime(0, t + at);
        g.gain.linearRampToValueAtTime(a, t + at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + at + d);
        o.connect(g).connect(this.out);
        o.start(t + at);
        o.stop(t + at + d);
      };
    if (type === 'crash') {
      noise(this.pink, 'lowpass', 2600, 90, 2.4, 0.9);
      tone(110, 34, 1.1, 0.5);
    } else if (type === 'thud') {
      noise(this.pink, 'lowpass', 900, 80, 1.6 * k, 0.32);
      tone(90, 40, 0.7 * k, 0.22);
    } else if (type === 'scrape') noise(this.white, 'bandpass', 2400, 600, 0.8, 0.32);
    else if (type === 'slide') noise(this.pink, 'bandpass', 1500, 500, 0.55 * k + 0.1, 0.42, 0.5);
    else if (type === 'splash') {
      noise(this.white, 'lowpass', 5200, 500, 1.1 * k + 0.3, 0.9, 0.4);
      noise(this.pink, 'lowpass', 700, 90, 1.4 * k, 0.5);
    } else if (type === 'over') {
      tone(392, 392, 0.09, 1.1, 'sine');
      tone(294, 294, 0.1, 1.7, 'sine', 0.22);
    } else if (type === 'brush') noise(this.white, 'highpass', 1800, 4200, 0.5, 0.3);
    else if (type === 'open') {
      noise(this.white, 'highpass', 900, 2600, 1.1, 0.09);
      noise(this.pink, 'lowpass', 2600, 70, 2.8, 0.62);
      tone(82, 36, 1.3, 0.45);
    }
    // the parachute, one after the other: the small chute is pulled out of its pocket, the pin, the slider, the last cells, the
    // toggles. then steps, and the cloth coming down
    else if (type === 'rip') noise(this.white, 'bandpass', 1300, 3400, 0.55, 0.24, 0.7);
    else if (type === 'pin') {
      noise(this.white, 'highpass', 2600, 5200, 0.35, 0.07);
      noise(this.pink, 'bandpass', 500, 1500, 0.9, 0.42, 0.5);
    } else if (type === 'slider') {
      for (let i = 0; i < 6; i++) noise(this.pink, 'bandpass', 700 + i * 90, 420, 0.3, 0.1 + 0.13 * i, 1.1);
      noise(this.white, 'bandpass', 900, 2300, 0.22, 0.75, 0.6);
    } else if (type === 'cells') {
      noise(this.pink, 'lowpass', 1700, 120, 1.3, 0.26);
      noise(this.white, 'bandpass', 1200, 600, 0.4, 0.2);
    } else if (type === 'brakes') noise(this.white, 'bandpass', 2600, 1500, 0.16, 0.1, 1.4);
    else if (type === 'stall') noise(this.pink, 'bandpass', 260, 900, 1.2, 0.8, 0.5);
    else if (type === 'step') {
      noise(this.pink, 'lowpass', 620 + 500 * k, 110, 0.75 * k + 0.12, 0.13);
      noise(this.white, 'bandpass', 2100, 900, 0.16 * k + 0.05, 0.12, 0.8);
    } else if (type === 'cloth') {
      noise(this.white, 'bandpass', 700, 1700, 0.2 * k, 0.5, 0.6);
      noise(this.pink, 'lowpass', 420, 120, 0.8 * k, 0.35);
    } else if (type === 'gust') {
      noise(this.pink, 'bandpass', 220 + 90 * k, 620 + 260 * k, 0.28 + 0.5 * k, 0.75, 0.6);
      noise(this.pink, 'lowpass', 160, 70, 0.35 + 0.45 * k, 0.4);
    } else if (type === 'line') {
      tone(523, 523, 0.1, 1.4, 'sine');
      tone(784, 784, 0.08, 1.8, 'sine', 0.09);
    }
    // the start: somebody pushes off and his suit fills, a second is over, all of them are over
    else if (type === 'leap') {
      noise(this.pink, 'lowpass', 520, 90, 0.9 * k, 0.16);
      noise(this.white, 'bandpass', 420, 2300, 0.3 * k, 0.75, 0.6);
    } else if (type === 'tick') {
      tone(740, 740, 0.05, 0.12);
      tone(1480, 1480, 0.012, 0.06);
    } else if (type === 'late') {
      tone(294, 294, 0.07, 0.5);
      tone(220, 220, 0.07, 0.8, 'sine', 0.16);
    } else if (type === 'pop') {
      tone(660, 660, 0.045, 0.5, 'sine');
      tone(990, 990, 0.03, 0.7, 'sine', 0.05);
    }
  }
  volume(x) {
    if (this.on) this.out.gain.setTargetAtTime(this.mute ? 0 : x, this.c.currentTime, 0.12);
  }
}
