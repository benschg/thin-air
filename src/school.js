// The flight school: one movement after the other. Juno does it a few metres ahead, then you do it, and only when it has worked
// it goes on. It borrows a flight (Run in game.js), which asks it five things: what the hands mean just now (steer), where Juno is
// (mate), whether what he has just hit counts (saves), whether there is a finish (free), and that is all. It knows nothing of the
// screen or the headset: those are schoolview.js and schoolvr.js, which draw what is written here.
import { Flyer, pilot } from './flight.js';
import { since } from './edge.js';
import { path } from './way.js';
import { clamp, mix, sst, add, sub, mul, mad, dot, len, nrm, cross, damp, damp3, wrap } from './math.js';
export const PLACE = 'churfirsten_rim'; // where it takes place: high over the lake, with room on all sides and an easy line
const WAY = h => [Math.sin(h), 0, -Math.cos(h)],
  RIGHT = h => [Math.cos(h), 0, Math.sin(h)],
  D = Math.PI / 180;
// the places. free: a long glide over the lake with nothing in the way, slope: an even one without trees, to fly low along
const FREE = [
    { x: 700, z: 3300, h: 128 * D, y: 2200 },
    { x: 1500, z: 2700, h: 158 * D, y: 2230 },
  ],
  SLOPE = { x: 1500, z: 1740, h: 0, fall: 0.36, len: 700 };
const FAST = 215 / 3.6, // so fast is fast, m/s
  PATIENCE = 38, // so long he may try, for every goal, s
  EASY = 14, // seconds until the goal begins to come closer to whoever does not manage. it is reached halfway at the latest
  SHOWN = 0.75; // time runs so slowly while something is shown
// the pitch that flies like q (see flying() in game.js, where the hands become q)
const stick = q => (q > 0.24 ? (q - 0.24) / 0.76 : (q - 0.24) / 1.24);
// what is said, for whoever plays with keys, a pad, a finger or in the headset (vr). where only one is given it goes for all
const for4 = (keys, pad, touch, vr) => ({ keys, pad, touch, vr });
export const word = (t, d) => (t && typeof t === 'object' ? (t[d] ?? t.keys) : t);
// ---------- what is taught. each has one or more goals, reached one after the other:
//   name, line: the title and what it is about, while it is shown. where: 'free', 'slope', 'line', 'end' or nothing: go on from
//   here. need: only taught when this can be done (see `can` in School)
//   patience: seconds for every goal, where it is less than usual
//   show: seconds, and what Juno does in them: t -> {x, y, fold, roll}, as the hands would say it
//   as: which movement the figure in the headset shows meanwhile, where it is not that of the first goal
//   goals: {say: what to do, move: the movement of the figure in the headset (moves.js), key: what is pressed on the screen: l r
//   u d for the arrows, a for space, look: how far the view is turned, -1..1, by the time, start: how far into the movement it begins, s, done(S, dt) -> how much closer it comes, 0..1 is all of it (or true), hint}
const holds = (f, secs) => (S, dt) => (f(S) ? dt / secs : -dt / secs / 2);
const turns = way => (S, dt) => {
  const e = wrap(S.r.me.heading - S.head) * way;
  return e / (42 * D) - S.got;
};
// the view, -1..1, there and back, again and again
const glance = t => sst(0.2, 1.3, t % 3.2) * sst(3.1, 2.4, t % 3.2),
  side = S => (S.aside < 0 ? 'left' : 'right');
// the same under the parachute, and to the left he is done when the cross is ahead of him again
const sails = way => S => {
  const c = S.r.para?.c;
  if (!c) return 0;
  if (way < 0 && S.since > 0.8 && Math.abs(S.aside + S.view[0]) < 0.2) return 1;
  return (wrap(c.h - S.sail) * way) / (46 * D) - S.got;
};
const ramp = (t, a, b, k = 0.35) => sst(a, a + k, t) * sst(b, b - k, t);
export const LESSONS = [
  {
    id: 'edge',
    name: 'On the edge',
    line: for4(
      'Every flight begins here. Juno goes first, and you follow.',
      null,
      null,
      'Every flight begins here, on your feet. Your arms are your wings.',
    ),
    show: 2.6,
    goals: [
      {
        say: for4(
          'When Juno has gone, press space',
          'When Juno has gone, press A',
          'When Juno has gone, tap',
          'Hold both arms out wide, and keep still',
        ),
        move: 'hold',
        key: t => ({ a: t % 1.6 < 0.4 }),
        done: S => (S.vr ? S.r.begun : since(S.r) > 0),
        hint: for4(
          'Watch Juno jump. Then it is your turn.',
          null,
          null,
          'Both hands to the sides at the height of your shoulders, as far as they go',
        ),
      },
      {
        say: for4('Your turn: press space', 'Your turn: press A', 'Your turn: tap', 'Now swing both arms at once'),
        move: 'swing',
        key: t => ({ a: t % 1.2 < 0.4 }),
        done: S => S.r.phase === 'fly',
        hint: for4(
          'Space, once',
          'A, once',
          'Tap anywhere on the mountain',
          'Down and up again, both together and with energy. The trigger does it too.',
        ),
      },
    ],
    good: 'You are flying',
  },
  {
    id: 'glide',
    name: 'Gliding',
    where: 'free',
    line: 'The suit flies by itself. Height becomes speed: the flatter you fly the slower, the steeper the faster.',
    show: 4.5,
    goals: [
      {
        say: for4(
          'Hands off, and just glide',
          'Let go of the stick, and just glide',
          'Finger off, and just glide',
          'Both arms out wide, and just glide',
        ),
        move: 'out',
        key: () => ({}),
        done: holds(S => (S.vr ? Math.min(...S.arms.ext) > 0.72 && Math.abs(S.in.x) < 0.45 : !S.busy), 3),
        hint: for4(
          'Press nothing at all for three seconds',
          'Touch nothing at all for three seconds',
          null,
          'Stretch both arms, level like the wings of an aeroplane',
        ),
      },
    ],
    good: 'That is flying',
  },
  {
    id: 'look',
    name: 'Look around',
    line: 'You can look to all sides, and the suit flies straight on. Juno is beside you now.',
    show: 3,
    patience: 11,
    demo: t => ({ look: glance(t) }),
    goals: [
      {
        say: for4(
          'Drag with the mouse: look at Juno',
          'Right stick: look at Juno',
          'Drag with a second finger: look at Juno',
          'Right stick to the right: look at Juno',
        ),
        move: 'look',
        key: t => ({ look: glance(t) }),
        done: S => Math.max(0, Math.abs(S.view[0]) / 0.75 - S.got),
        hint: for4(
          'Hold a mouse button down, and drag to the right',
          'To the right. The left stick steers, the right one only looks.',
          'One finger stays on the picture, the other one drags to the right',
          'With your right thumb. It only looks, it does not steer.',
        ),
      },
      {
        need: 'home',
        say: 'Now press the stick: you look ahead again',
        move: 'home',
        done: S => Math.abs(S.view[0]) + Math.abs(S.view[1]) < 0.15,
        hint: 'Straight down with your thumb, until it clicks. Or turn the view back yourself.',
      },
    ],
    good: for4('It comes back by itself', null, null, 'And you fly on as before'),
  },
  {
    id: 'flat',
    name: 'Flatter',
    need: 'trim',
    line: for4(
      'Pull up and you fly flatter and slower. That carries you far.',
      null,
      null,
      'Turn your hands up and you fly flatter and slower. That carries you far.',
    ),
    show: 3.6,
    demo: t => ({ y: -0.9 * ramp(t, 0.4, 3.4) }),
    goals: [
      {
        say: for4(
          'Hold ↓ for a moment',
          'Pull the stick back for a moment',
          'Drag down and hold for a moment',
          'Turn both hands up, as if you opened a door upwards',
        ),
        move: 'up',
        key: t => ({ d: t % 2.6 < 1.7 }),
        done: holds(S => (S.vr ? S.arms.wrist > 0.35 || S.in.y < -0.75 : S.in.y < -0.5), 1.4),
        hint: for4(
          'The arrow that points down, or S',
          'Towards you',
          'Anywhere on the picture',
          'Arms stay out. Only the hands turn, thumbs to the sky.',
        ),
      },
    ],
    good: 'Slow and flat',
  },
  {
    id: 'dive',
    name: 'Dive, and level out',
    where: 'free',
    line: 'The heart of it: a dive makes you fast, and levelling out turns the speed into height again.',
    show: 5.4,
    demo: (t, S) => ({ y: t < 2.9 ? ramp(t, 0.3, 3.1) : -0.8 * ramp(t, 3, 5.3), fold: S.vr ? ramp(t, 0.3, 2.9) : 0 }),
    goals: [
      {
        say: for4(
          'Hold ↑ until you are really fast',
          'Push the stick forward until you are really fast',
          'Drag up and hold until you are really fast',
          'Pull both arms in until you are really fast',
        ),
        move: 'in',
        key: t => ({ u: t % 3 < 2.3 }),
        done: S => clamp((S.r.me.speed - S.from) / (Math.max(FAST, S.from + 5) - S.from), 0, 1) - S.got,
        hint: for4(
          'Keep ↑ down for four seconds',
          'All the way forward, for four seconds',
          'Drag further up and stay there',
          'Both hands to your chest, and leave them there',
        ),
      },
      {
        say: for4(
          'Now ↓: level out',
          'Now pull back: level out',
          'Now drag down: level out',
          'Now both arms out wide: level out',
        ),
        move: 'out',
        key: t => ({ d: t % 2.2 < 1.6 }),
        done: S => {
          const v = S.r.me.v,
            k = v[1] / len(v);
          return sst(S.steep, -0.1, k) - S.got;
        },
        hint: for4(
          '↓ until the nose is up',
          'Pull the stick towards you until the nose is up',
          'Drag down until the nose is up',
          'Arms out, all the way. The wing catches you.',
        ),
      },
    ],
    good: S => (S.won > 3 ? `Speed into height: ${Math.round(S.won)} m won back` : 'Speed into height'),
  },
  {
    id: 'turn',
    name: 'Turns',
    where: 'free',
    line: for4(
      'Bank to one side and the wing pulls you round.',
      null,
      null,
      'Pull one arm in and that wing drops: you turn to its side.',
    ),
    show: 4.8,
    demo: t => ({ x: ramp(t, 0.3, 2.2, 0.5) - ramp(t, 2.6, 4.6, 0.5) }),
    as: t => (t < 2.35 ? 'right' : 'left'),
    goals: [
      {
        say: for4(
          'Turn right with →',
          'Turn right with the stick',
          'Turn right: drag to the right and hold',
          'Pull your right arm in: turn right',
        ),
        move: 'right',
        key: t => ({ r: t % 2.6 < 2 }),
        done: turns(1),
        hint: for4(
          'Hold the right arrow, or D',
          'All the way to the right, and hold it',
          'Further to the right, and stay there',
          'Right hand to your chest. The left arm stays out.',
        ),
      },
      {
        say: for4('And left with ←', 'And to the left', 'And to the left', 'And your left arm: turn left'),
        move: 'left',
        key: t => ({ l: t % 2.6 < 2 }),
        done: turns(-1),
        hint: for4(
          'Hold the left arrow, or A',
          'All the way to the left, and hold it',
          'Further to the left, and stay there',
          'Left hand to your chest. The right arm stays out.',
        ),
      },
    ],
    good: 'Both sides, very good',
  },
  {
    id: 'lean',
    name: 'Gentle turns',
    need: 'arms',
    line: 'For a gentle turn keep both arms out and lean them like the wings of an aeroplane.',
    show: 4.4,
    demo: t => ({ x: 0.5 * ramp(t, 0.3, 2, 0.6) - 0.5 * ramp(t, 2.4, 4.2, 0.6) }),
    as: t => (t < 2.1 ? 'tiltR' : 'tiltL'),
    goals: [
      {
        say: 'Lean both arms to one side',
        move: 'tiltR',
        done: holds(S => Math.abs(S.in.x) > 0.22 && Math.min(...S.arms.ext) > 0.62, 1.3),
        hint: 'One hand lower than your shoulder, the other one higher, and both far out',
      },
    ],
    good: 'Smooth',
  },
  {
    id: 'roll',
    name: 'A roll',
    where: 'free',
    line: for4('For fun, and near the ground for points.', null, null, S =>
      S.can.throw
        ? 'Throw one arm up and the other one down: you roll over to the low side.'
        : 'For fun, and near the ground for points.',
    ),
    show: 2.6,
    demo: t => ({ roll: t > 0.7 }),
    goals: [
      {
        say: for4('Press space', 'Press A', 'Tap', S =>
          S.can.throw ? 'One arm up, the other one down, fast' : 'Pull a trigger',
        ),
        move: S => (S.can.throw && S.tries < 2 ? 'rollR' : 'trigger'),
        key: t => ({ a: t % 1.8 < 0.35 }),
        done: S => (S.rolled ? 1 : S.r.rolling ? S.r.rolling * 0.95 - S.got : 0),
        hint: for4('Once, and hands off', null, 'Short, without dragging', S =>
          S.can.throw ? 'Faster, both arms at once. Or pull a trigger, that rolls too.' : 'With the index finger, left or right',
        ),
      },
    ],
    good: 'Once round',
  },
  {
    id: 'line',
    name: 'The orange line',
    where: 'line',
    line: 'It shows the way down, and every metre on it gives points. Follow Juno.',
    show: 3.2,
    goals: [
      {
        say: for4('Stay on the line', null, null, 'Stay on the line, with small movements'),
        move: 'out',
        key: () => ({}),
        done: holds(S => S.r.way.k > 0.5, 6.5),
        hint: 'It is where Juno is. Fly after Juno, and turn early and gently.',
      },
    ],
    good: 'You can follow a line',
  },
  {
    id: 'low',
    name: 'Close to the ground',
    where: 'slope',
    line: 'The lower you fly the more points you get, and the air carries you better there. Come in flat, never steeply.',
    show: 3.4,
    goals: [
      {
        say: for4('Go down to Juno, and stay low', null, null, 'Go down to Juno, and stay low'),
        move: S => (S.can.trim ? 'down' : 'out'),
        key: t => ({ u: t % 2.4 < 0.7 }),
        done: holds(S => S.r.near.d < 21, 4.2),
        hint: for4(
          'A little ↑ to go down, a little ↓ to stay up',
          'A little forward to go down, a little back to stay up',
          'A little up to go down, a little down to stay up',
          'Bend your arms a little to go down, stretch them to stay up',
        ),
      },
    ],
    good: 'Low, fast and safe',
  },
  {
    id: 'pull',
    name: 'The parachute',
    where: 'end',
    line: 'This is past the finish. The orange cross down there is where you land.',
    show: 3,
    goals: [
      {
        say: for4('Press space to pull', 'Press A to pull', 'Tap to pull', S =>
          S.can.hip ? 'Hand to the hip, squeeze the grip, pull away' : 'Pull a trigger',
        ),
        move: S => (S.can.hip && S.tries < 2 ? 'pull' : 'trigger'),
        key: t => ({ a: t % 1.8 < 0.35 }),
        done: S => S.r.phase === 'canopy',
        hint: for4('Now, while there is still height', null, null, S =>
          S.can.hip
            ? 'Reach for your hip like for a pocket, squeeze, and pull away. Or pull a trigger.'
            : 'With the index finger, left or right',
        ),
      },
    ],
    good: S => (S.r.byHand ? 'It opens' : 'It opened by itself, just in time'),
  },
  {
    id: 'steer',
    name: 'Under the parachute',
    line: for4(
      'It flies by itself. Brake one side and it turns that way.',
      null,
      null,
      'Your hands hold the brakes. The hand you pull down is the side it turns to.',
    ),
    show: 2.4,
    goals: [
      {
        say: for4(
          'Turn right with →',
          'Turn right with the stick',
          'Turn right: drag to the right',
          'Right hand down: turn right',
        ),
        move: 'steerR',
        key: t => ({ r: t % 2.6 < 2 }),
        done: sails(1),
        hint: for4(
          'Hold the right arrow',
          'And hold it',
          'And hold it',
          'All the way down beside your hip. The left hand stays up.',
        ),
      },
      {
        // now it is no longer ahead of him
        say: for4(
          'Look for the cross: drag with the mouse',
          'Look for the cross with the right stick',
          'Look for the cross with a second finger',
          'Look for the cross with the right stick',
        ),
        move: 'seek',
        key: (t, S) => ({ look: glance(t) * (S.aside < 0 ? -1 : 1) }),
        done: (S, dt) => (S.looked > 2.4 ? 1 : holds(S => S.looked > 0.15 && Math.abs(S.aside) < 0.42, 0.5)(S, dt)),
        hint: for4(
          S => `Drag to the ${side(S)}, until you see it`,
          S => `To the ${side(S)}, until you see it`,
          S => `One finger stays, the other one drags to the ${side(S)}`,
          S => `To the ${side(S)}, until you see it down there`,
        ),
      },
      {
        say: for4('Back to it: ← turns left', 'Back to it: to the left', 'Back to it: to the left', 'Back to it: left hand down'),
        move: 'steerL',
        key: t => ({ l: t % 2.6 < 2 }),
        done: sails(-1),
        hint: for4(
          'Hold the left arrow',
          'And hold it',
          'And hold it',
          'All the way down beside your hip. The right hand stays up.',
        ),
      },
      {
        need: 'front',
        above: 95,
        say: for4('Hurry with ↑', 'Hurry: stick forward', 'Hurry: drag up', 'In a hurry? Squeeze both grips and pull down'),
        move: 'front',
        key: t => ({ u: t % 2.6 < 1.9 }),
        done: holds(S => S.r.para?.c.d > 0.25, 1.1),
        hint: for4(
          'Hold the arrow that points up',
          null,
          null,
          'Hands up first. Squeeze with your middle fingers, then pull both down.',
        ),
      },
    ],
    good: 'It does what you want',
  },
  {
    id: 'land',
    name: 'Landing',
    line: for4(
      'Fly to the orange cross. ↓ brakes with both hands: save it for the end.',
      'Fly to the orange cross. Pulling back brakes: save it for the end.',
      'Fly to the orange cross. Dragging down brakes: save it for the end.',
      'Fly to the orange cross. Both hands down brake: save it for the end.',
    ),
    show: 0,
    goals: [
      {
        say: for4('To the cross, and wait with the brakes', null, null, 'To the cross, hands up'),
        move: 'wait',
        key: t => ({}),
        done: S => (S.r.near.under < 5.2 || S.r.touch ? 1 : clamp(1 - S.r.near.under / 180, 0, 0.95) - S.got),
        hint: S =>
          Math.abs(S.aside) < 0.5
            ? ''
            : S.say(
                for4(
                  `It is on your ${side(S)}. Drag with the mouse to see it.`,
                  `It is on your ${side(S)}. The right stick shows it to you.`,
                  `It is on your ${side(S)}. A second finger shows it to you.`,
                  `It is on your ${side(S)}. The right stick shows it to you.`,
                ),
              ),
      },
      {
        say: for4('Now: hold ↓', 'Now: pull back and hold', 'Now: drag down and hold', 'Now: both hands all the way down'),
        move: 'flare',
        start: 0.75,
        key: () => ({ d: true }),
        done: S => (S.r.touch ? 1 : 0),
        hint: null,
      },
    ],
    good: S =>
      /stand|run/.test(S.r.touch?.how)
        ? 'On your feet'
        : S.r.touch?.how === 'splash'
          ? 'Down, and a little wet'
          : 'Down in one piece',
  },
];
// at the end: what he can do now
export const KNOWS = [
  ['Jump', for4('space, after Juno', 'A, after Juno', 'tap, after Juno', 'arms out, then swing')],
  ['Look around', for4('drag with the mouse', 'right stick', 'second finger', 'right stick, press it: ahead')],
  ['Dive and level out', for4('↑ and ↓', 'stick', 'drag up and down', 'arms in, arms out')],
  ['Turn', for4('← and →', 'stick', 'drag to the side', 'one arm in, or lean')],
  ['Roll', for4('space', 'A', 'tap', S => (S.can.throw ? 'one arm up, one down' : 'trigger'))],
  ['Open the parachute', for4('space', 'A', 'tap', S => (S.can.hip ? 'hip, grip, pull away' : 'trigger'))],
  ['Land', for4('↓ at four metres', 'pull back at four metres', 'drag down at four metres', 'both hands down at four metres')],
];
export class School {
  // o: {vr: in the headset, arms: the arms there (arms.js), device() -> 'keys', 'pad', 'touch' or 'vr', moved(): he has been put
  // somewhere else, behind a blink, view() -> how far the view is turned to the right and up, rad, ahead(): turn it back, over(): it
  // is finished}
  constructor(run, o = {}) {
    this.r = run;
    this.o = o;
    this.vr = !!o.vr;
    this.arms = o.arms || null;
    const A = this.arms;
    this.can = {
      arms: !!A,
      throw: A?.threw !== undefined,
      hip: A?.hip !== undefined,
      front: !A || A.held !== undefined,
      home: this.vr,
      get trim() {
        return !A || (A.wrist !== undefined && (!A.lie || A.lie.some(Boolean)));
      },
    };
    this.in = { x: 0, y: 0, a: false, fold: 0 };
    this.dark = 0;
    this.blink = null;
    this.over = false;
    this.warn = '';
    this.age = 0;
    this.pin = null; // so far along the line he is said to be, m, while he is somewhere else
    this.rev = 0;
    this.off = [0, 0, 0];
    this.shown = null;
    this.mb = this.mq = 0;
    run.school = this;
    this.begin(0);
  }
  // from the start again: the flight stands on the edge
  again() {
    this.over = false;
    this.warn = '';
    this.dark = 0;
    this.blink = null;
    this.rev++;
    this.begin(0);
  }
  // away with it: the flight is an ordinary one from the next start on
  close() {
    this.r.school = null;
    this.r.slow = 1;
    this.r.auto = null;
    path.only = null;
  }
  get lesson() {
    return LESSONS[this.at];
  }
  get goal() {
    return this.lesson.goals[this.part];
  }
  device() {
    return this.vr ? 'vr' : this.o.device?.() || 'keys';
  }
  say(t) {
    const q = word(t, this.device());
    return (typeof q === 'function' ? q(this) : q) || '';
  }
  // far from the line there is no finish either, however near its end he comes
  get free() {
    return this.pin !== null && this.pin < this.r.land.finish;
  }
  // how far the view is turned to the right and up, rad
  get view() {
    return this.o.view?.() || [0, 0];
  }
  // how far the cross is to the right of where he looks, rad
  get aside() {
    const p = this.r.me.p,
      q = this.r.land.spot,
      h = this.r.para?.c.h ?? this.r.me.heading;
    return wrap(Math.atan2(q[0] - p[0], p[2] - q[2]) - h - this.view[0]);
  }
  // ---------- what is to be read now: {n, of, name, text, todo: it is up to him, hint, good, got: 0..1}
  get card() {
    const L = this.lesson,
      s = this.phase;
    // the hands are measured on the edge, but they will be there
    const all = LESSONS.filter(l => !l.need || this.can[l.need] || (l.need === 'trim' && this.arms?.wrist !== undefined));
    return {
      n: Math.max(1, all.indexOf(L) + 1),
      of: all.length,
      name: L.name,
      text:
        s === 'good'
          ? this.gives
            ? 'That comes with time. On we go.'
            : this.say(L.good)
          : s === 'show'
            ? this.say(L.line)
            : this.say(this.goal.say),
      todo: s === 'do',
      good: s === 'good',
      hint:
        this.warn ||
        (s === 'do' &&
          ((this.tries && this.say(this.goal.hint)) ||
            (this.vr &&
              !/look|home|seek|flare/.test(this.goal.move) &&
              Math.abs(this.view[0]) > 0.6 &&
              'Press the right stick: you look ahead again'))) ||
        '',
      got: s === 'good' ? 1 : s === 'show' ? 0 : (this.part + clamp(this.got, 0, 1)) / L.goals.length,
    };
  }
  // the movement the figure shows
  get move() {
    const m = this.goal.move,
      L = this.lesson;
    if (this.phase === 'show' && L.as && this.demo) return L.as(this.demo.t);
    // it has worked: the arms are where they belong for what comes next
    if (this.phase === 'good') return this.r.touch ? 'still' : this.r.phase === 'canopy' ? 'wait' : 'out';
    return typeof m === 'function' ? m(this) : m;
  }
  get keys() {
    if (this.phase === 'good') return {};
    // while Juno shows it the same keys go down that would make her do it
    const o = this.phase === 'show' && this.lesson.demo && !this.vr && this.demo ? this.lesson.demo(this.demo.t, this) : null;
    if (o) return { l: o.x < -0.4, r: o.x > 0.4, u: o.y > 0.4, d: o.y < -0.4, a: !!o.roll && this.demo.t < 1.05, look: o.look };
    return this.phase === 'show' ? {} : this.goal.key?.(this.since, this) || {};
  }
  begin(i) {
    const n = LESSONS.length;
    // what cannot be done here is not taught
    while (i < n && LESSONS[i].need && !this.can[LESSONS[i].need]) i++;
    if (i >= n) return this.finish();
    this.at = i;
    this.part = 0;
    this.t = 0;
    this.rolled = false;
    this.won = this.spent = 0;
    this.goals_();
    this.phase = 'show';
    this.demo = null;
    const L = this.lesson,
      r = this.r;
    path.only = L.id === 'line';
    const go = () => {
      this.head = r.me.heading;
      this.demo = L.demo ? { t: 0, a: null, b: null } : null;
      this.rev++;
    };
    if (L.where && !(L.where === 'free' && this.pin !== null && r.phase === 'fly' && this.room())) this.jump(L.where, go);
    else go();
    this.rev++;
  }
  goals_(more) {
    const r = this.r;
    while (this.goal && ((this.goal.need && !this.can[this.goal.need]) || (this.goal.above && r.near.under < this.goal.above)))
      if (++this.part >= this.lesson.goals.length) {
        this.part--;
        return false;
      }
    this.got = 0;
    if (!more) this.since = this.tries = 0;
    this.head = r.me.heading;
    this.sail = r.para?.c.h;
    this.looked = 0;
    this.eye = this.view[0];
    this.from = r.me.speed;
    this.steep = Math.min(-0.35, r.me.v[1] / Math.max(1, r.me.speed));
    this.low = r.me.p[1];
    this.rev++;
    return true;
  }
  // on to the next one
  next() {
    if (this.lesson.id === 'look') this.o.ahead?.();
    this.begin(this.at + 1);
  }
  skip() {
    if (this.over || this.blink) return;
    this.warn = '';
    const r = this.r;
    if (r.phase === 'edge') {
      // he is taken along: nobody is left standing there
      this.wants = true;
      return;
    }
    if (this.lesson.id === 'land') return this.finish();
    // without a parachute there is nothing to steer
    if (this.lesson.id === 'pull' && r.phase === 'fly') {
      this.wants = true;
      this.phase = 'do';
      return;
    }
    this.next();
  }
  redo() {
    if (this.over || this.blink) return;
    this.warn = '';
    if (this.lesson.id === 'edge') return this.o.restart?.();
    // under the parachute it goes on from the pull
    this.begin(/steer|land/.test(this.lesson.id) ? LESSONS.findIndex(l => l.id === 'pull') : this.at);
  }
  finish() {
    if (this.over) return;
    this.over = true;
    this.r.slow = 1;
    this.rev++;
    this.o.over?.();
  }
  // ---------- somewhere else, behind a blink
  jump(where, then) {
    this.blink = { t: 0, where, then };
  }
  place(where) {
    const r = this.r,
      L = r.land,
      f = r.me;
    let p,
      h,
      v = 41,
      g = -0.36;
    this.pin = 300;
    if (where === 'free') {
      const k = (this.nth = (this.nth ?? -1) + 1) % FREE.length;
      ({ h } = FREE[k]);
      p = [FREE[k].x, FREE[k].y, FREE[k].z];
    } else if (where === 'slope') {
      ({ h } = SLOPE);
      p = [SLOPE.x, L.h(SLOPE.x, SLOPE.z) + 34, SLOPE.z];
      g = -Math.atan(SLOPE.fall);
    } else if (where === 'line') {
      this.pin = null;
      const O = r.ref,
        o = O.find(o => o.s > 140) || O[0];
      p = [...o.p];
      h = Math.atan2(o.v[0], -o.v[2]);
      v = len(o.v);
      g = Math.asin(o.v[1] / v);
      r.s = o.s;
    } else {
      // towards the landing place, from the side where the ground is flat
      h = 95 * D;
      p = add(mad(L.spot, WAY(h), -470), [0, 300, 0]);
      g = -0.3;
      this.pin = L.finish;
    }
    f.p = p;
    f.v = add(mul(WAY(h), Math.cos(g) * v), [0, Math.sin(g) * v, 0]);
    f.bank = 0;
    f.q = 0.24;
    f.fold = 0;
    f.open = 1;
    r.phase = 'fly';
    r.t = Math.max(r.t, 6);
    r.rolling = 0;
    r.body.roll = r.mateBody.roll = 0;
    r.off = r.offM = null;
    r.para = r.touch = r.pullAt = null;
    r.canopy = r.hang = 0;
    r.landed = r.skip = r.may = r.late = false;
    r.done = where === 'end' ? r.clock : null;
    r.doneT = r.t;
    r.pts = 0;
    r.near = L.near(p);
    for (const s of r.stands) for (const b of [r.body, r.mateBody]) s.free(b);
    r.stands = [];
    r.tau = Math.max(r.tau, 0);
    for (const b of [r.body, r.mateBody]) {
      b.feet = null;
      delete b.bones;
      b.f = nrm(f.v);
      b.u = nrm(cross(cross(b.f, [0, 1, 0]), b.f));
      for (let i = 0; i < 40; i++) b.hold(f, 1 / 30, { t: r.t, arms: b === r.body ? r.arms : null });
    }
    r.puffs.P = [];
    Object.assign(r.cam, { d: nrm(f.v), e: null, from: null, roll: 0, c: mad(p, WAY(h), -4) });
    r.old = [null, null];
    this.mh = h;
    r.mate.was = null;
    r.mate.v_ = [...f.v];
    this.off = [0, 0, 0];
    this.o.moved?.(h);
  }
  // is there still air ahead for one more lesson?
  room() {
    const r = this.r,
      p = r.me.p,
      w = WAY(r.me.heading);
    for (const t of [0, 3, 6, 9, 12, 15]) {
      const q = mad(p, w, t * 41);
      if (Math.min(q[0], q[2], 6144 - q[0], 6144 - q[2]) < 420) return false;
      if (p[1] - t * 17 - r.land.h(q[0], q[2]) < 130) return false;
    }
    return true;
  }
  // he would hit something, or leave the land: up again, and once more
  rescue(why) {
    if (this.blink) return;
    this.warn = why;
    this.warned = 4;
    const id = this.lesson.id;
    if (id === 'edge') return this.next();
    if (/steer|land/.test(id)) return this.finish();
    this.jump(this.lesson.where || 'free', () => this.goals_(true));
    this.blink.t = 0.1;
    this.rev++;
  }
  // he has hit something: that does not count here
  saves(k) {
    if (this.over) return true;
    if (!this.blink) this.rescue(k === 'far' ? 'Back to the middle' : 'That was close. Back up, and once more.');
    this.dark = 1;
    return true;
  }
  danger() {
    const r = this.r,
      f = r.me,
      L = r.land,
      id = this.lesson.id,
      p = f.p;
    if (Math.min(p[0], p[2], 6024 - p[0], 6024 - p[2]) < 260) return 'Back to the middle';
    const low = id === 'low' ? 3.2 : id === 'line' ? 8 : 60,
      back =
        id === 'low' ? 'Too low. Back up, and once more, a little flatter.' : 'Too close to the rock. Back up, and once more.';
    if (r.near.d < low) return back;
    if (id === 'low') {
      // steeply towards the ground, and too late to pull up
      const c = -dot(f.v, r.near.n);
      return c > 6 && r.near.d - c * 0.9 < 0
        ? back
        : p[2] < SLOPE.z - SLOPE.len || r.near.d > 160
          ? 'And once more from the top'
          : '';
    }
    for (const t of id === 'line' ? [0.8] : [1.2, 2.4]) if (L.near(mad(p, f.v, t)).d < low * 0.6) return back;
    return id === 'line' && r.s > L.finish - 300 ? 'And once more from here' : '';
  }
  // ---------- called by every step of the flight. o: what the hands say. returns what the flight is told
  steer(dt, o) {
    const r = this.r,
      f = r.me,
      real = r.slow > 0.05 ? dt / r.slow : dt;
    this.age += real;
    r.demo = true;
    r.calm = true;
    r.pops = [];
    if (!/line|low/.test(this.lesson.id)) r.pts = 0;
    r.heat = 0;
    r.passed = true;
    this.in = o;
    this.busy = Math.abs(o.x) > 0.1 || Math.abs(o.y) > 0.1 || o.a;
    if ((this.warned -= real) < 0) this.warn = '';
    if (this.over) return { ...o, x: 0, y: 0, a: false };
    if (this.dark > 0 && !this.blink) this.dark = Math.max(0, this.dark - real / 0.4);
    if (this.blink) {
      const b = this.blink;
      b.t += real;
      this.dark = Math.max(this.dark, sst(0, 0.17, b.t));
      if (b.t > 0.2) {
        this.place(b.where);
        this.blink = null;
        b.then?.();
      }
    }
    if (this.pin !== null && r.phase === 'fly') r.s = this.pin;
    if (r.phase === 'edge') return this.edge(real, o);
    const L = this.lesson,
      G = this.goal,
      show = this.phase === 'show',
      slow = show && L.id !== 'edge' ? SHOWN : L.id === 'land' && !r.touch ? mix(0.55, 1, sst(5, 22, r.near.under)) : 1;
    r.slow = damp(r.slow, slow, 5, real);
    this.t += real;
    if (this.lesson.id === 'edge') this.up_(real);
    else if (!this.blink) this.teach(real, L, G, show);
    if (this.over) return { ...o, x: 0, y: 0, a: false };
    this.safe = (this.safe || 0) - real;
    if (this.safe < 0 && !this.blink && r.phase === 'fly' && this.lesson.id !== 'edge' && this.lesson.id !== 'pull') {
      this.safe = 0.08;
      const why = this.danger();
      if (why) this.rescue(why);
    }
    return this.hands(o);
  }
  teach(dt, L, G, show) {
    const r = this.r;
    if (this.phase === 'good') {
      if (L.id === 'dive') this.won = Math.max(this.won, r.me.p[1] - this.low);
      if (this.t > (L.id === 'land' ? 3.4 : L.id === 'dive' ? 2.4 : 1.5)) this.next();
      return;
    }
    if (r.touch && L.id !== 'land') return this.begin(LESSONS.length - 1);
    if (show) {
      // whoever already does it does not have to look on any longer
      const own = L.id === 'look' ? Math.abs(this.view[0]) > 0.15 : this.busy && !this.vr && L.id !== 'glide';
      if ((this.demo ? this.demo.t : this.t) > L.show || (this.t > 1.6 && own)) {
        this.phase = 'do';
        this.t = 0;
        this.goals_();
      }
      return;
    }
    this.since += dt;
    this.spent += dt;
    if (r.rolling > 0.9) this.rolled = true;
    this.looked += Math.abs(wrap(this.view[0] - this.eye));
    this.eye = this.view[0];
    const o = G.done(this, dt),
      // whoever does not manage gets help: every second counts a little more
      ease = L.id === 'land' ? 1 : 1 - 0.5 * sst(EASY, EASY * 2.4, this.since);
    this.got = o === true ? 1 : clamp(this.got + (+o || 0), 0, 1);
    this.low = Math.min(this.low, r.me.p[1]);
    if (this.since > 5.5 + 7.5 * this.tries && this.tries < 3 && this.got < 0.85) {
      this.tries++;
      this.rev++;
    }
    // and who still does not is not kept here for ever
    this.gives = this.spent > (L.patience || PATIENCE) * L.goals.length && L.id !== 'land';
    if (this.got < ease - 1e-3 && !this.gives) return;
    this.won = Math.max(0, r.me.p[1] - this.low);
    this.low = Math.min(this.low, r.me.p[1]);
    this.part++;
    this.r.sound?.('pop', 1);
    if (!this.gives && this.part < L.goals.length && this.goals_()) return;
    this.part = Math.min(this.part, L.goals.length - 1);
    this.phase = 'good';
    this.t = 0;
    this.warn = '';
    this.rev++;
  }
  // on the edge he has all the time in the world
  edge(dt, o) {
    const r = this.r;
    this.t += dt;
    this.since += dt;
    r.slow = 1;
    if (r.begun && !this.gave) {
      this.gave = true;
      if (!this.vr) r.first = Math.max(r.first, 5.2);
    }
    if (!r.begun) this.gave = false;
    if (this.wants) {
      if (!r.begun) r.begin(true);
      r.first = Math.min(r.first, r.edge);
    }
    if (since(r) > 2) r.edge = r.first + 2;
    if (this.phase === 'show' && this.t > this.lesson.show) {
      this.phase = 'do';
      this.goals_();
    }
    // with his arms out at once he need not read to the end
    if (this.phase === 'show' && r.begun && this.vr) this.phase = 'do';
    if (this.phase === 'do') {
      if (this.part === 0 && this.goal.done(this)) {
        this.part = 1;
        this.goals_();
      }
      if (this.since > 6 + 8 * this.tries && this.tries < 3) {
        this.tries++;
        this.rev++;
      }
    }
    const go = this.wants && since(r) >= 0;
    if (go && !this.vr) this.wants = false;
    return { ...o, a: (this.vr ? false : o.a) || (go && !this.vr) };
  }
  // the first seconds in the air
  up_(dt) {
    if (this.phase !== 'good') {
      this.phase = 'good';
      this.t = 0;
      this.pin = null;
      this.wants = false;
      this.rev++;
    } else if (this.t > 2.6 && !this.blink) this.next();
  }
  // who flies: he does, or it goes straight on by itself while something is shown and right after it has worked
  hands(o) {
    const r = this.r,
      f = r.me,
      id = this.lesson.id,
      own = this.phase === 'do' && !this.blink;
    if (r.phase === 'canopy') {
      const show = this.phase === 'show';
      return show && !r.touch ? { ...o, x: 0, y: 0, a: false, pull: o.pull ? [0, 0] : null, front: null } : { ...o, a: false };
    }
    if (r.phase !== 'fly') return { ...o, a: false };
    const to = (bank, q) => ({ ...o, x: bank, y: stick(clamp(q, -1, 1)), fold: 0, a: false });
    if (id === 'edge') return to(...pilot(f, r.land.path, r.s, 6, 0));
    if (id === 'line') {
      const [b, q] = pilot(f, r.land.path, r.s, 2, 0);
      if (!own) return to(b, q);
      // a hand on the shoulder: a third of it is the way of the line
      return { ...o, x: clamp(o.x + b * 0.35, -1, 1), y: clamp(o.y + stick(clamp(q, -1, 1)) * 0.35, -1, 1), a: false };
    }
    if (id === 'low') {
      const L = r.land,
        v = f.speed,
        w = WAY(f.heading),
        a = mad(f.p, w, v * 1.1),
        y = Math.max(L.h(a[0], a[2]), L.h(f.p[0] + w[0] * v * 0.6, f.p[2] + w[2] * v * 0.6)) + (own ? 13 : 24),
        d = Math.hypot(a[0] - f.p[0], a[2] - f.p[2]),
        q = clamp((Math.atan2(f.v[1], Math.hypot(f.v[0], f.v[2])) - Math.atan2(y - f.p[1], d)) * 3.2, -1, 1),
        b = clamp(wrap(SLOPE.h - f.heading) * 2.2 + (SLOPE.x - f.p[0]) * 0.012, -1, 1);
      if (!own) return to(b, q);
      const k = r.near.d < 7 ? 0.85 : 0.55; // the lower he is the more it helps
      return { ...o, x: mix(o.x, b, 0.45), y: mix(o.y, stick(q), k), fold: (o.fold || 0) * sst(8, 24, r.near.d), a: false };
    }
    if (id === 'pull' && (this.wants || (own && this.since > 26))) {
      this.wants = false;
      return { ...o, a: true };
    }
    const level = to(clamp(wrap(this.head - f.heading) * 1.6, -0.6, 0.6), 0.24);
    if (!own) {
      // after a dive the wing carries him up by itself. and he ends level, whatever he was doing
      return this.phase === 'good' && /dive|turn|lean/.test(id) ? { ...to(0, 0.05) } : level;
    }
    // he only looks
    if (id === 'look') return level;
    if (id === 'pull') return { ...o, x: level.x, y: level.y, fold: 0 };
    return o.a && id !== 'roll' ? { ...o, a: false } : o;
  }
  // ---------- Juno: a few metres ahead, a little to the right. what she shows she flies herself (flight.js), and that carries her
  // away from where she was, but never far. while he does it she does as he does
  mate(dt) {
    const r = this.r,
      f = r.me,
      m = r.mate,
      B = r.mateBody,
      vr = this.vr;
    if (r.phase !== 'fly') {
      m.gone = r.phase !== 'edge';
      return;
    }
    m.gone = false;
    if (this.blink && m.p) {
      // the picture is about to go dark: until then she flies on as she did
      m.p = mad(m.p, f.v, dt);
      B.hold(m, dt, { t: r.age + 20, arms: this.ma });
      return;
    }
    const show = this.phase === 'show',
      L = this.lesson,
      d = L.id === 'look' ? null : this.demo;
    this.mh = (this.mh ?? f.heading) + wrap(f.heading - (this.mh ?? f.heading)) * (1 - Math.exp(-3 * dt));
    let o = null,
      to = [0, 0, 0];
    if (d) {
      // now and then once more, as long as he does not begin
      if (!show && d.t > L.show + 5 && this.phase === 'do' && this.got < 0.05 && !this.part) Object.assign(d, { t: 0, a: null });
      if (d.t <= L.show) {
        if (!d.a) {
          const s = () => Object.assign(new Flyer(f.p, 0), { v: [...f.v], bank: f.bank, q: f.q, open: 1 });
          d.a = s();
          d.b = s();
          d.rolled = 0;
        }
        o = L.demo(d.t, this);
        d.a.step(dt, 0, 0.24);
        const y = o.y || 0;
        d.b.step(dt, o.x || 0, y > 0 ? 0.24 + 0.76 * y : 0.24 + 1.24 * y, null, o.fold || 0);
        const e = sub(d.b.p, d.a.p),
          far = len(e);
        // in the headset one would have to turn one's head after her
        to = mul(e, (vr ? 3 : 6) / ((vr ? 3 : 6) + far));
      }
      d.t += dt;
    }
    // she waits beside him until he looks at her
    if (L.id === 'look') {
      if (this.demo) this.demo.t += dt;
      if (this.phase !== 'good' && !this.part) to = add(mul(WAY(this.mh), -5.6), mul(RIGHT(this.mh), 5));
    }
    this.off = o ? damp3(this.off, to, 6, dt) : damp3(this.off, to, 1.3, dt);
    const as = o && d.b ? d.b : f,
      vd = nrm(damp3(m.v_ || f.v, f.v, 4, dt));
    m.v_ = damp3(m.v_ || f.v, f.v, 4, dt);
    const [ahead, side, up] = vr ? [5.2, 1.6, 0.9] : [4.4, 2.1, 0.8];
    let p = add(add(mad(f.p, vd, ahead), mul(RIGHT(this.mh), side)), [0, up, 0]);
    if (L.id === 'line' && r.done === null) {
      // she shows where it is
      const P = r.land.path,
        s = r.s + (vr ? 26 : 17),
        a = P.at(s),
        w = P.dir(s);
      p = add(a, add(mul(nrm([-w[2], 0, w[0]]), 1.6), [0, 0.6, 0]));
    } else if (L.id === 'low') {
      const w = WAY(this.mh);
      p = add(mad(f.p, w, 15), mul(RIGHT(this.mh), 2.6));
      p[1] = clamp(f.p[1] - 7, r.land.h(p[0], p[2]) + 6.5, 1e4);
    }
    p = add(p, this.off);
    const g = r.land.near(p, 4);
    if (g.d < 3) p = mad(p, g.n, 3 - g.d);
    // from the edge she flies on as she did, and joins him
    m.p =
      this.lesson.id === 'edge' && m.p
        ? damp3(add(m.p, mul(f.v, dt)), p, 1.6, dt)
        : L.where && m.was === L.id
          ? damp3(add(m.p, mul(f.v, dt)), p, 9, dt)
          : p;
    if (this.lesson.id !== 'edge' && len(sub(m.p, p)) > 25) m.p = p;
    m.was = L.id;
    this.mb = damp(this.mb, as.bank, 8, dt);
    this.mq = damp(this.mq, as.q, 8, dt);
    Object.assign(m, {
      v: as.v ? [...as.v] : [...f.v],
      bank: this.mb,
      q: this.mq,
      fold: as.fold || 0,
      open: 1,
      g: as.g,
      s: r.s,
      speed: len(f.v),
    });
    if (o?.roll && !d.rolled) d.rolled = 1e-4;
    if (d?.rolled && d.rolled < 1) {
      d.rolled = Math.min(1, d.rolled + dt / 0.92);
      const e = d.rolled;
      B.roll = e >= 1 ? 0 : 6.28318 * e * e * (3 - 2 * e);
    } else B.roll = r.rolling ? r.body.roll : 0;
    // in the headset her arms do what his have to do
    const x = o ? o.x || 0 : 0,
      arms =
        vr && (o || r.arms)
          ? o
            ? o.wide
              ? [1, 1]
              : o.fold
                ? [1 - o.fold, 1 - o.fold]
                : [1 - clamp(x, 0, 1), 1 - clamp(-x, 0, 1)]
            : r.arms
          : null;
    this.ma = arms ? (this.ma ? this.ma.map((a, i) => damp(a, arms[i], 9, dt)) : [...arms]) : null;
    B.hold(m, dt, { t: r.age + 20, arms: this.ma });
  }
}
