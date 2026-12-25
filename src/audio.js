// Every sound of the game, made on the spot with Web Audio: short bursts of filtered noise and
// a few plain tones. Nothing is loaded. Browsers allow sound only after a first tap or key.
import { Music } from './music.js';

const KEY = 'pixels-survival-sound';
const HEAR = 620; // px: further away than this nothing is heard
const VOICES = 16; // at once
const EVERY = 0.2; // seconds between two looks at the surroundings

/**
 * One-shots. Each layer is noise: {f, to, q, type} is its filter, or a tone: {tone, to, wave}.
 *   at  seconds after the start    a, d  seconds to swell and to fade    v  loudness
 */
export const SOUNDS = {
  step_grass: [{ f: 2600, to: 1500, q: 0.8, a: 0.008, d: 0.07, v: 0.09 }, { f: 260, q: 1, d: 0.05, v: 0.1 }],
  step_mud: [{ f: 520, to: 210, q: 2.2, a: 0.012, d: 0.12, v: 0.2 }, { f: 1400, q: 2, at: 0.05, d: 0.05, v: 0.05 }],
  step_water: [{ f: 900, to: 2100, q: 1.6, a: 0.015, d: 0.16, v: 0.16 }, { f: 420, to: 260, q: 2, at: 0.04, d: 0.14, v: 0.12 }],
  step_snow: [{ f: 3400, to: 2300, q: 1.1, a: 0.02, d: 0.1, v: 0.1 }, { f: 900, q: 3, at: 0.03, d: 0.07, v: 0.1 }],
  step_sand: [{ f: 4200, to: 2600, q: 0.6, a: 0.02, d: 0.1, v: 0.06 }],
  step_stone: [{ f: 1700, q: 3, d: 0.035, v: 0.13 }, { f: 300, q: 1, d: 0.04, v: 0.1 }],
  chop: [{ f: 900, to: 420, q: 2.4, d: 0.09, v: 0.42 }, { tone: 170, to: 90, d: 0.09, v: 0.3 }, { f: 3200, q: 1, at: 0.015, d: 0.05, v: 0.1 }],
  mine: [{ tone: 1850, to: 1700, wave: 'triangle', d: 0.13, v: 0.12 }, { f: 2600, q: 3, d: 0.05, v: 0.3 }, { f: 380, q: 1.4, d: 0.09, v: 0.3 }],
  fall: [{ f: 500, to: 1500, q: 1, a: 0.5, d: 0.35, v: 0.16 }, { f: 160, q: 0.8, at: 0.72, d: 0.4, v: 0.6 }, { f: 1900, q: 0.7, at: 0.72, d: 0.5, v: 0.2 }],
  pick: [{ f: 2100, to: 3300, q: 1.4, d: 0.06, v: 0.12 }, { tone: 520, to: 780, d: 0.07, v: 0.06, at: 0.03 }],
  hit: [{ f: 320, to: 150, q: 1.2, d: 0.12, v: 0.5 }, { f: 1500, q: 1, d: 0.03, v: 0.16 }],
  hurt: [{ tone: 210, to: 95, wave: 'sawtooth', d: 0.2, v: 0.1 }, { f: 300, q: 1, d: 0.12, v: 0.4 }],
  throw: [{ f: 700, to: 2400, q: 2.2, a: 0.05, d: 0.1, v: 0.13 }],
  snap: [{ f: 2400, q: 3, d: 0.04, v: 0.35 }, { tone: 130, to: 70, d: 0.12, v: 0.25, at: 0.02 }],
  hiss: [{ f: 5200, to: 2600, q: 0.5, a: 0.05, d: 0.9, v: 0.16 }],
  light: [{ f: 420, to: 1300, q: 0.7, a: 0.12, d: 0.5, v: 0.28 }],
  place: [{ f: 240, q: 1, d: 0.12, v: 0.5 }, { f: 1100, q: 2, at: 0.05, d: 0.06, v: 0.14 }],
  spark: [{ f: 6200, to: 3800, q: 2, a: 0.001, d: 0.045, v: 0.4 }, { tone: 2900, to: 2300, wave: 'triangle', a: 0.001, d: 0.05, v: 0.07 }, { f: 7600, q: 1, at: 0.03, a: 0.01, d: 0.11, v: 0.08 }],
  rub: [{ f: 1300, to: 800, q: 1.2, a: 0.05, d: 0.1, v: 0.11 }],
  clink: [{ tone: 2480, wave: 'triangle', a: 0.001, d: 0.32, v: 0.09 }, { tone: 3710, a: 0.001, d: 0.22, v: 0.045 }, { f: 3600, q: 2, a: 0.001, d: 0.03, v: 0.3 }, { tone: 190, to: 120, d: 0.06, v: 0.16 }],
  hammer: [{ f: 620, to: 380, q: 2.6, a: 0.001, d: 0.06, v: 0.36 }, { tone: 240, to: 150, d: 0.06, v: 0.18 }],
  click: [{ f: 1500, to: 900, q: 3, a: 0.001, d: 0.028, v: 0.16 }, { tone: 420, to: 300, wave: 'triangle', a: 0.001, d: 0.03, v: 0.05 }],
  craft: [{ tone: 660, d: 0.09, v: 0.08, wave: 'triangle' }, { tone: 880, at: 0.08, d: 0.16, v: 0.08, wave: 'triangle' }],
  found: [{ tone: 392, d: 0.3, v: 0.08, wave: 'triangle' }, { tone: 523, at: 0.12, d: 0.3, v: 0.08, wave: 'triangle' }, { tone: 784, at: 0.24, d: 0.6, v: 0.08, wave: 'triangle' }],
  age: [[262, 0], [330, 0.14], [392, 0.28], [523, 0.42], [659, 0.42]].map(([tone, at]) => ({ tone, at, d: 0.9, v: 0.09, wave: 'triangle' })),
  bark: [{ tone: 420, to: 210, wave: 'sawtooth', a: 0.004, d: 0.1, v: 0.12 }, { f: 900, to: 500, q: 1.5, d: 0.08, v: 0.22 }, { tone: 440, to: 200, wave: 'sawtooth', at: 0.2, a: 0.004, d: 0.12, v: 0.13 }, { f: 900, to: 500, q: 1.5, at: 0.2, d: 0.09, v: 0.22 }],
  meow: [{ tone: 520, to: 780, wave: 'triangle', a: 0.06, d: 0.18, v: 0.07 }, { tone: 780, to: 430, wave: 'triangle', at: 0.2, a: 0.02, d: 0.28, v: 0.07 }],
  hoot: [{ tone: 330, to: 300, a: 0.05, d: 0.22, v: 0.11 }, { tone: 345, to: 280, at: 0.38, a: 0.06, d: 0.5, v: 0.12 }],
  whistle: [{ tone: 1850, to: 2350, a: 0.02, d: 0.16, v: 0.07 }, { tone: 2350, to: 1950, at: 0.2, a: 0.02, d: 0.26, v: 0.07 }],
  coins: [{ tone: 2900, wave: 'triangle', a: 0.001, d: 0.12, v: 0.08 }, { tone: 3400, wave: 'triangle', at: 0.07, a: 0.001, d: 0.14, v: 0.08 }, { tone: 3100, wave: 'triangle', at: 0.15, a: 0.001, d: 0.2, v: 0.07 }],
  thunder: [{ f: 1800, to: 240, q: 0.4, a: 0.01, d: 0.35, v: 0.3 }, { f: 170, to: 60, q: 0.6, at: 0.12, a: 0.12, d: 2.2, v: 0.75 }, { f: 110, to: 50, q: 0.7, at: 0.9, a: 0.3, d: 1.8, v: 0.5 }],
  howl: [{ tone: 250, to: 470, wave: 'triangle', a: 0.5, d: 1.7, v: 0.16 }, { tone: 235, to: 440, wave: 'triangle', at: 0.7, a: 0.5, d: 1.9, v: 0.1 }],
};
/** The sounds that go on: the filter of their noise, and how slowly they swell. */
const BEDS = {
  river: { type: 'bandpass', f: 780, q: 0.5, sway: 0.23, depth: 0.16 },
  wind: { type: 'bandpass', f: 420, q: 0.9, sway: 0.09, depth: 0.45 },
  rain: { type: 'highpass', f: 2400, q: 0.3, sway: 0.13, depth: 0.1 },
  fire: { type: 'lowpass', f: 260, q: 0.6, sway: 0.7, depth: 0.3 },
};

/** How loud each of the lasting sounds is, 0..1. */
export function bedsFor({ river = 600, fire = Infinity, gust = 0, rain = 0, sand = 0, snow = false, cave = false, trees = true }) {
  const near = (d, reach) => Math.max(0, 1 - Math.max(0, d) / reach) ** 1.6;
  const out = cave ? 0.12 : 1; // the land above is far away
  return {
    river: 0.34 * near(river, 460) * (cave ? 0 : 1),
    wind: Math.min(0.5, ((trees ? 0.05 : 0.035) + 0.11 * gust + 0.34 * sand + (snow ? 0.05 : 0)) * out),
    rain: snow ? 0 : 0.2 * rain * out,
    fire: 0.3 * near(fire, 300),
  };
}

/** What a foot sounds like on a ground. */
export const stepOn = ({ water, cave, ice, snow, sand, mud }) => `step_${water ? 'water' : cave || ice ? 'stone' : snow ? 'snow' : sand ? 'sand' : mud ? 'mud' : 'grass'}`;

export class GameAudio {
  constructor(game, Context = globalThis.AudioContext ?? globalThis.webkitAudioContext) {
    Object.assign(this, { game, Context, ctx: null, voices: 0, wait: 0, played: 0 });
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* the usual settings then */ }
    this.muted = saved?.muted ?? false;
    this.volume = saved?.volume ?? 0.7; // of the sounds
    this.music = saved?.music ?? 0.5;
  }

  /** On the first tap or key, and after the page was away. */
  wake() {
    if (this.muted || !this.Context) return;
    if (!this.ctx) this.build();
    // Not only 'suspended': after a call an iPhone says 'interrupted'.
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  sleep() { this.ctx?.suspend?.().catch(() => {}); }

  build() {
    const ctx = this.ctx = new this.Context();
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const press = ctx.createDynamicsCompressor(); // many sounds at once stay gentle
    this.master.connect(press).connect(ctx.destination);
    this.band = ctx.createGain(); // the music has a way out of its own
    this.band.gain.value = this.music;
    this.band.connect(press);
    this.tune = new Music(ctx, this.band);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.beds = {};
    for (const [name, { type, f, q, sway, depth }] of Object.entries(BEDS)) {
      const source = this.source();
      source.loop = true;
      const filter = Object.assign(ctx.createBiquadFilter(), { type });
      filter.frequency.value = f;
      filter.Q.value = q;
      const swell = ctx.createGain();
      const slow = ctx.createOscillator();
      const by = ctx.createGain();
      slow.frequency.value = sway;
      by.gain.value = depth;
      slow.connect(by).connect(swell.gain);
      const level = ctx.createGain();
      level.gain.value = 0;
      source.connect(filter).connect(swell).connect(level).connect(this.master);
      source.start(0, Math.random());
      slow.start();
      this.beds[name] = level.gain;
    }
  }

  source() {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    return s;
  }

  set({ muted = this.muted, volume = this.volume, music = this.music }) {
    Object.assign(this, { muted, volume, music });
    try { localStorage.setItem(KEY, JSON.stringify({ muted, volume, music })); } catch { /* it lasts until the page closes */ }
    if (muted) this.sleep();
    else this.wake();
    if (this.master) this.master.gain.value = volume;
    if (this.band) this.band.gain.value = music;
  }

  /** Keeps the music going, on the title screen and in every menu as well. */
  sing() {
    if (!this.ctx || this.muted || !this.music || this.ctx.state !== 'running') return;
    this.tune.update({ night: this.game.clock.night > 0.5, title: this.game.onTitle });
  }

  /** Plays one of SOUNDS. at: where in the world, quieter from further away and from its own side. */
  play(name, at = null, loud = 1) {
    const { ctx } = this;
    if (!ctx || this.muted || ctx.state !== 'running' || this.voices >= VOICES || !SOUNDS[name]) return false;
    const { player } = this.game;
    const dx = at ? at.x - player.x : 0;
    const far = at ? Math.hypot(dx, at.y - player.y) : 0;
    const reach = name === 'howl' ? HEAR * 3 : HEAR;
    if (far >= reach) return false;
    const out = ctx.createGain();
    out.gain.value = loud * (1 - far / reach) ** 1.4;
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.7, Math.min(0.7, dx / 420));
      out.connect(pan).connect(this.master);
    } else out.connect(this.master);
    const pitch = 0.92 + Math.random() * 0.16; // never twice the same
    let end = 0;
    let last = null;
    for (const { f, to, q = 1, tone, wave = 'sine', type = 'bandpass', at: late = 0, a = 0.004, d, v } of SOUNDS[name]) {
      const t = ctx.currentTime + late;
      const level = ctx.createGain();
      level.gain.setValueAtTime(0.0001, t);
      level.gain.linearRampToValueAtTime(v, t + a);
      level.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
      const s = tone ? ctx.createOscillator() : this.source();
      const bend = (param, from) => {
        param.setValueAtTime(from * pitch, t);
        if (to) param.exponentialRampToValueAtTime(to * pitch, t + a + d);
      };
      if (tone) {
        s.type = wave;
        bend(s.frequency, tone);
        s.connect(level);
      } else {
        const filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.Q.value = q;
        bend(filter.frequency, f);
        s.connect(filter).connect(level);
      }
      level.connect(out);
      s.start(t, tone ? undefined : Math.random() * 1.5);
      s.stop(t + a + d + 0.05);
      if (late + a + d > end) [end, last] = [late + a + d, s];
    }
    this.voices++;
    this.played++;
    last.onended = () => {
      this.voices--;
      out.disconnect();
    };
    return true;
  }

  /** The step of someone, by what is under the foot. */
  step(body, ground, loud = 1) { this.play(stepOn(ground), body, loud * (0.8 + Math.random() * 0.4)); }

  /** Looks around now and then, and lets the river, the wind, the rain and the fire swell and fade. */
  update(dt) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    if ((this.wait -= dt) > 0) return;
    this.wait = EVERY;
    const { player, world, survival, renderer } = this.game;
    const { gen } = world;
    let fire = Infinity;
    let hot = null;
    for (const o of world.fires) {
      if (o.state !== 'lit' && o.state !== 'blazing') continue;
      const d = Math.hypot(o.x - player.x, o.y - player.y) * (o.state === 'blazing' ? 0.75 : 1);
      if (d < fire) [fire, hot] = [d, o];
    }
    const { ground, inCave } = survival;
    const snow = ground.cold > 0.5 || survival.seasons.frost > 0.35;
    const levels = bedsFor({
      river: gen.riverDistance(player.x, player.y), fire, gust: renderer.nature.gust(player.x, player.y), rain: survival.weather.rain * (1 - ground.hot),
      sand: survival.sandOn(player), snow, cave: inCave, trees: ground.biome === 'forest' || ground.biome === 'woodland',
    });
    for (const [name, v] of Object.entries(levels)) this.beds[name].setTargetAtTime(v, this.ctx.currentTime, 0.35);
    if (hot && fire < 300 && Math.random() < 0.55) this.crackle(hot);
  }

  /** A twig bursts in the flames. */
  crackle(o) {
    SOUNDS.crackle[0].f = 1600 + Math.random() * 3200;
    this.play('crackle', o, 0.4 + Math.random() * 0.6);
  }
}
SOUNDS.crackle = [{ f: 2600, q: 4, a: 0.001, d: 0.025, v: 0.3 }];
