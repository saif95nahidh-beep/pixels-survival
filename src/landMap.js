// A small picture of the land for the shader: one texel for each 32 px of the world, telling how far into the
// water it is and how much desert, snow and valley. It goes round (texel = cell modulo its size), so walking on
// only adds the cells that come into view, a few at a time. Nothing is allocated while the game runs. No DOM.
import { coreOf } from './worldGen.js';

export const LAND_CELL = 32; // px, as in shaders/common.glsl
export const LAND_SIZE = 128;

export class LandMap {
  constructor() {
    this.data = new Uint8Array(LAND_SIZE * LAND_SIZE * 4);
    this.at = new Int32Array(LAND_SIZE * LAND_SIZE * 2).fill(0x7fffffff); // which cell each texel holds
    this.gen = null;
  }

  /** Looks up cells in view that are not there yet, `most` at a time. Returns whether anything changed. */
  fill(gen, view, most) {
    if (gen !== this.gen) {
      this.gen = gen;
      this.at.fill(0x7fffffff);
    }
    const [x0, y0] = [Math.floor(view.x0 / LAND_CELL) - 1, Math.floor(view.y0 / LAND_CELL) - 1];
    const x1 = Math.min(x0 + LAND_SIZE - 1, Math.floor(view.x1 / LAND_CELL) + 1);
    const y1 = Math.min(y0 + LAND_SIZE - 1, Math.floor(view.y1 / LAND_CELL) + 1);
    let left = most;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = (y & (LAND_SIZE - 1)) * LAND_SIZE + (x & (LAND_SIZE - 1));
        if (this.at[i * 2] === x && this.at[i * 2 + 1] === y) continue;
        if (!left--) return true;
        this.at[i * 2] = x;
        this.at[i * 2 + 1] = y;
        this.look(gen, (x + 0.5) * LAND_CELL, (y + 0.5) * LAND_CELL, i * 4);
      }
    }
    return left < most;
  }

  look(gen, x, y, i) {
    const { data } = this;
    if (gen.isCave(y)) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      return;
    }
    const { hot, cold } = gen.climate(x, y);
    data[i] = Math.max(0, Math.min(255, (16 - gen.riverDistance(x, y)) * 6.4)); // 102 at the bank, 255 from 24 px in
    data[i + 1] = hot * 255;
    data[i + 2] = cold * 255;
    data[i + 3] = coreOf(gen.biomeAt(x, y)) === 'valleys' ? 255 : 0;
  }
}
