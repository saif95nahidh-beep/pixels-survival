// Tilled ground: single tiles of 48 x 32 px on the same grid as the water channels. They are kept
// apart from what is built, so a large field costs nothing where nobody farms. No DOM, no canvas.
// Each is {x, y, crop, grown, wet, fed, last, idle}.
import { CROPS } from './farm.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';

export const TILE_W = 48;
export const TILE_H = 32;
const FALLOW = 4; // days until ground that nobody sows is grass again
const LOOSE = new Set(['tallgrass', 'highgrass', 'drytuft', 'fern', 'flower', 'bush', 'reeds', 'steppingstone', 'stump', 'sunflower']); // the hoe clears these away

export const keyAt = (x, y) => `${Math.floor(x / TILE_W)},${Math.floor(y / TILE_H)}`;
export const middleOf = (x, y) => ({ x: (Math.floor(x / TILE_W) + 0.5) * TILE_W, y: (Math.floor(y / TILE_H) + 0.5) * TILE_H });

export class Soil {
  constructor(world) {
    this.world = world;
    this.tiles = new Map();
    this.changes = 0;
  }

  at(x, y) { return this.tiles.get(keyAt(x, y)); }

  /** What stands on a tile: {loose: [what a hoe clears], bar: what is in the way or null} */
  over(x, y) {
    const loose = [];
    let bar = null;
    this.world.eachObject(x - 110, y - 70, x + 110, y + 70, (o, picked) => {
      if (picked || o.lift) return;
      const def = OBJECTS[o.type];
      const [dx, dy] = [Math.abs(o.x - x), Math.abs(o.y - y)];
      const [rx, ry] = def.own ? { farmplot: [66, 34], pen: [96, 62], bridge: [(o.length ?? 96) / 2, 40] }[o.type] ?? [22, 14] : [def.solid * 0.8, def.solid * 0.45];
      if (dx >= TILE_W / 2 + rx - 2 || dy >= TILE_H / 2 + ry - 2) return;
      if (LOOSE.has(o.type) || LOOSE.has(def.like)) loose.push(o);
      else if (def.solid || def.own || def.item || def.use) bar ??= def.tall && def.use === 'gather' ? 'A tree' : ITEMS[def.item ?? o.type]?.name ?? def.name ?? 'Something';
    });
    return { loose, bar };
  }

  /** Why this tile cannot be tilled, or ''. */
  bar(x, y) {
    const { world } = this;
    if (this.at(x, y)) return 'This is tilled already';
    if (world.pits?.at(x, y)) return 'There is a pit here';
    const p = middleOf(x, y);
    if (world.gen.isCave(p.y)) return 'Nothing grows in here';
    for (const a of [-20, 0, 20]) for (const b of [-12, 12]) {
      if (world.gen.isWater(p.x + a, p.y + b)) return 'Not in the water';
      if (world.isCliff(p.x + a, p.y + b)) return 'The ground is too steep here';
    }
    const { bar } = this.over(p.x, p.y);
    return bar ? `${bar} is in the way` : '';
  }

  /** Turns the ground over. Returns the tile, or null. */
  till(x, y) {
    if (this.bar(x, y)) return null;
    const p = middleOf(x, y);
    for (const o of this.over(p.x, p.y).loose) this.world.remove(o);
    return this.put({ ...p, crop: null, grown: 0, wet: 0, fed: 0 });
  }

  put(t) {
    this.tiles.set(keyAt(t.x, t.y), t);
    this.changes++;
    return t;
  }

  /** Is anything growing within this rectangle? */
  sownIn(x, y, rx, ry) { return this.within(x, y, rx, ry).some((t) => t.crop); }

  within(x, y, rx, ry) {
    const out = [];
    for (let j = Math.floor((y - ry) / TILE_H); j <= Math.floor((y + ry - 1) / TILE_H); j++) {
      for (let i = Math.floor((x - rx) / TILE_W); i <= Math.floor((x + rx - 1) / TILE_W); i++) {
        const t = this.tiles.get(`${i},${j}`);
        if (t) out.push(t);
      }
    }
    return out;
  }

  /** Something is built here: the bare soil under it goes. */
  clear(x, y, rx, ry) {
    for (const t of this.within(x, y, rx, ry)) if (!t.crop) this.drop(t);
  }

  drop(t) {
    this.tiles.delete(keyAt(t.x, t.y));
    this.changes++;
  }

  /** Days go by: what nobody sows turns to grass again. */
  pass(days) {
    for (const t of this.tiles.values()) {
      t.idle = t.crop ? 0 : (t.idle ?? 0) + days;
      if (t.idle > FALLOW) this.drop(t);
    }
  }

  /** Which sides have soil beside them: a string such as 'esw', in the order n e s w. */
  joins(t) {
    let s = '';
    if (this.at(t.x, t.y - TILE_H)) s += 'n';
    if (this.at(t.x + TILE_W, t.y)) s += 'e';
    if (this.at(t.x, t.y + TILE_H)) s += 's';
    if (this.at(t.x - TILE_W, t.y)) s += 'w';
    return s;
  }

  // --- Saving: a short row for each tile -------------------------------------------------

  /** How many tiles have something growing in wet earth. */
  get wetCrops() {
    let n = 0;
    for (const t of this.tiles.values()) if (t.crop && t.wet > 0.35) n++;
    return n;
  }

  toJSON() {
    const r = (v) => Math.round((v ?? 0) * 1000) / 1000;
    return [...this.tiles.values()].map((t) => [t.x, t.y, t.crop, r(t.grown), r(t.wet), r(t.fed), t.last ?? null, r(t.idle)]);
  }

  load(rows) {
    this.tiles.clear();
    for (const [x, y, crop, grown, wet, fed, last, idle] of Array.isArray(rows) ? rows : []) {
      if (Number.isFinite(x) && Number.isFinite(y)) this.put({ ...middleOf(x, y), crop: CROPS[crop] ? crop : null, grown: CROPS[crop] ? grown : 0, wet, fed, last: CROPS[last] ? last : undefined, idle });
    }
  }
}
