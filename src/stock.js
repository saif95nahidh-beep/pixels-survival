// The stores of the settlement: baskets and carts at home, and piles lying around it.
// Villagers bring things here and eat from here. No DOM, no canvas.
import { STACK_MAX } from './config.js';
import { keepsOf } from './buildings.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { KEEPS, accepts, blend, shared } from './storage.js';

const STORES = 420; // px from home that containers count
const PILES = 170; // and things on the ground
const SPOTS = 14;

export class Stock {
  /** home: {x, y} */
  constructor(world, home) {
    this.world = world;
    this.home = home;
    const near = (o, r) => Math.hypot(o.x - home.x, o.y - home.y) < r;
    this.boxes = world.placed.filter((o) => o.slots && shared(o) && near(o, STORES));
    this.piles = world.placed.filter((o) => OBJECTS[o.type].item && near(o, PILES));
  }

  /** item -> amount of everything there is. */
  get all() {
    const sum = {};
    for (const b of this.boxes) for (const s of b.slots) if (s) sum[s.item] = (sum[s.item] ?? 0) + s.n;
    for (const o of this.piles) sum[OBJECTS[o.type].item] = (sum[OBJECTS[o.type].item] ?? 0) + (o.n ?? 1);
    return sum;
  }

  count(item) { return this.all[item] ?? 0; }

  /** Food points in the stores. */
  food() {
    return Object.entries(this.all).reduce((sum, [item, n]) => sum + (ITEMS[item].food ?? 0) * n, 0);
  }

  /** What there is to eat, the plainest first: [[item, food], ...] */
  meals() {
    return Object.keys(this.all).filter((i) => ITEMS[i].food).map((i) => [i, ITEMS[i].food]).sort((a, b) => a[1] - b[1]);
  }

  /** Returns how many were taken. */
  take(item, n) {
    let left = n;
    for (const o of [...this.piles]) {
      if (!left || OBJECTS[o.type].item !== item) continue;
      const got = Math.min(left, o.n ?? 1);
      left -= got;
      o.n = (o.n ?? 1) - got;
      if (o.n) continue;
      this.world.remove(o);
      this.piles.splice(this.piles.indexOf(o), 1);
    }
    for (const { slots } of this.boxes) {
      slots.forEach((s, i) => {
        if (!left || s?.item !== item) return;
        const got = Math.min(left, s.n);
        left -= got;
        s.n -= got;
        if (!s.n) slots[i] = null;
      });
    }
    return n - left;
  }

  /** The stores an item may go into: food goes where it lasts longest. */
  boxesFor(item) {
    const fit = this.boxes.filter((o) => accepts(o.type, item));
    if (!KEEPS[item] || fit.length < 2) return fit;
    const keeps = new Map(fit.map((o) => [o, keepsOf(this.world, o)]));
    return fit.sort((a, b) => keeps.get(b) - keeps.get(a));
  }

  /** Where someone who comes home with this puts it down: a store with room, or null. */
  placeFor(item) {
    return this.boxesFor(item).find(({ slots }) => slots.some((s) => !s || (s.item === item && s.n < STACK_MAX))) ?? null;
  }

  /** Into a basket if one has room, else onto a pile beside the shelter. */
  add(item, n) {
    for (const { slots } of this.boxesFor(item)) {
      for (const s of slots) {
        if (s?.item !== item || s.n >= STACK_MAX) continue;
        const put = Math.min(n, STACK_MAX - s.n);
        blend(s, put);
        n -= put;
        if (!n) return;
      }
      const free = slots.indexOf(null);
      if (free >= 0) {
        slots[free] = { item, n };
        return;
      }
    }
    const pile = this.piles.find((o) => OBJECTS[o.type].item === item);
    if (pile) {
      pile.n = Math.min(STACK_MAX, (pile.n ?? 1) + n);
      return;
    }
    for (let i = 0; i < SPOTS; i++) {
      const a = Math.PI * (0.15 + (0.7 * (i % 7)) / 6); // an arc in front of the shelter
      const r = i < 7 ? 88 : 122;
      const [x, y] = [this.home.x + Math.cos(a) * r, this.home.y + Math.sin(a) * r * 0.75];
      if (this.piles.some((o) => Math.hypot(o.x - x, o.y - y) < 22) || this.world.isBlocked(x, y)) continue;
      this.piles.push(this.world.place(item, x, y, n));
      return;
    }
  }
}
