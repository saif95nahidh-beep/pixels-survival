// The thing in the hand: where it is gripped, which way its picture points, and turned
// copies of it. Pictures are turned at art size without smoothing, so they stay pixel art.
import { ITEMS } from './items.js';
import { createPixelCanvas } from './palette.js';

const TURN = 15; // degrees between turned copies
const UPRIGHT = -45; // most pictures lie from the handle, low on the left, to the head

// grip: share of the width and height. axis: the way the picture points, in degrees.
const HOLD = {
  tool: { grip: [0.2, 0.8], axis: UPRIGHT },
  spear: { grip: [0.4, 0.6], axis: UPRIGHT },
  rapier: { grip: [0.18, 0.78], axis: UPRIGHT },
  halberd: { grip: [0.3, 0.7], axis: UPRIGHT },
  bow: { grip: [0.3, 0.3], axis: -135, carry: 0, far: true },
  crossbow: { grip: [0.3, 0.7], axis: UPRIGHT },
  pistol: { grip: [0.14, 0.75], axis: 0 },
  musket: { grip: [0.34, 0.68], axis: -28 },
  rivetgun: { grip: [0.2, 0.8], axis: 0, mirror: true },
  lantern: { grip: [0.5, 0.06], still: true },
  shield: { grip: [0.5, 0.45], still: true },
  torch: { grip: [0.14, 0.9], still: true },
  unlitTorch: { grip: [0.2, 0.85], axis: UPRIGHT },
  small: { grip: [0.5, 0.7], still: true, size: 0.6 }, // stones, berries and the like
};

function holdOf(id) {
  if (HOLD[id]) return HOLD[id];
  const item = ITEMS[id];
  if (!item.hand) return HOLD.small;
  if (item.guard) return HOLD.shield;
  return item.throws ? HOLD.spear : HOLD.tool;
}

/** Name of the picture of an item lying about or held, or null. */
export function itemPicture(id, art) {
  if (id.startsWith('ui_')) return art[id] ? id : null;
  const name = id === 'torch' ? 'torch' : id === 'unlitTorch' ? 'torch_unlit' : `${id}_ground`;
  return art[name] ? name : art[id] ? id : null;
}

const cache = new Map();

/** A copy of a picture turned about its grip, which ends up in the middle. */
function turned(name, s, hold, degrees) {
  const step = hold.still ? 0 : ((Math.round(degrees / TURN) % 24) + 24) % 24;
  const key = `${name} ${step} ${hold.size ?? 1}`;
  let img = cache.get(key);
  if (img) return img;
  const size = hold.size ?? 1;
  const [gx, gy] = [Math.round(s.w * hold.grip[0]), Math.round(s.h * hold.grip[1])];
  const r = Math.ceil(Math.hypot(Math.max(gx, s.w - gx), Math.max(gy, s.h - gy)) * size) + 1;
  img = createPixelCanvas(r * 2, r * 2, (c) => {
    c.imageSmoothingEnabled = false;
    c.translate(r, r);
    c.rotate((step * TURN * Math.PI) / 180);
    c.scale(hold.mirror ? -size : size, size);
    c.drawImage(s.img, s.sx, s.sy, s.w, s.h, -gx, -gy, s.w, s.h);
  });
  cache.set(key, img);
  return img;
}

/** Draws an item gripped at (x, y), pointing `angle` degrees (0 ahead, -90 up). Turned to the left when flip is set. carried: it is not in use. */
export function drawHeld(r, id, x, y, angle, flip, alpha = 1, carried = false) {
  if (!ITEMS[id] || ITEMS[id].places) return; // nobody carries a hut in one hand
  const name = itemPicture(id, r.art);
  if (!name) return;
  const hold = holdOf(id);
  if (hold.carry !== undefined && carried) angle = hold.carry;
  const img = turned(name, r.art[name][0], hold, angle - (hold.axis ?? angle));
  r.image(img, 0, 0, img.width, img.height, Math.round(x) - img.width / 2, Math.round(y) - img.height / 2, flip, alpha);
}

/** Is it held out in the other hand when used? */
export const inFarHand = (id) => !!HOLD[id]?.far;

/** Which act fits a weapon: throwing is decided by the caller. */
export function strikeWith(id) {
  return ITEMS[id]?.throws || id === 'rapier' || id === 'flintknife' || id === 'bronzeknife' || id === 'bonedagger' ? 'spear' : 'swing';
}
