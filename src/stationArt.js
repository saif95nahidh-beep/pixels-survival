// Pictures of the workbench, the cooking hearth and the water channels, painted here once.
import { hash2 } from './noise.js';
import { createPixelCanvas } from './palette.js';

const INK = '#1e1510';
const WOOD = ['#3b2415', '#5a3920', '#7a5230', '#99703f', '#b98f56'];
const STONE = ['#33363f', '#4f5560', '#6d7580', '#8f979f', '#b1b7ba'];
const CLAY = ['#4a2c1e', '#71442b', '#93603c', '#b17f52'];
const MUD = ['#33241a', '#4a3525', '#614831', '#7b5d3f'];
const WATER = ['#1f4a57', '#2b6473', '#3c8190', '#8cc4c6'];

/** paint(box, dot) fills a picture of w x h px. */
function picture(w, h, foot, paint) {
  const img = createPixelCanvas(w, h, (c) => {
    const box = (color, x, y, bw = 1, bh = 1) => { c.fillStyle = color; c.fillRect(x, y, bw, bh); };
    paint(box);
  });
  return { img, sx: 0, sy: 0, w, h, foot };
}

/** A board lying from left to right: outline, a lit upper edge, grain and a dark lower edge. */
function board(box, x, y, w, h, seed = 0, ramp = WOOD) {
  box(INK, x, y, w, h);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const grain = hash2(seed, i >> 3, j) * 0.9 + hash2(seed + 3, i, j) * 0.35;
    box(ramp[j === 1 ? 4 : j === h - 2 ? 1 : grain > 0.85 ? 1 : grain > 0.45 ? 2 : 3], x + i, y + j);
  }
}

/** A round stone. */
function rock(box, cx, cy, rx, ry, seed) {
  for (let y = -ry - 1; y <= ry + 1; y++) for (let x = -rx - 1; x <= rx + 1; x++) {
    const d = (x / rx) ** 2 + (y / ry) ** 2;
    if (d <= 1) {
      const light = 2.2 - (y / ry) * 1.5 - (x / rx) * 0.7 + (hash2(seed, x + 9, y + 9) - 0.5) * 0.9;
      box(STONE[Math.max(0, Math.min(4, Math.round(light)))], cx + x, cy + y);
    } else if ((x / (rx + 1)) ** 2 + (y / (ry + 1)) ** 2 <= 1) box(INK, cx + x, cy + y);
  }
}

const bench = () => picture(62, 46, 4, (box) => {
  for (const [x, y, h] of [[7, 20, 18], [50, 20, 18], [3, 24, 21], [54, 24, 21]]) { // legs, the back pair first
    box(INK, x, y, 6, h);
    box(WOOD[1], x + 1, y, 4, h - 1);
    box(WOOD[3], x + 1, y, 1, h - 1);
    box(WOOD[0], x + 4, y, 1, h - 1);
  }
  board(box, 7, 34, 48, 5, 4);
  board(box, 1, 11, 60, 6, 1); // three planks seen from above
  board(box, 1, 16, 60, 6, 2);
  board(box, 1, 21, 60, 7, 3);
  box(WOOD[0], 2, 26, 58, 1);
  for (const x of [5, 56]) for (const y of [14, 19, 24]) box(INK, x, y);
  // A mallet, a hide with flint on it, and a coil of rope.
  box(INK, 8, 5, 12, 9); box(STONE[2], 9, 6, 10, 7); box(STONE[4], 9, 6, 10, 2); box(STONE[1], 9, 11, 10, 2);
  box(INK, 12, 13, 5, 9); box(WOOD[3], 13, 13, 3, 8); box(WOOD[4], 13, 13, 1, 8);
  box(INK, 26, 12, 15, 11); box('#a4703f', 27, 13, 13, 9); box('#c18c55', 27, 13, 13, 2); box('#7d5230', 27, 20, 13, 2);
  box(INK, 30, 14, 7, 6); box('#59606c', 31, 15, 5, 4); box('#a9b2ba', 31, 15, 3, 1); box('#7e8792', 32, 16, 3, 2);
  for (let a = 0; a < 40; a++) for (const [r, k] of [[6, '#6e5a30'], [5, '#c0a260'], [4, '#8d7440'], [3, '#d2b878']]) box(k, 50 + Math.round(Math.cos(a / 6.4) * r), 13 + Math.round(Math.sin(a / 6.4) * r * 0.62));
});

/** A flat slab propped up on a notched stick, with a trigger under it. */
const deadfall = () => picture(46, 32, 6, (box) => {
  for (let x = 6; x < 40; x++) for (let y = 24; y < 30; y++) if (((x - 23) / 17) ** 2 + ((y - 27) / 3.4) ** 2 < 1) box(MUD[hash2(3, x >> 1, y) > 0.5 ? 1 : 2], x, y);
  for (let i = 0; i < 34; i++) { // the slab: its left edge rests on the ground, its right edge is up
    const [x, y] = [4 + i, 24 - Math.round(i * 0.52)];
    box(INK, x, y - 8, 1, 10);
    for (let k = 0; k < 8; k++) box(STONE[Math.max(0, Math.min(4, Math.round((k < 3 ? 3.4 : k < 5 ? 2.2 : 1) + (hash2(5, i >> 1, k) - 0.5) * 1.3)))], x, y - 7 + k);
  }
  box(INK, 3, 17, 1, 8); box(INK, 38, 0, 1, 9);
  box(INK, 31, 9, 4, 20); box(WOOD[3], 32, 9, 2, 19); box(WOOD[4], 32, 9, 1, 19); // the prop
  box(INK, 18, 25, 16, 3); box(WOOD[2], 19, 26, 14, 1); // the trigger
});

/** The wall of a hearth: stones in clay, behind the flames. */
const hearthBack = () => picture(64, 34, 3, (box) => {
  box(INK, 4, 8, 56, 24);
  for (let y = 9; y < 31; y++) for (let x = 5; x < 59; x++) box(CLAY[hash2(7, x >> 1, y) > 0.6 ? 1 : 0], x, y);
  [[11, 24, 7, 6], [25, 25, 7, 5], [39, 25, 7, 5], [53, 24, 6, 6], [10, 13, 7, 5], [24, 12, 7, 5], [39, 12, 8, 5], [53, 13, 6, 5]].forEach(([x, y, rx, ry], i) => rock(box, x, y, rx, ry, i + 20));
  for (let x = 12; x < 52; x++) for (let y = 14; y < 31; y++) if (hash2(9, x, y) > 0.62 && ((x - 32) / 20) ** 2 + ((y - 31) / 16) ** 2 < 1) box('#1b1412', x, y); // soot
});

/** Two forked posts and a spit across, in front of the flames. */
const hearthSpit = () => picture(68, 40, 3, (box) => {
  for (const x of [3, 59]) {
    box(INK, x, 6, 6, 33); box(WOOD[2], x + 1, 6, 4, 32); box(WOOD[4], x + 1, 6, 1, 32); box(WOOD[0], x + 4, 6, 1, 32);
    box(INK, x - 2, 0, 4, 9); box(WOOD[2], x - 1, 1, 2, 7); box(INK, x + 4, 0, 4, 9); box(WOOD[2], x + 5, 1, 2, 7);
  }
  box(INK, 0, 7, 68, 4); box(WOOD[3], 1, 8, 66, 1); box(WOOD[1], 1, 9, 66, 1);
});

/** A joint on the spit: raw, done or burnt. */
const joint = ([dark, mid, light]) => picture(11, 15, 0, (box) => {
  box(INK, 4, 0, 3, 5); box('#d9cbb0', 5, 0, 1, 5);
  ['..kkkkk..', '.kmmmmmk.', 'kmllmmmdk', 'kmlmmmmdk', 'kmmmmmddk', 'kmmmmmddk', '.kmmmddk.', '..kkdkk..', '...kkk...'].forEach((row, y) => [...row].forEach((c, x) => c !== '.' && box({ k: INK, m: mid, l: light, d: dark }[c], x + 1, y + 5)));
});

/** Which sides of a channel are open, as in joinsOf(): 16 pictures, dry and wet. */
function channelPiece(joins, wet) {
  return picture(48, 40, 0, (box) => {
    const open = (s) => joins.includes(s);
    const lone = !joins;
    const inside = (x, y, m) => { // m: px the shape is pulled in
      const [dx, dy] = [Math.abs(x - 23.5), Math.abs(y - 20)];
      const hub = dx < 13 - m && dy < 10 - m;
      return hub || (dy < 9 - m && ((open('e') && x > 23) || (open('w') && x < 24) || (lone && dx < 21 - m)))
        || (dx < 12 - m && ((open('s') && y > 19) || (open('n') && y < 21)));
    };
    for (let y = 0; y < 40; y++) for (let x = 0; x < 48; x++) {
      const rough = Math.floor(hash2(31, x >> 1, y >> 1) * 1.9);
      if (inside(x, y, 5)) {
        const deep = !inside(x, y - 3, 5); // the shaded side of the far bank
        const speck = hash2(33, x >> 1, y);
        box(wet ? WATER[deep ? 0 : speck > 0.93 ? 2 : 1] : MUD[deep ? 0 : speck > 0.8 ? 2 : 1], x, y);
      } else if (inside(x, y, 4)) box(MUD[0], x, y);
      else if (inside(x, y, 1 + rough * 0.5)) box(MUD[!inside(x, y - 1, 1.5) || hash2(34, x, y) > 0.8 ? 3 : 2], x, y);
      else if (inside(x, y, 0) && hash2(35, x, y) > 0.5) box(MUD[1], x, y);
    }
    [[7, 9], [40, 31], [38, 9], [9, 31]].forEach(([x, y], i) => inside(x, y, 0) && !inside(x, y, 5) && rock(box, x, y, 3, 2, i + 40)); // stones on the bank
  });
}

/** Adds the pictures to `art`. */
export function addStationArt(art) {
  art.workbench = [bench()];
  art.deadfall = [deadfall()];
  art.hearth_back = [hearthBack()];
  art.hearth_spit = [hearthSpit()];
  for (const [name, ramp] of Object.entries({ rawmeat: ['#8d2c33', '#c4505a', '#eba39c'], cookedmeat: ['#5f3118', '#93542a', '#c98a4c'], burntmeat: ['#17110f', '#2c211d', '#4a3a33'] })) art[`spit_${name}`] = [joint(ramp)];
  for (const wet of [false, true]) for (let k = 0; k < 16; k++) {
    const joins = ['n', 'e', 's', 'w'].filter((_, i) => k & (1 << i)).join('');
    art[`channel_${wet ? 'wet' : 'dry'}_${joins}`] = [channelPiece(joins, wet)];
  }
  art.channel = art.channel_wet_ew;
}

export const WATER_GLINT = WATER[3];
