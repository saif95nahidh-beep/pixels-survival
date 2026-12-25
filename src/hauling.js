// Hands that have no other work keep the stores in order: they pick up what lies about at home, and
// carry food from poor stores to better ones. What someone carries is their `load`, {item, n, age}, and
// is saved with them. No DOM, no canvas.
import { keepsOf } from './buildings.js';
import { STACK_MAX } from './config.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { isAdult } from './people.js';
import { KEEPS, accepts, blend, shared } from './storage.js';
import { Stock } from './stock.js';

export const TRIP = 10; // things carried at a time
const REACH = 280; // px from home that piles are picked up in
const MINE = 130; // px around the player where things are left lying
const BETTER = 1.5; // food is moved when it keeps this many times longer elsewhere
const REST = 9; // seconds between two trips

const roomFor = (o, item) => o.slots.some((s) => !s || (s.item === item && s.n < STACK_MAX));

/** Safe values for what someone carries in a save. */
export function mendLoad(p) {
  const { item, n, age } = p.load ?? {};
  if (!ITEMS[item] || !Number.isInteger(n) || n < 1 || n > STACK_MAX) delete p.load;
  else p.load = { item, n, ...(age > 0 && age < 1 ? { age } : {}) };
}

/** Puts a load into a store. What does not fit stays in the load; returns true when all of it is in. */
export function putIn({ slots }, load) {
  for (const s of slots) {
    if (!load.n) return true;
    if (s?.item !== load.item || s.n >= STACK_MAX) continue;
    const k = Math.min(load.n, STACK_MAX - s.n);
    blend(s, k, load);
    load.n -= k;
  }
  const free = load.n ? slots.indexOf(null) : -1;
  if (free >= 0) {
    slots[free] = { ...load };
    load.n = 0;
  }
  return !load.n;
}

export class Hauling {
  constructor(game) { this.game = game; }

  /** Whose task it is: grown-ups with no role, and the steward. */
  static hauls(p) { return p.member && isAdult(p) && (!p.job || p.job === 'steward'); }

  /** Something worth a trip: {from, to, item}, or null. */
  find(p) {
    const { world, player, villagers } = this.game;
    const { home, bodies } = villagers;
    const stock = new Stock(world, home);
    if (!stock.boxes.length) return null;
    const taken = new Set([...bodies.values()].map((b) => b.haul?.from));
    const target = (item) => stock.boxesFor(item).find((o) => roomFor(o, item)) ?? null;
    let best = null;
    let far = Infinity;
    for (const o of world.placed) {
      const { item } = OBJECTS[o.type];
      if (!item || taken.has(o) || Math.hypot(o.x - home.x, o.y - home.y) > REACH || Math.hypot(o.x - player.x, o.y - player.y) < MINE) continue;
      const to = target(item);
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (to && d < far) [best, far] = [{ from: o, to, item }, d];
    }
    if (best) return best;
    for (const from of stock.boxes) {
      if (taken.has(from)) continue;
      const keeps = keepsOf(world, from);
      for (const s of from.slots) {
        if (!s || !KEEPS[s.item]) continue;
        const to = target(s.item);
        if (to && to !== from && keepsOf(world, to) >= keeps * BETTER) return { from, to, item: s.item };
      }
    }
    return null;
  }

  /** Where someone goes with it, for Villagers.plan(): {x, y, hauls, reach} or null. b: their body. */
  plan(p, b) {
    if (!Hauling.hauls(p)) {
      if (p.load) this.release(p);
      b.haul = null;
      return null;
    }
    const { world, villagers } = this.game;
    if (p.load && !(b.haul?.to && world.placed.includes(b.haul.to) && roomFor(b.haul.to, p.load.item))) {
      const to = new Stock(world, villagers.home).placeFor(p.load.item);
      if (!to) {
        this.release(p);
        b.haul = null;
        return null;
      }
      b.haul = { to, item: p.load.item };
    }
    if (!p.load && b.haul && !world.placed.includes(b.haul.from)) b.haul = null;
    if (!b.haul) {
      if (b.idle > 0) return null;
      b.idle = REST;
      b.haul = this.find(p);
      if (!b.haul) return null;
    }
    const at = p.load ? b.haul.to : b.haul.from;
    const r = OBJECTS[at.type].solid;
    const side = b.x < at.x ? -1 : 1;
    return { x: at.x + (r ? side * r * 0.7 : side * 10), y: at.y + (r ? r * 0.55 + 16 : 4), near: 16, tx: at.x, face: side < 0 ? 'right' : 'left', hauls: p.load?.item, haul: true };
  }

  /** They are there: picks up, or puts down. */
  arrive(p, b) {
    const { world, villagers, survival } = this.game;
    const { haul } = b;
    if (!haul) return;
    if (p.load) {
      const { item, n } = p.load;
      if (putIn(haul.to, p.load)) delete p.load;
      const put = n - (p.load?.n ?? 0);
      if (put && villagers.onScreen(p)) survival.feedback.popup(p.x, p.y - 80, `+${put}`, { item });
      b.haul = p.load ? { to: null } : null;
      b.idle = REST;
      return;
    }
    const { from, item } = haul;
    if (from.slots) {
      const i = shared(from) ? from.slots.findIndex((s) => s?.item === item) : -1;
      if (i < 0) return void (b.haul = null);
      const s = from.slots[i];
      const n = Math.min(TRIP, s.n);
      p.load = { item, n, ...(s.age > 0 ? { age: s.age } : {}) };
      if ((s.n -= n) <= 0) from.slots[i] = null;
    } else {
      if (!world.placed.includes(from)) return void (b.haul = null);
      const have = from.n ?? 1;
      const n = Math.min(TRIP, have);
      p.load = { item, n, ...(from.age > 0 ? { age: from.age } : {}) };
      if (have > n) from.n = have - n;
      else world.remove(from);
    }
  }

  /** Whatever someone carries goes back to the stores: they have other work, or are no more. */
  release(p) {
    const { load } = p;
    if (!load) return;
    delete p.load;
    const { world, villagers } = this.game;
    const stock = new Stock(world, villagers.home);
    for (const o of stock.boxesFor(load.item)) if (accepts(o.type, load.item) && putIn(o, load)) return;
    if (load.n) stock.add(load.item, load.n);
  }
}
