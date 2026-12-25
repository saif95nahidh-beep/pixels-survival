// Art. Trees, rocks, plants, the mushroom, the twig and the campfire are drawn here,
// pixel by pixel, once at start-up. Everything then sits in one offscreen canvas,
// together with the survivor items and HUD icons cut from the Stone Age asset sheet
// (assets/atlas.png), so drawing a frame never switches between images.
//
// To add a prop: write a function that returns a Pix, and add a row to PROPS.
// To add a sheet: a row in SHEETS with its atlas (name: [x, y, w, h]) or a grid, then addSheet().
// To draw something by name use framesOf(art, name): it never comes back empty.
import { ATLAS } from './atlasData.js';
import { ERAS_ATLAS } from './erasAtlas.js';
import { LANDMARKS_ATLAS } from './landmarksAtlas.js';
import { ICON_ATLAS } from './iconAtlas.js';
import { FARM_ATLAS } from './farmAtlas.js';
import { HOMESTEAD_ATLAS } from './homesteadAtlas.js';
import { ANIMAL_ART } from './animalArt.js';
import { makeRng, hash2 } from './noise.js';
import { PACKS_ATLAS } from './packsAtlas.js';
import { OUTLINE, RAMP, TONES, createPixelCanvas } from './palette.js';

export const makeCanvas = (w, h) => createPixelCanvas(w, h);

/** A small pixel buffer with the few operations the art needs. */
class Pix {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  set(x, y, c) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    [this.data[i], this.data[i + 1], this.data[i + 2]] = c;
    this.data[i + 3] = 255;
  }

  has(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[(y * this.w + x) * 4 + 3] > 0;
  }

  /** A tapering stroke, lit from the left. */
  stroke(x0, y0, x1, y1, w0, w1, ramp, seed = 1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const r = (w0 + (w1 - w0) * t) / 2;
      for (let d = -r; d <= r; d++) {
        const streak = hash2(seed, Math.round(d * 1.3), Math.round(y / 7));
        const v = 0.62 - (d / (r + 0.01)) * 0.34 + (streak - 0.5) * 0.4;
        this.set(Math.round(x + d), Math.round(y), pick(ramp, v));
      }
    }
  }

  outline(c = OUTLINE) {
    const edge = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!this.has(x, y) && (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1))) edge.push(x, y);
      }
    }
    for (let i = 0; i < edge.length; i += 2) this.set(edge[i], edge[i + 1], c);
    return this;
  }

  /** Copies another buffer on top of this one. */
  stamp(other) {
    for (let i = 0; i < other.data.length; i += 4) {
      if (other.data[i + 3]) this.data.set(other.data.subarray(i, i + 4), i);
    }
    return this;
  }
}

/** The colour for brightness v (0..1). Three-step TONES keep a broad middle. */
function pick(ramp, v) {
  if (ramp.length === 3) return ramp[v < 0.38 ? 0 : v < 0.68 ? 1 : 2];
  return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v * ramp.length)))];
}

/** One round clump of leaves. Many of these, back to front, make a canopy. */
function leafClump(p, cx, cy, r, ramp, seed, shade) {
  for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) {
    for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
      const dx = (x - cx) / r;
      const dy = (y - cy) / (r * 0.86);
      const row = y >> 1;
      const leaf = hash2(seed, (x + (row & 1) * 2) >> 2, row); // brick-like leaf pattern
      const d = dx * dx + dy * dy + (leaf - 0.5) * 0.62;
      if (d > 1) continue;
      const nz = Math.sqrt(Math.max(0, 1 - d));
      let v = 0.36 - dx * 0.22 - dy * 0.36 + nz * 0.1 + shade + (leaf - 0.5) * 0.4;
      if (d > 0.82 && dy > -0.1) v -= 0.18;
      p.set(x, y, pick(ramp, v));
    }
  }
}

function canopy(p, rng, cx, cy, rx, ry, count, rMin, rMax, ramp, seed) {
  const clumps = [];
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng());
    clumps.push([cx + Math.cos(a) * d * (rx - rMin), cy + Math.sin(a) * d * (ry - rMin), rMin + rng() * (rMax - rMin)]);
  }
  clumps.sort((a, b) => b[1] + b[2] * 0.4 - (a[1] + a[2] * 0.4)); // low ones first: upper clumps catch the light in front
  clumps.forEach(([x, y, r], i) => leafClump(p, x, y, r, ramp, seed + i * 31, 0.1 + ((cy - y) / ry) * 0.2 - ((x - cx) / rx) * 0.07));
}

function trunk(p, x, top, base, w, rng, seed) {
  for (let y = top; y <= base; y++) {
    const t = (y - top) / (base - top);
    const flare = Math.max(0, t - 0.78) / 0.22;
    const half = w / 2 + t * 2 + flare * flare * w * 0.42;
    for (let d = -Math.round(half); d <= half; d++) {
      const s = hash2(seed, Math.round(d * 0.7), Math.floor(y / 11 + hash2(seed, Math.round(d * 0.7), 5) * 4));
      p.set(x + d, y, pick(TONES.wood, 0.52 - (d / half) * 0.3 + (s - 0.5) * 0.5 - (1 - t) * 0.12));
    }
  }
  for (const side of [-1, 1]) { // roots
    p.stroke(x + side * w * 0.45, base - 7, x + side * (w * 0.95 + rng() * 6), base + 2 - rng() * 3, 6, 2, TONES.wood, seed);
  }
  p.stroke(x - 1, base - 6, x + 3 - rng() * 6, base + 4, 7, 2, TONES.wood, seed + 1);
}

function oak(seed) {
  const rng = makeRng(seed);
  const p = new Pix(196, 226);
  const x = 98;
  const base = 218;
  trunk(p, x, 118, base, 21, rng, seed);
  p.stroke(x - 4, 150, x - 44, 112, 9, 5, TONES.wood, seed + 2);
  p.stroke(x + 4, 142, x + 46, 106, 9, 5, TONES.wood, seed + 3);
  p.stroke(x + 2, 128, x + 14, 96, 9, 5, TONES.wood, seed + 4);
  const ramp = seed % 2 ? TONES.leaf : TONES.leafDark;
  canopy(p, rng, x, 76, 92, 71, 105, 11, 21, ramp, seed);
  return p.outline();
}

function pine(seed) {
  const rng = makeRng(seed);
  const W = 136;
  const p = new Pix(W, 238);
  const x = W / 2;
  const base = 230;
  trunk(p, x, 130, base, 14, rng, seed);
  const tiers = 9;
  for (let i = tiers - 1; i >= 0; i--) {
    const t = i / (tiers - 1);
    const top = 4 + t * 134 - 6 * t * t;
    const height = 30 + t * 34;
    const half = 11 + t * 48 + (rng() - 0.5) * 5;
    const skew = (rng() - 0.5) * 6;
    const saw = 7 + Math.round(t * 5);
    for (let dx = -Math.ceil(half); dx <= half; dx++) {
      const u = Math.abs(dx) / half;
      const phase = (((dx + 200 + i * 3) % saw) / saw);
      const tooth = (phase < 0.5 ? phase : 1 - phase) * 2;
      const upper = top + height * Math.pow(u, 1.25) * 0.86;
      const lower = top + height * (0.78 + 0.22 * u) + tooth * (6 + t * 4) - (1 - u) * 3;
      for (let y = Math.round(upper); y <= lower; y++) {
        const v = (y - upper) / (lower - upper + 1);
        // needles hang down and outwards from the stem
        const needle = hash2(seed + i, Math.round(dx * 0.8 - Math.sign(dx) * (y - top) * 0.45), y >> 2);
        let s = 0.5 - (dx / half) * 0.16 + (needle - 0.5) * 0.44 - (0.5 - v) * 0.1;
        if (v < 0.3 && i > 0) s -= 0.26; // shadow under the bough above
        if (v > 0.86) s -= 0.1;
        if (v > 0.5 && v < 0.82 && needle > 0.72) s += 0.2;
        p.set(x + dx + skew * v, y, pick(TONES.pine, s));
      }
    }
  }
  p.stroke(x, 0, x, 10, 2, 3, TONES.pine, seed);
  return p.outline();
}

/** A faceted rock: each facet takes one tone from the way it faces. */
function rock(p, cx, cy, rx, ry, seed, facets = 9) {
  const rng = makeRng(seed);
  const seeds = [];
  for (let i = 0; i < facets; i++) {
    const a = (i / facets) * Math.PI * 2 + rng();
    const d = i === 0 ? 0 : 0.35 + rng() * 0.5;
    seeds.push([Math.cos(a) * d, Math.sin(a) * d]);
  }
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const a = Math.atan2(dy, dx);
      const edge = 1 - 0.09 * Math.sin(a * 3 + seed) - 0.05 * Math.sin(a * 7 + seed * 2);
      const flat = dy > 0 ? Math.pow(Math.abs(dx), 2.6) + Math.pow(dy, 2.6) : dx * dx + dy * dy;
      if (flat > edge) continue;
      let d1 = 9;
      let d2 = 9;
      let best = seeds[0];
      for (const s of seeds) {
        const d = (dx - s[0]) ** 2 + (dy - s[1]) ** 2;
        if (d < d1) { d2 = d1; d1 = d; best = s; } else if (d < d2) d2 = d;
      }
      let v = 0.52 - best[0] * 0.3 - best[1] * 0.5 + (hash2(seed, x >> 1, y >> 1) - 0.5) * 0.12;
      if (Math.sqrt(d2) - Math.sqrt(d1) < 0.05) v -= 0.16;
      p.set(x, y, pick(TONES.stone, v));
    }
  }
}

function boulder(seed) {
  const p = new Pix(84, 60);
  if (seed % 2) {
    rock(p, 36, 32, 31, 25, seed);
    rock(p, 65, 44, 14, 12, seed + 5, 6);
  } else {
    rock(p, 48, 30, 32, 27, seed);
    rock(p, 17, 45, 14, 11, seed + 5, 6);
  }
  return p.outline();
}

function steppingstone(seed) {
  const p = new Pix(50, 26);
  rock(p, 25, 13, 19 + (seed % 3) * 2, 9, seed, 6);
  return p.outline(RAMP.water[0]);
}

/** A boulder that stands in the river: dry above, dark and wet towards the waterline. */
function riverrock(seed) {
  const p = new Pix(58, 40);
  const big = 15 + (seed % 3) * 3;
  rock(p, 28, 21, big, 12 + (seed % 2) * 2, seed + 30, 6);
  if (seed % 2) rock(p, 28 + big, 29, 8, 5, seed + 31, 4);
  p.outline(RAMP.water[0]);
  for (let y = 25; y < 40; y++) {
    for (let x = 0; x < 58; x++) {
      if (!p.has(x, y)) continue;
      const i = (y * 58 + x) * 4;
      const wet = Math.min(0.8, (y - 24) * 0.075);
      p.set(x, y, [0, 1, 2].map((k) => p.data[i + k] * (1 - wet) + RAMP.water[1][k] * wet));
    }
  }
  return p;
}

/** Leaves of a water lily, with a notch each, and a flower on some. */
function lilypad(seed) {
  const p = new Pix(44, 24);
  const rng = makeRng(seed + 90);
  const leaves = [[15, 13, 10], [32, 8, 6], [33, 18, 7]].slice(0, 1 + (seed % 3));
  for (const [cx, cy, r] of leaves) {
    const notch = rng() * 6.28;
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y * 1.9) / r;
        const a = Math.abs(((Math.atan2(y * 1.9, x) - notch + 9.42) % 6.283) - 3.1416);
        if (d > 1 || (a > 2.85 && d > 0.2)) continue;
        p.set(cx + x, cy + y, d > 0.8 && y > 0 ? RAMP.bush[2] : Math.floor(a * 3.2) % 3 === 0 ? RAMP.bush[4] : y < 0 ? RAMP.bush[6] : RAMP.bush[5]);
      }
    }
  }
  p.outline(RAMP.water[0]);
  if (seed % 3 === 1) for (const [x, y, c] of [[-2, 0, 0], [2, 0, 0], [0, -2, 1], [-1, -1, 1], [1, -1, 1], [0, 0, 2], [0, -1, 2], [-1, 0, 1], [1, 0, 1]]) p.set(15 + x, 11 + y, [[226, 150, 176], [246, 214, 222], [250, 224, 130]][c]);
  return p;
}

function bush(seed, berries) {
  const rng = makeRng(seed);
  const p = new Pix(76, 60);
  canopy(p, rng, 38, 32, 34, 25, 20, 9, 13, TONES.bush, seed);
  p.outline();
  if (berries) {
    for (let i = 0; i < 11; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * 0.82;
      const x = Math.round(38 + Math.cos(a) * d * 28);
      const y = Math.round(33 + Math.sin(a) * d * 20);
      for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) if (Math.abs(b) + Math.abs(c) < 4) p.set(x + c, y + b, Math.abs(b) + Math.abs(c) === 3 ? TONES.berry[0] : TONES.berry[1]);
      p.set(x - 1, y - 1, TONES.berry[2]);
    }
  }
  return p;
}

function fern(seed) {
  const rng = makeRng(seed);
  const p = new Pix(76, 56);
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI * (0.06 + 0.88 * (i / (fronds - 1))) + (rng() - 0.5) * 0.2;
    const len = 28 + rng() * 8;
    for (let t = 0.08; t < 1; t += 0.03) {
      const x = 38 + Math.cos(a) * len * t * 1.05;
      const y = 50 + Math.sin(a) * len * t * 1.1 + t * t * 15;
      p.set(x, y, RAMP.reed[1]);
      if (Math.round(t / 0.03) % 3) continue;
      const leaf = Math.sin(t * Math.PI * 0.95) * 8 + 1;
      for (const side of [-1, 1]) {
        for (let k = 0; k < leaf; k++) {
          const lx = x + Math.cos(a + side * 1.05) * k;
          const ly = y + Math.sin(a + side * 1.05) * k + 1;
          const c = pick(RAMP.bush, 0.56 + (side < 0 ? 0.22 : 0) + (k / leaf) * 0.16 - (i % 2) * 0.1);
          p.set(lx, ly, c);
          p.set(lx, ly + 1, RAMP.bush[3]);
        }
      }
    }
  }
  return p.outline(RAMP.bush[0]);
}

function blades(p, rng, x, base, n, spread, hMin, hMax, ramp) {
  for (let i = 0; i < n; i++) {
    const h = hMin + rng() * (hMax - hMin);
    const from = x + (rng() - 0.5) * spread * 0.6;
    const lean = (rng() - 0.5) * spread;
    const tone = 0.3 + rng() * 0.55;
    for (let t = 0; t <= 1; t += 1 / (h * 1.3)) {
      const bx = from + lean * t * t;
      p.set(bx, base - h * t, pick(ramp, tone + t * 0.2));
      if (t < 0.5) p.set(bx + 1, base - h * t, pick(ramp, tone - 0.22));
    }
  }
}

/** Blades in three rows, dark ones behind and bright ones in front, over a dark root. */
function clump(p, rng, x, base, n, spread, hMin, hMax, ramp) {
  for (let i = 0; i < n; i++) {
    const row = i < n * 0.4 ? 0 : i < n * 0.75 ? 1 : 2;
    const h = (hMin + rng() * (hMax - hMin)) * (1.08 - row * 0.2);
    const from = x + (rng() - 0.5) * spread * 0.62;
    const lean = (from - x) * 0.7 + (rng() - 0.5) * spread * 0.45;
    const foot = base - 2 + row;
    for (let s = 0; s <= h; s += 0.6) {
      const t = s / h;
      const bx = Math.round(from + lean * t * t);
      const v = 0.08 + row * 0.17 + t * 0.5;
      p.set(bx, foot - s, pick(ramp, v + (t > 0.86 ? 0.2 : 0)));
      if (t < 0.55) p.set(bx + 1, foot - s, pick(ramp, v - 0.17));
    }
  }
  for (let d = -spread * 0.34; d <= spread * 0.34; d++) if (rng() < 0.8) p.set(x + d, base, ramp[0]);
}

/** A little tuft; some with seed heads, some with a flower. */
function tuft(seed) {
  const rng = makeRng(seed + 90);
  const p = new Pix(24, 18);
  const ramp = seed % 8 === 5 ? RAMP.dry : RAMP.bush.slice(1);
  clump(p, rng, 12, 16, 8 + (seed % 3) * 2, 15, 6, 13, ramp);
  if (seed % 4 === 2) {
    const petal = [[238, 232, 214], [236, 200, 92]][(seed >> 2) % 2];
    for (const [x, y] of [[8, 5], [15, 7]]) {
      for (let k = 1; k < 6; k++) p.set(x, y + k, RAMP.bush[3]);
      for (const [a, b] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) p.set(x + a, y + b, petal);
      p.set(x, y, [186, 120, 40]);
    }
  }
  return p;
}

function tallgrass(seed) {
  const rng = makeRng(seed);
  const p = new Pix(52, 36);
  const dry = seed % 4 === 3;
  clump(p, rng, 26, 34, 34, 36, 13, 31, dry ? RAMP.dry : RAMP.bush.slice(1));
  for (let i = 0; i < (dry ? 5 : 3); i++) { // stalks with ripe ears
    const [x, top] = [Math.round(14 + rng() * 24), Math.round(2 + rng() * 8)];
    for (let y = top; y < 26; y++) p.set(x, y, pick(RAMP.dry, 0.45));
    for (let y = top; y < top + 7; y++) for (const a of [0, y % 2 ? 1 : -1]) p.set(x + a, y, pick(RAMP.dry, 0.95 - (y - top) * 0.06));
  }
  return p;
}

function reeds(seed) {
  const rng = makeRng(seed);
  const p = new Pix(58, 84);
  blades(p, rng, 29, 80, 15, 30, 30, 62, RAMP.reed);
  for (let i = 0; i < 3 + (seed % 2); i++) {
    const x = 16 + i * 8 + rng() * 5;
    const top = 8 + rng() * 22;
    p.stroke(x, 80, x + 1, top, 2, 2, RAMP.reed, seed);
    p.stroke(x + 1, top + 13, x + 1, top, 5, 4, RAMP.bark, seed + i);
  }
  return p.outline(RAMP.reed[0]);
}

function flower(seed) {
  const rng = makeRng(seed);
  const p = new Pix(48, 28);
  blades(p, rng, 24, 26, 9, 30, 5, 13, RAMP.bush.slice(2));
  const petal = [[226, 196, 82], [232, 226, 204], [196, 98, 86], [152, 116, 178]][seed % 4];
  for (let i = 0; i < 6; i++) {
    const x = 5 + rng() * 38;
    const y = 5 + rng() * 14;
    for (let k = 0; k < 5; k++) p.set(x, y + 2 + k, RAMP.bush[2]);
    for (const [a, b] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) p.set(x + a, y + b, petal);
    p.set(x, y, [150, 96, 40]);
  }
  return p;
}

function log(seed) {
  const p = new Pix(112, 52);
  const rng = makeRng(seed);
  for (let x = 12; x < 98; x++) {
    const mid = 36 - (x - 12) * 0.17;
    for (let d = -12; d <= 12; d++) {
      const s = hash2(seed, (x >> 3) + Math.round(d), Math.round(d * 0.8));
      p.set(x, mid + d, pick(RAMP.bark, 0.55 - (d / 12) * 0.36 + (s - 0.5) * 0.36));
    }
  }
  for (let y = -12; y <= 12; y++) {
    for (let x = -7; x <= 7; x++) {
      const d = Math.hypot(x / 7, y / 12);
      if (d <= 1) p.set(12 + x, 36 + y, d > 0.84 ? RAMP.bark[1] : pick([[92, 62, 36], [150, 108, 66], [186, 144, 94]], (Math.sin(d * 13) + 1) / 2));
    }
  }
  p.stroke(62, 18, 72, 3, 7, 4, RAMP.bark, seed);
  for (let i = 0; i < 5; i++) leafClump(p, 34 + rng() * 52, 19 + rng() * 5, 5 + rng() * 3, RAMP.bush, seed + i, 0.05); // moss
  return p.outline();
}

function mushroomCap(p, cx, cy, rx, ry) {
  const stem = Math.max(2, Math.round(rx * 0.32));
  for (let y = 0; y <= ry * 1.5; y++) {
    for (let d = -stem; d <= stem; d++) {
      const foot = y > ry * 1.2 && Math.abs(d) === stem;
      if (!foot) p.set(cx + d, cy + 1 + y, pick(TONES.stem, y < 2 ? 0 : 0.62 - (d / stem) * 0.34));
    }
  }
  for (let y = -ry; y <= 2; y++) {
    const half = y > 0 ? rx - y * 2 : Math.sqrt(1 - (y / (ry + 0.6)) ** 2) * rx;
    for (let x = -Math.round(half); x <= half; x++) {
      const gills = y > 0;
      const v = 0.42 - (x / rx) * 0.3 - (y / ry) * 0.34;
      p.set(cx + x, cy + y, gills ? TONES.stem[(x & 1) || x > rx * 0.3 ? 0 : 1] : pick(TONES.cap, v));
    }
  }
}

function mushroom() {
  const p = new Pix(32, 29);
  mushroomCap(p, 12, 12, 10, 9);
  const small = new Pix(32, 29);
  mushroomCap(small, 24, 19, 6, 5);
  for (const [x, y] of [[8, 6], [13, 9], [15, 5]]) p.set(x, y, TONES.stem[2]);
  return p.outline().stamp(small.outline());
}

function twig(seed) {
  const p = new Pix(34, 30);
  p.stroke(17, 15, 14, 4, 3, 2, TONES.twig, seed);
  p.stroke(20, 13, 31, 14, 3, 1, TONES.twig, seed + 1);
  p.stroke(26, 8, 24, 2, 2, 1, TONES.twig, seed + 2);
  p.stroke(3, 27, 31, 4, 5, 2, TONES.twig, seed + 3);
  p.set(2, 26, TONES.twig[2]);
  return p.outline();
}

const FIRE = { w: 62, h: 66, x: 31, y: 51 }; // x, y: the middle of the ring

/** The stones of a campfire ring; back or front half, so logs and flames fit between. */
function ringStones(front) {
  const p = new Pix(FIRE.w, FIRE.h);
  const count = 11;
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI * 2;
    const y = Math.sin(a);
    if (y > 0.05 !== front) continue;
    const one = new Pix(FIRE.w, FIRE.h);
    rock(one, Math.round(FIRE.x + Math.cos(a) * 23), Math.round(FIRE.y + y * 9), front ? 6.4 : 5.2, front ? 5 : 4, i + 3, 4);
    p.stamp(one.outline());
  }
  return p;
}

function campfireRing() {
  const p = ringStones(false);
  const logs = new Pix(FIRE.w, FIRE.h);
  for (const [x0, y0, x1, y1] of [[14, 47, 36, 54], [48, 47, 26, 54], [21, 58, 32, 44], [41, 58, 30, 44]]) logs.stroke(x0, y0, x1, y1, 5, 4, TONES.wood, x0);
  return p.stamp(logs.outline()).stamp(ringStones(true));
}

function flames(frame) {
  const p = new Pix(FIRE.w, FIRE.h);
  const sway = Math.sin((frame / 4) * Math.PI * 2);
  const lift = Math.cos((frame / 4) * Math.PI * 2);
  // tongues: x of the root, height, half width, lean
  const tongues = [
    [FIRE.x, 40 + lift * 3, 12, sway * 2.5],
    [FIRE.x - 8, 25 - lift * 4, 7, -2 + sway * 1.5],
    [FIRE.x + 8, 28 + sway * 4, 7, 2 + lift * 1.5],
  ];
  const base = FIRE.y + 3;
  for (let y = 4; y <= base; y++) {
    for (let x = 0; x < FIRE.w; x++) {
      let heat = 0;
      for (const [root, height, half, lean] of tongues) {
        const t = (base - y) / height;
        if (t > 1) continue;
        const mid = root + lean * t * t + Math.sin(t * 7 + frame * 1.57) * 1.6 * t;
        const width = half * Math.pow(1 - t, 0.75) * (0.6 + Math.sin(Math.min(1, t * 2.6) * Math.PI) * 0.4);
        const inside = 1 - Math.abs(x - mid) / (width + 0.3);
        if (inside > 0) heat = Math.max(heat, inside * (1.15 - t * 0.75));
      }
      if (heat > 0) p.set(x, y, TONES.fire[heat > 0.62 ? 2 : heat > 0.3 ? 1 : 0]);
    }
  }
  for (let k = 0; k < 2; k++) { // sparks
    const x = FIRE.x - 6 + k * 13 + Math.round(sway * 2);
    const y = 5 + ((k * 7 + (3 - frame) * 3) % 12);
    p.set(x, y, TONES.fire[1]);
    p.set(x, y + 1, TONES.fire[0]);
  }
  return p;
}

function campfire(seed) {
  return campfireRing().stamp(flames(seed % 4)).stamp(ringStones(true));
}

/** name: [draw(seed) -> Pix, variants or frames, how far the base sits above the bottom edge] */
const PROPS = {
  oak: [oak, 4, 8],
  pine: [pine, 4, 8],
  boulder: [boulder, 4, 4],
  steppingstone: [steppingstone, 3, 13],
  riverrock: [riverrock, 6, 9],
  lilypad: [lilypad, 6, 12],
  bush: [(s) => bush(s, false), 3, 4],
  berrybush: [(s) => bush(s, true), 2, 4],
  fern: [fern, 3, 5],
  tallgrass: [tallgrass, 4, 2],
  tuft: [tuft, 8, 2],
  reeds: [reeds, 3, 4],
  flower: [flower, 4, 3],
  log: [log, 2, 6],
  mushroom_ground: [mushroom, 1, 3],
  twig_ground: [twig, 1, 3],
  campfire: [campfire, 4, 15],
  campfire_ring: [campfireRing, 1, 15],
};

const ATLAS_WIDTH = 1024;

/** Places boxes {w, h} in rows, tallest first. Sets x and y on each; returns the height used. */
export function packRows(boxes, width) {
  let x = 0;
  let y = 0;
  let row = 0;
  for (const b of [...boxes].sort((p, q) => q.h - p.h)) {
    if (x + b.w > width) {
      x = 0;
      y += row + 1;
      row = 0;
    }
    b.x = x;
    b.y = y;
    x += b.w + 1;
    row = Math.max(row, b.h);
  }
  return y + row;
}

/**
 * Draws all props and packs them with the asset sheet into one offscreen canvas.
 * Returns {art, atlas}: art[name] is a list of variants or frames, and each one is
 * {img, sx, sy, w, h, foot}, where foot is how far the base sits above the bottom edge.
 */
export async function loadSprites(sheetUrl) {
  const sheet = new Image();
  sheet.src = sheetUrl;
  await sheet.decode();

  const boxes = [{ w: sheet.width, h: sheet.height, sheet }];
  for (const [name, [draw, count, foot]] of Object.entries(PROPS)) {
    for (let i = 0; i < count; i++) {
      const pix = draw(100 + i);
      boxes.push({ name, foot, pix, w: pix.w, h: pix.h });
    }
  }
  const height = packRows(boxes, ATLAS_WIDTH);
  const atlas = createPixelCanvas(ATLAS_WIDTH, height, (ctx) => {
    for (const b of boxes) {
      if (b.sheet) ctx.drawImage(b.sheet, b.x, b.y);
      else ctx.putImageData(new ImageData(b.pix.data, b.w, b.h), b.x, b.y);
    }
  });

  const art = {};
  const [cut] = boxes;
  for (const [name, [sx, sy, w, h]] of Object.entries(ATLAS)) {
    if (!PROPS[name]) art[name] = [{ img: atlas, sx: cut.x + sx, sy: cut.y + sy, w, h, foot: 2 }];
  }
  for (const b of boxes) {
    if (b.pix) (art[b.name] ??= []).push({ img: atlas, sx: b.x, sy: b.y, w: b.w, h: b.h, foot: b.foot });
  }
  return { art, atlas };
}

// --- Asset packs ------------------------------------------------------------------

const words = (s) => s.trim().split(/\s+/);

/** What each asset pack brings, by theme. The names are those of assets/packs.png; food and materials also have a small `_ground` copy. */
export const PACKS = {
  wildlife: {
    animals: words('rabbit_0 rabbit_1 rabbit_2 rabbit_3 rabbit_4 hare_0 deer_0 deer_1 deer_2 deer_3 deer_4 doe_0 boar_0 boar_1 boar_2 boar_3 fox_0 fox_1 pheasant_0 pheasant_1 fish_0 fish_1'),
    predators: words('wolf_0 wolf_1 wolf_2 wolf_3 wolf_4 wolf_5 alpha_0 alpha_1 lynx_0 lynx_1 lynx_2 bear_0 bear_1 bear_2 bear_3 snake_0 viper_0 polarwolf'),
    livestock: words('dog_0 dog_1 dog_2 sheep_0 sheep_1 lamb goat_0 goat_1 kid hen_0 hen_1 rooster cow_0 cow_1 cow_2 calf pig_0 pig_1 mule horse_0 horse_1'),
    drops: words('antler tusk tallow claw smallgame ribs feather fishhook carcass'),
  },
  wood: {
    materials: words('birchbark tar moss leaves logs log_split splitlog kindling driftwood beam bowl sap resin pinecone acorn charcoal woodpile woodpile_tarp choppingblock'),
    fruits: words('apple pear cherry grapes hazelnut blackberry raspberry strawberry rosehip cranberry walnut driedfruit fruitskewer jam cider applebasket berrybasket'),
    bushes: words('bush_apple bush_red bush_blue bush_black sprout'),
  },
  trees: {
    pines: words('pine_sapling pine_young pine_medium pine_ancient pine_dead pine_snow frostpine'),
    oaks: words('oak_sapling oak_young oak_mature oak_ancient'),
    others: words('birch willow autumn bare hawthorn frosttree'),
    fruit: words('apple_tree pear_tree cherry_tree hazel_tree mulberry_tree'),
    felled: words('tree_felled stump_fresh stump_hollow stump_rotten log_hollow log_moss log_split roots'),
  },
  forest: {
    plants: words('fern_forest fern_broad bluebells foxglove clover bramble thistle wildgarlic dandelion mossclump mint'),
    fungi: words('chanterelle porcini flyagaric puffball morel glowshroom fairyring'),
    habitats: words('burrow beehive anthill nest nest_eggs den tracks'),
    rocks: words('boulder_moss cairn flintoutcrop claydeposit limestone mossledge monolith puddle'),
    signs: words('huntercamp trailmarker snare campash'),
  },
  medieval: {
    buildings: words('tower belltower gatehouse bakeoven brewvat millstone loom fountain stocks'),
    war: words('trebuchet ballista spikes mace halberd flail dagger kiteshield'),
    homes: words('taverntable chest bed scribedesk banner brazier cask wagon bellows'),
    feast: words('pie sausage ale roastpig honey turnip'),
  },
  lands: {
    desert: words('palm_0 palm_1 palm_2 cactus_0 cactus_1 cactus_2 prickly_0 prickly_1 barrelcactus agave aloe tumbleweed_0 tumbleweed_1 thornbush sandstone_0 sandstone_1 houdoo camel_0 scorpion_0 vulture_0 fennec_0'),
    plains: words('poppy daisy cornflower sunflower barley oats wildwheat flax flowershrub grass_tall meadowflowers haybale haystack scarecrow coop hivebox'),
    snow: words('frostpine frosttree snowpile snowfire furbed polarwolf'),
  },
};

/**
 * Sheets that are loaded as a picture. atlas: name -> [x, y, w, h]; or grid: {w, h, columns, names} for one cut in even cells.
 *   foot   px of a picture below the line it stands on (3 unless told)   tint   a warm glaze over the whole sheet
 */
export const SHEETS = {
  icons: { file: 'icons.png', atlas: ICON_ATLAS, over: true }, // the four rows of the menus: tools, weapons, foods, others
  farm: {
    file: 'farm.png', atlas: FARM_ATLAS, over: true, // these take the place of older pictures
    foot: { fiberbasket: 8, timberchest: 12, ironcrate: 14, pitcache: 26, amphorarack: 14, raisedgranary: 16, stonevault: 40, barn: 44, henhouse: 16, feedtrough: 8, feedtrough_full: 8, compostheap: 14, scarecrow_farm: 3 },
  },
  homestead: { // shovels, traders, coins, livestock and pets
    file: 'homestead.png', atlas: HOMESTEAD_ATLAS, over: true,
    foot: { tradingpost: 22, marketstall: 16, livestockshed: 18, donkeycart: 9, packdonkey: 4, waterlog: 10, waterlog_empty: 10, trader_tribal: 3, dirtpile: 5 },
  },
  eras: { // buildings, tools, goods and portraits of the Stone, Bronze, Iron and Middle Ages
    file: 'eras.png', atlas: ERAS_ATLAS, over: true,
    foot: { keep: 24, tradingpost_slate: 20, barn: 24, bakery: 22, tower: 20, grindstone: 10, anvil: 8, sentrytower: 8, longhouse: 34, kiln: 14, smelter: 14, leanto: 20, hidemat: 14 },
  },
  landmarks: { // the campfire plaza with its flames, and the caravan stop
    file: 'landmarks.png', atlas: LANDMARKS_ATLAS, over: true,
    foot: { plaza: 37, plaza_base: 37, plaza_flame0: 37, plaza_flame1: 37, plaza_flame2: 37, caravanstop: 16 },
  },
  packs: {
    file: 'packs.png', atlas: PACKS_ATLAS, tint: '#fbf0da',
    foot: {
      pine_sapling: 4, pine_young: 5, pine_medium: 7, pine_ancient: 12, pine_dead: 12, pine_snow: 9, oak_sapling: 4, oak_young: 5, oak_mature: 9, oak_ancient: 20,
      birch: 5, willow: 8, hawthorn: 6, autumn: 11, bare: 9, apple_tree: 7, pear_tree: 7, cherry_tree: 7, hazel_tree: 7, mulberry_tree: 7, frostpine: 9, sandstone_0: 12, sandstone_1: 10, sandstone_2: 10, sandstone_3: 14, sandrock: 12, ironvein: 10, geode: 8, claypile: 8, snowpile: 10, shale: 10, ribs: 8, palm_0: 5, palm_1: 5, frosttree: 7,
      tree_felled: 26, log_hollow: 16, log_moss: 16, stump_hollow: 14, stump_rotten: 18, roots: 20, driftwood: 12, boulder_moss: 16, burrow: 20, anthill: 14,
      nest: 16, nest_eggs: 8, cairn: 14, monolith: 14, fairyring: 22, campash: 14, huntercamp: 22, tent: 24, houdoo: 12, bear_3: 6,
      tower: 26, belltower: 26, gatehouse: 14, bakeoven: 18, brewvat: 16, millstone: 22, loom: 14, fountain: 26, trebuchet: 18, ballista: 18, wagon: 16, chest: 14, bed: 22,
      markerstone: 14, amphora: 7, skull: 10, trailmarker: 6, snare: 16,
      taverntable: 18, scribedesk: 16, cask: 12, brazier: 8, coop: 14, haystack: 12,
    },
  },
};

/** name -> [x, y, w, h] of a sheet, whichever way it is described. */
export function cellsOf({ atlas, grid }) {
  if (atlas) return atlas;
  const { w, h, columns, names, margin = 0 } = grid;
  return Object.fromEntries(names.map((n, i) => [n, [(i % columns) * (w + margin * 2) + margin, Math.floor(i / columns) * (h + margin * 2) + margin, w, h]]));
}

/** Loads a sheet into an offscreen canvas and adds its pictures to `art`. Names that have a picture already keep it. */
export async function addSheet(art, sheet, url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const { width, height } = image;
  const img = createPixelCanvas(width, height, (c) => {
    c.imageSmoothingEnabled = false;
    c.drawImage(image, 0, 0);
    if (!sheet.tint) return;
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = sheet.tint;
    c.fillRect(0, 0, width, height);
    c.globalCompositeOperation = 'destination-in'; // the glaze must not fill the gaps
    c.drawImage(image, 0, 0);
  });
  for (const [name, [sx, sy, w, h]] of Object.entries(cellsOf(sheet))) {
    if (sheet.over || !art[name]) art[name] = [{ img, sx, sy, w, h, foot: sheet.foot?.[name] ?? 3 }];
  }
  if (sheet === SHEETS.packs) combine(art);
}

/** Sets made of several pictures of the packs. */
function combine(art) {
  art.mosslog = [...art.log_moss, ...art.log_hollow];
  art.oldstump = [...art.stump_hollow, ...art.stump_rotten];
  art.hivetree = [withHive(art.oak_ancient[0], art.beehive[0])];
  art.smithy = art.bellows;
  for (const [set, ...names] of [['cactus', 'cactus_0', 'cactus_1'], ['prickly', 'prickly_0', 'prickly_1'], ['tumbleweed', 'tumbleweed_0', 'tumbleweed_1'], ['palm', 'palm_0', 'palm_1'], ['sandstoneset', 'sandstone_0', 'sandstone_1', 'sandstone_2', 'sandstone_3']]) art[set] = names.flatMap((n) => art[n]);
  art.flower = [...art.flower, ...['poppy', 'daisy', 'cornflower', 'meadowflowers'].flatMap((n) => art[n])];
  art.fish = art.fish_ground = art.fish_0;
  // One picture stands for a kind where only its name is known, such as in a list.
  for (const [kind, { looks }] of Object.entries(ANIMAL_ART)) if (!kind.endsWith('_young') || !art[kind]) art[kind] = art[looks[0].stand[0]];
}

/** An old oak with a hive hanging from its lowest branch. */
function withHive(tree, hive) {
  const { w, h } = tree;
  return { img: createPixelCanvas(w, h, (c) => {
    c.imageSmoothingEnabled = false;
    c.drawImage(tree.img, tree.sx, tree.sy, w, h, 0, 0, w, h);
    c.drawImage(hive.img, hive.sx + 16, hive.sy + 17, 44, 54, 18, 112, 44, 54);
  }), sx: 0, sy: 0, w, h, foot: tree.foot };
}

const bundles = new WeakMap(); // art -> the picture for things that have none

/** A tied cloth bundle: what anything without a picture looks like. */
function bundle(art) {
  if (!bundles.has(art)) {
    const p = new Pix(24, 22);
    for (let y = 7; y < 21; y++) for (let x = 2; x < 22; x++) if (((x - 11.5) / 9.5) ** 2 + ((y - 14) / 6.8) ** 2 < 1) p.set(x, y, pick(TONES.wood, 0.75 - (x + y) / 60 + hash2(5, x >> 1, y >> 1) * 0.2));
    p.stroke(8, 3, 11, 8, 3, 2, TONES.wood, 3);
    p.stroke(15, 3, 12, 8, 3, 2, TONES.wood, 4);
    p.outline();
    const img = createPixelCanvas(p.w, p.h, (c) => c.putImageData(new ImageData(p.data, p.w, p.h), 0, 0));
    bundles.set(art, [{ img, sx: 0, sy: 0, w: p.w, h: p.h, foot: 2 }]);
  }
  return bundles.get(art);
}

/** The frames for a name. Falls back to the large or small copy of the same thing, then to a tied bundle, so nothing is ever drawn blank. */
export function framesOf(art, name) {
  return art[name] ?? art[String(name).replace(/_ground$/, '')] ?? art[`${name}_ground`] ?? bundle(art);
}
