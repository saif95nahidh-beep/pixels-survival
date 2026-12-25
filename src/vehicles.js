// Things to ride: a caravel on the rivers and a locomotive on its rails. While riding, the
// player's place is that of the vehicle, and the keys steer it. No DOM, no canvas.
import { OPPOSITE, SIDES, cellOf, joinsOf } from './grid.js';

const SAIL = 215; // px per second
const TRAIN = 310;
const ASHORE = 150; // how far from the ship land may be
export const VOYAGE = { days: 1, food: 150 }; // what a voyage takes

export class Vehicles {
  constructor(game, rng = Math.random) {
    this.game = game;
    this.rng = rng;
    this.reset();
  }

  reset() {
    this.riding = null; // the placed caravel or locomotive
    this.speed = 0;
    this.left = false; // where it points
    this.gone = 0; // px travelled, for the bobbing
    this.sailed = 0;
  }

  get label() {
    return !this.riding ? null : this.riding.type === 'caravel' ? 'Go ashore' : 'Step off the train';
  }

  board(o) {
    const { player } = this.game;
    this.riding = o;
    this.speed = 0;
    this.from = null;
    Object.assign(player, { x: o.x, y: o.y, moving: false, running: false, wading: false });
    this.game.closePanels();
    return true;
  }

  /** Off it, onto the nearest dry ground. Returns false if there is none. */
  leave() {
    const { world, player } = this.game;
    const o = this.riding;
    for (let d = 26; d <= ASHORE; d += 14) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 + Math.PI / 2;
        const [x, y] = [o.x + Math.cos(a) * d, o.y + Math.sin(a) * d];
        if (world.isBlocked(x, y) || world.isWater(x, y)) continue;
        Object.assign(player, { x: Math.round(x), y: Math.round(y) });
        this.riding = null;
        if (o.type === 'locomotive') this.settle(o);
        return true;
      }
    }
    return false;
  }

  /** The train stops in the middle of a piece of track. */
  settle(o) {
    const c = cellOf('rail', o.x, o.y);
    const at = this.game.world.cells.get(c.key) ?? this.cell;
    if (at) Object.assign(o, { x: at.x, y: at.y });
  }

  update(dt, dir) {
    const o = this.riding;
    if (!o) return;
    const { player, world, survival } = this.game;
    if (player.dead || !world.placed.includes(o)) {
      this.riding = null;
      return;
    }
    const [x, y] = [o.x, o.y];
    if (o.type === 'caravel') this.sail(o, dir, dt);
    else this.drive(o, dir, dt);
    const moved = Math.hypot(o.x - x, o.y - y);
    this.gone += moved;
    this.moving = moved > 0.1;
    if (Math.abs(o.x - x) > 0.2) this.left = o.x < x;
    Object.assign(player, { x: o.x, y: o.y });
    if (o.type === 'caravel') {
      this.sailed += moved;
      if (this.sailed > 2500) this.game.progress?.deed('sailed');
      if (moved > 0.3 && survival) this.game.renderer?.nature.tread(o, dt, world);
    } else if (moved) this.game.progress?.deed('train');
  }

  sail(o, dir, dt) {
    const { world, progress } = this.game;
    const len = Math.hypot(dir.x, dir.y);
    const want = len > 0.12 ? SAIL * (progress?.has('navigation') ? 1.35 : 1) : 0;
    this.speed += (want - this.speed) * Math.min(1, dt * 1.8);
    if (len > 0.12) this.heading = [dir.x / len, dir.y / len];
    if (!this.heading || this.speed < 2) return;
    const afloat = (x, y) => [[-34, 0], [34, 0], [0, -8], [0, 8]].every(([a, b]) => world.gen.isWater(x + a, y + b));
    const [dx, dy] = this.heading.map((v) => v * this.speed * dt);
    // Slides along the bank rather than sticking to it.
    for (const [a, b] of [[dx, dy], [dx, 0], [0, dy], [dx * 0.6, -Math.abs(dx) * 0.6], [dx * 0.6, Math.abs(dx) * 0.6], [-Math.abs(dy) * 0.6, dy * 0.6], [Math.abs(dy) * 0.6, dy * 0.6]]) {
      if (Math.abs(a) + Math.abs(b) < 0.01 || !afloat(o.x + a, o.y + b)) continue;
      o.x += a;
      o.y += b;
      return;
    }
    this.speed *= 0.6;
  }

  /** Goes from the middle of one piece of track to the next. */
  drive(o, dir, dt) {
    const { world } = this.game;
    const here = world.cells.get(cellOf('rail', o.x, o.y).key);
    if (here) this.cell = here;
    const len = Math.hypot(dir.x, dir.y);
    const want = len > 0.12 ? TRAIN : 0;
    this.speed += (want - this.speed) * Math.min(1, dt * (want ? 1.4 : 2.6));
    if (!this.to && len > 0.12) this.choose(o, dir);
    if (!this.to || this.speed < 3) return;
    let step = this.speed * dt;
    while (step > 0 && this.to) {
      const d = Math.hypot(this.to.x - o.x, this.to.y - o.y);
      if (d > step) {
        o.x += ((this.to.x - o.x) / d) * step;
        o.y += ((this.to.y - o.y) / d) * step;
        return;
      }
      step -= d;
      Object.assign(o, { x: this.to.x, y: this.to.y });
      this.to = null;
      if (len > 0.12) this.choose(o, dir);
    }
  }

  /** Where the track goes on: the way the keys point, else round the bend, never back by itself. */
  choose(o, dir) {
    const { world } = this.game;
    const joins = [...joinsOf(world, { type: 'rail', x: o.x, y: o.y })];
    const pull = (s) => SIDES[s][0] * dir.x + SIDES[s][1] * dir.y;
    const back = this.from && OPPOSITE[this.from];
    let best = joins.filter((s) => pull(s) > 0.5).sort((a, b) => pull(b) - pull(a))[0];
    if (!best && this.from && joins.length === 2) best = joins.find((s) => s !== back);
    if (!best) {
      this.speed = 0;
      return;
    }
    this.from = best;
    const c = cellOf('rail', o.x, o.y, ...SIDES[best]);
    this.to = { x: c.x, y: c.y };
  }

  // --- Voyages ----------------------------------------------------------------------

  /** Why the ship cannot leave on its own, or ''. */
  voyageBar(o, stock) {
    if (o.away > 0) return `Back in ${Math.ceil(o.away * 24)} hours`;
    return stock.food() >= VOYAGE.food ? '' : `Needs food worth ${VOYAGE.food} in the stores, there is ${Math.floor(stock.food())}`;
  }

  depart(o, stock) {
    let need = VOYAGE.food;
    for (const [item, food] of stock.meals()) {
      while (need > 0 && stock.take(item, 1)) need -= food;
    }
    o.away = VOYAGE.days * (this.game.progress?.has('navigation') ? 0.6 : 1);
  }

  /** Time passes for ships at sea. Returns those that came home with their load. */
  pass(days) {
    const back = [];
    for (const o of this.game.world.placed) {
      if (o.type !== 'caravel' || !(o.away > 0)) continue;
      o.away = Math.max(0, o.away - days);
      if (o.away) continue;
      const some = (lo, hi) => lo + Math.floor(this.rng() * (hi - lo + 1));
      o.load = [['coin', some(18, 34)], ['silk', some(1, 3)], ['spice', some(2, 4)], ...(this.rng() < 0.5 ? [['saltpeter', some(3, 6)]] : [])];
      back.push(o);
    }
    return back;
  }
}
