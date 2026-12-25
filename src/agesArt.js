// Houses, animals, fields and machines of Phase 6, cut by tools/extract_ages.py.
import { AGES_ATLAS } from './agesAtlas.js';
import { GARMENTS } from './garments.js';
import { createPixelCanvas } from './palette.js';
import { garmentPicture } from './survivor.js';

// px of a picture below the line its foot stands on. Houses are seen from a corner.
const FOOT = { house1: 10, house3: 26, house4: 26, house6: 26, house7: 26, granary: 18, castle: 40, market: 14, well: 8, caravel: 14, locomotive: 8, blastfurnace: 8, field_wheat: 18 };

/** Adds the pictures to `art`. */
export async function addAgesArt(art, url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const sheet = createPixelCanvas(image.width, image.height, (ctx) => ctx.drawImage(image, 0, 0));
  art.blastfurnace = art.smelter; // the brick tower; the first smelter is a paler, smaller one
  for (const [name, [sx, sy, w, h]] of Object.entries(AGES_ATLAS)) art[name] = [{ img: sheet, sx, sy, w, h, foot: FOOT[name] ?? 3 }];
  // Animals: which of them look to the left, and their young.
  const facing = (name, left) => Object.assign(art[name][0], { left });
  art.fowl = [facing('hen_brown', true), facing('hen', false)];
  art.sheep = [facing('sheep', true)];
  art.goat = [facing('goat', false), facing('goat_white', true)];
  art.dog = [facing('dog', true)];
  for (const k of ['fowl', 'sheep', 'goat']) art[`${k}_young`] = art[k].map((f) => ({ ...resized(f, 0.62), left: f.left }));
  const s = art.smelter[0];
  art.smelter = [resized(s, 0.82)];
  art.laboratory = art.house7;
  // Icons of things that are drawn in parts.
  art.hut = art.house1;
  art.farmplot = art.field_carrot;
  art.palisade = art.palisade_x;
  art.stonewall = art.stonewall_x;
  art.bridge = art.bridge_wood_x;
  art.pen = art.pen_front;
  art.waterwheel = art.wheel0;
  for (const [id, g] of Object.entries(GARMENTS)) if (g.later) art[g.icon ?? id] ??= [garmentPicture(id)];
}

function resized(s, k) {
  const [w, h] = [Math.round(s.w * k), Math.round(s.h * k)];
  return { img: createPixelCanvas(w, h, (c) => {
    c.imageSmoothingEnabled = false;
    c.drawImage(s.img, s.sx, s.sy, s.w, s.h, 0, 0, w, h);
  }), sx: 0, sy: 0, w, h, foot: s.foot };
}
