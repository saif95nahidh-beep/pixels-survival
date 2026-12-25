// The music: a slow tune made up as it goes, plucked over long soft chords. Nothing is loaded.
// It plays a few lines, then leaves the land to its own sounds for a while.
const ROOTS = [146.83, 130.81, 196, 110, 174.61, 146.83, 130.81, 164.81]; // D C G A F D C E: the chord of each bar
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19]; // half steps above D, minor pentatonic
const D = 293.66;
export const BAR = 4.8; // seconds
export const LINE = 8; // bars that belong together
const AHEAD = 1; // seconds before its time a bar is handed to the sound card

const step = (half) => D * 2 ** (half / 12);

/** The notes of one bar: [{at, f, d, a, v, wave}]. walk: where in the scale the tune is, kept from bar to bar. */
export function barOf(n, walk, { night = false } = {}, rng = Math.random) {
  const root = ROOTS[n % ROOTS.length];
  const notes = [
    { at: 0, f: root, a: 1.3, d: 4.6, v: 0.05, wave: 'sine' },
    { at: 0.1, f: root * 1.5, a: 1.6, d: 4.2, v: 0.028, wave: 'sine' },
    { at: 0, f: root / 2, a: 0.02, d: 1.8, v: 0.07, wave: 'triangle' },
  ];
  for (let k = 0; k < 8; k++) {
    if (rng() > (night ? 0.3 : 0.52) && k) continue;
    walk.i = Math.max(0, Math.min(SCALE.length - 1, walk.i + Math.round((rng() - 0.5) * 4)));
    const f = step(SCALE[walk.i]) * (night ? 0.5 : 1);
    const at = (k * BAR) / 8;
    notes.push({ at, f, a: 0.006, d: 1.5, v: k % 4 ? 0.05 : 0.065, wave: 'triangle' }, { at, f: f * 3, a: 0.003, d: 0.28, v: 0.012, wave: 'sine' });
  }
  return notes;
}

export class Music {
  /** out: the node it plays into. */
  constructor(ctx, out) {
    Object.assign(this, { ctx, out, bar: 0, walk: { i: 4 }, next: ctx.currentTime + 0.6 });
  }

  /** Called often. title: the tune hardly rests there. */
  update({ night = false, title = false } = {}) {
    const { ctx } = this;
    if (ctx.currentTime + AHEAD < this.next) return;
    this.next = Math.max(this.next, ctx.currentTime + 0.1); // after a pause it goes on from now
    for (const n of barOf(this.bar, this.walk, { night })) this.note(n, this.next);
    this.bar++;
    this.next += BAR;
    if (this.bar % LINE === 0) this.next += title ? 3 : 25 + Math.random() * 35;
  }

  /** Starts again soon, for another place. */
  cue() { this.next = Math.min(this.next, this.ctx.currentTime + 1.5); }

  note({ at, f, a, d, v, wave }, from) {
    const { ctx } = this;
    const t = from + at;
    const s = ctx.createOscillator();
    const level = ctx.createGain();
    s.type = wave;
    s.frequency.value = f;
    level.gain.setValueAtTime(0.0001, t);
    level.gain.linearRampToValueAtTime(v, t + a);
    level.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    s.connect(level).connect(this.out);
    s.start(t);
    s.stop(t + a + d + 0.05);
    s.onended = () => level.disconnect();
  }
}
