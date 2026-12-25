// Moves animals of which there is only one picture. Each picture has a rig: where its legs are, and
// where its head begins. From that this makes the frames of a walk, a gallop, breathing, a twitching
// ear, a head in the grass or an animal asleep, by shifting rows and columns of px by whole numbers.
// Every frame is made once, the first time it is needed, and kept in `art` beside the pictures.
import { createPixelCanvas } from './palette.js';

/**
 * As drawn in assets/packs.png, in px.
 *   top    the row where the legs begin     legs   five borders between which the four legs are, or three for two legs
 *   head   the column where the neck begins, counted towards the nose      left   the picture looks to the left
 */
export const RIGS = {
  deer_0: { top: 42, legs: [0, 7, 20, 31, 41], head: 34 },
  goat_0: { top: 32, legs: [1, 8, 18, 26, 32], head: 28 }, kid: { top: 22, legs: [8, 14, 20, 28, 33], head: 21 },
  fox_0: { top: 28, legs: [16, 24, 35, 46, 52], head: 42 }, dog_0: { top: 26, legs: [2, 12, 24, 35, 43], head: 34 },
  wolf_0: { top: 29, legs: [9, 19, 31, 43, 51], head: 44 }, alpha_0: { top: 31, legs: [9, 20, 34, 46, 56], head: 48 },
  polarwolf: { top: 36, legs: [12, 22, 33, 46, 58], head: 24, left: true }, lynx_0: { top: 28, legs: [8, 19, 30, 42, 50], head: 40 },
  bear_0: { top: 47, legs: [0, 19, 40, 61, 82], head: 62 }, boar_0: { top: 32, legs: [5, 15, 28, 42, 49], head: 44 },
  sheep_0: { top: 28, legs: [1, 9, 19, 29, 37], head: 32 }, sheep_1: { top: 24, legs: [0, 8, 16, 25, 31], head: 27 }, lamb: { top: 21, legs: [6, 12, 17, 24, 29], head: 18 },
  cow_1: { top: 31, legs: [4, 15, 29, 43, 53], head: 48 }, calf: { top: 33, legs: [16, 26, 37, 49, 58], head: 27, left: true },
  pig_0: { top: 21, legs: [2, 10, 20, 31, 38], head: 34 }, mule: { top: 41, legs: [5, 13, 28, 42, 49], head: 46 },
  horse_0: { top: 51, legs: [23, 33, 48, 67, 79], head: 30, left: true }, horse_1: { top: 44, legs: [19, 28, 42, 57, 67], head: 25, left: true },
  camel_0: { top: 51, legs: [33, 44, 58, 74, 84], head: 34, left: true },
  hen_0: { top: 25, legs: [7, 15, 24], head: 19 }, hen_1: { top: 29, legs: [5, 14, 22], head: 10, left: true }, rooster: { top: 34, legs: [13, 22, 32], head: 24 },
  // As drawn in assets/homestead.png.
  ram: { top: 27, legs: [3, 9, 19, 30, 37], head: 27 }, ewe: { top: 24, legs: [2, 9, 18, 27, 33], head: 32 }, lamb2: { top: 16, legs: [1, 5, 10, 16, 21], head: 14 },
  goat2: { top: 28, legs: [2, 8, 17, 27, 32], head: 28 }, kid2: { top: 18, legs: [1, 5, 10, 16, 20], head: 13 },
  cow3: { top: 28, legs: [5, 13, 27, 40, 47], head: 41 }, calf2: { top: 15, legs: [3, 7, 13, 21, 25], head: 19 }, sow: { top: 24, legs: [6, 13, 25, 37, 43], head: 34 }, piglet: { top: 11, legs: [2, 6, 11, 16, 19], head: 12 },
  hen2: { top: 21, legs: [7, 13, 19], head: 19 }, rooster2: { top: 28, legs: [13, 19, 27], head: 19 }, cat_walk: { top: 21, legs: [0, 5, 10, 15, 20], head: 15 },
  pheasant_0: { top: 34, legs: [31, 38, 46], head: 39 }, vulture_0: { top: 41, legs: [13, 23, 33], head: 18, left: true }, quail: { top: 23, legs: [8, 12, 19], head: 15 },
};

const TAU = Math.PI * 2;
const NONE = [0, 0, 0, 0];
const GAIT = [0, 0.5, 0.75, 0.25]; // when each foot of a walk is off the ground, as shares of a stride
const GALLOP = [0, 0.12, 0.5, 0.62];
export const FRAMES = { walk: 4, stalk: 4, gallop: 4, idle: 4, graze: 2, alert: 2, sleep: 2, attack: 2, hurt: 1 };

/** How a pose bends a body whose legs are `leg` px long. k: which frame. All in px but sx and sy. */
export function bendOf(pose, k, leg) {
  const stride = (gait, far, high) => ({
    swing: gait.map((g) => Math.round(Math.sin((k / 4 + g) * TAU) * far)),
    lift: gait.map((g) => Math.max(0, Math.round(Math.cos((k / 4 + g) * TAU) * high))),
  });
  const reach = Math.max(1.5, leg * 0.26);
  switch (pose) {
    case 'walk': return { ...stride(GAIT, reach, 2), drop: k % 2, nod: k % 2 };
    case 'stalk': return { ...stride(GAIT, reach, 1), drop: Math.round(leg * 0.24) + (k % 2), nod: 3 };
    case 'gallop': return { ...stride(GALLOP, reach * 1.7, 3), drop: k === 1 ? 1 : 0, nod: [-1, 0, 1, 0][k], sx: [1.06, 1, 0.94, 1][k], sy: [0.96, 1, 1.05, 1][k] };
    case 'idle': return [{}, { drop: 1 }, { ear: 1 }, { drop: 1, tail: 2 }][k];
    case 'graze': return { nod: Math.round(leg * 0.62) + 2 + k, drop: 1 };
    case 'alert': return { nod: -2, ear: k, tail: k ? -2 : 0 };
    case 'sleep': return { drop: leg - 4, nod: k ? 4 : 5, tail: 2 };
    case 'attack': return k ? { sx: 1.1, sy: 0.95, nod: 1 } : { sx: 0.95, sy: 0.93, drop: 2, nod: 2 };
    case 'hurt': return { drop: 2, nod: -4, sx: 0.94, tail: 3 };
    default: return {};
  }
}

const PAD = 10;

/** The picture s bent as told. rig can be left out: then only its size changes. */
function bent(s, rig, { swing = NONE, lift = NONE, drop = 0, nod = 0, ear = 0, tail = 0, sx = 1, sy = 1 }, turned, wet) {
  const { w, h } = s;
  const [W, H] = [w + PAD * 2, h + PAD];
  const body = createPixelCanvas(W, H, (c) => {
    c.imageSmoothingEnabled = false;
    const put = (x, y, bw, bh, dx, dy) => bw > 0 && bh > 0 && c.drawImage(s.img, s.sx + x, s.sy + y, bw, bh, PAD + x + dx, PAD + y + dy, bw, bh);
    if (!rig) return put(0, 0, w, h, 0, 0);
    const { top, legs, head, left } = rig;
    const long = h - top;
    // Legs first: each row a little further along than the one above it.
    for (let i = 0; i + 1 < legs.length; i++) {
      const [x0, x1] = [Math.round(legs[i]), Math.round(legs[i + 1])];
      for (let y = top; y < h; y++) put(x0, y, x1 - x0, 1, Math.round(((left ? -1 : 1) * swing[i] * (y - top)) / long), y - lift[i] < top ? 0 : -lift[i]);
    }
    // The body over them, column by column: the neck reaches further down the nearer the nose, the tail likewise.
    const [first, last] = [Math.round(legs[0]), Math.round(legs[legs.length - 1])];
    const neck = left ? head : w - head;
    const rear = left ? w - last : first;
    const ears = Math.round(h * 0.13);
    for (let x = 0; x < w; x++) {
      const towards = left ? head - x : x - head;
      const behind = left ? x - last : first - x;
      let dy = drop;
      if (towards > 0) dy += Math.round(nod * Math.min(1, (towards / neck) * 1.5));
      else if (behind > 0 && rear > 3) dy += Math.round(tail * (behind / rear));
      const deep = x >= first && x < last ? top + 1 : h - Math.max(0, dy);
      const e = towards > neck * 0.2 ? ear : 0;
      if (e) {
        put(x, 0, 1, ears, left ? 1 : -1, dy);
        put(x, ears, 1, deep - ears, 0, dy);
      } else put(x, 0, 1, deep, 0, dy);
    }
    return undefined;
  });
  const cut = wet ? Math.max(3, Math.round((rig ? h - rig.top : h * 0.3) * 0.5)) : 0;
  const [bw, bh] = [Math.round(W * sx * (turned ? 0.86 : 1)), Math.round(H * sy)];
  const tall = bh - (wet ? cut + s.foot : 0);
  if (bw === W && bh === H && !cut) return { img: body, sx: 0, sy: 0, w: W, h: H, foot: s.foot };
  const img = createPixelCanvas(bw, tall, (c) => {
    c.imageSmoothingEnabled = false;
    c.drawImage(body, 0, 0, W, H, 0, 0, bw, bh);
  });
  return { img, sx: 0, sy: 0, w: bw, h: tall, foot: wet ? 0 : s.foot };
}

/**
 * The name in `art` of a picture in a pose, made on the first call. shown: what animalFrame() returned.
 * A picture that is not there is left as it is: framesOf() has something for every name.
 */
export function posed(art, { sprite, pose = null, k = 0, turned = false }, wet = false) {
  if (!pose && !turned && !wet) return sprite;
  const key = `${sprite}~${pose ?? ''}${k}${turned ? 't' : ''}${wet ? 'w' : ''}`;
  if (art[key]) return key;
  const s = art[sprite]?.[0];
  if (!s?.img) return sprite;
  const rig = RIGS[sprite];
  art[key] = [bent(s, rig, pose ? (rig ? bendOf(pose, k, s.h - rig.top) : squash(pose, k)) : {}, turned, wet)];
  return key;
}

/** Small and legless ones, and pictures that show the pose already, only change their shape. */
function squash(pose, k) {
  if (pose === 'walk' || pose === 'stalk') return [{ sy: 0.95, sx: 1.04 }, {}, { sy: 1.05, sx: 0.97 }, {}][k];
  if (pose === 'gallop') return [{ sx: 1.07, sy: 0.94 }, {}, { sx: 0.94, sy: 1.06 }, {}][k];
  if (pose === 'attack') return k ? { sx: 1.08, sy: 0.97 } : { sx: 0.95, sy: 0.95 };
  if (pose === 'hurt') return { sx: 0.92, sy: 0.96 };
  if (pose === 'alert') return { sy: 1.05 };
  return k % 2 ? { sy: 0.96 } : {}; // breath
}
