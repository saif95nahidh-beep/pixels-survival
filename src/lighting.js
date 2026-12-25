// Darkness and light. Two small offscreen canvases line up with the world's pixels:
//   shade  filled with the colour of the hour and the weather; lights are cut out of it with
//          'destination-out', and what is left darkens the picture ('multiply')
//   glow   the colour of the lights on black, added on top ('lighter')
// Both are stretched over the screen without smoothing, in squares of `cell` world px. A light is a stamp:
// a pool in LEVELS steps, with the steps dithered into each other as in pixel art. Stamps are kept.
//
// What the hour does to the game (cold, sleep, wolves) follows Clock.night. This file only paints it.
import { createPixelCanvas, rgb } from './palette.js';

/**
 * Kinds of light. glow is the colour added to the scene and warmth how much of it;
 * sway is how far the radius moves with the flame, speed how fast. shape 'door' falls out of a doorway.
 */
export const LIGHTS = {
  lit: { glow: '#ff9a34', warmth: 0.2, sway: 0.03, speed: 8 },
  blazing: { glow: '#ffa040', warmth: 0.26, sway: 0.055, speed: 11 },
  torch: { glow: '#ffb04a', warmth: 0.18, sway: 0.045, speed: 13 },
  kiln: { glow: '#ff8a3a', warmth: 0.2, sway: 0.025, speed: 6 },
  forge: { glow: '#ff6a24', warmth: 0.29, sway: 0.04, speed: 9 },
  lantern: { glow: '#ffd07a', warmth: 0.16, sway: 0.012, speed: 5 },
  window: { glow: '#ffc65c', warmth: 0.16, sway: 0.008, speed: 4 },
  door: { glow: '#ffbe56', warmth: 0.23, sway: 0, speed: 4, shape: 'door' },
  bolt: { glow: '#a9c6ff', warmth: 0.27, sway: 0, speed: 0 },
  daylight: { glow: '#cfe0d0', warmth: 0.1, sway: 0, speed: 0 },
};

/** Detail levels, best first. particles scales how many there are; lights is the most that shine at once. */
export const QUALITY = [
  { name: 'High', cell: 2, particles: 1, lights: 28 },
  { name: 'Medium', cell: 4, particles: 0.6, lights: 16 },
  { name: 'Low', cell: 8, particles: 0.3, lights: 8 },
];
const SLOW_FRAME = 1 / 36; // seconds
const PATIENCE = 3; // seconds of slow frames before detail drops
const LEVELS = 9; // steps from the heart of a light to its edge
const FLAT = 0.86; // pools lie on the ground, so they are a little wider than high
const KEEP = 48; // stamps
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

// --- The colour of the hour ---------------------------------------------------------------------

/** What the light is multiplied by: [hour, r, g, b]. Rose and amber at dawn, amber and plum at dusk, indigo at night. */
const SKY = [
  [0, 56, 70, 128], [4, 56, 70, 128], [5.5, 224, 158, 152], [6.6, 255, 208, 170], [8.2, 255, 255, 255],
  [16, 255, 255, 255], [17.4, 255, 218, 164], [18.5, 236, 154, 128], [19.6, 146, 104, 150], [21, 62, 76, 134], [24, 56, 70, 128],
];
const STORM = [0.5, 0.58, 0.68]; // slate, in a full downpour
const FLASH = [214, 226, 255];

/** The colour of the light at an hour, under rain of 0..1, with a flash of lightning of 0..1. */
export function ambientAt(hour, rain = 0, flash = 0) {
  const h = ((hour % 24) + 24) % 24;
  const i = SKY.findIndex((k) => k[0] > h);
  const [a, b] = [SKY[i - 1], SKY[i]];
  const s = (h - a[0]) / (b[0] - a[0]);
  const t = s * s * (3 - 2 * s);
  const now = [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t);
  const grey = now[0] * 0.3 + now[1] * 0.59 + now[2] * 0.11;
  const deep = rain * (0.45 + 0.55 * Math.min(1, grey / 200)); // a dark night has less to lose
  return now.map((v, k) => {
    const wet = (v + (grey - v) * 0.65 * rain) * (1 - deep * (1 - STORM[k]));
    return Math.round(wet + (FLASH[k] - wet) * flash * 0.85);
  });
}

/** How dark a light is, 0..1: how much there is for fires to do. */
export const darkOf = ([r, g, b]) => Math.max(0, Math.min(1, (252 - (r * 0.3 + g * 0.59 + b * 0.11)) / 165));

/** Size of a flame's light around 1, never the same for two flames. */
export function flicker(kind, time, x, y) {
  const { sway, speed } = LIGHTS[kind];
  const phase = x * 0.37 + y * 0.73;
  return 1 + sway * (Math.sin(time * speed + phase) * 0.6 + Math.sin(time * speed * 2.7 + phase * 1.9) * 0.4);
}

/** Drops the lights whose pool does not reach the view, and of the rest keeps the `most` that count most there. */
export function cullLights(lights, view, most) {
  const [mx, my] = [(view.x0 + view.x1) / 2, (view.y0 + view.y1) / 2];
  const half = Math.max(1, view.x1 - view.x0) / 2;
  const seen = lights.filter((l) => l.radius > 0 && l.strength > 0 && l.x + l.radius > view.x0 && l.x - l.radius < view.x1 && l.y + l.radius > view.y0 && l.y - l.radius < view.y1);
  if (seen.length <= most) return seen;
  for (const l of seen) l.score = (l.strength * l.radius) / (1 + Math.hypot(l.x - mx, l.y - my) / half);
  return seen.sort((a, b) => b.score - a.score).slice(0, most);
}

// --- On the water -------------------------------------------------------------------------------

const spans = { gen: null, at: new Map() };

/** The rows of open water straight below a light, as distances from it: that is where it is mirrored. */
function waterBelow(gen, x, y, reach) {
  if (spans.gen !== gen || spans.at.size > 300) Object.assign(spans, { gen, at: new Map() });
  const key = `${x >> 2},${y >> 2},${reach}`;
  let rows = spans.at.get(key);
  if (!rows) {
    rows = [];
    for (let d = 8; d < reach; d += 2) if (gen.riverDistance(x, y + d) < -3) rows.push(d);
    spans.at.set(key, rows);
  }
  return rows;
}

/**
 * Firelight on the river: a broken strip of warm light below each flame that quivers with the water,
 * and warm sparks on the ripples round about. Drawn on the water, before anything that stands over it.
 */
export function drawReflections(r, gen, chunks, lights, dark, time) {
  const dusk = Math.min(1, dark * 1.5);
  if (dusk < 0.08) return;
  for (const l of lights) {
    if (l.kind === 'daylight' || l.kind === 'door' || gen.isCave(l.y)) continue;
    const reach = Math.round(l.radius * 1.15);
    if (gen.riverDistance(l.x, l.y) > l.radius * 1.2) continue;
    const beat = flicker(l.kind, time, l.x, l.y);
    const [x0, y0] = [Math.round(l.x), Math.round(l.y)];
    for (const d of waterBelow(gen, x0, y0, reach)) {
      const wave = Math.sin(time * 4.2 - d * 0.33) + Math.sin(time * 2.6 + d * 0.19 + l.x);
      if (wave < -1.1) continue; // a trough: nothing comes back from there
      const fall = (1 - d / reach) * l.strength * dusk * beat;
      const w = Math.max(2, Math.round((7 + d * 0.05) * (1 + wave * 0.3) * beat));
      const x = x0 + Math.round(Math.sin(time * 3.1 + d * 0.24) * (1 + d * 0.018));
      r.rect(x - w, y0 + d, w * 2, 1, `rgba(255,112,20,${Math.min(1, 1.1 * fall).toFixed(2)})`);
      if (wave > -0.3) r.rect(x - (w >> 1), y0 + d, w, 1, `rgba(255,206,92,${Math.min(1, 1.6 * fall).toFixed(2)})`);
    }
    for (const c of chunks) {
      for (const p of c.ripples) {
        const far = Math.hypot(p.x - l.x, (p.y - l.y) * 1.2) / l.radius;
        if (far > 1) continue;
        const wave = Math.sin(time * 2.4 + p.phase * 5);
        if (wave > 0.1) r.rect(p.x, p.y + 3, 3 + (p.len >> 1), 1, `rgba(255,176,84,${(0.7 * wave * (1 - far) * dusk).toFixed(2)})`);
      }
    }
  }
}

/** The same on canals and in pits full of water: short, warm dashes. cells: [{x, y, w, h}], the middle and half the size of the water in each. */
export function drawPoolLight(r, cells, lights, dark, time) {
  const dusk = Math.min(1, dark * 1.5);
  if (dusk < 0.08) return;
  for (const c of cells) {
    let best = 0;
    let from = null;
    for (const l of lights) {
      if (l.kind === 'daylight' || l.kind === 'door') continue;
      const s = (1 - Math.hypot(l.x - c.x, (l.y - c.y) * 1.2) / (l.radius * 0.8)) * l.strength;
      if (s > best) [best, from] = [s, l];
    }
    if (best < 0.06) continue;
    const beat = flicker(from.kind, time, from.x, from.y);
    for (let d = -c.h; d <= c.h; d += 2) {
      const wave = Math.sin(time * 3.6 - d * 0.7 + c.x) + Math.sin(time * 2.1 + d * 0.4 + c.y * 0.3);
      if (wave < -0.2) continue;
      const w = Math.max(1, Math.round(c.w * (0.3 + wave * 0.22) * beat));
      const x = Math.round(c.x + Math.max(-c.w * 0.5, Math.min(c.w * 0.5, (from.x - c.x) * 0.12)) + Math.sin(time * 2.7 + d) * 2);
      const a = best * dusk;
      r.rect(x - w, Math.round(c.y + d), w * 2, 1, `rgba(255,122,32,${Math.min(0.8, a * 0.9).toFixed(2)})`);
      if (wave > 0.6) r.rect(x - (w >> 1), Math.round(c.y + d), w, 1, `rgba(255,212,110,${Math.min(0.95, a * 1.3).toFixed(2)})`);
    }
  }
}

// --- The light map ------------------------------------------------------------------------------

/** How much light there is at a share t of the radius, 0..1. */
const fall = (t) => (t >= 1 ? 0 : (1 - t) ** 1.45 * (1 + t * 1.1));

/** The picture of a pool, `size` cells from the middle to the edge, in the colour of its kind: {img, dx, dy} from its light. */
function stampOf(kind, size) {
  const { glow, shape } = LIGHTS[kind];
  const [r, g, b] = rgb(glow);
  const door = shape === 'door';
  const w = door ? Math.ceil(size * 1.5) : size * 2;
  const h = door ? size : Math.ceil(size * FLAT) * 2;
  const img = createPixelCanvas(w, h, (c) => {
    const data = c.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let v;
        if (door) { // widens as it falls out over the ground
          const t = (y + 0.5) / h;
          const side = Math.abs(x + 0.5 - w / 2) / (w * (0.17 + t * 0.33));
          v = side >= 1 ? 0 : (1 - t) ** 0.8 * Math.min(1, (1 - side) * 2.2) * 0.9;
        } else v = fall(Math.hypot(x + 0.5 - size, (y + 0.5 - h / 2) / FLAT) / size);
        const step = Math.floor(v * LEVELS + BAYER[(y & 3) * 4 + (x & 3)]) / LEVELS;
        if (step <= 0) continue;
        const i = (y * w + x) * 4;
        data.data[i] = r;
        data.data[i + 1] = g;
        data.data[i + 2] = b;
        data.data[i + 3] = Math.min(255, Math.round(step * 255));
      }
    }
    c.putImageData(data, 0, 0);
  });
  return { img, dx: -(w >> 1), dy: door ? 0 : -(h >> 1) };
}

export class Lighting {
  constructor() {
    this.shade = createPixelCanvas(1, 1);
    this.glow = createPixelCanvas(1, 1);
    this.stamps = new Map();
    this.gain = 1; // less when the shader adds firelight of its own
    this.level = 0; // index into QUALITY
    this.auto = true;
    this.pace = 1 / 60;
    this.slowFor = 0;
  }

  get quality() {
    return QUALITY[this.level];
  }

  /** level: an index into QUALITY, or null to let the game choose. */
  setQuality(level) {
    this.auto = level === null;
    this.level = level ?? 0;
    this.pace = 1 / 60;
    this.slowFor = 0;
  }

  /** A stamp from before, or a new one. Sizes go in steps, so that a flicker needs only a few. */
  stamp(kind, cells) {
    const step = cells > 60 ? 4 : cells > 24 ? 2 : 1;
    const size = Math.max(2, Math.round(cells / step) * step);
    const key = `${kind}${size}`;
    let s = this.stamps.get(key);
    if (s) this.stamps.delete(key); // to the end: the one longest unused is first
    else s = stampOf(kind, size);
    this.stamps.set(key, s);
    if (this.stamps.size > KEEP) this.stamps.delete(this.stamps.keys().next().value);
    return s;
  }

  /** Steps down while frames keep coming late. It does not step back up, so it never flips to and fro. */
  measure(dt) {
    if (!this.auto || !dt) return;
    this.pace += (dt - this.pace) * 0.05;
    this.slowFor = this.pace > SLOW_FRAME ? this.slowFor + dt : 0;
    if (this.slowFor < PATIENCE || this.level === QUALITY.length - 1) return;
    this.level++;
    this.slowFor = 0;
    this.pace = 1 / 60;
  }

  /**
   * Works out both canvases for this frame.
   * lights: [{x, y, radius, strength, kind}] in world px; ambient [r, g, b]; dark 0..1, see darkOf().
   */
  prepare(camera, lights, { ambient, dark, time }) {
    const size = this.quality.cell;
    const cell = size * camera.scale; // device px
    const x0 = Math.floor(camera.ox / cell);
    const y0 = Math.floor(camera.oy / cell);
    const w = Math.ceil(camera.width / cell) + 2;
    const h = Math.ceil(camera.height / cell) + 2;
    this.area = [Math.round(x0 * cell) - camera.ox, Math.round(y0 * cell) - camera.oy, Math.round(w * cell), Math.round(h * cell)];
    for (const map of [this.shade, this.glow]) {
      if (map.width !== w || map.height !== h) Object.assign(map, { width: w, height: h });
    }
    const shade = this.shade.getContext('2d');
    const glow = this.glow.getContext('2d');
    shade.globalAlpha = 1;
    shade.globalCompositeOperation = 'source-over';
    shade.fillStyle = `rgb(${ambient.join(',')})`;
    shade.fillRect(0, 0, w, h);
    shade.globalCompositeOperation = 'destination-out';
    glow.globalAlpha = 1;
    glow.globalCompositeOperation = 'source-over';
    glow.fillStyle = 'rgb(0,0,0)'; // adds nothing
    glow.fillRect(0, 0, w, h);
    glow.globalCompositeOperation = 'lighten'; // where pools meet the stronger one counts: a crowd with torches does not burn the picture out

    const depth = Math.min(1, dark * 1.45);
    for (const l of lights) {
      const beat = flicker(l.kind, time, l.x, l.y);
      const { img, dx, dy } = this.stamp(l.kind, (l.radius / size) * beat);
      const x = Math.round(l.x / size) - x0 + dx;
      const y = Math.round(l.y / size) - y0 + dy;
      if (x > w || y > h || x + img.width < 0 || y + img.height < 0) continue;
      const power = Math.min(1, l.strength * (1 + (beat - 1) * 1.6)); // its brightness stirs as well
      shade.globalAlpha = power * depth * 0.9; // a little of the night stays
      shade.drawImage(img, x, y);
      glow.globalAlpha = Math.min(1, power * LIGHTS[l.kind].warmth * this.gain * Math.min(1, dark * 1.15));
      glow.drawImage(img, x, y);
    }
  }

  drawShade(ctx) {
    this.lay(ctx, this.shade, 'multiply');
  }

  drawGlow(ctx) {
    this.lay(ctx, this.glow, 'lighter');
  }

  lay(ctx, map, blend) {
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = blend;
    ctx.drawImage(map, ...this.area);
    ctx.globalCompositeOperation = 'source-over';
  }
}
