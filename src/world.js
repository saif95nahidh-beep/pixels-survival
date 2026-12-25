// The live world: caches generated chunks, remembers what the player changed,
// and answers collision queries.
import { CHUNK_PX, CELL, CHUNK_CELLS } from './config.js';
import { GATHER, REGROWS } from './gather.js';
import { OBJECTS } from './objects.js';
import { JOINED, cellOf } from './grid.js';
import { Pits } from './pits.js';
import { ICE } from './seasons.js';
import { Soil } from './soil.js';
import { RIM, WorldGen } from './worldGen.js';

const MAX_CHUNKS = 200;
const BERRIES = new Set(['berrybush', 'blueberry', 'cranberry', 'prickly', 'herb', 'mushroom', 'fairyring']);
const FOOT_W = 11;
const FOOT_H = 6;

export class World {
  constructor(seed, version) {
    this.gen = new WorldGen(seed, version);
    this.chunks = new Map();
    this.removed = new Set(); // ids of generated objects that were picked up
    this.placed = []; // objects added by the player or the sandbox
    this.marks = new Map(); // id -> {hits, stripped}: half-finished work on trees and rocks
    this.nextId = 1;
    this.soil = new Soil(this);
    this.pits = new Pits(this);
    this.regrow = new Map(); // id of picked berries -> the hour, counted in growing weather, when they were picked
    this.frost = 0; // how deep in winter it is, 0..1, set by the game
    this.now = 0; // hours since the first day, set by the game
    this.changes = 0; // counts what was put down or taken away
  }

  /** The placed things that join up with their neighbours, by cell: see grid.js. */
  get cells() {
    if (this.cellMap?.changes !== this.changes || this.cellMap.list !== this.placed) {
      this.cellMap = { changes: this.changes, list: this.placed, map: new Map() };
      for (const o of this.placed) if (JOINED[o.type]) this.cellMap.map.set(cellOf(o.type, o.x, o.y).key, o);
      this.bridges = this.placed.filter((o) => o.type === 'bridge');
    }
    return this.cellMap.map;
  }

  /** The bridge over a point, or undefined. */
  bridgeAt(x, y) {
    if (!this.cells || !this.bridges.length) return undefined;
    return this.bridges.find((b) => (b.along === 'x'
      ? Math.abs(x - b.x) <= b.length / 2 && Math.abs(y - b.y) <= 26
      : Math.abs(y - b.y) <= b.length / 2 && Math.abs(x - b.x) <= 34));
  }

  isWater(x, y) { return this.pits.wetAt(x, y) || this.isRiver(x, y); }

  isRiver(x, y) { return this.gen.isWater(x, y) && !this.bridgeAt(x, y) && !this.isFrozen(x, y); }

  isDeepWater(x, y) { return this.gen.isDeepWater(x, y) && !this.bridgeAt(x, y) && !this.isFrozen(x, y); }

  /** In the depth of winter the river bears a walker along its banks. */
  isFrozen(x, y) {
    if (this.frost < 0.7) return false;
    const d = this.gen.riverDistance(x, y);
    return d < 0 && d > -ICE && this.gen.climate(x, y).hot < 0.25;
  }

  /** Hours go by: what was picked grows back, but not in winter. */
  growBerries(hours) {
    if (hours <= 0) return;
    if (this.frost > 0.4) {
      for (const [id, at] of this.regrow) this.regrow.set(id, at + hours);
      for (const m of this.marks.values()) if (m.stripped && m.at !== undefined) m.at += hours;
      return;
    }
    for (const [id, at] of this.regrow) {
      if (this.now - at < REGROWS) continue;
      this.regrow.delete(id);
      this.removed.delete(id);
      this.changes++;
    }
  }

  chunk(cx, cy) {
    const key = `${cx},${cy}`;
    let c = this.chunks.get(key);
    if (c) this.chunks.delete(key); // re-inserted below, so the map stays in least-recently-used order
    else c = this.gen.generateChunk(cx, cy);
    this.chunks.set(key, c);
    if (this.chunks.size > MAX_CHUNKS) this.chunks.delete(this.chunks.keys().next().value);
    return c;
  }

  /** Calls fn(object, picked) for every object whose base is inside the rectangle. */
  eachObject(x0, y0, x1, y1, fn) {
    for (let cy = Math.floor(y0 / CHUNK_PX); cy <= Math.floor(y1 / CHUNK_PX); cy++) {
      for (let cx = Math.floor(x0 / CHUNK_PX); cx <= Math.floor(x1 / CHUNK_PX); cx++) {
        const c = this.chunk(cx, cy);
        for (const o of c.objects) {
          if (o.x < x0 || o.x > x1 || o.y < y0 || o.y > y1) continue;
          const picked = this.removed.has(o.id);
          if (picked && OBJECTS[o.type].picked === 'stump') {
            if (!this.removed.has(`${o.id}s`)) fn((c.stumps ??= new Map()).get(o.id) ?? this.stumpOf(c, o), false);
            continue;
          }
          if (!picked || OBJECTS[o.type].picked) fn(o, picked);
        }
      }
    }
    for (const o of this.placed) {
      if (o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1) fn(o, false);
    }
  }

  /** What is left of a felled tree: a thing of its own, that can be dug out as well. */
  stumpOf(chunk, o) {
    const s = { id: `${o.id}s`, type: 'stump', zone: o.zone, x: o.x, y: o.y, variant: o.variant, flip: o.flip };
    chunk.stumps.set(o.id, s);
    return s;
  }

  /** Was everything picked from it that hands can get? Fruit and honey grow back after some days. */
  isStripped(o) {
    const mark = this.marks.get(o.id);
    if (!mark?.stripped) return false;
    return !GATHER[o.type]?.first || this.now - (mark.at ?? -1e9) < REGROWS;
  }

  get fires() {
    return this.placed.filter((o) => o.type === 'campfire');
  }

  /** What recipes call the buildings near a point. */
  stationsNear(x, y, reach) {
    return this.placed
      .filter((o) => OBJECTS[o.type].station && !(o.fuel <= 0) && Math.hypot(o.x - x, o.y - y) < reach + OBJECTS[o.type].solid)
      .flatMap((o) => [OBJECTS[o.type].station, ...(OBJECTS[o.type].also ?? [])]);
  }

  /** A stack lying on the ground has n items. */
  place(type, x, y, n = 1) {
    const o = { id: `p${this.nextId++}`, type, x: Math.round(x), y: Math.round(y), variant: 0, flip: false, ...OBJECTS[type].make?.() };
    if (n > 1) o.n = n;
    this.placed.push(o);
    this.changes++;
    return o;
  }

  remove(o) {
    const i = this.placed.indexOf(o);
    if (i >= 0) this.placed.splice(i, 1);
    else {
      this.removed.add(o.id);
      if (BERRIES.has(o.type)) this.regrow.set(o.id, this.now);
    }
    this.marks.delete(o.id);
    this.changes++;
  }

  isCliff(x, y) {
    const ci = Math.floor(x / CELL);
    const cj = Math.floor(y / CELL);
    const cx = Math.floor(ci / CHUNK_CELLS);
    const cy = Math.floor(cj / CHUNK_CELLS);
    return this.chunk(cx, cy).cliff[(cj - cy * CHUNK_CELLS) * CHUNK_CELLS + ci - cx * CHUNK_CELLS] === 1
      && this.gen.rimAt(x, y) >= RIM; // the rounded edge, never more than the cell
  }

  /** Can something with the player's feet not stand here? Doors open for people, not for beasts. */
  isBlocked(x, y, beast = false) {
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const px = x + a * FOOT_W;
      const py = y + b * FOOT_H;
      if (this.isCliff(px, py) || this.isDeepWater(px, py)) return true;
    }
    let hit = false;
    this.eachObject(x - 100, y - 70, x + 100, y + 70, (o, picked) => {
      const { solid: r, door } = OBJECTS[o.type];
      if (!r || picked || o.lift || hit || (door && !beast && Math.abs(x - o.x) < door)) return;
      const rx = r + FOOT_W;
      const ry = r * 0.55 + FOOT_H;
      hit = ((x - o.x) / rx) ** 2 + ((y - o.y) / ry) ** 2 < 1;
    });
    return hit;
  }

  /** Moves a walker by (dx, dy), sliding along whatever is in the way. */
  move(body, dx, dy, beast = false) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4));
    const sx = dx / steps;
    const sy = dy / steps;
    for (let i = 0; i < steps; i++) {
      if (!this.isBlocked(body.x + sx, body.y + sy, beast)) {
        body.x += sx;
        body.y += sy;
        continue;
      }
      const freeX = sx && !this.isBlocked(body.x + sx, body.y, beast);
      const freeY = sy && !this.isBlocked(body.x, body.y + sy, beast);
      if (freeX) body.x += sx;
      else if (freeY) body.y += sy;
      else this.slideAround(body, sx, sy, beast);
    }
  }

  /** Walking straight into a trunk: step sideways towards the nearer way round. */
  slideAround(body, sx, sy, beast) {
    const len = Math.hypot(sx, sy);
    if (!len) return;
    const nx = -sy / len;
    const ny = sx / len;
    for (const probe of [8, 16, 24]) {
      for (const side of [1, -1]) {
        const ox = nx * side;
        const oy = ny * side;
        if (this.isBlocked(body.x + ox * probe + sx, body.y + oy * probe + sy, beast)) continue;
        if (this.isBlocked(body.x + ox * len, body.y + oy * len, beast)) continue;
        body.x += ox * len;
        body.y += oy * len;
        return;
      }
    }
  }

  /** Nearest spot to (x, y) where the player can stand. */
  freeSpot(x, y) {
    return this.gen.searchFrom(x, y, (a, b) => !this.isBlocked(a, b), 16, 200) ?? { ...this.gen.camp };
  }

  /**
   * What the action button should act on: the nearest thing to pick up or use.
   * Distances count from a thing's edge, with a head start for things to pick up, fires and caves.
   */
  nearestTarget(x, y, reach) {
    let best = null;
    let bestD = Infinity;
    this.eachObject(x - reach - 30, y - reach - 30, x + reach + 30, y + reach + 30, (o, picked) => {
      const def = OBJECTS[o.type];
      if (picked || o.lift || !(def.item || def.use)) return;
      const d = Math.hypot(o.x - x, (o.y - y) * (def.solid ? 1.35 : 1)) - def.solid;
      if (d > (def.item ? reach : 42)) return;
      const rank = d - (def.item ? 14 : def.use === 'gather' ? 0 : 24) + (o.type === 'stump' ? 26 : 0); // stumps are the last thing one wants
      if (rank < bestD) [best, bestD] = [o, rank];
    });
    return best;
  }

  nearestItem(x, y, reach) {
    let best = null;
    let bestD = reach;
    this.eachObject(x - reach, y - reach, x + reach, y + reach, (o, picked) => {
      if (picked || o.lift || !OBJECTS[o.type].item) return;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < bestD) [best, bestD] = [o, d];
    });
    return best;
  }
}
