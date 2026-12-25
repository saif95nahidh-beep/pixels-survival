// Paints one chunk's ground and cliffs. Called once per chunk; results are cached
// by the renderer, ready to stamp. Colours come from palette.js, shapes from worldGen's fields.
import { CELL, CHUNK_CELLS, CHUNK_PX, CLIFF_HEIGHT } from './config.js';
import { hash2, makeRng } from './noise.js';
import { OUTLINE, RAMP, createPixelCanvas, rgb } from './palette.js';
import { ICE, winterCold } from './seasons.js';
import { makeCanvas } from './sprites.js';
import { RIM, RIM_SIZE, RIM_STEP } from './worldGen.js';

const CAVE_FLOOR = ['#25262f', '#2f303a', '#3c3b43', '#48454b', '#565055', '#696062'].map(rgb);
const CAVE_TOP = ['#1f1f27', '#22232c', '#262731', '#2b2c36', '#30313b', '#3a3a44'].map(rgb);
const MOSS = ['#2b3f2c', '#3a5430', '#4d6a35', '#62803d', '#7b9747'].map(rgb);
const PEBBLES = ['#3a3f4a', '#636b78', '#8d96a6', '#b8ad9c'].map(rgb);

const T = 384; // size of the tiling textures; must divide evenly by each noise period below
const wrap = (v) => ((v % T) + T) % T;

let textures = null;

/** Smooth tiling value noise in 0..1. */
function tileNoise(rng, period) {
  const n = T / period;
  const grid = Float32Array.from({ length: n * n }, () => rng());
  const out = new Float32Array(T * T);
  for (let y = 0; y < T; y++) {
    const gy = Math.floor(y / period);
    let v = y / period - gy;
    v = v * v * (3 - 2 * v);
    for (let x = 0; x < T; x++) {
      const gx = Math.floor(x / period);
      let u = x / period - gx;
      u = u * u * (3 - 2 * u);
      const a = grid[gy * n + gx];
      const b = grid[gy * n + ((gx + 1) % n)];
      const c = grid[((gy + 1) % n) * n + gx];
      const d = grid[((gy + 1) % n) * n + ((gx + 1) % n)];
      out[y * T + x] = (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
    }
  }
  return out;
}

const BLOOM = [[238, 232, 214], [236, 200, 92], [188, 146, 206], [226, 162, 58]]; // white, yellow, violet, and the heart

function buildTextures() {
  const rng = makeRng(4711);
  const n48 = tileNoise(rng, 48);
  const n16 = tileNoise(rng, 16);
  const n6 = tileNoise(rng, 6);
  const n3 = tileNoise(rng, 3);
  const at = (x, y) => wrap(y) * T + wrap(x);

  // Edge wobble in px, about -1..1.
  const jitter = new Float32Array(T * T);
  // Grass and soil tone, 0..5.
  const grass = new Float32Array(T * T);
  const soil = new Float32Array(T * T);
  const water = new Float32Array(T * T);
  for (let i = 0; i < T * T; i++) {
    jitter[i] = (n16[i] - 0.5) * 1.1 + (n6[i] - 0.5) * 0.8 + (n3[i] - 0.5) * 0.5;
    grass[i] = 1.75 + (n48[i] - 0.5) * 2.4 + (n16[i] - 0.5) * 1.5 + (n6[i] - 0.5) * 0.8;
    soil[i] = 2.7 + (n48[i] - 0.5) * 1.8 + (n16[i] - 0.5) * 1.6 + (n3[i] - 0.5) * 1.2;
    water[i] = 1.55 + (n48[i] - 0.5) * 0.5 + (n16[i] - 0.5) * 0.5;
  }
  // Tufts: little fans of blades, light tips over dark roots, with a shadow to their right.
  for (let k = 0; k < 2300; k++) {
    const x = Math.floor(rng() * T);
    const y = Math.floor(rng() * T);
    const count = 3 + Math.floor(rng() * 4);
    const bright = 0.7 + rng() * 1.7;
    for (let s = -1; s < count * 2 + 2; s++) grass[at(x + s, y + 1)] = Math.min(grass[at(x + s, y + 1)], s < 0 || s > count * 2 ? 1.2 : 0.35);
    for (let b = 0; b < count; b++) {
      const h = 3 + rng() * (b % 2 ? 6 : 4);
      const lean = (b - (count - 1) / 2) * 0.42;
      for (let s = 0; s < h; s++) {
        const bx = Math.round(x + b * 2 + lean * s * (0.6 + s / h));
        grass[at(bx, y - s)] = s < 1.5 ? 0.6 : 1.9 + bright * (s / h) + (s > h - 1.6 ? 0.6 : 0);
        if (s < h * 0.6) grass[at(bx + 1, y - s)] = Math.min(grass[at(bx + 1, y - s)], 1.1); // the shaded side of the blade
      }
    }
  }
  // Clover and tiny flowers in the grass: 1 to 4 are petals, 5 and 6 the two greens of clover.
  const bloom = new Uint8Array(T * T);
  for (let k = 0; k < 46; k++) {
    const [cx, cy, many] = [rng() * T, rng() * T, 5 + Math.floor(rng() * 9)];
    for (let n = 0; n < many; n++) {
      const [x, y] = [Math.round(cx + (rng() - 0.5) * 30), Math.round(cy + (rng() - 0.5) * 20)];
      for (const [a, b, c] of [[0, 0, 6], [2, 0, 6], [1, -1, 6], [1, 0, 5], [0, 1, 5], [2, 1, 5]]) bloom[at(x + a, y + b)] = c;
    }
  }
  for (let k = 0; k < 70; k++) {
    const [cx, cy, many, kind] = [rng() * T, rng() * T, 1 + Math.floor(rng() * 4), 1 + Math.floor(rng() * 3)];
    for (let n = 0; n < many; n++) {
      const [x, y] = [Math.round(cx + (rng() - 0.5) * 24), Math.round(cy + (rng() - 0.5) * 16)];
      for (const [a, b] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) bloom[at(x + a, y + b)] = kind;
      bloom[at(x, y)] = 4;
      grass[at(x, y + 2)] = grass[at(x + 1, y + 2)] = 0.6;
    }
  }
  // Pebbles and pits in soil.
  for (let k = 0; k < 420; k++) {
    const x = Math.floor(rng() * T);
    const y = Math.floor(rng() * T);
    const w = 2 + Math.floor(rng() * 5);
    for (let a = 0; a < w; a++) {
      soil[at(x + a, y)] = 4.6;
      soil[at(x + a, y + 1)] = 3.6;
      soil[at(x + a, y + 2)] = 0.8;
    }
  }
  // Long flat strokes of current in the water.
  for (let k = 0; k < 420; k++) {
    const x = Math.floor(rng() * T);
    const y = Math.floor(rng() * T);
    const len = 6 + Math.floor(rng() * 26);
    const up = rng() < 0.6 ? 1.3 : -1;
    for (let a = 0; a < len; a++) water[at(x + a, y + (a > len * 0.6 ? 1 : 0))] += up;
  }

  // Wind ripples in sand and drifts in snow: long crests that wander, bright on the windward side.
  const dune = new Float32Array(T * T);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const i = y * T + x;
      const v = y / 12 + 0.45 * Math.sin((x / T) * 4 * Math.PI * 2) + 0.2 * Math.sin((x / T) * 11 * Math.PI * 2 + 1) + n48[i] * 1.6;
      const f = v - Math.floor(v);
      const crest = Math.max(0, Math.min(1, n48[wrap(y + 130) * T + x] * 2.6 - 0.75)); // they fade in and out
      dune[i] = (f < 0.14 ? 1.25 : f < 0.32 ? -0.85 : f < 0.5 ? -0.3 : 0.15) * crest + (n16[i] - 0.5) * 0.9 + (n3[i] - 0.5) * 0.7;
    }
  }

  // The bed of the river: round stones, some alone and some in heaps, and weeds that lean with the current.
  // 1..4 are stone tones from dark to light, 5 and 6 are weed.
  const bed = new Uint8Array(T * T);
  for (let k = 0; k < 230; k++) {
    const [x, y] = [rng() * T, rng() * T];
    const rx = 2.5 + rng() * rng() * 11;
    const ry = rx * (0.5 + rng() * 0.15);
    for (let b = Math.ceil(-ry); b <= ry; b++) {
      for (let a = Math.ceil(-rx); a <= rx; a++) {
        const e = (a / rx) ** 2 + (b / ry) ** 2;
        if (e > 1) continue;
        bed[at(Math.round(x + a), Math.round(y + b))] = e > 0.8 ? 1 : a / rx + (b / ry) * 1.6 > 0.35 ? 2 : a / rx + (b / ry) * 1.6 > -0.75 ? 3 : 4;
      }
    }
  }
  for (let k = 0; k < 46; k++) {
    const [x, y] = [rng() * T, rng() * T];
    for (let b = 0; b < 4; b++) {
      const h = 12 + rng() * 22;
      for (let s = 0; s < h; s++) bed[at(Math.round(x + b * 4 + Math.sin(s * 0.3 + b) * 2.5), Math.round(y - s))] = s % 5 < 3 ? 5 : 6;
    }
  }

  // Clods and stones for the cut side of a river bank.
  const clod = new Float32Array(T * T);
  {
    const [cols, rows] = [32, 48];
    const [cw, ch] = [T / cols, T / rows];
    const pts = Array.from({ length: cols * rows }, () => [rng(), rng(), rng()]);
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const [gx, gy] = [Math.floor(x / cw), Math.floor(y / ch)];
        let [d1, d2, bx, by, who] = [1e9, 1e9, 0, 0, pts[0]];
        for (let b = -1; b <= 1; b++) {
          for (let a = -1; a <= 1; a++) {
            const p = pts[((gy + b + rows) % rows) * cols + ((gx + a + cols) % cols)];
            const dx = x - (gx + a + p[0]) * cw;
            const dy = (y - (gy + b + p[1]) * ch) * 1.2;
            const d = Math.hypot(dx, dy);
            if (d < d1) [d2, d1, bx, by, who] = [d1, d, dx, dy, p]; else if (d < d2) d2 = d;
          }
        }
        const v = d2 - d1 < 0.8 + who[2] * 0.8 ? 0.2 : Math.max(0.6, 2.6 + (who[2] - 0.5) * 1.2 - bx * 0.12 - by * 0.3);
        clod[y * T + x] = v + (who[2] > 0.86 ? 10 : 0); // over 10: a stone among the clods
      }
    }
  }

  // Boulders for cliff faces: a tiling Voronoi pattern, each stone lit from the upper left.
  const face = new Float32Array(T * T);
  const cols = 12;
  const rows = 14;
  const cw = T / cols;
  const ch = T / rows;
  const pts = Array.from({ length: cols * rows }, () => [0.12 + rng() * 0.76, 0.12 + rng() * 0.76, rng(), (rng() - 0.5) * 0.8]);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const px = x + (n6[y * T + x] - 0.5) * 5;
      const py = y + (n6[wrap(y + 50) * T + x] - 0.5) * 5;
      const gx = Math.floor(px / cw);
      const gy = Math.floor(py / ch);
      let d1 = 1e9;
      let d2 = 1e9;
      let bx = 0;
      let by = 0;
      let who = pts[0];
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const p = pts[((gy + b + rows) % rows) * cols + ((gx + a + cols) % cols)];
          const dx = px - (gx + a + p[0]) * cw;
          const dy = (py - (gy + b + p[1]) * ch) * 0.8; // stones stand slightly taller than wide
          const d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; d1 = d; bx = dx; by = dy; who = p; } else if (d < d2) d2 = d;
        }
      }
      const gap = Math.sqrt(d2) - Math.sqrt(d1);
      const lean = bx * (0.8 + who[3]) + by * 1.5;
      let v = 2.7 + who[2] * 1.1 - lean * 0.085 + (n3[y * T + x] - 0.5) * 0.7;
      if (by < -7) v += 0.9; // flat top of each stone
      if (gap < 1.7) v = 0; else if (gap < 3.4) v -= bx + by > 0 ? 1.3 : -0.5;
      face[y * T + x] = v;
    }
  }
  // Loose pebbles: 0 for none, else 1 + tone. Lit from the upper left, dark underneath.
  const pebble = new Uint8Array(T * T);
  for (let k = 0; k < 900; k++) {
    const x = Math.floor(rng() * T);
    const y = Math.floor(rng() * T);
    const w = 2 + Math.floor(rng() * 4);
    const h = w > 3 ? 3 : 2;
    for (let b = 0; b < h; b++) {
      for (let a = 0; a < w; a++) {
        if (h === 3 && b !== 1 && (a === 0 || a === w - 1)) continue;
        pebble[at(x + a, y + b)] = b === h - 1 ? 1 : a < w / 2 && b === 0 ? 4 : a < w - 1 ? 3 : 2;
      }
    }
  }
  return { jitter, grass, soil, water, face, pebble, dune, bed, clod, bloom, n16, n6 };
}

const tone = (ramp, v) => ramp[v <= 0 ? 0 : v >= ramp.length - 1 ? ramp.length - 1 : v | 0];

/** Samples the generator's fields on a 16px lattice covering the chunk. */
function sampleFields(gen, cx, cy, winter = 0) {
  const n = CHUNK_CELLS + 1;
  const make = () => new Float32Array(n * n);
  const f = { n, dist: make(), ford: make(), high: make(), forest: make(), dirt: make(), north: make(), hot: make(), cold: make(), pond: make(), steep: make(), rise: make() };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = cx * CHUNK_PX + i * CELL;
      const y = cy * CHUNK_PX + j * CELL;
      const k = j * n + i;
      const d = gen.riverDistance(x, y);
      f.dist[k] = d;
      f.high[k] = gen.highland(x, y);
      f.forest[k] = gen.forest(x, y);
      f.dirt[k] = gen.dirt(x, y);
      if (gen.climates && !gen.isCave(y)) {
        const { hot, cold } = gen.climate(x, y);
        f.hot[k] = hot;
        f.cold[k] = cold;
        f.pond[k] = cold > 0.8 ? gen.pond(x, y) : -1;
        if (f.high[k] > 0.12) { // how steep the land is here, and whether it rises to the north
          const gx = (gen.highland(x + 16, y) - f.high[k]) / 16;
          const gy = (gen.highland(x, y + 16) - f.high[k]) / 16;
          f.steep[k] = Math.hypot(gx, gy);
          f.rise[k] = -gy / (f.steep[k] || 1);
        }
      }
      if (winter && !gen.isCave(y)) {
        if (f.cold[k] <= 0.8) f.pond[k] = -1; // only snow country has ponds that hold a walker
        f.cold[k] = Math.min(1, f.cold[k] + winterCold(winter, f.hot[k]) * 0.9);
      }
      if (d < 60) {
        f.ford[k] = gen.ford(x, y);
        // 1 where the land lies north of the water, so its earth bank faces the viewer
        f.north[k] = Math.max(0, Math.min(1, (d - gen.riverDistance(x, y + 12)) / 12));
      }
    }
  }
  return f;
}

const BED = ['#1d3a40', '#4d6a68', '#6f8a80', '#93a894'].map(rgb);
const WEED = ['#2f6a48', '#4a8a55'].map(rgb);
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const FOAM = rgb('#dcf3ea');

/** A line that follows the current from a point, as whole px, about two apart. Null where the river is too narrow. */
function stream(gen, x, y) {
  const path = [];
  for (let k = 0; k < 13; k++) {
    if (gen.riverDistance(x, y) > -9) break;
    const [dx, dy] = gen.flow(x, y);
    for (let s = 0; s < 4; s++) path.push([Math.round(x + dx * s * 2), Math.round(y + dy * s * 2)]);
    x += dx * 8;
    y += dy * 8;
  }
  return path.length > 15 ? path : null;
}

/** What lies in the water at a distance d from the bank (negative), if anything. */
function waterProp(d, ford, cold, roll) {
  if (cold > 0.3 || ford > 0.3) return null;
  if (d > -44 && d < -17 && roll < 0.05) return 'lilypad';
  if (d < -24 && roll > 0.985) return 'riverrock';
  return null;
}

function foamMask(alpha) {
  const canvas = makeCanvas(CHUNK_PX, CHUNK_PX);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(CHUNK_PX, CHUNK_PX);
  const px = new Uint32Array(img.data.buffer);
  const color = (FOAM[2] << 16) | (FOAM[1] << 8) | FOAM[0];
  const box = [CHUNK_PX, CHUNK_PX, 0, 0]; // where there is any
  for (let i = 0; i < alpha.length; i++) {
    if (!alpha[i]) continue;
    px[i] = (alpha[i] << 24) | color;
    const [x, y] = [i % CHUNK_PX, Math.floor(i / CHUNK_PX)];
    if (x < box[0]) box[0] = x;
    if (y < box[1]) box[1] = y;
    if (x >= box[2]) box[2] = x + 1;
    if (y >= box[3]) box[3] = y + 1;
  }
  ctx.putImageData(img, 0, 0);
  canvas.box = box;
  return canvas;
}

/** Two tiles of torn lace. Slid over each other, what both cover is foam that forms, drifts and breaks up. */
export function foamTiles() {
  textures ??= buildTextures();
  const { n16, n6 } = textures;
  return [[1, 0], [-1, 137]].map(([flip, shift]) => createPixelCanvas(T, T, (ctx) => {
    const img = ctx.createImageData(T, T);
    const px = new Uint32Array(img.data.buffer);
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const i = wrap(y + shift) * T + wrap(x * flip + shift);
        const v = n16[i] * 0.6 + n6[i] * 0.4;
        px[y * T + x] = v > 0.44 && v < 0.62 ? 0xffffffff : v >= 0.62 ? 0x90ffffff : v > 0.4 ? 0x50ffffff : 0;
      }
    }
    ctx.putImageData(img, 0, 0);
  }));
}

const TERRACES = 13; // steps for the whole height of the land

/**
 * The sides of a valley go up in low steps. For a point near one of them: its colour, or null.
 * Where the land rises to the north the step shows its face; elsewhere only a lit rim and a shadow.
 */
function ledge(high, steep, rise, wobble, stone) {
  if (steep < 0.00012) return null;
  const e = high * TERRACES;
  const above = (e - Math.floor(e)) / (TERRACES * steep) + wobble; // px up from the step below
  const face = 3 + Math.max(0, rise) * 8;
  if (above < 0 || above > face + 4) return null;
  if (above < 1.2) return OUTLINE;
  if (above < face) return tone(RAMP.cliff, 1.6 + (stone - 1.5) * 0.45 + (above / face) * 1.3);
  if (above < face + 2) return RAMP.cliff[6];
  return RAMP.valley[4];
}

/**
 * Paints a chunk's ground. A generator: it pauses after each row of cells so the
 * renderer can spread the work over several frames. Returns what the moving water needs, see water.js:
 *   foam      a mask of where foam can lie, or null      ripples   spots for highlights
 *   streams   lines that follow the current              props     lily pads and stones in the water, tufts of grass
 */
export function* paintGround(canvas, gen, cx, cy, winter = 0) {
  textures ??= buildTextures();
  const { jitter, grass, soil, water, pebble, face, dune, bed, clod, bloom } = textures;
  const { climates } = gen;
  const varied = climates || winter > 0;
  const f = sampleFields(gen, cx, cy, winter);
  const ice = 13 + (ICE - 13) * winter; // px of it along the bank
  const rocks = gen.rim(cx, cy);
  yield;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(CHUNK_PX, CHUNK_PX);
  const px = new Uint32Array(img.data.buffer);
  const ripples = [];
  const streams = [];
  const props = [];
  let mask = null; // made when the first water turns up
  const wx0 = wrap(cx * CHUNK_PX);
  const wy0 = wrap(cy * CHUNK_PX);
  const cave = gen.isCave(cy * CHUNK_PX);

  for (let cj = 0; cj < CHUNK_CELLS; cj++) {
    for (let ci = 0; ci < CHUNK_CELLS; ci++) {
      const k = cj * f.n + ci;
      const at = (a, u, v) => (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + f.n] * (1 - u) + a[k + f.n + 1] * u) * v;
      const nearWater = Math.min(f.dist[k], f.dist[k + 1], f.dist[k + f.n], f.dist[k + f.n + 1]) < 60;
      const gi = cx * CHUNK_CELLS + ci;
      const gj = cy * CHUNK_CELLS + cj;
      if (f.dist[k] < (winter > 0.5 ? -ICE - 14 : -16) && ((gi * 7 + gj * 13) % 5 === 0)) {
        ripples.push({ x: gi * CELL + (gj * 5) % 16, y: gj * CELL + (gi * 3) % 16, len: 8 + ((gi * 11 + gj * 3) % 13), phase: (gi * 1.7 + gj * 2.3) % 6.28 });
      }
      if (f.dist[k] < (winter > 0.5 ? -ICE - 14 : -14) && !cave) {
        const [x, y] = [gi * CELL + 8, gj * CELL + 8];
        if (hash2(61, gi, gj) < 0.11) {
          const s = stream(gen, x, y);
          if (s) streams.push({ path: s, phase: hash2(62, gi, gj), speed: 0.8 + hash2(63, gi, gj) * 0.5 });
        }
        const p = waterProp(f.dist[k], f.ford[k], f.cold[k], hash2(64, gi, gj));
        if (p && ci > 0 && cj > 0) props.push({ type: p, x, y: y + 4, variant: Math.floor(hash2(65, gi, gj) * 6), flip: hash2(66, gi, gj) < 0.5 });
      }
      // Grass that stands up from the ground, thick in some places and rare in others.
      if (!cave && f.dist[k] > 62 && f.dirt[k] < -0.16 && !(f.hot?.[k] > 0.25) && !(f.cold?.[k] > 0.25) && f.high[k] < 0.13) {
        const [x, y] = [gi * CELL + Math.floor(hash2(71, gi, gj) * CELL), gj * CELL + Math.floor(hash2(72, gi, gj) * CELL)];
        if (hash2(73, gi, gj) < (hash2(74, gi >> 2, gj >> 2) < 0.4 ? 0.06 : 0.008) && gen.rimAt(x, y) >= RIM) {
          props.push({ type: 'tuft', id: `tuft${gi},${gj}`, x, y, variant: Math.floor(hash2(75, gi, gj) * 8), flip: hash2(76, gi, gj) < 0.5 });
        }
      }
      for (let y = 0; y < CELL; y++) {
        const ty = (wy0 + cj * CELL + y) % T;
        const v = y / CELL;
        for (let x = 0; x < CELL; x++) {
          const t = ty * T + ((wx0 + ci * CELL + x) % T);
          const u = x / CELL;
          const j = jitter[t];
          let c = null;
          if (cave) c = tone(CAVE_FLOOR, soil[t]);
          else if (nearWater) {
            const d = at(f.dist, u, v) + j * 5;
            const bank = 5 + 13 * at(f.north, u, v);
            const frost = varied ? at(f.cold, u, v) + j * 0.1 : 0;
            const sandy = varied ? at(f.hot, u, v) + j * 0.12 : 0;
            if (d < 0) {
              const shoal = at(f.ford, u, v) + j * 0.05;
              const ford = shoal > 0.4;
              const lee = at(f.north, u, v); // the bank stands over the water here
              if (d > -2) c = OUTLINE;
              else if (frost > 0.5 && d > -ice + j * 6) c = tone(RAMP.ice, water[t] + 1.6); // ice along the bank
              else {
                // Three depths, each getting darker outwards, with the bed showing through where it is not deep.
                const shelf = Math.max(0, Math.min(1, (shoal - 0.1) / 0.3)); // the bed rises gently to a ford
                const deep = Math.min(-d, -d * (1 - shelf) + 9 * shelf);
                if (d > -4 && lee < 0.6) c = RAMP.shallow[5];
                else if (deep < 13) c = tone(RAMP.shallow, water[t] + 1.5 - deep * 0.07);
                else if (deep < 38) c = tone(RAMP.midwater, water[t] + 1.7 - (deep - 13) * 0.07);
                else c = tone(RAMP.water, water[t] + 1.7 - Math.min(1.4, (deep - 38) * 0.03));
                const b = bed[t];
                if (b && deep < 78) c = mix(c, b > 4 ? WEED[b - 5] : BED[b - 1], 0.74 - Math.max(0, deep) * 0.0066);
                if (d > -8 - j * 2 && lee > 0.35) c = mix(c, RAMP.water[0], 0.55); // in the shadow of the bank
              }
              if ((frost < 0.5 || (winter > 0.5 && d < -ice)) && d < -2) {
                mask ??= new Uint8Array(CHUNK_PX * CHUNK_PX);
                mask[(cj * CELL + y) * CHUNK_PX + ci * CELL + x] = d > -6 ? 250 : d > -17 ? 250 + (d + 6) * 20 : ford ? 34 : 0;
              }
            } else if (d < bank) {
              const v = clod[t] % 10;
              c = v < 0.3 ? RAMP.bank[0] : tone(clod[t] >= 10 ? RAMP.cliff : RAMP.bank, v - 0.7 + (d / bank) * 1.7);
            }
            else if (d < bank + 2) c = OUTLINE;
            else if (frost > 0.5) c = null; // snow down to the water
            else if (d < bank + 4) c = tone(RAMP.dirt, 4 + j); // the lit lip of the bank
            else if (d < bank + 6) c = RAMP.forest[0];
            else if (d < bank + 26 + j * 14) {
              // Shore: wet sand, dry sand, then tufts of moss, with stones washed up on it.
              const up = (d - bank - 5) / (21 + j * 14);
              if (pebble[t] && up < 0.85) c = PEBBLES[pebble[t] - 1];
              else if (up < 0.25) c = tone(RAMP.dirt, soil[t] - 0.9);
              else if (up < 0.62 || sandy > 0.5) c = sandy > 0.5 && up > 0.5 ? (grass[t] > 2.4 ? tone(MOSS, grass[t]) : tone(RAMP.dune, 2.4 + dune[t])) : tone(RAMP.sand, soil[t] - 0.8);
              else if (grass[t] < 1.9) c = tone(RAMP.dirt, soil[t] - 0.2);
              else c = tone(MOSS, grass[t] - 0.6);
            }
          }
          if (!c) {
            // Layers from the middle of a clearing outwards: trodden earth, darker soil with
            // pebbles, moss creeping in between the crumbs, then the grass around it.
            const dirt = at(f.dirt, u, v) + j * 0.07;
            const g = grass[t];
            const hot = varied ? at(f.hot, u, v) + j * 0.09 : 0;
            const cold = varied ? at(f.cold, u, v) + j * 0.09 : 0;
            // From grass to sand or snow: bare patches spread between the tufts until they are all there is.
            const patch = (4.1 - g) / 5.2 + 0.24;
            if (cold > 0.5 || (cold > 0.12 && cold > patch * 0.62)) {
              const pond = at(f.pond, u, v) + j * 0.012;
              if (pond > 0) c = pond < 0.012 ? tone(RAMP.snow, 1) : pond < 0.022 ? RAMP.ice[5] : face[t] < 0.2 && soil[t] > 2.8 ? RAMP.ice[4] : tone(RAMP.ice, 1.3 + water[t] * 0.75 + (dune[t] > 1 ? 1 : 0));
              else c = tone(RAMP.snow, 3.35 + dune[t] * 0.85 - (dirt > 0.06 ? 1.2 : 0) - (cold < 0.5 ? 0.6 : 0));
              if (pond <= 0 && dirt > 0.06 && pebble[t] === 1) c = RAMP.snow[1];
            } else if (hot > 0.5 || (hot > 0.12 && hot > patch * 0.62)) {
              if (dirt > 0.05 && hot > 0.5) c = face[t] < 0.25 ? RAMP.clayland[0] : face[t] < 1.6 ? tone(RAMP.clayland, 1.6 + soil[t] * 0.2) : tone(RAMP.clayland, 2.2 + (face[t] - 2.7) * 0.45); // a dried-up pan, cracked by the sun
              else if (dirt > 0.02 && hot > 0.5) c = tone(RAMP.clayland, 3.4 + dune[t] * 0.5);
              else c = pebble[t] && soil[t] > 3.5 ? RAMP.clayland[pebble[t]] : tone(RAMP.dune, 2.75 + dune[t] - (hot < 0.5 ? 0.5 : 0));
            } else if (dirt > 0.2) c = tone(RAMP.dirt, soil[t] + Math.min(0.9, (dirt - 0.2) * 3));
            else if (dirt > 0.06) c = pebble[t] ? PEBBLES[pebble[t] - 1] : g > 3.4 ? tone(MOSS, g - 1.4) : tone(RAMP.dirt, soil[t] - 0.5);
            else if (dirt > -0.02) c = g > 2.2 - dirt * 8 ? tone(MOSS, g - 0.9) : tone(RAMP.dirt, soil[t] - 1.3);
            else if (dirt > -0.1 && g < 1.6 + dirt * 6) c = tone(RAMP.dirt, soil[t] - 1.6);
            else if (dirt > -0.13) c = tone(MOSS, g - 0.5);
            else {
              const high = at(f.high, u, v) + j * 0.05;
              const forest = at(f.forest, u, v) + j * 0.1;
              const valley = climates && high > 0.17;
              const ramp = hot > 0.1 && hot > j * 0.16 + 0.18 ? RAMP.savanna : cold > 0.1 && cold > j * 0.16 + 0.18 ? RAMP.tundra : valley ? RAMP.valley : high > 0.15 ? RAMP.highlands : forest > -0.05 ? RAMP.forest : RAMP.meadow;
              c = high > 0.15 && soil[t] > 4.4 ? (valley ? RAMP.cliff[4] : RAMP.rock[3]) : tone(ramp, g);
              if (bloom[t] && (ramp === RAMP.forest || ramp === RAMP.meadow || ramp === RAMP.valley)) c = bloom[t] > 4 ? tone(ramp, bloom[t] - 1.6) : ramp === RAMP.forest && bloom[t] === 3 ? c : BLOOM[bloom[t] - 1];
              if (valley && ramp === RAMP.valley && g < 1.25) c = tone(RAMP.dirt, soil[t] + 0.4); // bare earth between the tufts
              if (valley) c = ledge(at(f.high, u, v), at(f.steep, u, v), at(f.rise, u, v), j, face[t]) ?? c;
            }
          }
          let [r, gr, b] = c;
          if (rocks) {
            const near = rimPx(rocks, ci * CELL + x, cj * CELL + y);
            if (near > 0.1 && near < RIM) [r, gr, b] = foot(c, near, t, x + ci * CELL, y + cj * CELL, rocks, at(f.hot, u, v), at(f.cold, u, v), cave);
          }
          px[(cj * CELL + y) * CHUNK_PX + ci * CELL + x] = 0xff000000 | (b << 16) | (gr << 8) | r;
        }
      }
    }
    yield;
  }
  ctx.putImageData(img, 0, 0);
  return { ripples, streams, props, foam: mask && foamMask(mask) };
}

/** winter: 0..1, how white the land is. Both layers of a chunk, in steps: what paintGround() returns, and the cliffs. */
export function* paintChunk(canvas, gen, cx, cy, winter = 0) {
  const ground = yield* paintGround(canvas, gen, cx, cy, winter);
  yield;
  return { ...ground, cliffs: yield* paintCliffs(gen, cx, cy) };
}

/** The share of rock at a px of a chunk, from the points of gen.rim(). Works from -4 to CHUNK_PX + 4. */
function rimPx(f, x, y) {
  const u = x / RIM_STEP + 1;
  const v = y / RIM_STEP + 1;
  const i = u | 0;
  const j = v | 0;
  const k = j * RIM_SIZE + i;
  const a = u - i;
  const b = v - j;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + RIM_SIZE] * (1 - a) + f[k + RIM_SIZE + 1] * a) * b;
}

/** Which way the rock falls away at a px: [x, y, steepness per px]. */
function fall(f, x, y) {
  const gx = (rimPx(f, x - 2, y) - rimPx(f, x + 2, y)) / 4;
  const gy = (rimPx(f, x, y - 2) - rimPx(f, x, y + 2)) / 4;
  const len = Math.hypot(gx, gy) || 1e-6;
  return [gx / len, gy / len, len];
}

/** The ground at the foot of a cliff: shade, bare earth, and stones that came down. c: the ground's own colour. */
function foot(c, near, t, x, y, rocks, hot, cold, cave) {
  const { clod, n6, n16, jitter, soil } = textures;
  const p = near / RIM; // 0 out on the land, 1 at the wall
  const [nx, ny] = fall(rocks, x, y);
  const below = Math.max(0, nx * 0.45 + ny * 0.9); // the lit side is up and to the left
  const rock = cave ? RAMP.rock : hot > 0.35 ? RAMP.canyon : cold > 0.35 ? RAMP.frozen : RAMP.cliff;
  const loose = p * 0.62 + n16[t] * 0.42 + n6[t] * 0.2 + below * 0.1;
  const v = clod[t] % 10;
  if (loose > 0.92) c = v < 0.3 ? tone(cave ? RAMP.rock : RAMP.dirt, 0.6) : tone(rock, v + 0.3 + n6[t]);
  else if (loose > 0.78 && clod[t] >= 10 && v > 0.3) c = tone(rock, v + 0.8); // single stones, further out
  else if (loose > 0.72 + jitter[t] * 0.05 && cold < 0.35 && hot < 0.35 && !cave) c = tone(RAMP.dirt, soil[t] - 0.2);
  const shade = 1 - (0.1 + 0.42 * below) * Math.max(0, Math.min(1, (p - 0.35 + jitter[t] * 0.06) * 1.9));
  return [c[0] * shade, c[1] * shade, c[2] * (shade + (1 - shade) * 0.14)];
}

/**
 * Paints a chunk's cliffs along the outline of gen.rim(). The top of the rock is drawn CLIFF_HEIGHT px up,
 * and below each southern edge hangs its face: three layers of rock, each with a lit lip and a shade under it.
 * All of it is kept in one canvas as one strip for each 16px row of ground, so each strip can be sorted
 * against the player and trees by the y of its foot. A generator, like paintGround().
 * Returns {img, bands: [{sx, sy, w, h, x, y, sortY}]}, or null.
 */
export function* paintCliffs(gen, cx, cy) {
  textures ??= buildTextures();
  const f = gen.rim(cx, cy);
  if (!f) return null;
  const { jitter, grass, face, dune, clod, n16, n6 } = textures;
  const N = CHUNK_PX;
  const H = CLIFF_HEIGHT;
  const cave = gen.isCave(cy * N);
  const plain = !gen.climates || cave; // the greys of caves and of the first worlds

  // The rock of each column, from one px left of the chunk to one right of it, and where it ends in the south.
  const W = N + 2;
  const inside = new Uint8Array(W * (N + 1));
  const ends = Array.from({ length: W }, () => []);
  const used = Array.from({ length: CHUNK_CELLS }, () => ({ x0: N, x1: 0, face: false, foot: CELL }));
  for (let x = -1; x <= N; x++) {
    if ((x & 63) === 63) yield;
    for (let y = 0; y <= N; y++) {
      const rock = rimPx(f, x, y) >= RIM ? 1 : 0;
      inside[y * W + x + 1] = rock;
      if (!rock && (y > 0 ? inside[(y - 1) * W + x + 1] : rimPx(f, x, -1) >= RIM)) ends[x + 1].push(y); // at 0: the face belongs to the chunk above
      if (!rock || y === N || x < 0 || x === N) continue;
      const row = used[y >> 4];
      row.x0 = Math.min(row.x0, x);
      row.x1 = Math.max(row.x1, x + 1);
    }
  }
  for (let x = 0; x < N; x++) {
    for (const b of ends[x + 1]) {
      if (!b) continue;
      const row = used[(b - 1) >> 4];
      row.face = true;
      row.foot = Math.min(row.foot, ((b - 1) & 15) + 1);
    }
  }
  const bands = [];
  let height = 0;
  used.forEach((row, j) => {
    if (row.x0 >= row.x1) return;
    const h = row.face ? CELL + H : CELL;
    row.band = { sx: row.x0, sy: height, w: row.x1 - row.x0, h, x: cx * N + row.x0, y: cy * N + j * CELL - H, sortY: cy * N + j * CELL + (row.face ? row.foot : CELL) };
    bands.push(row.band);
    height += h;
  });
  if (!bands.length) return null;
  yield;

  // The climate at the corners of the cells. Between them it blends, with ragged edges.
  const M = CHUNK_CELLS + 1;
  const hots = new Float32Array(M * M);
  const colds = new Float32Array(M * M);
  yield;
  if (gen.climates && !cave) {
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) ({ hot: hots[j * M + i], cold: colds[j * M + i] } = gen.climate(cx * N + i * CELL, cy * N + j * CELL));
  }
  const soft = (a, x, y) => {
    const [u, v] = [(x & 15) / 16, (y & 15) / 16];
    const k = (y >> 4) * M + (x >> 4);
    return (a[k] * (1 - u) + a[Math.min(k + 1, a.length - 1)] * u) * (1 - v) + (a[Math.min(k + M, a.length - 1)] * (1 - u) + a[Math.min(k + M + 1, a.length - 1)] * u) * v;
  };

  const canvas = makeCanvas(N, height);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(N, height);
  const px = new Uint32Array(img.data.buffer);
  const put = (x, y, c) => { px[y * N + x] = 0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]; };
  const wx0 = wrap(cx * N);
  const wy0 = wrap(cy * N);
  const turfRamp = cave ? CAVE_TOP : plain ? RAMP.highlands : RAMP.valley;

  // --- The tops
  for (let y = 0; y < N; y++) {
    if ((y & 15) === 15) yield;
    const { band } = used[y >> 4];
    if (!band) continue;
    for (let x = 0; x < N; x++) {
      if (!inside[y * W + x + 1]) continue;
      const t = wrap(wy0 + y - H) * T + wrap(wx0 + x);
      const j = jitter[t];
      const ragged = j * 0.16;
      const red = soft(hots, x, y) > 0.4 + ragged;
      const icy = soft(colds, x, y) > 0.4 + ragged;
      const rock = red ? RAMP.canyon : icy ? RAMP.frozen : plain ? RAMP.rock : RAMP.cliff;
      const turf = red ? tone(RAMP.dune, 2.5 + dune[t]) : icy ? tone(RAMP.snow, 3.5 + dune[t] * 0.7) : tone(turfRamp, grass[t] + 0.5);
      const v = rimPx(f, x, y);
      let c = turf;
      if (v < 0.99) {
        const [nx, ny, steep] = fall(f, x, y);
        const d = (v - RIM) / Math.max(0.006, steep); // px from the edge
        const lit = -(nx * 0.8 + ny * 0.6);
        const bare = (icy ? 3 : 5) + n16[t] * 9 + n6[t] * 3 - (ny < -0.5 ? 3 : 0); // how far bare rock reaches in
        const open = !inside[y * W + x] || !inside[y * W + x + 2] || (y > 0 && !inside[(y - 1) * W + x + 1]);
        if (open || (y === 0 && ny < -0.7 && d < 1)) c = OUTLINE;
        else if (d < bare) {
          // The crest: rounded, so it is lightest a little way in, on the side of the sun.
          const round = Math.min(1, d / 5);
          c = tone(rock, 2.5 + round * 1.5 + lit * 0.9 + (face[t] < 0.3 ? -1.6 : (face[t] - 2.6) * 0.5));
          if (!red && !icy && d > bare * 0.45 && grass[t] + n6[t] * 2 > 3.9) c = tone(cave ? CAVE_TOP : MOSS, grass[t] - 0.4);
        } else if (d < bare + 2) c = tone(icy ? RAMP.snow : red ? RAMP.dune : turfRamp, icy ? 1.5 : 0.8); // the turf's own small shadow
        else if (d < bare + 4) c = tone(icy ? RAMP.snow : red ? RAMP.dune : turfRamp, icy ? 5 : 4.3);
      }
      put(x, band.sy + (y & 15), c);
    }
  }
  yield;

  // --- The faces
  const beside = (x, b) => { // where the face of the next column ends: that far down it covers this one
    for (const e of ends[x + 1]) if (Math.abs(e - b) < H * 0.8) return e;
    return inside[(b - 1) * W + x + 1] ? Infinity : -Infinity;
  };
  for (let x = 0; x < N; x++) {
    if ((x & 15) === 15) yield;
    for (const b of ends[x + 1]) {
      if (!b) continue;
      const row = used[(b - 1) >> 4];
      const top = row.band.sy + b - ((b - 1) & ~15); // where the face starts in the canvas
      const [nx] = fall(f, x, b);
      const wx = cx * N + x;
      const cover = Math.min(beside(x - 1, b), beside(x + 1, b));
      const along = (dx, dy) => wrap(wy0 + b + dy) * T + wrap(wx0 + x + dx); // slow noise that follows the wall
      const j0 = jitter[along(0, 0)];
      const red = soft(hots, x, b - 1) > 0.4 + j0 * 0.16;
      const icy = soft(colds, x, b - 1) > 0.4 + j0 * 0.16;
      const rock = red ? RAMP.canyon : icy ? RAMP.frozen : plain ? RAMP.rock : RAMP.cliff;
      const green = !red && !icy && !cave;
      const lobe = (a, k) => Math.abs(Math.sin(wx * a + k)) * 3;
      const steps = [0, H * (0.33 + (n16[along(40, 90)] - 0.5) * 0.42) + lobe(0.11, 1), H * (0.68 + (n16[along(170, 20)] - 0.5) * 0.36) + lobe(0.083, 4), H];
      const heap = 3 + n16[along(260, 140)] * 12 + n6[along(0, 60)] * 4; // stones piled up at the foot
      const spill = green ? 2 + hash2(71, wx >> 1, 3) * 5 + j0 * 2 : icy ? 5 + n6[along(0, 0)] * 9 : 0;
      const icicle = icy && hash2(72, Math.floor(wx / 3), 5) < 0.3 ? spill + 3 + hash2(73, Math.floor(wx / 3), 5) * 11 - Math.abs((((wx % 3) + 3) % 3) - 1) * 4 : 0;
      // How far ivy hangs down here and a little to each side: strands swing, so they are not cut out with a ruler.
      const vines = [-2, -1, 0, 1, 2].map((d) => (green ? Math.max(0, n16[along(300 + d, 250)] * 0.8 + n6[along(300 + d, 250)] * 0.2 - 0.52) * 300 * (0.3 + hash2(74, (wx + d) >> 1, 7)) : 0));
      const plot = Math.floor(wx / 30);
      const rooted = !red && !cave && hash2(75, plot, b >> 7) < 0.5;
      const rootX = plot * 30 + 6 + hash2(76, plot, 1) * 18;
      const rootEnd = 12 + hash2(77, plot, 1) * 30;
      let k = 0;
      for (let y = 0; y < H; y++) {
        const ground = b - H + y; // screen row, as the ground there
        let c;
        if (y === H - 1 || ground >= cover) c = ground > Math.max(cover, b - H) + 14 && y < H - 1 ? rock[0] : OUTLINE;
        else {
          while (k < 2 && y >= steps[k + 1]) k++;
          const into = y - steps[k];
          const part = into / (steps[k + 1] - steps[k]);
          const t = wrap(wy0 + ground + k * 97) * T + wrap(wx0 + x + k * 53);
          // Each layer: a lit lip, a face that darkens downwards, and a dark seam under which the next one starts.
          let v = 3.9 - part * 1.7 - k * 0.3 - nx * 1.15 + (face[t] < 0.3 ? -1.7 : (face[t] - 2.6) * 0.55);
          if (into < 2) v = 5.4 - nx * 0.8 - k * 0.4;
          else if (k > 0 && into < 4) v = 4.3 - nx * 0.8;
          else if (into < 8 && k === 0) v -= 1.1; // under the overhang
          if (k < 2 && steps[k + 1] - y < 2.5) v = 0.5;
          if (red) v += Math.sin((y + n16[along(0, 200)] * 16) * 0.6) * 0.75; // bands of sandstone
          if (y > H - 7) v -= 0.6;
          c = tone(rock, v);
          if (H - y < heap && !(H - y > heap - 1.5)) {
            const s = clod[wrap(wy0 + ground) * T + wrap(wx0 + x)];
            c = s % 10 < 0.3 ? rock[0] : tone(rock, (s % 10) + 0.5 - nx * 0.7);
          } else if (green && k > 0 && into < 3 + n6[t] * 9 && n16[along(90, k * 130)] > 0.48) c = tone(MOSS, grass[t] - (into > 4 ? 1 : 0)); // moss on the ledges
          else if (icy && k > 0 && into < 2 + n6[t] * 5) c = tone(RAMP.snow, 4 - into * 0.4);
          if (rooted && y < rootEnd) {
            const off = wx - Math.round(rootX + Math.sin(y * 0.22 + plot) * 2.6 + y * 0.12 * (hash2(78, plot, 1) - 0.5));
            if (off === 0 || (off === 1 && y < rootEnd * 0.5)) c = tone(RAMP.bark, 3.4 - y * 0.03 + (off ? -1.4 : 0));
            else if (off === 2) c = tone(rock, 0.7);
          }
          const vine = vines[2 + Math.round(Math.sin(y * 0.23 + (wx >> 4)) * 1.8)];
          if (y < vine) {
            const leaf = grass[wrap(wy0 + ground * 2) * T + wrap(wx0 + x * 2)]; // the same tufts at half the size: leaves
            if (leaf > 1.5 || y < 5) c = tone(RAMP.bush, leaf * 0.95 + 0.9 - nx * 0.8 - (y > vine - 3 ? 0.8 : 0));
            else c = tone(rock, 0.6);
          }
          if (y < spill) c = icy ? tone(RAMP.snow, 4.6 - (y / spill) * 1.8 - nx * 0.6) : tone(turfRamp, grass[t] + 0.8 - y * 0.25);
          else if (y < icicle) c = tone(RAMP.ice, 4.8 - (y - spill) * 0.12);
          else if (y < spill + 1.5 && spill) c = tone(rock, 0.4);
        }
        put(x, top + y, c);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return { img: canvas, bands };
}

/** A tiling cave wall, for menu backdrops. */
export function paintRockWall() {
  textures ??= buildTextures();
  const canvas = makeCanvas(T, T);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(T, T);
  for (let i = 0; i < T * T; i++) img.data.set([...tone(RAMP.rock, textures.face[i] + 0.3), 255], i * 4);
  ctx.putImageData(img, 0, 0);
  return canvas;
}
