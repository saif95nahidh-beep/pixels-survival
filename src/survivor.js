// Draws a person as layers: body, clothes, head, beard, hair, hood.
//
//   composeSurvivor(look, outfit) -> { front: [frame], side: [frame], ... }
//
// The result has the same shape as any other art set, so the player, the preview on
// the character screen and (later) villagers all use it the same way. Body shading
// comes from the asset sheet through bodyData.js; everything worn or grown is drawn here.
import { CLOTH, LINE, hex, inEllipse, noise, shade } from './cloth.js';
import { GARMENTS } from './garments.js';
import { paintBelt, paintGear } from './gear.js';
import { POSES, shrink } from './poses.js';
import { makeCanvas } from './sprites.js';

export const SKIN_TONES = [
  { id: 'fair', name: 'Fair', ramp: hex('8a5240 c98a68 eebb94 fbdcb8') },
  { id: 'tan', name: 'Medium Tan', ramp: hex('7a4430 b87550 e5a472 f6c592') },
  { id: 'golden', name: 'Golden', ramp: hex('6b3d26 a26a42 c98f5d e0b07c') },
  { id: 'bronze', name: 'Bronze', ramp: hex('57301f 8a5236 b17048 cd9064') },
  { id: 'umber', name: 'Umber', ramp: hex('3f231a 683d2a 8a563b a8714f') },
  { id: 'deep', name: 'Deep', ramp: hex('2a1712 472a20 63402f 805743') },
];

export const HAIR_COLORS = [
  { id: 'black', name: 'Black', ramp: hex('0f0e12 1c1a20 2d2a31 49444c') },
  { id: 'darkbrown', name: 'Dark Brown', ramp: hex('24140e 3a2318 55351f 7a5232') },
  { id: 'chestnut', name: 'Chestnut', ramp: hex('33140d 55241a 773727 9d5138') },
  { id: 'red', name: 'Red', ramp: hex('4c1a0e 86351a b45027 d8793f') },
  { id: 'lightbrown', name: 'Light Brown', ramp: hex('472a16 744a28 9b6a3c c08f58') },
  { id: 'straw', name: 'Straw', ramp: hex('6b4a1e a27a34 cda651 ebcf83') },
  { id: 'grey', name: 'Grey', ramp: hex('3b3b3f 5f5f64 85858a aaaaad') },
  { id: 'silver', name: 'Silver', ramp: hex('5c5f66 858992 aeb2ba d3d6dc') },
  { id: 'white', name: 'White', ramp: hex('83837f b3b2ac dcdad2 f8f6ee') },
];

export const HAIR_STYLES = [
  'Wild Shaggy', 'Cropped', 'Shaven', 'Swept Back', 'Long Straight', 'Long Wavy',
  'Ponytail', 'Topknot', 'Twin Braids', 'Mohawk', 'Curly', 'Dreadlocks',
];

export const BEARDS = ['None', 'Rugged Scruff', 'Moustache', 'Goatee', 'Short Beard', 'Full Beard', 'Long Beard'];

// How many pixel columns each side of the middle gains or loses.
export const BUILDS = [
  { id: 'lean', name: 'Lean', width: -1 },
  { id: 'athletic', name: 'Athletic', width: 0 },
  { id: 'sturdy', name: 'Sturdy', width: 1 },
];
export const BODIES = {
  male: { name: 'Male', width: 0 },
  female: { name: 'Female', width: -1 },
  custom: { name: 'Custom', width: 0 },
};

const PAD_X = 12;
const PAD_TOP = 14;
const PAD_BOTTOM = 2;

// --- Head shapes ------------------------------------------------------------
// Heads are drawn on the grid of the sheet's standing poses: the front head is centred
// on x = 16, the side head (facing right) on x = 10.5. y = 0 is the top of the hair.

const SKULL_FRONT = { 2: 4, 3: 6, 4: 7, 5: 7, 15: 8, 16: 7, 17: 7, 18: 6, 19: 5, 20: 4, 21: 3 };
const SKULL_SIDE = {
  2: [7, 14], 3: [5, 16], 4: [4, 17], 5: [3, 17], 14: [4, 18], 15: [4, 18], 16: [5, 18],
  17: [6, 18], 18: [8, 17], 19: [9, 17], 20: [10, 15],
};

function skullSpan(view, y) {
  if (y < 2 || y > (view === 'side' ? 20 : view === 'back' ? 20 : 21)) return null;
  if (view === 'side') return SKULL_SIDE[y] ?? [3, 18];
  const half = SKULL_FRONT[y] ?? 8;
  return [16 - half, 16 + half];
}

const inSkull = (view, x, y) => {
  const s = skullSpan(view, y);
  return !!s && x >= s[0] && x <= s[1];
};

/** Hair hugging the head: v is how far it stands off, the rest is where it stops. */
function cap(view, x, y, { v, line, side, nape, jag = 0 }) {
  const j = jag ? Math.round(noise(x >> 1, 3) * jag) : 0;
  if (view === 'side') {
    if (!inEllipse(x, y, 10.5, 10, 8.4 + v, 8.6 + v)) return false;
    if (y < line + j + (x > 15 ? 1 : 0)) return true;
    return x < 11 - Math.max(0, y - side) * 0.6 && y <= nape + j && !(x > 6 && x < 10 && y > 11 && y < 16 && v < 2.4);
  }
  if (!inEllipse(x, y, 16, 10, 8.4 + v, 8.6 + v)) return false;
  if (view === 'back') return y <= nape + j;
  return y < line + j || (Math.abs(x - 16) > 6.4 && y <= side + j);
}

/** Hair hanging past the shoulders: a curtain of half width w, down to len. */
function curtain(view, x, y, len, w, wave = 0) {
  const bend = wave ? Math.round(Math.sin(y * 0.75) * wave) : 0;
  const end = len + Math.round(noise(x, 9) * 4);
  if (y < 8 || y > end) return false;
  if (view === 'side') return x + bend >= 1 - w && x + bend <= 8 - Math.max(0, y - 20) * 0.12;
  return Math.abs(x + bend - 16) <= 8.4 + w - Math.max(0, y - len + 6) * 0.35;
}

function braid(x, y, cx, top, len) {
  if (y < top || y > len) return false;
  return Math.abs(x - cx) <= ((y - top) % 5 === 4 ? 0.6 : 1.7);
}

// Each style: front(view, x, y) is drawn over head and body, back(view, x, y) behind the body.
const STYLES = [
  {
    front: (v, x, y) => {
      const a = Math.atan2(y - 10, x - (v === 'side' ? 10.5 : 16));
      const spike = 1.6 + Math.abs(Math.sin(a * 5.5 + 0.6)) * 1.9; // tufts all round
      return cap(v, x, y, { v: spike, line: 9, side: 15, nape: 21, jag: 3 });
    },
  },
  { front: (v, x, y) => cap(v, x, y, { v: 0.5, line: 7, side: 11, nape: 17 }) },
  { shaven: true, front: () => false },
  {
    front: (v, x, y) => cap(v, x, y, { v: 1.4, line: v === 'side' ? 7 : 6, side: 12, nape: 21 })
      || (v === 'back' && curtain(v, x, y, 25, -3)) || (v === 'side' && y > 10 && y < 25 && x > 0 && x < 6),
  },
  {
    front: (v, x, y) => cap(v, x, y, { v: 1.2, line: 9 - (Math.abs(x - 16) < 2 && v === 'front' ? 3 : 0), side: 20, nape: 21 })
      || (v !== 'front' && curtain(v, x, y, 36, 0.8)),
    back: (v, x, y) => v === 'front' && curtain(v, x, y, 34, 1.6),
  },
  {
    front: (v, x, y) => cap(v, x, y, { v: 2, line: 9, side: 20, nape: 21, jag: 3 })
      || (v !== 'front' && curtain(v, x, y, 33, 1.6, 1.3)),
    back: (v, x, y) => v === 'front' && curtain(v, x, y, 32, 2.8, 1.3),
  },
  {
    front: (v, x, y) => cap(v, x, y, { v: 1, line: 7, side: 12, nape: 18 })
      || (v === 'side' && (inEllipse(x, y, 0, 13, 3, 4) || inEllipse(x, y, -1.5, 21, 2.6, 7)))
      || (v === 'back' && inEllipse(x, y, 16, 20, 3, 11)),
  },
  {
    front: (v, x, y) => cap(v, x, y, { v: 0.8, line: 7, side: 12, nape: 18 })
      || inEllipse(x, y, v === 'side' ? 7 : 16, -2.5, 3.6, 3.6),
  },
  {
    front: (v, x, y) => cap(v, x, y, { v: 1.1, line: 9 - (Math.abs(x - 16) < 2 && v === 'front' ? 3 : 0), side: 16, nape: 20 })
      || (v === 'side' ? braid(x, y, 7, 17, 36) : braid(x, y, 7, 16, 37) || braid(x, y, 25, 16, 37)),
  },
  {
    shaven: true,
    front: (v, x, y) => {
      if (v !== 'side') return Math.abs(x - 16) < 2.6 && y > -5 + Math.abs(x - 16) && y < (v === 'back' ? 21 : 8);
      const a = Math.atan2(y - 10, x - 10.5);
      const d = Math.hypot(x - 10.5, y - 10);
      return d > 6 && d < 12.6 + ((Math.round(a * 9) & 1) ? 1.4 : 0) && y < 19 && (a < -0.75 || a > 2.5);
    },
  },
  {
    front: (v, x, y) => cap(v, x + Math.sin(y * 1.1) * 0.9, y + Math.sin(x * 1.1) * 0.9, { v: 3.3, line: 8, side: 18, nape: 21 }),
  },
  {
    front: (v, x, y) => {
      if (cap(v, x, y, { v: 1.4, line: 8, side: 14, nape: 19 })) return true;
      const col = ((x % 3) + 3) % 3;
      const len = 29 + Math.round(noise(Math.floor(x / 3), 4) * 8);
      if (col === 2 || y < 12 || y > len) return false;
      if (v === 'side') return x >= 0 && x <= 8;
      return v === 'back' ? Math.abs(x - 16) <= 9 : Math.abs(x - 16) > 6.5 && Math.abs(x - 16) <= 10;
    },
  },
];

/** How much the hair of each style curls: 0.1 where nothing is said. */
const CURLS = { 0: 0.19, 5: 0.17, 10: 0.24, 9: 0.06, 11: 0.05 };

/** How strongly beard hair covers a face pixel: 0 none, 1 solid. */
function beardAt(style, view, x, y) {
  if (!style || view === 'back') return 0;
  const front = view === 'front';
  const mouth = front ? y === 18 && Math.abs(x - 16) < 2 : y === 17 && x > 16;
  const onFace = inSkull(view, x, y);
  const across = front ? Math.abs(x - 16) : 17.5 - x; // distance from the middle of the mouth
  const jaw = onFace && (front ? y >= 18 || (y >= 14 && across > 6) || (y >= 16 && across > 5) : x > 9 && (y >= 17 || (y >= 12 && x < 12)));
  const lip = front ? (y === 17 && across < 4.5) || (y === 16 && across < 3.5) : (y === 16 || y === 15) && x > 13 && onFace;
  const chin = front ? y >= 19 && across < 2.6 && y <= 22 : y >= 18 && x > 13 && y <= 21 && x < 18;
  const hang = (len, half) => (front
    ? y > 19 && y <= len && across < half - Math.max(0, y - 21) * (half / (len - 19))
    : y > 18 && y <= len && x > 11 + Math.max(0, y - 20) * 0.35 && x < 18 - Math.max(0, y - 20) * 0.18);
  switch (style) {
    case 1: return jaw || lip ? 0.38 : 0;
    case 2: return lip ? 1 : 0;
    case 3: return lip || chin ? 1 : 0;
    case 4: return (jaw && !mouth) || lip ? 1 : 0;
    case 5: return (jaw && !mouth) || lip || hang(25, 7) ? 1 : 0;
    default: return (jaw && !mouth) || lip || hang(33, 7) ? 1 : 0;
  }
}

// --- Painting -----------------------------------------------------------------

/** One pose being painted. Head and body coordinates are the sheet's own. */
class Figure {
  constructor(pose, wide) {
    this.w = pose.w + PAD_X * 2;
    this.h = pose.h + PAD_TOP + PAD_BOTTOM;
    this.data = new Uint8ClampedArray(this.w * this.h * 4);
    this.wide = wide;
    [this.view, this.hx, this.hy] = pose.head;
  }

  set(x, y, c) {
    x += PAD_X;
    y += PAD_TOP;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = 255;
  }

  /** Same, in head coordinates. */
  head(x, y, c) { this.set(x + this.hx, y + this.hy, c); }

  has(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[(y * this.w + x) * 4 + 3] > 0;
  }

  /** Paints a head-space mask with strands, light from above, and a dark lower edge. */
  mass(test, ramp, { seed = 1, x0 = -10, x1 = 40, y0 = -13, y1 = 40, grain = 0.3, dark = 0, line = true, locks = 0 } = {}) {
    const on = (x, y) => test(this.view, x, y);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!on(x, y)) {
          // A line where this layer lies over something already painted.
          if (line && this.has(x + this.hx + PAD_X, y + this.hy + PAD_TOP) && on(x, y - 1)) this.head(x, y, shade(ramp, 0).map((c) => c * 0.75));
          continue;
        }
        const mid = this.view === 'side' ? 9 : 15;
        const strand = noise(Math.round(x + (x - mid) * y * 0.012), y >> 2, seed) + noise(x, y >> 1, seed + 1) * 0.5;
        let t = 0.6 - dark - Math.max(0, y - 2) * 0.012 - Math.abs(x - mid) * 0.018 + strand * grain;
        if (y > 1 && y < 6) t += 0.14;
        if (locks) { // locks that curl: each has a lit back and a dark hollow beside it
          const swirl = Math.sin(x * 1.15 + Math.sin(y * 0.8 + seed) * 1.7 + (x < mid ? y : -y) * 0.5);
          t += swirl * locks + (swirl > 0.82 && y < 13 ? 0.16 : 0);
        }
        if (!on(x, y + 1) || !on(x - 1, y) || !on(x + 1, y)) t -= 0.2;
        this.head(x, y, shade(ramp, t));
      }
    }
  }

  /** Adds a dark line around the figure, except where the art already ends in one. */
  outline() {
    const open = (x, y) => this.has(x, y) && this.data[(y * this.w + x) * 4] !== LINE[0];
    const edge = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!this.has(x, y) && (open(x - 1, y) || open(x + 1, y) || open(x, y - 1) || open(x, y + 1))) edge.push([x, y]);
      }
    }
    for (const [x, y] of edge) this.set(x - PAD_X, y - PAD_TOP, LINE);
  }

  /** Light from the upper left catches the edges on that side; the far edges fall into shade. */
  rim() {
    const { w, h, data } = this;
    const before = data.slice();
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h || !before[(y * w + x) * 4 + 3] ? 0 : before[(y * w + x) * 4] === LINE[0] && before[(y * w + x) * 4 + 1] === LINE[1] ? 1 : 2);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        if (at(x, y) !== 2) continue;
        const sky = (dx, dy) => at(x + dx, y + dy) === 1 && !at(x + dx * 2, y + dy * 2);
        const k = sky(-1, 0) || sky(0, -1) ? 0.2 : sky(1, 0) || sky(0, 1) ? -0.17 : 0;
        if (!k) continue;
        const i = (y * w + x) * 4;
        const to = k > 0 ? [255, 236, 200] : [58, 28, 52];
        for (let c = 0; c < 3; c++) data[i + c] = before[i + c] + (to[c] - before[i + c]) * Math.abs(k);
      }
    }
  }

  frame(pose) {
    const img = makeCanvas(this.w, this.h);
    img.getContext('2d').putImageData(new ImageData(this.data, this.w, this.h), 0, 0);
    return { img, sx: 0, sy: 0, w: this.w, h: this.h, foot: 2 + PAD_BOTTOM, hand: pose.hand, far: pose.far };
  }
}

/** Colour of one clothed or bare body pixel. */
function bodyColor(name, pose, x, y, part, t, skin, outfit, fromSole) {
  const kind = part.toLowerCase();
  const bare = part !== kind;
  const { torso, legs, feet } = outfit;
  const view = pose.head[0];
  const mid = view === 'side' ? 13 + (name === 'side' ? 0 : 5) : 16;
  const thread = ((x + y) & 1 ? 0.035 : -0.035) + (y % 3 === 0 ? -0.03 : 0); // plain weave
  const fold = kind === 't' && y > 30 ? Math.sin(x * 0.55 + y * 0.62) * 0.07 : kind === 'k' ? Math.sin(x * 1.25) * 0.09 : 0;
  const weave = noise(x, y >> 1, 31) * 0.16 + thread + fold;
  const cloth = (ramp, lift = 0) => shade(ramp, (bare ? t * 0.55 + 0.2 : t * 0.75 + 0.14) + weave + lift);

  if (torso === 'fiberTunic') {
    const neckline = view === 'front' && kind === 't' && y < 28 && Math.abs(x - 16) < 28 - y - 0.5 && y > 21;
    if (kind === 't' && view === 'front' && Math.abs(x - 16) === 7 + ((y - 23) >> 2) && y < 32 && y % 3 !== 0) return shade(CLOTH.rope, 0.45); // the shoulder seams
    if (kind === 't' && view === 'front' && y < 29 && Math.abs(x - 16) < 29 - y + 0.5) return cloth(CLOTH.fiber, -0.2);
    if (kind === 't' && !neckline) return cloth(CLOTH.fiber, y < 26 ? 0.1 : noise(x >> 1, y >> 1, 57) > 0.42 ? -0.2 : 0);
    if (kind === 'a' && y < 32 + (x & 1)) return cloth(CLOTH.fiber, y > 30 ? -0.18 : 0);
    if (kind === 'k' && y < (legs ? 50 : 53) + (x % 3)) return cloth(CLOTH.fiber, -0.06);
    if (neckline) return shade(skin, 0.62);
  }
  const sewn = laterCloth({ torso, kind, view, x, y, mid, t, weave, skin });
  if (sewn) return sewn;
  if (torso === 'hauberk') {
    const ring = (x + (y >> 1)) & 1 ? 0.18 : -0.14;
    if (kind === 'b') return shade(CLOTH.leather, t * 0.6 + 0.3 + (y & 1 ? 0.1 : 0));
    if (kind === 't' || (kind === 'a' && y < 42) || (kind === 'k' && y < 56 + (x & 1))) return shade(CLOTH.steel, t * 0.58 + 0.12 + ring);
  }
  if (torso === 'chainmail' || torso === 'breastplate') {
    const plate = torso === 'breastplate';
    const ring = plate ? 0 : ((x + (y >> 1)) & 1 ? 0.16 : -0.14);
    if (kind === 't') {
      const ridge = plate && view === 'front' ? 0.2 - Math.abs(x - mid) * 0.035 : 0;
      return shade(CLOTH.iron, t * 0.6 + 0.24 + ring + ridge);
    }
    if (kind === 'a' && y < (plate ? 28 : 34)) return shade(CLOTH.iron, t * 0.6 + (plate ? 0.32 : 0.16) + ring);
    if (kind === 'k' && y < (plate ? 47 : 51)) return shade(CLOTH.iron, t * 0.5 + 0.14 + (plate ? (y % 3 ? 0 : -0.2) : ring));
  }
  if (torso === 'furVest') {
    const low = kind === 'k' && y < 47;
    if (kind === 't' || kind === 'b' || low) {
      const tuft = weave * 1.4;
      if (view === 'front') {
        const d = Math.abs(x - mid);
        if (d < 2 && !low) return kind === 'b' ? cloth(CLOTH.wrap) : shade(skin, 0.55 + weave * 0.5);
        if (d < 4) return shade(CLOTH.trim, 0.6 + tuft);
      }
      if (low || y < 24) return shade(CLOTH.trim, 0.55 + tuft);
      if (view === 'side' && kind === 't' && !pose.mx && pose.parts[y][x + 2] === '#' && x > 12) return shade(CLOTH.trim, 0.6 + tuft);
      return shade(CLOTH.fur, 0.3 + t * 0.4 + tuft);
    }
    if (kind === 'a' && y < 25) return shade(CLOTH.trim, 0.5 + tuft0(x, y));
  }
  if (legs === 'hideTrousers' && (kind === 'k' || kind === 'l')) {
    const seam = kind === 'l' && y % 9 === 0 ? -0.12 : 0;
    return shade(CLOTH.hide, (bare ? t * 0.6 + 0.12 : t * 0.6 + 0.2) + weave * 0.8 + seam);
  }
  if (feet === 'leatherBoots' && (kind === 'f' || (kind === 'l' && y > 60))) {
    if (kind === 'f' && fromSole < 1) return shade(CLOTH.boot, 0);
    return shade(CLOTH.boot, (kind === 'l' && y < 63 ? 0.95 : t * 0.55 + 0.3) + weave * 0.6);
  }
  if (feet === 'barkSandals' && kind === 'f') {
    if (fromSole < 2) return shade(CLOTH.bark, 0.55 + weave);
    if (fromSole % 3 === 2) return shade(CLOTH.bark, 0.95 + weave);
  }
  if ((feet === null || feet === 'barkSandals') && !legs && kind === 'l' && y > 61) { // strips of hide wound round the shin
    return shade(CLOTH.wrap, t * 0.5 + 0.3 + ((y + (x >> 2)) % 3 === 0 ? -0.24 : 0.08) + weave * 0.6 + (y === 62 ? 0.2 : 0));
  }
  if (kind === 'a' && (y === 44 || y === 46) && !/labSuit|tabard|explorerCoat/.test(torso ?? '')) return shade(CLOTH.rope, 0.35 + t * 0.3); // cord round the wrist
  if (bare) return shade(skin, t * 0.95 + 0.04 + (noise(x >> 1, y >> 1, 71) > 0.44 ? -0.14 : 0) + (kind === 'l' && y > 57 && y < 60 ? 0.08 : 0)); // some dirt, and the knees
  if (kind === 'b') return shade(CLOTH.rope, t * 0.6 + 0.15 + ((x + y) % 3) * 0.13);
  return shade(CLOTH.wrap, t);
}

const TEAL = [64, 158, 168];
const BRASS = [226, 184, 84];

/** Clothes of the later ages. Returns null where they leave the body as it is. */
function laterCloth({ torso, kind, view, x, y, mid, t, weave, skin }) {
  const d = Math.abs(x - mid);
  const lit = (ramp, lift = 0, grain = 0.5) => shade(ramp, t * 0.62 + 0.24 + weave * grain + lift);
  const neck = view === 'front' && kind === 't' && y < 26 && d < 26 - y && y > 21;
  switch (torso) {
    case 'woolTunic':
      if (neck) return shade(skin, 0.62);
      if (kind === 't') return y < 24 || (view === 'front' && y < 29 && d === Math.max(0, 27 - y)) ? lit(CLOTH.linen, -0.1) : lit(CLOTH.wool);
      if (kind === 'a' && y < 38) return y > 35 ? lit(CLOTH.linen, -0.1) : lit(CLOTH.wool, -0.04);
      if (kind === 'k' && y < 53) return y > 50 ? lit(CLOTH.linen, -0.14) : lit(CLOTH.wool, -0.1);
      return null;
    case 'jerkin': // hunters and archers: a leather jerkin over a shirt
      if (neck) return shade(skin, 0.62);
      if (kind === 't') return (view === 'front' && d === 0) || y === 39 ? lit(CLOTH.leather, -0.2) : lit(CLOTH.jerkin, y < 25 ? 0.12 : 0);
      if (kind === 'a' && y < 36) return lit(CLOTH.linen, -0.24 + (y > 33 ? -0.15 : 0));
      if (kind === 'a' && y > 38 && y < 47) return lit(CLOTH.leather, y % 3 ? 0 : -0.2); // bracers
      if (kind === 'b') return d < 2 && view === 'front' ? BRASS : lit(CLOTH.leather, -0.1, 0.3);
      return kind === 'k' && y < 54 ? lit(CLOTH.jerkin, (y > 51 ? -0.25 : -0.08) + (x % 5 ? 0 : -0.15)) : null;
    case 'leatherArmor': // boiled leather in bands, with caps over the shoulders
      if (neck) return shade(skin, 0.62);
      if (kind === 't') return y % 5 === 0 ? lit(CLOTH.leather, -0.32) : view === 'front' && d === 0 ? lit(CLOTH.leather, -0.24) : view === 'front' && d === 5 && y % 5 === 2 ? BRASS : lit(CLOTH.leather, y < 26 ? 0.16 : 0.04);
      if (kind === 'a' && y < 30) return y % 4 === 0 ? lit(CLOTH.leather, -0.3) : lit(CLOTH.leather, 0.2);
      if (kind === 'a' && y < 36) return lit(CLOTH.linen, -0.26);
      if (kind === 'a' && y > 38 && y < 47) return lit(CLOTH.leather, y % 3 ? 0.04 : -0.2);
      if (kind === 'b') return d < 2 && view === 'front' ? BRASS : lit(CLOTH.leather, -0.24, 0.3);
      return kind === 'k' && y < 53 ? lit(CLOTH.leather, x % 4 ? -0.04 : -0.3) : null;
    case 'apron': // smiths: a scorched leather apron, sleeves rolled up, gloves
      if ((kind === 't' || kind === 'k') && view !== 'back' && (view === 'side' ? x > mid - 4 : d < 7) && y > 25) return lit(CLOTH.apron, (noise(x >> 1, y >> 1, 83) > 0.36 ? -0.22 : 0) + (y === 26 ? 0.2 : 0));
      if (kind === 't') return neck ? shade(skin, 0.62) : lit(CLOTH.soot);
      if (kind === 'a') return y < 34 ? lit(CLOTH.soot, y > 31 ? 0.15 : 0) : y > 43 ? lit(CLOTH.leather, -0.12) : null;
      if (kind === 'b') return lit(CLOTH.leather, 0.1, 0.3);
      return kind === 'k' && y < 60 ? lit(CLOTH.soot, -0.1) : null;
    case 'robe': // elders: long, plain and warm
      if (kind === 'a') return y < 41 ? lit(CLOTH.robe, y > 38 ? -0.2 : 0) : null;
      if (kind === 'b') return lit(CLOTH.rope, ((x + y) % 3) * 0.1);
      return neck ? shade(skin, 0.62) : /[tkl]/.test(kind) && y < 67 ? lit(CLOTH.robe, (kind === 't' ? 0.04 : -0.06) + (y > 64 ? -0.2 : 0)) : null;
    case 'shaman': // a hide dress with beads
      if (kind === 't') return neck ? shade(skin, 0.62) : view !== 'back' && (y === 27 || y === 30) && d < 8 ? (x & 1 ? [196, 72, 52] : [232, 214, 170]) : lit(CLOTH.jerkin);
      if (kind === 'a' && y < 30) return lit(CLOTH.jerkin, x & 1 ? -0.2 : 0);
      if (kind === 'b') return x % 3 === 0 ? [82, 158, 152] : lit(CLOTH.leather);
      return kind === 'k' ? lit(CLOTH.jerkin, y > 50 && x & 1 ? -0.3 : -0.05) : null;
    case 'tabard':
      if (kind === 'a') return y < 27 ? lit(CLOTH.iron, 0.18, 0.2) : shade(CLOTH.iron, t * 0.6 + 0.12 + ((x + (y >> 1)) & 1 ? 0.16 : -0.1));
      if (kind === 't' || kind === 'b' || (kind === 'k' && y < 53)) {
        const cross = view !== 'side' && (d < 2 || (y > 27 && y < 31 && d < 6)) && y > 23 && y < 40;
        if (cross) return lit(CLOTH.scarlet, 0.1);
        return kind === 'b' ? lit(CLOTH.hide, 0, 0.3) : lit(CLOTH.linen, y > 50 ? -0.28 : 0.02);
      }
      return kind === 'l' ? shade(CLOTH.iron, t * 0.6 + 0.16 + (y % 6 ? 0 : -0.2)) : null;
    case 'explorerCoat':
      if (kind === 't' && view === 'front' && d < 3) return (y & 3) === 0 && d === 2 ? BRASS : lit(CLOTH.linen, 0.02);
      if (kind === 't') return y < 24 ? lit(CLOTH.hide, 0.2) : lit(CLOTH.scarlet);
      if (kind === 'a' && y < 42) return y > 37 ? lit(CLOTH.linen) : lit(CLOTH.scarlet, -0.04);
      if (kind === 'b') return d < 2 && view === 'front' ? BRASS : lit(CLOTH.hide, -0.05, 0.3);
      if (kind === 'k' && y < 52) return view === 'front' && d < 2 ? lit(CLOTH.hide) : lit(CLOTH.scarlet, y > 50 ? 0.2 : -0.1);
      return null;
    case 'overalls': {
      const strap = view === 'side' ? x > mid - 4 && x < mid - 1 : d > 3 && d < 6;
      if (kind === 't') return y > 29 || strap ? (y === 30 && strap && view === 'front' ? BRASS : lit(CLOTH.denim)) : neck ? shade(skin, 0.62) : lit(CLOTH.linen);
      if (kind === 'a' && y < 36) return lit(CLOTH.linen, y > 34 ? -0.2 : -0.05);
      return kind === 'b' || kind === 'k' || kind === 'l' ? lit(CLOTH.denim, kind === 'b' ? -0.12 : -0.04) : null;
    }
    case 'labSuit':
      if (kind === 't') return (view === 'front' && d === 0) || y === 30 ? TEAL : lit(CLOTH.suit, 0.08, 0.2);
      if (kind === 'a' && y < 42) return y === 28 || y === 41 ? TEAL : lit(CLOTH.suit, 0, 0.2);
      if (kind === 'b') return lit(CLOTH.iron, -0.1, 0.2);
      return kind === 'k' || kind === 'l' ? lit(CLOTH.suit, y > 45 ? -0.12 : 0, 0.2) : null;
    default: return null;
  }
}

const TORSO_DARK = { leatherArmor: CLOTH.leather, hauberk: CLOTH.iron, jerkin: CLOTH.jerkin, apron: CLOTH.apron, robe: CLOTH.robe, shaman: CLOTH.jerkin, furVest: CLOTH.fur, chainmail: CLOTH.iron, breastplate: CLOTH.iron, woolTunic: CLOTH.wool, tabard: CLOTH.iron, explorerCoat: CLOTH.scarlet, overalls: CLOTH.denim, labSuit: CLOTH.iron };
const tuft0 = (x, y) => noise(x, y, 5) * 0.4;

function soleDistance(pose, x, y) {
  let d = 0;
  while (/[Ff]/.test(pose.parts[y + d + 1]?.[x] ?? '')) d++;
  return d;
}

function paintBody(fig, name, pose, skin, outfit) {
  const middle = pose.middle ?? (fig.view === 'side' ? (name === 'side' ? 9 : 17) : 16);
  for (let y = 0; y < pose.h; y++) {
    for (let x = 0; x < pose.w; x++) {
      const part = pose.parts[y][x];
      if (part === '.') continue;
      const mx = pose.mx?.[y][x] ?? x; // the same spot on the resting body
      const my = pose.my?.[y][x] ?? y;
      let c = LINE;
      if (part === '#') {
        // Creases inside a garment take the garment's own dark tone.
        const around = [pose.parts[y - 1]?.[x], pose.parts[y + 1]?.[x], pose.parts[y][x - 1], pose.parts[y][x + 1]];
        const buried = around.every((p) => p && p !== '.');
        if (outfit.legs && my > 50 && buried) c = shade(CLOTH.hide, 0.12);
        if (outfit.torso && my < 38 && buried && !/[aA]/.test(around.join(''))) c = shade(TORSO_DARK[outfit.torso] ?? CLOTH.fiber, 0.34);
      } else c = bodyColor(name, pose, mx, my, part, parseInt(pose.light[y][x], 16) / 15, skin, outfit, soleDistance(pose, x, y));
      // Build: slide each half in or out, and fill or drop the columns at the middle.
      const side = x < middle ? -1 : 1;
      const nx = fig.view === 'side' && side > 0 ? x : x + side * fig.wide; // half as much in profile
      if (fig.wide < 0 && fig.view !== 'side' && x === middle) continue;
      fig.set(nx, y, c);
      if (fig.wide > 0 && Math.abs(x - middle) <= 1) for (let k = 0; k <= fig.wide; k++) if (fig.view !== 'side' || side < 0) fig.set(x + side * k, y, c);
    }
  }
}

function paintHead(fig, skin, hair, look, mood) {
  const { view } = fig;
  const pale = mood === 'cold' ? 0.22 : 0;
  const shaven = STYLES[look.hair].shaven;
  for (let y = 2; y <= 22; y++) {
    const span = skullSpan(view, y);
    const above = skullSpan(view, y - 1);
    if (!span) {
      if (above) for (let x = above[0]; x <= above[1]; x++) if (view !== 'back') fig.head(x, y, LINE); // under the chin
      continue;
    }
    for (let x = span[0]; x <= span[1]; x++) {
      const edge = Math.min(x - span[0], span[1] - x);
      let t = 0.86 - (edge < 1 ? 0.2 : edge < 2 ? 0.08 : 0) - (y > 18 ? 0.08 : 0) + noise(x, y, 3) * 0.05;
      if (view === 'back' && y > 17) t -= 0.2;
      let c = shade(skin, t);
      const scalp = view === 'side' ? y < 8 || (x < 10 && y < 17) : view === 'back' ? y < 17 : y < 7 || (edge < 2 && y < 12);
      if (shaven && scalp) c = c.map((v, k) => v * 0.6 + hair[1][k] * 0.4);
      if (view !== 'back' && y > 13 && y < 18) { // warm cheeks, blue with cold
        const cheek = view === 'side' ? Math.abs(x - 13) < 2 && y > 14 : Math.abs(Math.abs(x - 16) - 5.5) < 1.6 && y > 14;
        if (cheek) c = c.map((v, k) => v + ([206, 92, 72][k] - v) * 0.2);
      }
      if (view === 'front' && (x < 16) === false && noise(x, y, 19) > 0.36 && x > 19 && y > 14 && y < 18 && !look.beard) c = c.map((v) => v * 0.84); // a smudge
      if (pale) c = c.map((v, k) => v + ([150, 178, 214][k] - v) * pale);
      fig.head(x, y, c);
    }
    // Chin corners need a line too, where the jaw overhangs the neck.
    if (above && y > 16 && view !== 'back') {
      for (let x = above[0]; x < span[0]; x++) fig.head(x, y, LINE);
      for (let x = above[1]; x > span[1]; x--) fig.head(x, y, LINE);
    }
  }
  const dark = shade(skin, 0.3);
  if (view === 'side') {
    for (const [x, y, t] of [[7, 12, 0.9], [8, 12, 0.8], [7, 13, 0.7], [8, 13, 0.4], [7, 14, 0.8], [8, 14, 0.5], [8, 15, 0.6]]) fig.head(x, y, shade(skin, t));
    for (let y = 11; y < 16; y++) fig.head(6, y, dark);
    eye(fig, 16, skin, mood, look, 1);
    for (let x = 14; x < 18; x++) fig.head(x, mood === 'hurt' && x < 16 ? 9 : 10, hair[0]);
    if (mood === 'happy') for (const [x, y] of [[16, 17], [17, 16], [15, 17]]) fig.head(x, y, dark);
    else if (mood === 'hurt') for (const [x, y] of [[16, 17], [17, 17], [16, 18], [17, 18]]) fig.head(x, y, [92, 26, 30]);
    else { fig.head(17, 17, dark); fig.head(16, 17, dark); }
    fig.head(19, 14, shade(skin, 0.8)); // nose
    fig.head(19, 15, shade(skin, 0.62));
    return;
  }
  for (const side of [-1, 1]) { // ears
    for (let y = 12; y < 16; y++) fig.head(16 + side * 9, y, shade(skin, y === 15 ? 0.45 : 0.72));
    if (view === 'back') continue;
    eye(fig, 16 + side * 4, skin, mood, look, side);
    for (let x = 2; x < 7; x++) fig.head(16 + side * x, (mood === 'hurt' ? x < 4 : mood === 'cold' ? x > 4 : x > 5) ? 11 : 10, hair[0]); // brows
    if (old(look)) { // the lines of a long life
      fig.head(16 + side * 7, 15, shade(skin, 0.5));
      fig.head(16 + side * 5, 16, shade(skin, 0.6));
      fig.head(16 + side * 4, 17, shade(skin, 0.55));
    }
  }
  if (view === 'front') {
    for (const y of [12, 13, 14]) fig.head(16, y, shade(skin, 0.96)); // the bridge of the nose
    fig.head(15, 15, shade(skin, 0.72));
    fig.head(16, 15, shade(skin, 0.86));
    fig.head(17, 15, shade(skin, 0.5));
    if (mood === 'hurt') {
      for (let x = 14; x < 19; x++) for (const y of [18, 19]) fig.head(x, y, y === 18 && x > 14 && x < 18 ? [244, 232, 214] : [92, 26, 30]);
    } else {
      for (let x = 14; x < 19; x++) fig.head(x, mood === 'happy' && (x === 14 || x === 18) ? 17 : mood === 'cold' && x & 1 ? 17 : 18, dark);
      if (mood === 'happy') for (const x of [15, 16, 17]) fig.head(x, 19, [178, 84, 70]);
      else for (const x of [15, 16, 17]) fig.head(x, 19, shade(skin, 0.62));
    }
  }
  if (view !== 'back' && mood === 'cold') for (const y of [8, 9, 10]) fig.head(view === 'side' ? 12 : 24, y, [150, 206, 238]); // a cold drop
}

const old = (look) => look.hairColor === 'grey' || look.hairColor === 'white' || look.hairColor === 'silver';

/** One eye, three px wide: a dark lid, the white, and a brown iris with a glint. side: -1 left, 1 right. */
function eye(fig, x, skin, mood, look, side) {
  const lid = shade(skin, 0.12);
  if (mood === 'sleep' || mood === 'blink' || mood === 'happy') { // shut: a curve, upwards for a smile
    for (const d of [-1, 0, 1]) fig.head(x + d, mood === 'happy' ? (d ? 14 : 13) : (d ? 13 : 14), lid);
    return;
  }
  if (mood === 'hurt') { // pressed shut
    for (const d of [-1, 0, 1]) fig.head(x + d, 13 + (d * side < 0 ? 1 : 0), lid);
    fig.head(x + side, 12, lid);
    return;
  }
  for (const d of [-1, 0, 1]) fig.head(x + d, 12, LINE);
  for (const y of [13, 14]) {
    fig.head(x - 1, y, y === 13 ? [246, 238, 226] : [216, 200, 188]);
    fig.head(x, y, y === 13 ? [30, 16, 14] : [104, 60, 34]);
    fig.head(x + 1, y, fig.view === 'side' ? [58, 32, 24] : y === 13 ? [246, 238, 226] : [216, 200, 188]);
  }
  fig.head(x, 15, shade(skin, 0.68));
  if (look.body === 'female') { fig.head(x + side * 2, 12, LINE); fig.head(x + side * 2, 11, LINE); } // lashes
}

function paintBeard(fig, skin, hair, style, mood) {
  for (let y = 12; y <= 34; y++) {
    for (let x = 4; x <= 28; x++) {
      const cover = beardAt(style, fig.view, x, y);
      if (!cover) {
        if (cover === 0 && y > 20 && beardAt(style, fig.view, x, y - 1) === 1) fig.head(x, y, LINE);
        continue;
      }
      const thick = style === 1 ? cover * (noise(x, y, 15) > 0 ? 0.8 : 0.3) : cover; // scruff lets the skin through
      const h = shade(hair, 0.5 + noise(x, y >> 1, 13) * 0.5 - (y > 20 ? 0.06 : 0));
      const s = shade(skin, 0.75);
      fig.head(x, y, h.map((v, k) => v * thick + s[k] * (1 - thick)));
    }
  }
  if (fig.view !== 'front') return;
  for (const [x, t] of [[15, 0.72], [16, 0.86], [17, 0.5]]) fig.head(x, 15, shade(skin, t)); // the nose and mouth stay in sight
  for (let x = 14; x < 19; x++) fig.head(x, mood === 'happy' && (x === 14 || x === 18) ? 17 : 18, shade(skin, 0.1));
  if (mood === 'hurt') for (const x of [15, 16, 17]) { fig.head(x, 18, [244, 232, 214]); fig.head(x, 19, [92, 26, 30]); }
}

function paintHood(fig, FUR = CLOTH.wolf, beast = true) {
  const { view } = fig;
  const ear = (x, y, cx) => beast && y > -8 && y < 3 && Math.abs(x - cx) < (y + 9) * 0.42;
  const hood = (v, x, y) => {
    if (v === 'side') {
      if (ear(x, y, 7)) return true;
      const shell = inEllipse(x, y, 10, 10, 11, 12) && !(x > 11 && y > 8) && y < 22;
      const drape = y > 12 && y < 30 + noise(x, 2) * 5 && x > -2 - (y - 12) * 0.05 && x < 9 - Math.max(0, y - 22) * 0.5;
      return shell || drape || inEllipse(x, y, 17, 5.5, 6, 3.4);
    }
    if (ear(x, y, 8) || ear(x, y, 24)) return true;
    const shell = inEllipse(x, y, 16, 10, 11, 12.5);
    const drape = y > 12 && y < 28 + noise(x, 2) * 4 && Math.abs(x - 16) < 10 + (y - 12) * 0.12;
    if (v === 'back') return shell || (y > 12 && y < 34 - Math.abs(x - 16) * 0.8 && Math.abs(x - 16) < 11);
    const face = y > 8 && inEllipse(x, y, 16, 14.5, 6.6, 8.2);
    return (shell || drape) && !face && !(y > 20 && Math.abs(x - 16) < 6.5 + (y - 20) * 0.2);
  };
  fig.mass(hood, FUR, { seed: 77, grain: beast ? 0.42 : 0.16, locks: beast ? 0.1 : 0 });
  if (!beast) return;
  const SNOUT = FUR === CLOTH.wolf ? CLOTH.muzzle : CLOTH.jerkin;
  const dot = (x, y, ramp, t) => fig.head(x, y, shade(ramp, t));
  if (view === 'front') {
    for (let y = 1; y < 9; y++) for (let x = 13; x < 20; x++) if (Math.abs(x - 16) < 1.6 + y * 0.2) dot(x, y, SNOUT, 0.75 - Math.abs(x - 16) * 0.16 + noise(x, y, 8) * 0.3);
    for (const x of [15, 16, 17]) { dot(x, 7, FUR, 0); dot(x, 8, FUR, 0); }
    for (const s of [-1, 1]) {
      fig.head(16 + s * 5, 3, [214, 164, 60]);
      fig.head(16 + s * 4, 3, LINE);
      fig.head(16 + s * 5, 2, LINE);
      for (let y = -4; y < 1; y++) dot(16 + s * 8, y, FUR, 0.05);
    }
  } else if (view === 'side') {
    for (let x = 15; x < 24; x++) for (let y = 6; y < 9; y++) if (hood(view, x, y)) dot(x, y, SNOUT, 0.6 + noise(x, y, 8) * 0.3);
    for (const [x, y] of [[22, 4], [22, 5], [23, 5]]) dot(x, y, FUR, 0);
    fig.head(15, 3, [214, 164, 60]);
    fig.head(16, 3, LINE);
    for (let y = -4; y < 1; y++) dot(7, y, FUR, 0.05);
  }
}

const find = (list, id) => list.find((e) => e.id === id) ?? list[1];

function paintHelmet(fig, metal = CLOTH.steel) {
  const { view } = fig;
  const helmet = (v, x, y) => {
    if (v === 'side') return inEllipse(x, y, 10, 9, 11, 11) && (y < 8 || (x < 9 && y < 18));
    const shell = inEllipse(x, y, 16, 9, 11, 11.5);
    if (v === 'back') return shell && y < 19;
    return shell && (y < 8 || (Math.abs(x - 16) > 6.5 && y < 18) || (Math.abs(x - 16) < 1.6 && y < 14));
  };
  fig.mass(helmet, metal, { seed: 91, grain: 0.1 });
  const cx = view === 'side' ? 10 : 16;
  for (let x = -1; x < 33; x++) {
    if (!helmet(view, x, 7)) continue;
    fig.head(x, 7, shade(metal, 0.12)); // the brow band, with rivets
    fig.head(x, 6, shade(metal, x % 4 ? 0.62 : 1));
  }
  for (let y = -2; y < 6; y++) { // a ridge over the crown, and a glint beside it
    fig.head(cx, y, shade(metal, 0.95));
    fig.head(cx + 1, y, shade(metal, 0.3));
    if (y > 0) fig.head(cx - 5, y, shade(metal, 1));
  }
}

/** Open helmets, by what they are made of. */
const METALS = { ironHelmet: CLOTH.steel, bronzeHelmet: CLOTH.bronze };
/** Hoods: the fur or cloth, and whether a beast's head is still on it. */
const HOODS = { wolfHood: [CLOTH.wolf, true], bearHood: [CLOTH.bear, true], clothHood: [CLOTH.leather, false] };

/** Helmets no hair shows under. */
const CLOSED = new Set(['greatHelm', 'plateHelm']);

const HATS = {
  /** A wide brim and a round crown. */
  strawHat(fig) {
    const cx = fig.view === 'side' ? 10 : 16;
    fig.mass((v, x, y) => inEllipse(x, y, cx, 1, 8.2, 7.5) && y < 5, CLOTH.straw, { seed: 61, grain: 0.35 });
    fig.mass((v, x, y) => inEllipse(x, y, cx + (v === 'side' ? 1 : 0), 5.5, 14.5, 3.1), CLOTH.straw, { seed: 62, grain: 0.4 });
    for (let x = cx - 8; x <= cx + 8; x++) fig.head(x, 3, shade(CLOTH.scarlet, 0.5));
  },
  /** Closed steel with a slit and a red plume. */
  greatHelm(fig) {
    const { view } = fig;
    const cx = view === 'side' ? 10 : 16;
    fig.mass((v, x, y) => inEllipse(x, y, cx - (v === 'side' ? 5 : 0), -5, v === 'side' ? 8 : 3.4, 5.4), CLOTH.scarlet, { seed: 63, grain: 0.5 });
    fig.mass((v, x, y) => inEllipse(x, y, cx, 9, 10.2, 11.5) || (y > 8 && y < 22 && Math.abs(x - cx) < 9.6), CLOTH.iron, { seed: 64, grain: 0.08 });
    if (view === 'back') return;
    const span = view === 'side' ? [12, 19] : [9, 23];
    for (let x = span[0]; x <= span[1]; x++) for (const y of [11, 12]) fig.head(x, y, LINE);
    if (view === 'front') for (let y = 3; y < 21; y++) if (y < 10 || y > 13) fig.head(16, y, shade(CLOTH.straw, 0.55));
    for (const x of view === 'side' ? [13, 16] : [12, 14, 18, 20]) for (const y of [16, 18]) fig.head(x, y, LINE);
  },
  /** Polished plate: a rounded visor with breaths, a ridge and a collar. */
  plateHelm(fig) {
    const { view } = fig;
    const cx = view === 'side' ? 10 : 16;
    fig.mass((v, x, y) => inEllipse(x, y, cx, 8.5, 10.4, 11.5) || (y > 8 && y < 21 && Math.abs(x - cx) < 9.8) || (y > 19 && y < 24 && Math.abs(x - cx) < 11.5), CLOTH.steel, { seed: 69, grain: 0.06 });
    for (let y = -3; y < 8; y++) { fig.head(cx, y, shade(CLOTH.steel, 1)); fig.head(cx + 1, y, shade(CLOTH.steel, 0.35)); }
    for (let x = cx - 10; x <= cx + 10; x++) fig.head(x, 20, shade(CLOTH.steel, 0.16));
    if (view === 'back') return;
    const span = view === 'side' ? [11, 20] : [9, 23];
    for (let x = span[0]; x <= span[1]; x++) { fig.head(x, 10, LINE); fig.head(x, 11, LINE); fig.head(x, 9, shade(CLOTH.steel, 0.95)); }
    for (const x of view === 'side' ? [13, 15, 17] : [11, 13, 19, 21]) for (const y of [15, 17]) fig.head(x, y, LINE);
  },
  /** A strip of linen wound round the head, with a loose end. */
  headwrap(fig) {
    const cx = fig.view === 'side' ? 10 : 16;
    fig.mass((v, x, y) => inEllipse(x, y, cx, 7, 10.4, 9.4) && y < 8, CLOTH.linen, { seed: 67, grain: 0.2 });
    for (let x = cx - 10; x <= cx + 10; x++) for (const y of [0, 3, 6]) if (inEllipse(x, y, cx, 7, 9.6, 9)) fig.head(x, y + (x > cx ? 1 : 0), shade(CLOTH.linen, 0.3));
    if (fig.view !== 'front') fig.mass((v, x, y) => y > 6 && y < 23 && Math.abs(x - (v === 'side' ? 0 : 20) + (y - 8) * 0.1) < 2, CLOTH.linen, { seed: 68, dark: 0.1 });
  },
  /** A band with beads and three feathers. */
  featherBand(fig) {
    const side = fig.view === 'side';
    const cx = side ? 10 : 16;
    for (const [dx, lean, tall] of [[-7, -0.35, 11], [-5, -0.1, 13], [-8, -0.7, 9]]) {
      for (let k = 0; k < tall; k++) {
        const x = Math.round(cx + dx + lean * k);
        const c = k > tall - 4 ? [44, 36, 34] : k > tall - 6 ? [176, 52, 42] : [232, 224, 206];
        for (const w of [-1, 0, 1]) if (k > 1 || !w) fig.head(x + w, 5 - k, w === 1 ? c.map((v) => v * 0.78) : c);
      }
    }
    for (let x = cx - 9; x <= cx + 8; x++) for (const y of [6, 7]) fig.head(x, y, x % 3 ? shade(CLOTH.leather, y === 6 ? 0.8 : 0.4) : y === 6 ? [82, 168, 160] : [204, 82, 54]);
  },
  hardHat(fig) {
    const { view } = fig;
    const cx = view === 'side' ? 10 : 16;
    fig.mass((v, x, y) => inEllipse(x, y, cx, 7, 11, 10.5) && y < 7, CLOTH.suit, { seed: 65, grain: 0.05 });
    fig.mass((v, x, y) => (y === 7 || y === 8) && (v === 'side' ? x > -2 && x < 24 : Math.abs(x - 16) < 12), CLOTH.suit, { seed: 66, grain: 0.05, dark: 0.2 });
    if (view === 'back') return;
    for (let x = view === 'side' ? 12 : 10; x <= (view === 'side' ? 19 : 22); x++) for (const y of [2, 3, 4]) fig.head(x, y, y === 2 ? [150, 214, 220] : TEAL);
  },
};

/** One garment by itself, for the crafting panel: what it changes on a standing body. */
export function garmentPicture(id) {
  const { slot } = GARMENTS[id];
  const pose = POSES.front();
  const none = { head: null, torso: null, legs: null, feet: null };
  const paint = (outfit) => {
    const fig = new Figure(pose, 0);
    paintBody(fig, 'front', pose, SKIN_TONES[1].ramp, outfit);
    if (METALS[outfit.head]) paintHelmet(fig, METALS[outfit.head]);
    else HATS[outfit.head]?.(fig);
    fig.outline();
    return fig;
  };
  const [a, b] = [paint(none), paint({ ...none, [slot]: id })];
  let [x0, y0, x1, y1] = [b.w, b.h, 0, 0];
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const i = (y * b.w + x) * 4;
      const row = y - PAD_TOP;
      const line = b.data[i] === LINE[0] && slot === 'torso' && row > 20 && row < 54; // the seams inside
      if (b.data[i + 3] && (line || [0, 1, 2, 3].some((k) => a.data[i + k] !== b.data[i + k]))) {
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      } else b.data[i + 3] = 0;
    }
  }
  return { ...b.frame(pose), sx: x0, sy: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, foot: 2 };
}

const MOODS = ['blink', 'happy', 'cold', 'hurt'];

/**
 * Every frame of one survivor, by the names in poses.js. Each is painted the first time it is asked for.
 * The standing poses also come with a face: 'front~blink', 'front~happy', 'front~cold', 'front~hurt'.
 * look: see DEFAULT_LOOK. outfit: {head, torso, legs, feet}, each a garment id or null, and {back, off}: see gear.js.
 * size: 1 for a grown body, less for a child.
 */
export function composeSurvivor(look, outfit, size = 1) {
  const art = {};
  const faces = ['front', 'side', 'front_breath', 'side_breath'].flatMap((n) => MOODS.map((m) => `${n}~${m}`));
  for (const name of [...Object.keys(POSES), ...faces]) {
    let set = null;
    Object.defineProperty(art, name, { enumerable: true, get: () => (set ??= [paintFrame(name, look, outfit, size)]) });
  }
  return art;
}

function paintFrame(full, look, outfit, size) {
  const [name, face] = full.split('~');
  const skin = find(SKIN_TONES, look.skin).ramp;
  const hair = find(HAIR_COLORS, look.hairColor).ramp;
  const style = STYLES[look.hair];
  const wide = Math.max(-2, find(BUILDS, look.build).width + BODIES[look.body].width);
  const pose = shrink(POSES[name](), size);
  if (pose.lying) outfit = { ...outfit, back: null, off: null };
  const mood = face ?? pose.face;
  const fig = new Figure(pose, wide);
  const hood = HOODS[outfit.head];
  paintGear(fig, pose, outfit, true);
  if (style.back && !hood) fig.mass(style.back, hair, { seed: 5, dark: 0.16, line: false, locks: 0.12 });
  if (fig.view === 'front' && hood) fig.mass((v, x, y) => y > 14 && y < 30 && Math.abs(x - 16) < 11, hood[0], { seed: 78, dark: 0.3, line: false });
  paintBody(fig, pose.base ?? name, pose, skin, outfit);
  if (size === 1) paintBelt(fig, pose, outfit);
  paintHead(fig, skin, hair, look, mood);
  if (look.beard) paintBeard(fig, skin, hair, look.beard, mood);
  if (hood) paintHood(fig, ...hood);
  else if (METALS[outfit.head]) paintHelmet(fig, METALS[outfit.head]);
  else if (CLOSED.has(outfit.head)) HATS[outfit.head](fig);
  else fig.mass(HATS[outfit.head] ? (v, x, y) => y > 4 && style.front(v, x, y) : style.front, hair, { seed: 5, locks: CURLS[look.hair] ?? 0.1 });
  if (!CLOSED.has(outfit.head)) HATS[outfit.head]?.(fig);
  paintGear(fig, pose, outfit, false);
  fig.outline();
  fig.rim();
  const frame = fig.frame(pose);
  if (fig.view !== 'side') frame.hand = [pose.hand[0] + (fig.view === 'front' ? wide : -wide), pose.hand[1]];
  return pose.lying ? laid(frame) : frame;
}

/** The same picture lying on the ground, head to the left. */
function laid(s) {
  const img = makeCanvas(s.h, s.w);
  const c = img.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.setTransform(0, -1, 1, 0, 0, s.w); // a quarter turn, px for px
  c.drawImage(s.img, 0, 0);
  return { img, sx: 0, sy: 0, w: s.h, h: s.w, foot: Math.round(s.w * 0.36), hand: [0, -8], far: null };
}

export const DEFAULT_LOOK = { body: 'male', build: 'athletic', skin: 'tan', hair: 0, hairColor: 'darkbrown', beard: 1 };

/** Replaces anything unknown in a saved look with the default. */
export function cleanLook(look = {}) {
  const ok = (list, id) => list.some((e) => e.id === id);
  const d = DEFAULT_LOOK;
  return {
    body: BODIES[look.body] ? look.body : d.body,
    build: ok(BUILDS, look.build) ? look.build : d.build,
    skin: ok(SKIN_TONES, look.skin) ? look.skin : d.skin,
    hair: HAIR_STYLES[look.hair] ? look.hair : d.hair,
    hairColor: ok(HAIR_COLORS, look.hairColor) ? look.hairColor : d.hairColor,
    beard: BEARDS[look.beard] ? look.beard : d.beard,
  };
}
