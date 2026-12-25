// Rain. Like the land, it depends only on the seed and the time, so nothing is saved.
import { hash2 } from './noise.js';

const SLOT = 3; // hours
const CHANCE = 0.24;
const FADE = 0.4; // hours to start or stop
const SAND_CHANCE = 0.2; // of a slot with a sandstorm in the desert
export const HEAVY = 0.82; // rain this strong puts out a fire without a roof, and so does as much flying sand
const STRIKES = { every: 9, chance: 0.55, clap: 0.7 }; // seconds; how likely in each; until the thunder
const DRY_START = 8; // the first slots of a new game: until the morning of day 2

/** How bright the sky is t seconds after a bolt: a blink, a second one, and it fades. Never more than two, for the eyes. */
export function flashAt(t, calm = false) {
  if (t < 0 || t > 0.75) return 0;
  if (calm) return 0.3 * (1 - t / 0.75);
  return t < 0.08 ? 1 : t < 0.15 ? 0.3 : t < 0.22 ? 0.8 : 0.6 * (1 - (t - 0.22) / 0.53);
}

export class Weather {
  constructor(seed = 0) {
    this.seed = seed;
    this.forced = null; // the QA Sandbox can fix it at 0 or 1
    this.forcedSand = null;
    this.rain = 0;
    this.sand = 0; // how strong the storm over the deserts is
    this.time = 0;
    this.flash = 0; // of lightning, 0..1
    this.bolt = null; // {t, seed} while one is in the sky
    this.struck = -1; // when the QA Sandbox let one strike
    this.calm = false; // less motion was asked for: the sky lights up once, softly
  }

  wet(slot) {
    return slot >= DRY_START && hash2(this.seed + 77, slot, 5) < CHANCE;
  }

  /** Rain strength, 0..1, at an hour counted from midnight of day 1. */
  rainAt(hours) {
    const slot = Math.floor(hours / SLOT);
    if (!this.wet(slot)) return 0;
    const into = hours - slot * SLOT;
    const start = this.wet(slot - 1) ? 1 : into / FADE;
    const end = this.wet(slot + 1) ? 1 : (SLOT - into) / FADE;
    return Math.min(1, start, end) * (0.6 + 0.4 * hash2(this.seed + 78, Math.floor(slot / 2), 6));
  }

  /** Strength of the sandstorm, 0..1. It blows where the land is hot, by a clock of its own. */
  sandAt(hours) {
    const slot = Math.floor(hours / SLOT);
    const blows = (s) => s >= 3 && hash2(this.seed + 79, s, 8) < SAND_CHANCE;
    if (!blows(slot)) return 0;
    const into = hours - slot * SLOT;
    return Math.min(1, blows(slot - 1) ? 1 : into / FADE, blows(slot + 1) ? 1 : (SLOT - into) / FADE);
  }

  update(dt, clock) {
    this.time += dt;
    const hours = (clock.day - 1) * 24 + clock.hour;
    const target = this.forced ?? this.rainAt(hours);
    const sand = this.forcedSand ?? this.sandAt(hours);
    this.sand += Math.max(-dt * 0.5, Math.min(dt * 0.5, sand - this.sand));
    this.rain += Math.max(-dt, Math.min(dt, target - this.rain)); // never jumps, even when time does
    this.storm(dt);
  }

  /** Lets lightning strike now. */
  strike() { this.struck = this.time; }

  /** When the last bolt struck, in seconds of `time`, or -1. Only a downpour has any. */
  lastBolt() {
    if (this.struck >= 0 && this.time - this.struck < 4) return this.struck;
    if (this.rain < HEAVY) return -1;
    const k = Math.floor(this.time / STRIKES.every);
    const at = (k + 0.1 + hash2(this.seed + 80, k, 9) * 0.6) * STRIKES.every;
    return hash2(this.seed + 81, k, 9) < STRIKES.chance && this.time >= at ? at : -1;
  }

  storm(dt) {
    const at = this.lastBolt();
    const t = this.time - at;
    this.thunder = at >= 0 && t >= STRIKES.clap && t - dt < STRIKES.clap; // for one frame
    this.flash = at >= 0 ? flashAt(t, this.calm) : 0;
    this.bolt = this.flash > 0 && t < 0.3 && !this.calm ? { t, seed: Math.round(at * 10) } : null;
  }

  /** Slanted streaks and small splashes, over everything. */
  draw(r, view, gen, { frost = 0, hot = 0 } = {}) {
    if (this.sand > 0.02 && gen?.climates) this.drawSand(r, view, gen, hot);
    if (this.rain < 0.02) return;
    const w = view.x1 - view.x0;
    const h = view.y1 - view.y0;
    const n = Math.round((w * h) / 5200 * this.rain);
    for (let i = 0; i < n; i++) {
      const cycle = this.time * (1.5 + hash2(1, i, 0) * 0.5) + hash2(2, i, 0);
      const k = Math.floor(cycle);
      const t = cycle - k;
      const x = Math.round(view.x0 + hash2(3, i, k) * (w + 60));
      const y = Math.round(view.y0 + hash2(4, i, k) * h);
      const land = gen?.climates ? gen.climate(x, y) : null;
      if (land && land.hot + land.cold > 0.5) continue; // no rain falls on sand, and over snow it is snow: see drawAir()
      if (frost > 0.35) { // it snows instead
        const size = i % 5 === 0 ? 3 : 2;
        r.rect(x + Math.round(Math.sin(cycle * 5 + i) * 10 + t * 40), y - 60 + Math.round(t * 80), size, size, `rgba(${i % 3 ? '255,255,255' : '196,214,236'},${Math.min(0.95, t * 5, (1 - t) * 5).toFixed(2)})`);
        continue;
      }
      if (t < 0.8) {
        const drop = Math.round((0.8 - t) * 420);
        const dx = x - Math.round(drop * 0.18);
        r.rect(dx + 1, y - drop - 12, 1, 6, 'rgba(176,204,220,0.55)');
        r.rect(dx, y - drop - 6, 1, 6, 'rgba(176,204,220,0.55)');
      } else {
        const s = 1 + Math.round((t - 0.8) * 15);
        r.rect(x - s, y, 1, 1, 'rgba(190,216,228,0.5)');
        r.rect(x + s, y, 1, 1, 'rgba(190,216,228,0.5)');
      }
    }
  }

  /** Where the bolt comes down, in world px. It stays there while it lasts. */
  boltSpot(view) {
    const { bolt } = this;
    if (!bolt.at) bolt.at = this.spot?.seed === bolt.seed ? this.spot : { seed: bolt.seed, x: Math.round(view.x0 + (view.x1 - view.x0) * (0.15 + hash2(82, bolt.seed, 1) * 0.7)), y: Math.round(view.y0 + (view.y1 - view.y0) * (0.3 + hash2(82, bolt.seed, 2) * 0.35)) };
    this.spot = bolt.at;
    return bolt.at;
  }

  /** A crooked line of light from the top of the view to the ground, with two arms. */
  drawBolt(r, view) {
    if (!this.bolt || (this.bolt.t > 0.08 && this.bolt.t < 0.15)) return;
    const { x: x1, y: y1, seed } = this.boltSpot(view);
    const line = (x0, y0, x2, y2, n, wide) => {
      let x = x0;
      const step = (y2 - y0) / n;
      for (let i = 0; i < n; i++) {
        const to = i === n - 1 ? x2 : x0 + ((x2 - x0) * (i + 1)) / n + (hash2(83, seed + i, n) - 0.5) * 44;
        for (let k = 0; k < step; k += 2) {
          const at = Math.round(x + ((to - x) * k) / step);
          const y = Math.round(y0 + i * step + k);
          r.rect(at - wide - 2, y, wide * 2 + 4, 2, 'rgba(120,164,255,0.35)');
          r.rect(at - wide, y, wide * 2, 2, wide > 1 ? '#f4f9ff' : '#cfe0ff');
        }
        x = to;
        if (wide > 1 && (i === 2 || i === 4)) line(x, y0 + (i + 1) * step, x + (i === 2 ? -1 : 1) * (50 + hash2(84, seed, i) * 50), y0 + (i + 1) * step + 70, 4, 1);
      }
    };
    line(x1 + (hash2(85, seed, 1) - 0.5) * 160, view.y0 - 10, x1, y1, 8, 3);
  }

  /** Long streaks of sand that race over the ground, in air that has gone brown. hot: of the land the player is in. */
  drawSand(r, view, gen, hot) {
    const [w, h] = [view.x1 - view.x0, view.y1 - view.y0];
    const thick = this.sand * Math.max(0, Math.min(1, (hot - 0.25) * 2));
    if (thick > 0.02) r.rect(view.x0, view.y0, w, h, `rgba(196,138,74,${(0.4 * thick * (0.88 + 0.12 * Math.sin(this.time * 1.3))).toFixed(3)})`);
    const n = Math.round((w * h) / 4200 * this.sand);
    for (let i = 0; i < n; i++) {
      const cycle = this.time * (1.1 + hash2(11, i, 0) * 0.8) + hash2(12, i, 0);
      const k = Math.floor(cycle);
      const t = cycle - k;
      const x = Math.round(view.x0 - 160 + hash2(13, i, k) * (w + 160) + t * 330);
      const y = Math.round(view.y0 + hash2(14, i, k) * h + Math.sin(cycle * 7) * 5);
      if (gen.climate(x, y).hot < 0.4) continue;
      r.rect(x, y, 14 + (i % 4) * 9, 1 + (i % 5 === 0 ? 1 : 0), `rgba(${i % 3 ? '247,220,164' : '168,112,58'},${(0.8 * Math.sin(t * Math.PI) * this.sand).toFixed(2)})`);
    }
  }
}
