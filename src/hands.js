// The player's own arms in the headset. The suit's arms are laid where his hands really are, elbows and wings follow, and the hand
// turns with the controller. On the left forearm he wears a small instrument, as skydivers do.
import { clamp, mix, mix3, sst, damp, add, sub, mul, mad, dot, cross, nrm, len, basis, mm, rotAxis, xfp, xfv } from './math.js';
import { Rig } from './rig.js';
const WRIST = 0.085, // from the middle of the fist back to the wrist, m
  TWIST = 1.75, // a forearm turns no farther than that, rad
  WORN = 0.76, // where on the forearm the instrument sits, 0: elbow, 1: wrist
  HIGH = 0.052; // and how far above the bone, m
// the same turn about a line through p
const about = (p, a, t) => {
  const R = new Float32Array(rotAxis(a, t)),
    q = xfv(R, p);
  for (let i = 0; i < 3; i++) R[12 + i] = p[i] - q[i];
  return R;
};
export class Hands {
  constructor(J) {
    this.rig = new Rig(J);
    this.k = [0, 0];
    this.turned = [0, 0];
  }
  // B: the eleven bones, changed here. hands: [left, right] {p: the middle of the fist, back: which way the back of the hand looks
  // or null} or null when it is not seen, all in the space the bones are in. reach: whether the arms follow, or only turn
  wear(B, hands, dt, reach = true) {
    const c = B[1];
    hands.forEach((h, j) => {
      const g = this.rig.S[1 - j],
        o = j ? 3 : 7, // the right arm comes first among the bones
        s = g.s;
      this.k[j] = damp(this.k[j], h ? 1 : 0, h ? 9 : 5, dt);
      const k = this.k[j];
      if (h) this.at = Object.assign(this.at || [], { [j]: h.p });
      if (reach && k > 0.01 && this.at?.[j]) {
        const sh = xfp(c, g.sh),
          el = xfp(B[o], g.el),
          wr = xfp(B[o + 1], g.wr),
          p = this.at[j],
          to = mad(p, nrm(sub(p, sh)), -WRIST),
          // elbows stand out to the side, hang down, and lie a little back
          pole = nrm(add(add(mul(xfv(c, [s, 0, 0]), 0.75), [0, -0.6, 0]), mul(xfv(c, [0, 0, 1]), 0.3))),
          was = sub(el, mix3(sh, wr, 0.5)),
          out = len(was) > 0.02 ? mix3(nrm(was), pole, k) : pole;
        [B[o], B[o + 1]] = this.rig.arm(c, 1 - j, mix3(wr, to, k), out);
      }
      // the forearm turns with the hand, the upper arm a third as far
      const a = nrm(xfv(B[o + 1], g.fo));
      let t = 0;
      if (h?.back) {
        const flat = v => mad(v, a, -dot(v, a)),
          u = flat(xfv(B[o + 1], [0, 1, 0])),
          v = flat(h.back),
          m = len(v);
        if (m > 0.2) t = clamp(Math.atan2(dot(cross(u, v), a), dot(u, v)), -TWIST, TWIST) * sst(0.2, 0.5, m);
      }
      // the other way round is not on the way from one to the other
      const T = (this.turned[j] = damp(this.turned[j], t, 16, dt));
      if (Math.abs(T) > 0.01) {
        const e = xfp(B[o + 1], g.el);
        B[o + 1] = mm(about(e, a, T), B[o + 1]);
        if (reach) B[o] = mm(about(e, nrm(xfv(B[o], g.up)), T * 0.33), B[o]);
      }
    });
    return B;
  }
  // where the instrument sits and how it lies: along the arm, facing out of the back of the hand. f: where he looks
  watch(B, f) {
    const g = this.rig.S[1],
      m = B[8],
      X = nrm(xfv(m, g.fo)),
      up = xfv(m, [0, 1, 0]),
      Z = nrm(mad(up, X, -dot(up, X))),
      p = mad(xfp(m, mix3(g.el, g.wr, WORN)), Z, HIGH),
      Y = cross(Z, X),
      e = len(p),
      // seen from above only: from the side there is nothing to read
      a = dot(p, f) / e < 0.35 ? 0 : sst(0.08, 0.25, -dot(Z, p) / e);
    return { m: basis(X, Y, Z, p), a };
  }
}
// the face of the instrument, 256 dots square. v: {high: m over the ground, from: m at the start, kmh, pts, warn}
export const face = (g, v, font, ink, sun, bad) => {
  const C = 128,
    ring = (r, w, a, b, c) => {
      g.beginPath();
      g.arc(C, C, r, a, b);
      g.lineWidth = w;
      g.strokeStyle = c;
      g.stroke();
    },
    say = (t, y, size, c = ink, w = 700) => {
      g.font = `${w} ${size}px ${font}`;
      g.fillStyle = c;
      g.fillText(t, C, y);
    },
    A = Math.PI * 0.75,
    E = Math.PI * 2.25,
    k = clamp(v.high / v.from, 0, 1);
  g.clearRect(0, 0, 256, 256);
  g.beginPath();
  g.arc(C, C, 126, 0, 7);
  g.fillStyle = '#23262b';
  g.fill();
  g.beginPath();
  g.arc(C, C, 112, 0, 7);
  g.fillStyle = '#0b1119';
  g.fill();
  ring(119, 3, 0, 7, 'rgba(255,255,255,.28)');
  g.lineCap = 'round';
  ring(97, 13, A, E, 'rgba(255,247,232,.17)');
  if (k > 0.005) ring(97, 13, A, mix(A, E, k), v.warn ? bad : sun);
  g.textAlign = 'center';
  say(
    v.high < 1000 ? String(Math.max(0, Math.round(v.high))) : v.high.toFixed(0),
    128,
    v.high < 1000 ? 78 : 66,
    v.warn ? bad : ink,
  );
  say('m', 158, 27, ink, 500);
  say(`${Math.round(v.kmh)} km/h`, 194, 30, ink, 600);
  if (v.pts !== null) say(Math.round(v.pts).toLocaleString('en'), 228, 26, sun, 600);
};
