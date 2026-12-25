// Items and buildings of all ages, cut from the asset sheets by tools/extract_items.py.
import { ITEM_ATLAS } from './itemAtlas.js';
import { createPixelCanvas } from './palette.js';

/** Copies the sheet into an offscreen canvas and adds its sprites to `art`. */
export async function addItemArt(art, url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const sheet = createPixelCanvas(image.width, image.height, (ctx) => ctx.drawImage(image, 0, 0));
  for (const [name, [sx, sy, w, h]] of Object.entries(ITEM_ATLAS)) {
    art[name] = [{ img: sheet, sx, sy, w, h, foot: 3 }];
  }
}
