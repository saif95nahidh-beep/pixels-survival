// Which frame a body shows, and where its hand holds a tool. No DOM, no canvas.
//
// A clip is a list of frames played at `fps`. Two kinds can be mixed freely:
//   drawn   [pose, angle] rows: a pose from poses.js, and the direction the held tool
//           points in degrees (0 ahead, -90 up), for a body that faces right
//   sheet   what sliceSheet() cuts from a picture, set with animator.useSheet(state, clip)
// Walk and run advance with the distance covered, so feet do not slide; chop, mine, fire
// and craft follow the work being done; the rest runs on the clock.

const UP = -62; // how tools are carried
const steps = (view) => [[`${view}_low0`, UP], [`${view}_step0`, UP - 4], [`${view}_low0`, UP], [`${view}_low1`, UP], [`${view}_step1`, UP + 4], [`${view}_low1`, UP]];
const breath = (view, at = UP) => [[view, at], [view, at], [`${view}_breath`, at - 2], [`${view}_breath`, at - 2]];

/** Other names for clips, as asset packs call them. */
export const ALIASES = { gather: 'forage', harvest: 'forage', dig: 'mine', attack: 'swing', recoil: 'hurt', rest: 'sleep', dead: 'knocked' };

export const CLIPS = {
  idle: { fps: 1.9, loop: true, views: { side: breath('side', -34), front: breath('front'), back: breath('back') } },
  walk: {
    stride: 96, loop: true, steps: [0, 3], // px covered in one round; frames where a foot lands
    views: {
      side: [['walk0', -20], ['walk1', -26], ['walk1b', -34], ['walk2', -48], ['walk3', -40], ['walk3b', -28]],
      front: steps('front'), back: steps('back'),
    },
  },
  run: {
    stride: 132, loop: true, steps: [0, 3],
    views: {
      side: [['run0', -10], ['run1', -18], ['run2', -30], ['run3', -44], ['run4', -30], ['run5', -18]],
      front: steps('front'), back: steps('back'),
    },
  },
  // ready, wind-up, swing, impact, recovery
  chop: { stroke: true, frames: [['chop0', -105], ['chop1', -165], ['chop2', -45], ['chop3', 14], ['chop4', -14]] },
  mine: { stroke: true, frames: [['mine0', -110], ['mine1', -158], ['mine2', -38], ['mine3', 42], ['mine4', 16]] },
  spear: { fps: 13, frames: [['spear0', 0], ['spear1', 0], ['spear1', 0], ['spear2', 0]] },
  swing: { fps: 14, frames: [['chop1', -150], ['chop2', -48], ['chop3', 16], ['chop3', 22], ['chop4', -8]] },
  throw: { fps: 12, frames: [['throw0', null], ['throw1', null], ['throw1', null], ['throw1', null]] },
  shoot: { fps: 10, frames: [['aim', -9], ['aim', -4], ['aim', 0], ['aim', 0], ['aim', 0]] },
  fire: { fps: 14, loop: true, frames: [['fire0', 90], ['fire1', 90], ['fire2', 90], ['fire3', 90]] },
  craft: { fps: 6, loop: true, frames: [['craft0', -95], ['craft0', -100], ['craft1', -40], ['craft2', 10], ['craft2', 6]] },
  hurt: { fps: 9, frames: [['hurt0', null], ['hurt0', null], ['hurt1', null]] },
  celebrate: { fps: 7, loop: true, seconds: 1.7, frames: [['cheer2', null], ['cheer0', null], ['cheer1', null], ['cheer1', null], ['cheer0', null]] },
  sleep: { fps: 0.9, loop: true, frames: [['asleep0', null], ['asleep0', null], ['asleep1', null], ['asleep1', null]] },
  knocked: { fps: 6, frames: [['hurt0', null], ['hurt1', null], ['down', null]] },
  swim: { stride: 70, loop: true, frames: [['swim0', null], ['swim1', null], ['swim2', null], ['swim3', null]] },
  forage: { fps: 9, frames: [['forage0', 20], ['forage1', 30], ['forage1', 30], ['forage2', -10]] },
};

const IMPACT = 0.1; // seconds the blow is shown
const RECOVER = 0.24; // seconds until the tool goes back up

/** The frame of a chop or mine clip, t seconds into a stroke that lands at its end. */
export function strokeFrame(t, seconds, afterBlow) {
  if (afterBlow && t < IMPACT) return 3;
  if (afterBlow && t < RECOVER) return 4;
  const from = afterBlow ? RECOVER : 0;
  const p = (t - from) / Math.max(0.01, seconds - from);
  return p < 0.25 ? 0 : p < 0.72 ? 1 : 2;
}

/**
 * Cuts one row of a sprite sheet into a clip.
 *   frameWidth, frameHeight   px of one cell          fps, loop   how it plays
 *   pivot  {x, y}   the spot in a cell that stands on the ground (default: bottom middle)
 *   row, start, count   which cells                    margin      px around each cell
 *   hands  [[x, y, angle], ...]   per frame, where a tool is held; without it none is drawn
 */
export function sliceSheet(img, {
  frameWidth, frameHeight, fps = 8, loop = true, pivot, row = 0, start = 0, count, margin = 0, hands,
}) {
  if (!(frameWidth > 0 && frameHeight > 0)) throw new Error('A sheet needs frameWidth and frameHeight');
  const [stepX, stepY] = [frameWidth + margin * 2, frameHeight + margin * 2];
  const fits = Math.floor(img.width / stepX) - start;
  if (fits < 1 || (row + 1) * stepY > img.height) throw new Error('The sheet has no such frames');
  const { x: px, y: py } = pivot ?? { x: frameWidth / 2, y: frameHeight };
  const frames = Array.from({ length: Math.min(count ?? fits, fits) }, (_, i) => {
    const at = hands?.[i];
    return {
      img, sx: (start + i) * stepX + margin, sy: row * stepY + margin, w: frameWidth, h: frameHeight,
      px, foot: frameHeight - py, hand: at ? [at[0] - px, at[1] - py] : null, angle: at?.[2] ?? null,
    };
  });
  return { frames, fps, loop };
}

const CALM = new Set(['celebrate', 'sleep']);

export class Animator {
  constructor() {
    this.state = 'idle';
    this.time = 0; // seconds in this state
    this.travel = 0; // px walked or run
    this.side = 'right'; // the last way it faced in profile
    this.flash = 0; // seconds a blow still lights the body up
    this.once = null; // {state, left}: a short act that plays to its end
    this.since = Infinity; // seconds since the last blow landed
    this.sheets = {};
    this.mood = null; // 'happy', 'cold' or 'hurt': the face while standing
    this.landed = false; // did a foot come down in the last update?
    this.index = 0;
    this.blinkAt = Math.random() * 4; // seconds into its round of blinking
  }

  /** Frames from a sheet for a state. view: 'side', 'front' or 'back' for only that one. */
  useSheet(state, clip, view) {
    (this.sheets[state] ??= {})[view ?? 'any'] = clip;
  }

  /** Plays a short act, such as a throw, over whatever else goes on. */
  act(state) {
    state = ALIASES[state] ?? state;
    const { frames, fps, seconds } = this.sheets[state]?.any ?? CLIPS[state];
    this.once = { state, left: seconds ?? frames.length / fps };
    this.state = state;
    this.time = 0;
    this.index = 0;
    if (state === 'hurt') this.flash = 0.22;
  }

  /** The tool struck: shows the blow and the recoil. */
  hit() {
    this.since = 0;
  }

  /**
   * now: {facing, moving, running, moved, rate, work}
   *   moved  px since the last update      rate  speed of breathing
   *   pose   null, or 'sleep', 'knocked' or 'swim': how the whole body is
   *   work   null or {state, t, seconds}: what the hands are busy with
   */
  update(dt, now) {
    if (now.facing === 'left' || now.facing === 'right') this.side = now.facing;
    this.facing = now.facing;
    this.since += dt;
    if (this.once && (this.once.left -= dt) <= 0) this.once = null;
    this.flash = Math.max(0, this.flash - dt);
    if (now.moving && CALM.has(this.once?.state)) this.once = null; // walking on ends it
    this.work = now.work ?? null;
    this.blinkAt = (this.blinkAt + dt) % 4.3;
    const recoil = !this.work && !now.moving && this.since < RECOVER && CLIPS[this.state].stroke;
    const next = now.pose === 'knocked' ? 'knocked' : this.once?.state ?? now.pose ?? this.work?.state ?? (recoil ? this.state : now.moving ? (now.running ? 'run' : 'walk') : 'idle');
    if (next !== this.state) {
      const gait = (s) => s === 'walk' || s === 'run';
      if (!(gait(next) && gait(this.state))) this.travel = 0;
      this.state = next;
      this.time = 0;
    } else this.time += dt * (next === 'idle' ? now.rate ?? 1 : 1);
    const before = this.index;
    if (now.moving) this.travel += now.moved;
    this.index = this.frameIndex();
    const { steps: down } = CLIPS[this.state];
    this.landed = !!down && this.index !== before && down.includes(this.index);
  }

  /** 'side', 'front' or 'back'. Work and attacks are always seen from the side. */
  get view() {
    if (!CLIPS[this.state].views) return 'side';
    return this.facing === 'front' || this.facing === 'back' ? this.facing : 'side';
  }

  get left() {
    return this.view === 'side' && this.side === 'left';
  }

  get sheet() {
    const own = this.sheets[this.state];
    return own?.[this.view] ?? own?.any ?? null;
  }

  frameIndex() {
    const clip = CLIPS[this.state];
    const { sheet } = this;
    const n = (sheet?.frames ?? clip.frames ?? clip.views[this.view]).length;
    if (clip.stride) return Math.floor((this.travel / clip.stride) * n) % n;
    if (clip.stroke) {
      const { t, seconds } = this.work ?? { t: this.since, seconds: 1 };
      return Math.min(n - 1, Math.floor((strokeFrame(t, seconds, !this.work || this.since <= t + 0.05) * n) / clip.frames.length));
    }
    const i = Math.floor(this.time * (sheet?.fps ?? clip.fps));
    return (sheet?.loop ?? clip.loop) ? i % n : Math.min(n - 1, i);
  }

  /** What to draw now, from this body's art: {set, i, hand: [x, y], angle}. hand is measured from the foot. */
  pick(art) {
    const { sheet, index } = this;
    if (sheet) {
      const f = sheet.frames[index % sheet.frames.length];
      return { set: sheet.frames, i: index % sheet.frames.length, frame: f, hand: f.hand, angle: f.angle };
    }
    const clip = CLIPS[this.state];
    const [drawn, angle] = (clip.frames ?? clip.views[this.view])[index];
    // Standing still, people blink, and show on their faces how they are.
    const face = this.state !== 'idle' || this.view === 'back' ? null : this.blinkAt < 0.13 ? 'blink' : this.mood;
    const pose = face && art[`${drawn}~${face}`] ? `${drawn}~${face}` : drawn;
    const frame = art[pose][0];
    return { set: art[pose], i: 0, frame, hand: frame.hand, far: frame.far, angle };
  }
}
