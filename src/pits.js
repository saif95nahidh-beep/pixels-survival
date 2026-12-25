// Holes dug with a shovel, on the same grid as the fields. Rain, a canal, a river or a vessel fills
// them; full ones water the fields around, and animals drink there. No DOM, no canvas.
// Each is {x, y, water 0..1}. Tiles that touch are one pool and share their water.
import { SIDES, cellOf } from './grid.js';
import { wetChannels } from './irrigation.js';
import { TILE_H, TILE_W, keyAt, middleOf } from './soil.js';

export const PIT = {
  damp: 0.12, // from this much on the ground in it is mud
  full: 0.45, // and from this much on it is a pool
  rain: 9, // how fast a downpour fills it, in fills a day
  dries: 0.12, // of a fill a day, three times as fast in the desert
  runs: 14, // how fast a canal or a river fills it, in fills a day
  near: 118, // px to the fields it waters
};
const RINSE = 6; // tiles one full pit tile can water by hand

/** What a pit is now: dug_dry, dug_damp or water_pit. */
export const pitState = (t) => (t.water >= PIT.full ? 'water_pit' : t.water >= PIT.damp ? 'dug_damp' : 'dug_dry');
export const isPool = (t) => t.water >= PIT.full;

export class Pits {
  constructor(world) {
    this.world = world;
    this.tiles = new Map();
    this.changes = 0; // counts what was dug, filled in, or became a pool or stopped being one
  }

  at(x, y) { return this.tiles.get(keyAt(x, y)); }

  /** Why nobody can dig here, or ''. */
  bar(x, y) {
    const { soil } = this.world;
    if (this.at(x, y)) return 'There is a pit already';
    if (soil.at(x, y)?.crop) return 'Crops grow here';
    const why = soil.at(x, y) ? '' : soil.bar(x, y);
    return why === 'Nothing grows in here' ? 'The rock in here is too hard' : why;
  }

  /** Digs one tile. Returns it, or null. */
  dig(x, y) {
    if (this.bar(x, y)) return null;
    const { soil } = this.world;
    const p = middleOf(x, y);
    for (const o of soil.over(p.x, p.y).loose) this.world.remove(o);
    if (soil.at(x, y)) soil.drop(soil.at(x, y));
    const t = { ...p, water: 0 };
    this.tiles.set(keyAt(x, y), t);
    this.changes++;
    this.level(t);
    return t;
  }

  /** Earth goes back into the hole. */
  fillIn(t) {
    this.tiles.delete(keyAt(t.x, t.y));
    this.changes++;
  }

  /** Something is built here: a pit cannot stay under it. */
  within(x, y, rx, ry) {
    return [...this.tiles.values()].some((t) => Math.abs(t.x - x) < rx + TILE_W / 2 - 4 && Math.abs(t.y - y) < ry + TILE_H / 2 - 4);
  }

  /** All tiles of the pool a tile belongs to. */
  poolOf(t) {
    const seen = new Set([t]);
    for (const a of seen) {
      for (const [i, j] of Object.values(SIDES)) {
        const b = this.at(a.x + i * TILE_W, a.y + j * TILE_H);
        if (b) seen.add(b);
      }
    }
    return [...seen];
  }

  /** The pools, each a list of tiles. Looked up again when something was dug. */
  get pools() {
    if (this.memo?.changes === this.changes && this.memo.size === this.tiles.size) return this.memo.pools;
    const left = new Set(this.tiles.values());
    const pools = [];
    for (const t of left) {
      const pool = this.poolOf(t);
      for (const o of pool) left.delete(o);
      pools.push(pool);
    }
    this.memo = { changes: this.changes, size: this.tiles.size, pools };
    return pools;
  }

  /** Water finds its level. */
  level(t) {
    const pool = this.poolOf(t);
    this.set(pool, pool.reduce((sum, o) => sum + o.water, 0) / pool.length);
  }

  set(pool, water) {
    const was = isPool(pool[0]);
    const now = Math.max(0, Math.min(1, water));
    for (const o of pool) o.water = now;
    if (was !== now >= PIT.full || pool.some((o) => o.pool !== undefined && o.pool !== now >= PIT.full)) this.changes++;
    for (const o of pool) Object.defineProperty(o, 'pool', { value: now >= PIT.full, writable: true, configurable: true, enumerable: false });
  }

  /** Pours in water for so many tiles of a field. */
  pour(t, n) {
    const pool = this.poolOf(t);
    this.set(pool, pool[0].water + n / RINSE / pool.length);
  }

  /** Takes water out. Returns how much there was, up to n. */
  draw(t, n) {
    const pool = this.poolOf(t);
    const got = Math.min(n, Math.floor(pool[0].water * RINSE * pool.length));
    this.set(pool, pool[0].water - got / RINSE / pool.length);
    return got;
  }

  /** Does a canal with running water, or the river itself, reach this tile? */
  fed(t) {
    const { world } = this;
    if ([[-44, 0], [44, 0], [0, -30], [0, 30]].some(([a, b]) => world.gen.isWater(t.x + a, t.y + b))) return true;
    if (!world.placed.some((o) => o.type === 'channel')) return false;
    const wet = wetChannels(world, true);
    return Object.values(SIDES).some(([i, j]) => wet.has(world.cells.get(cellOf('channel', t.x, t.y, i, j).key)));
  }

  /** Days go by. rain: 0..1, frost: 0..1. */
  pass(days, { rain = 0, frost = 0 } = {}) {
    if (!this.tiles.size) return;
    for (const pool of this.pools) {
      const [t] = pool;
      const { hot, cold } = this.world.gen.climate(t.x, t.y);
      const falls = cold > 0.5 || (frost > 0.35 && hot < 0.5) ? rain * 0.3 : rain; // snow is mostly air
      let gain = falls * PIT.rain - (falls > 0.05 ? 0 : PIT.dries * (1 + hot * 2) * (1 - frost * 0.7));
      if (pool.some((o) => this.fed(o))) gain += PIT.runs / Math.sqrt(pool.length);
      this.set(pool, t.water + gain * days);
    }
  }

  /** The nearest pool within reach, or null. */
  poolNear(x, y, reach) {
    let best = null;
    let bestD = reach;
    for (const t of this.tiles.values()) {
      if (!isPool(t)) continue;
      const d = Math.hypot(t.x - x, (t.y - y) * 1.2);
      if (d < bestD) [best, bestD] = [t, d];
    }
    return best;
  }

  /** Does one stand in water here? */
  wetAt(x, y) {
    if (!this.tiles.size) return false;
    const t = this.at(x, y);
    return !!t && isPool(t);
  }

  /** Which of the eight tiles around are dug as well: a number of eight bits, n first and then clockwise. */
  joins(t) {
    let bits = 0;
    ROUND.forEach(([i, j], k) => { if (this.at(t.x + i * TILE_W, t.y + j * TILE_H)) bits |= 1 << k; });
    return bits;
  }

  toJSON() { return [...this.tiles.values()].map((t) => [t.x, t.y, Math.round(t.water * 1000) / 1000]); }

  load(rows) {
    this.tiles.clear();
    this.changes++;
    for (const [x, y, water] of Array.isArray(rows) ? rows.filter(Array.isArray) : []) {
      if (Number.isFinite(x) && Number.isFinite(y)) this.tiles.set(keyAt(x, y), { ...middleOf(x, y), water: Math.max(0, Math.min(1, Number(water) || 0)) });
    }
  }
}
export const ROUND = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
