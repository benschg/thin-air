// How the pilot holds himself: eleven bones, turned from the flat rest pose (build/pilot.mjs). A positive turn about x lifts what
// lies ahead, about y swings the right arm forward, about z lifts the right arm.
import { mm, rotAt, mix } from './math.js';
const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1],
  flip = p => [-p[0], p[1], p[2]];
// p: sweep arms back, up arms raised, arch back bent, spread legs apart, knee bent legs, look [yaw, pitch], twist right arm
// against left, limp 0..1, t seconds
// an arm stops at the body, with the folded cloth between them
const near = a => (a < 0.6 ? a : 0.6 + (a - 0.6) * 0.55);
export const pose = (J, p) => {
  const B = [],
    L = p.limp || 0,
    t = p.t || 0,
    w = (k, f) => L * Math.sin(t * f + k * 2.3) * Math.sin(t * f * 0.61 + k * 4.1);
  const back = p.arch || 0;
  B[0] = rotAt(J.pelvis, X, -back * 0.3 + w(1, 5) * 0.3);
  B[1] = mm(B[0], rotAt([0, 0.02, -0.1], X, back + w(2, 7) * 0.4));
  B[2] = mm(
    B[1],
    mm(rotAt(J.neck, X, (p.look?.[1] || 0) + 0.12 + w(3, 9) * 0.4), rotAt(J.neck, Y, -(p.look?.[0] || 0) + w(4, 8) * 0.5)),
  );
  for (const s of [1, -1]) {
    const o = s > 0 ? 0 : 4,
      q = s > 0 ? x => x : flip,
      tw = (p.twist || 0) * s,
      sh = q(J.sh),
      el = q(J.el),
      hip = q(J.hip),
      kn = q(J.kn),
      sw = near((p.sweep || 0) + ((s > 0 ? p.sr : p.sl) || 0) + w(5 + s, 6) * 1.1),
      up = (p.up || 0) + tw + w(7 + s, 7) * 1.2;
    B[3 + o] = mm(B[1], mm(rotAt(sh, Y, -s * sw), mm(rotAt(sh, Z, s * up), rotAt(sh, X, (p.pitch || 0) + tw * 0.6))));
    B[4 + o] = mm(
      B[3 + o],
      mm(rotAt(el, Y, -s * (sw * 0.35 + (p.elbow || 0) + w(9 + s, 9) * 0.9)), rotAt(el, Z, s * (up * 0.5 + w(11 + s, 8) * 0.6))),
    );
    const sp = (p.spread || 0) + w(13 + s, 5) * 0.35,
      k = p.knee || 0;
    B[5 + o] = mm(B[0], mm(rotAt(hip, Y, s * sp), rotAt(hip, X, -k * 0.35 - (p.legs || 0) + tw * 0.1 + w(15 + s, 6) * 0.8)));
    B[6 + o] = mm(B[5 + o], rotAt(kn, X, -k + Math.min(0, w(17 + s, 7) * 1.1)));
  }
  return B;
};
export const FLAT = { sweep: 0, up: 0, arch: 0.06, spread: 0, knee: 0.05, look: [0, 0] };
export const blend = (a, b, t) => {
  const o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
    o[k] =
      k === 'look'
        ? [mix(a.look?.[0] || 0, b.look?.[0] || 0, t), mix(a.look?.[1] || 0, b.look?.[1] || 0, t)]
        : mix(a[k] || 0, b[k] || 0, t);
  return o;
};
