// Pictures for the fields that are painted here: tilled soil in all its states, fences, crows. And
// a plain stand-in for everything of assets/farm.png, should that sheet not load.
import { CROPS } from './farm.js';
import { FARM_ATLAS } from './farmAtlas.js';
import { hash2 } from './noise.js';
import { RAMP, createPixelCanvas } from './palette.js';
import { TILE_H, TILE_W } from './soil.js';

const INK = '#1e1510';
const WOOD = ['#3b2415', '#5a3920', '#7a5230', '#99703f', '#b98f56'];
const css = ([r, g, b]) => `rgb(${r},${g},${b})`;
const DRY = RAMP.dirt.map(css);
const WET = RAMP.bank.map(css);
const CRUMBS = ['#7d8a3e', '#c08a3c', '#2a1a12', '#a9793f'];

/** paint(box) fills a picture; box(colour, x, y, w, h). */
function picture(w, h, foot, paint) {
  const img = createPixelCanvas(w, h, (c) => paint((color, x, y, bw = 1, bh = 1) => { c.fillStyle = color; c.fillRect(x, y, bw, bh); }));
  return { img, sx: 0, sy: 0, w, h, foot };
}

// --- Soil -------------------------------------------------------------------------

const tiles = new Map();

/** A tile of soil. joins: the sides with more soil, such as 'ew'. Painted when first seen. */
export function soilPicture(joins, wet, fed, variant = 0) {
  const key = `${joins}|${+wet}${+fed}${variant}`;
  let p = tiles.get(key);
  if (!p) tiles.set(key, p = paintSoil(joins, wet, fed, variant));
  return p;
}

function paintSoil(joins, wet, fed, v) {
  const [n, e, s, w] = ['n', 'e', 's', 'w'].map((k) => joins.includes(k));
  const ramp = wet ? WET : DRY;
  return picture(TILE_W, TILE_H, 0, (box) => {
    // How far a pixel is from the ragged rim, or far inside where the neighbour goes on.
    const rim = (x, y) => {
      const rough = (a, k) => 1.6 + hash2(40 + k, a >> 1, v) * 2.2;
      return Math.min(n ? 9 : y - rough(x, 1), s ? 9 : TILE_H - 1 - y - rough(x, 2), w ? 9 : x - rough(y, 3), e ? 9 : TILE_W - 1 - x - rough(y, 4),
        !n && !w ? x + y - 6 : 9, !n && !e ? TILE_W - 1 - x + y - 6 : 9, !s && !w ? x + TILE_H - 1 - y - 6 : 9, !s && !e ? TILE_W - 1 - x + TILE_H - 1 - y - 6 : 9);
    };
    for (let y = 0; y < TILE_H; y++) for (let x = 0; x < TILE_W; x++) {
      const d = rim(x, y);
      if (d < 0) continue;
      if (d < 1) { box(ramp[0], x, y); continue; }
      const row = (y + Math.round(Math.sin((x / TILE_W) * Math.PI * 2) * 0.8) + 32) % 8; // furrow and ridge
      const base = [0.6, 0.2, 1.2, 2.6, 3.5, 3.2, 2.3, 1.4][row];
      const grain = (hash2(17 + v, x >> 1, y) - 0.5) * 1.5 + (hash2(9 + v, x, y) - 0.5) * 0.9;
      box(ramp[Math.max(0, Math.min(5, Math.round(base + grain)))], x, y);
    }
    if (wet) for (let k = 0; k < 6; k++) { // water standing in the furrows
      const [x, y] = [5 + Math.floor(hash2(61, k, v) * 34), 1 + 8 * Math.floor(hash2(62, k, v) * 4)];
      if (rim(x, y) < 2 || rim(x + 4, y) < 2) continue;
      box('#3c6f7c', x, y, 5, 1);
      box('#8fc3c8', x + 1, y, 2, 1);
    }
    if (fed) for (let k = 0; k < 26; k++) {
      const [x, y] = [Math.floor(hash2(71, k, v) * 46), Math.floor(hash2(72, k, v) * 30)];
      if (rim(x, y) > 1.5) box(CRUMBS[k % 4], x, y, k % 3 ? 1 : 2, 1);
    }
  });
}

// --- Fences ----------------------------------------------------------------------------

function post(box, x, y, h, w = 6) {
  box(INK, x, y, w, h);
  box(WOOD[2], x + 1, y + 1, w - 2, h - 2);
  box(WOOD[3], x + 1, y + 1, 1, h - 2);
  box(WOOD[1], x + w - 2, y + 1, 1, h - 2);
  box(WOOD[4], x + 1, y + 1, w - 2, 2);
}

function rail(box, x, y, w, seed) {
  box(INK, x, y, w, 5);
  for (let i = 0; i < w; i++) for (let j = 0; j < 3; j++) box(WOOD[j === 0 ? 4 : hash2(seed, i >> 2, j) > 0.6 ? 2 : 3 - (j >> 1)], x + i, y + 1 + j);
}

const fenceAcross = () => picture(50, 34, 3, (box) => {
  rail(box, 0, 9, 50, 3);
  rail(box, 0, 19, 50, 7);
  post(box, 22, 3, 30);
});

const fenceAlong = () => picture(10, 58, 3, (box) => {
  for (const [y, h] of [[4, 44], [14, 40]]) { // the two rails, seen from the end
    box(INK, 3, y, 4, h);
    box(WOOD[y === 4 ? 4 : 2], 4, y, 2, h);
  }
  post(box, 2, 27, 30);
});

const gate = (open) => picture(62, 42, 3, (box) => {
  if (open) { // swung to the side, seen on its edge
    for (const y of [14, 27]) rail(box, 6, y, 9, 5);
    post(box, 13, 11, 28, 4);
  } else {
    rail(box, 6, 12, 50, 4);
    rail(box, 6, 30, 50, 6);
    for (let i = 0; i < 42; i++) for (const y of [17 + Math.round((i / 42) * 11), 28 - Math.round((i / 42) * 11)]) {
      box(INK, 10 + i, y - 1, 1, 4);
      box(WOOD[3], 10 + i, y, 1, 2);
    }
    box('#8d96a6', 50, 21, 5, 3);
  }
  post(box, 0, 5, 36, 7);
  post(box, 55, 5, 36, 7);
});

// --- Crows --------------------------------------------------------------------------------

const BLACK = ['#14151d', '#262a38', '#434a5e'];
const standing = (peck) => picture(16, 14, 2, (box) => {
  const y = peck ? 3 : 0;
  box(BLACK[0], 3, 5, 9, 5); box(BLACK[1], 4, 5, 7, 3); box(BLACK[2], 5, 5, 4, 1);
  box(BLACK[0], 0, 8, 4, 2);
  box(BLACK[0], 10, 1 + y * 2, 4, 5); box(BLACK[2], 11, 2 + y * 2, 1, 1);
  box('#e8d9a8', 12, 3 + y * 2, 1, 1); box('#8a7f6a', 14, 3 + y * 2 + (peck ? 1 : 0), 2, 1);
  box('#8a7f6a', 6, 10, 1, 3); box('#8a7f6a', 9, 10, 1, 3);
});
const flying = (up) => picture(22, 16, 2, (box) => {
  box(BLACK[0], 5, 7, 11, 3); box(BLACK[1], 6, 7, 8, 1); box(BLACK[0], 15, 6, 4, 3); box('#8a7f6a', 19, 7, 2, 1); box(BLACK[0], 1, 8, 5, 2);
  for (let i = 0; i < 6; i++) box(BLACK[i % 2 ? 1 : 0], 7 + (up ? 0 : 1) + (i >> 1), up ? 6 - i : 10 + i, 7 - i, 1);
});

// --- Stand-ins ------------------------------------------------------------------------------

const LOOKS = { wheat: ['#6f8f45', '#d9a93e'], carrot: ['#4f8a3a', '#e07a2c'], cabbage: ['#4f8f4c', '#9ccc6a'], pumpkin: ['#4a7f3a', '#e0862c'], flax: ['#5d8f4a', '#7f9fe0'], berry: ['#3f7038', '#c0304a'] };

/** A tuft of leaves that grows, and bears fruit at the end. */
const plant = (crop, stage) => picture(30, 14 + stage * 9, 3, (box) => {
  const h = 14 + stage * 9;
  const [leaf, fruit] = LOOKS[crop];
  for (let k = 0; k < 4 + stage * 3; k++) {
    const x = 5 + Math.floor(hash2(81, k, stage) * 19);
    const top = 2 + Math.floor(hash2(82, k, stage) * h * 0.4);
    box(INK, x - 1, top - 1, 4, h - top - 1);
    box(leaf, x, top, 2, h - top - 3);
    if (stage > 1 && k % 2) box(fruit, x - 1, top + (k % 5), 4, stage === 3 ? 5 : 3);
  }
});
/** What an older picture can stand for. */
const LIKE = {
  fiberbasket: 'basket', timberchest: 'chest', ironcrate: 'chest', pitcache: 'burrow', amphorarack: 'amphora', raisedgranary: 'granary', stonevault: 'tower', barn: 'granary',
  scarecrow_farm: 'scarecrow', compostheap: 'claypile', feedtrough: 'watertrough', feedtrough_full: 'watertrough', strawbale: 'haybale', henhouse: 'coop', hay: 'haybale', cabbage: 'turnip', pumpkin: 'apple', flax: 'drygrass',
  woodhoe: 'axe', stonehoe: 'boundaxe', bronzehoe: 'bronzeaxe', flintsickle: 'sickle', gourd: 'waterskin', bucket: 'waterskin', jug: 'amphora',
  carrotseed: 'seeds', cabbageseed: 'seeds', pumpkinseed: 'seeds', flaxseed: 'seeds', berryseed: 'seeds',
};

/** Adds what is painted here, and fills in whatever the sheet did not bring. */
export function addFarmArt(art) {
  Object.assign(art, {
    fence_x: [fenceAcross()], fence_y: [fenceAlong()], fencegate: [gate(false)], fencegate_open: [gate(true)],
    crow: [standing(false), standing(true)], crow_fly: [flying(true), flying(false)],
  });
  art.fence = art.fence_x;
  for (const crop of Object.keys(CROPS)) for (let i = 0; i < 4; i++) art[`crop_${crop}_${i}`] ??= [plant(crop, i)];
  for (const name of Object.keys(FARM_ATLAS)) {
    const like = LIKE[name.replace(/_ground$/, '')];
    if (!art[name] && like) art[name] = art[like + (name.endsWith('_ground') ? '_ground' : '')] ?? art[like];
  }
}
