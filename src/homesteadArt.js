// Pictures for pits in all their states, painted here so that any shape can be dug, and plain
// stand-ins for everything of assets/homestead.png, should that sheet not load.
import { HOMESTEAD_ATLAS } from './homesteadAtlas.js';
import { hash2 } from './noise.js';
import { RAMP, createPixelCanvas } from './palette.js';
import { isPool, pitState } from './pits.js';
import { TILE_H, TILE_W } from './soil.js';
import { drawIdleRing } from './water.js';

const INK = '#1e1815';
const css = ([r, g, b]) => `rgb(${r},${g},${b})`;
const EARTH = RAMP.dirt.map(css);
const WALL = RAMP.bank.map(css);
const DEEP = RAMP.water.map(css);
const SHALLOW = RAMP.midwater.map(css);
const FOAM = ['#8fc9cb', '#c4e6e2'];
const LIP = 4; // px of trodden earth around the hole
const DROP = { dug_dry: 11, dug_damp: 9, water_pit: 6 }; // px of the far wall that show
const BEATS = 4; // pictures of the moving water
const [N, NE, E, SE, S, SW, W, NW] = [1, 2, 4, 8, 16, 32, 64, 128];

const pictures = new Map();

/** joins: which of the eight tiles around are dug too, see Pits.joins(). Painted when first seen. */
export function pitPicture(joins, state, high, variant, beat) {
  const key = `${joins},${state},${high ? 1 : 0},${variant},${beat}`;
  let p = pictures.get(key);
  if (!p) pictures.set(key, p = paint(joins, state, high, variant, beat));
  return p;
}

/** px from a point to the nearest ground that is not dug, with rounded corners. */
function depthOf(joins, x, y) {
  const has = (bit) => (joins & bit) !== 0;
  const far = 40;
  const n = has(N) ? far : y;
  const s = has(S) ? far : TILE_H - 1 - y;
  const w = has(W) ? far : x;
  const e = has(E) ? far : TILE_W - 1 - x;
  let d = Math.min(n, s, w, e);
  const R = 13;
  for (const [a, b] of [[n, w], [n, e], [s, w], [s, e]]) if (a < R && b < R) d = Math.min(d, R - Math.hypot(R - a, R - b));
  // Where two arms of a pit meet, the corner between them is still ground.
  for (const [bit, p, q, cx, cy] of [[NW, N, W, 0, 0], [NE, N, E, TILE_W - 1, 0], [SE, S, E, TILE_W - 1, TILE_H - 1], [SW, S, W, 0, TILE_H - 1]]) {
    if (!has(bit) && has(p) && has(q)) d = Math.min(d, Math.hypot(x - cx, y - cy));
  }
  return d;
}

function paint(joins, state, high, v, beat) {
  const img = createPixelCanvas(TILE_W, TILE_H, (c) => {
    const box = (color, x, y, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
    const drop = DROP[state] - (high ? 2 : 0);
    const depth = (x, y) => depthOf(joins, x, y) - 0.9 - Math.sin((x * Math.PI) / 12) * Math.cos((y * Math.PI) / 8) * 1.3; // dug by hand, so no edge is straight
    for (let y = 0; y < TILE_H; y++) {
      for (let x = 0; x < TILE_W; x++) {
        const d = depth(x, y);
        const rough = hash2(31 + v, x >> 1, y >> 1);
        if (d < rough * 2.4) continue; // the grass comes in here and there
        if (d < LIP) {
          const lit = y > TILE_H / 2 ? 1 : 0; // the near lip catches the light
          box(EARTH[Math.max(1, Math.min(5, Math.round(2.4 + lit + (rough - 0.5) * 2.6)))], x, y);
          continue;
        }
        if (d < LIP + 1) { box(INK, x, y); continue; }
        let k = 1;
        while (k <= drop && depth(x, y - k) >= LIP + 1 && y - k > -drop) k++;
        const up = k <= drop && depth(x, y - k) < LIP + 1 ? k : 0; // px below the far rim
        if (up) {
          const streak = hash2(5 + v, x >> 1, 3) - 0.5 + (hash2(6 + v, x, y) - 0.5) * 0.6;
          box(up === drop ? INK : WALL[Math.max(0, Math.min(5, Math.round(4.2 - (up / drop) * 3 + streak * 1.8)))], x, y);
          continue;
        }
        if (state === 'water_pit') water(box, x, y, d, depth(x, y - drop - 2) < LIP + 1, v, beat);
        else floor(box, x, y, d, state === 'dug_damp', v);
      }
    }
  });
  return { img, sx: 0, sy: 0, w: TILE_W, h: TILE_H, foot: 0 };
}

function floor(box, x, y, d, damp, v) {
  const grain = hash2(12 + v, x >> 1, y) - 0.5 + (hash2(13 + v, x, y) - 0.5) * 0.7;
  const side = d < LIP + 3 ? -1.2 : 0;
  if (!damp) {
    const pebble = hash2(14 + v, x >> 1, y >> 1);
    box(pebble > 0.965 ? '#8b8074' : WALL[Math.max(0, Math.min(5, Math.round(2.5 + side + grain * 1.6)))], x, y);
    return;
  }
  // Mud with water standing in the low spots.
  const low = Math.sin(x * 0.19 + v * 2) + Math.sin(y * 0.41 + x * 0.07 + v) + grain * 0.5;
  if (low > 0.75 && d > LIP + 3) box(low > 1.05 && (x + y * 3) % 11 < 3 ? '#7fa6a4' : low > 0.95 ? '#3f5f62' : '#2f4448', x, y);
  else box(WALL[Math.max(0, Math.min(4, Math.round(1.4 + side * 0.6 + grain * 1.5)))], x, y);
}

function water(box, x, y, d, shore, v, beat) {
  const t = (beat / BEATS) * Math.PI * 2;
  const lap = Math.sin(x * 0.45 + y * 0.3 + t) * 0.8;
  if (shore || d < LIP + 2.2 + lap) { // foam along the bank
    box(hash2(21 + v, x + beat * 3, y) > 0.42 ? FOAM[(x + y + beat) % 3 ? 0 : 1] : SHALLOW[4], x, y);
    return;
  }
  const crest = Math.sin(y * 1.15 + Math.sin(x * 0.17 + t) * 1.6 + v) + Math.sin(x * 0.12 - t + y * 0.2) * 0.5;
  if (crest > 1.32) { box(SHALLOW[5], x, y); return; }
  const deep = Math.min(1, (d - LIP - 2) / 11);
  if (deep < 0.35) box(SHALLOW[crest > 0.9 ? 4 : 3], x, y);
  else if (deep < 0.75) box(SHALLOW[crest > 0.9 ? 3 : (x + y) % 2 && crest < -0.6 ? 1 : 2], x, y);
  else box(crest > 1 ? SHALLOW[2] : crest < -1.1 ? DEEP[3] : SHALLOW[1], x, y);
}

/** The pits in view: the ground below everyone's feet. rain: 0..1 */
export function drawPits(r, view, pits, rain = 0) {
  if (!pits.tiles.size) return;
  const beat = Math.floor(r.time * 3.2);
  for (const t of pits.tiles.values()) {
    if (t.x < view.x0 - 24 || t.x > view.x1 + 24 || t.y < view.y0 - 16 || t.y > view.y1 + 16) continue;
    if (t.dug !== pits.changes) Object.defineProperties(t, { dug: hidden(pits.changes), around: hidden(pits.joins(t)) });
    const v = (Math.abs(t.x / 48 | 0) + Math.abs(t.y / 32 | 0) * 2) % 3;
    const state = pitState(t);
    const wet = isPool(t);
    const p = pitPicture(t.around, state, t.water > 0.8, v, wet ? (beat + v) % BEATS : 0);
    r.image(p.img, 0, 0, TILE_W, TILE_H, t.x - TILE_W / 2, t.y - TILE_H / 2);
    if (!wet) continue;
    drawIdleRing(r, t.x + v * 5 - 5, t.y + 4, 7, r.time);
    if (rain > 0.1) for (let k = 0; k < 3; k++) if (hash2(k, t.x, t.y) < rain) drawIdleRing(r, t.x - 13 + k * 13, t.y + 6 - (k % 2) * 6, 4, r.time * 2.6 + k * 0.7);
    if (t.around === 255 && v === 1) r.sprite('lilypad', Math.abs(t.y / 32 | 0), t.x, t.y + 8);
  }
}
const hidden = (value) => ({ value, writable: true, enumerable: false, configurable: true });

/** What an older picture can stand for. */
const LIKE = {
  woodshovel: 'woodhoe', stoneshovel: 'stonehoe', bronzeshovel: 'bronzehoe', ironshovel: 'shovel', dirtpile: 'claypile', manure: 'compostheap',
  trader_tribal: 'huntercamp', trader_forager: 'huntercamp', trader_caravan: 'huntercamp', trader_guild: 'huntercamp', trader_king: 'huntercamp', donkeycart: 'wagon', packdonkey: 'mule',
  marketstall: 'market', tradingpost: 'house3', coin_bronze: 'coin', coin_copper: 'coin', coin_silver: 'coin', coin_gold: 'coin', coins: 'coin', purse: 'coin', scales: 'ui_trade', backpack: 'chest',
  bonecharm: 'bone', rooster2: 'rooster', hen2: 'hen_0', chick: 'hen_0', ram: 'sheep_0', ewe: 'sheep_1', lamb2: 'lamb', goat2: 'goat_0', kid2: 'kid', calf2: 'calf', sow: 'pig_0', piglet: 'pig_0', cow3: 'cow_1',
  dogsit: 'dog_1', cat_sit: 'fox_0', cat_walk: 'fox_0', owl_sit: 'pheasant_0', owl_fly: 'pheasant_1', petwhistle: 'whistle', collar: 'leather', spikedcollar: 'leather', meattreat: 'rawmeat', featherlure: 'feather',
  waterlog: 'watertrough', waterlog_empty: 'watertrough', livestockshed: 'leanto',
};

/** Fills in whatever the sheet did not bring. */
export function addHomesteadArt(art) {
  for (const name of Object.keys(HOMESTEAD_ATLAS)) {
    if (art[name]) continue;
    const like = LIKE[name.replace(/_ground$/, '')];
    art[name] = art[like + (name.endsWith('_ground') ? '_ground' : '')] ?? art[like];
  }
}
