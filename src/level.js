// A place made ready ahead. While the player still looks at the mountain and its lines, its files arrive, its shaders are built,
// its land is laid out and brought to the card. At the jump there is little or nothing left to wait for.
// two stages: at first only what is needed for certain and does not weigh much. go(): the player has opened this mountain, now
// the rest. if he turns to another one, drop() gives everything back
import { makeLand } from './land.js';
import { windOf } from './wind.js';
import { FINE, SIZE } from './courses.js';
const STEPS = 6; // so often gpu.load() says that it has got on
export class Level {
  // o: files: addresses of heights, far, cover, things. pilot() and photo() fetch what the names say, came() how much of it all
  // is there, 0 to 1, got() hears of what the worker fetches. fine: does it get the finer ground, ways() all lines of the place,
  // more: the ring that may come later, beyond() starts to fetch it, held() must it wait for the flight, img() loads a picture.
  // gpu: null for the land alone
  constructor(c, gpu, o) {
    Object.assign(this, { c, o, gone: false, hurry: false, flying: false, k: 0, steps: 0, say: () => {} });
    const N = o.fine ? SIZE : FINE;
    this.size = { c, N, cell: SIZE / N, rough: N > FINE ? 0.3 : 1 };
    const go = new Promise(ok => (this.go = ok)),
      off = new Promise(ok => (this.off = ok)),
      halt = new Promise((_, no) => (this.halt = () => no(new Error('No longer wanted.'))));
    const land = o.ways().then(async ways => {
      if (this.stopped) return null;
      this.work = makeLand(c, ...o.files, ways[0].info, ways.map(w => w.info), o.more?.ring); // prettier-ignore
      this.work.say = o.got;
      const L = await this.work;
      L.ring = o.more;
      windOf(L);
      ways.forEach((w, i) => Object.assign(w, L.flights?.[i]));
      this.ways = ways;
      this.tell((this.laid = 1));
      return L;
    });
    this.land = Promise.race([land, halt]);
    this.land.catch(() => {});
    if (!gpu) return;
    const s = (this.gpu = gpu.scene()),
      who = o.pilot(),
      photo = c.real && o.photo();
    go.then(() => (this.ring = this.stopped ? null : o.beyond()));
    if (o.mesh !== undefined) s.mesh = o.mesh;
    this.ready = Promise.all([
      s.load(
        { ...this.size, ring: o.more, photo, go, land: this.land },
        who,
        o.img,
        () => this.tell(++this.steps),
        () => this.rest(),
      ),
      who,
    ]).then(([, q]) => {
      if (s.sharp && s.bad) throw new Error(s.bad);
      this.J = q.J;
      this.done = true;
      this.tell();
    });
    // the finer country outside. in a headset it is needed too, so it is not given away as long as that may still be chosen
    this.outer = this.ready.then(async () => {
      const L = await this.land;
      if (!this.ring) return;
      this.ring.land(L);
      const q = await this.ring.done;
      if (o.held()) await off;
      if (!this.gone) await s.widen(q, () => this.flying);
    });
    this.ready.catch(() => {});
    this.outer.catch(e => this.gone || console.warn('Without the finer country outside:', e));
  }
  // how far it is, 0 to 1. it never goes back
  tell() {
    const k = this.done ? 1 : 0.5 * this.o.came() + (this.laid ? 0.17 : 0) + 0.31 * Math.min(1, this.steps / STEPS);
    this.say((this.k = Math.max(this.k, k)));
  }
  // between two pieces of work. as long as somebody looks at the page, one piece with every picture. once he waits for this place,
  // only a short breath now and then
  async rest() {
    if (!this.hurry) await Promise.race([new Promise(requestAnimationFrame), new Promise(f => setTimeout(f, 100))]);
    else if (performance.now() - (this.was || 0) > 24) {
      await (globalThis.scheduler?.yield?.() ?? new Promise(f => setTimeout(f)));
      this.was = performance.now();
    }
    if (this.gone) throw new Error('No longer wanted.');
  }
  // off the edge, down this line
  async start(line) {
    const L = await this.land,
      w = this.ways.find(w => w.l.id === line.id) || this.ways[0];
    L.take(w.info);
    Object.assign(L, { ref: w.ref, par: w.par, Sf: null });
    this.gpu.turned();
    this.gpu.made = null;
    this.hurry = false;
    this.flying = true;
    this.off();
    return L;
  }
  // keep: the land goes on to the headset, only the card is to be free
  drop(keep) {
    this.gone = true;
    this.go();
    this.off();
    if (!keep) {
      this.stopped = true;
      this.halt();
      this.work?.stop();
      this.ring?.stop();
    }
    return this.gpu?.drop();
  }
}
